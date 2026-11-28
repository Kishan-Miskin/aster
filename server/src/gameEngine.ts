import crypto from 'node:crypto';
import {
  DEFAULT_HOST_SETTINGS,
  type ActionAck,
  type GameEndSummary,
  type HostSettings,
  type LocationUpdate,
  type PingResult,
  type PingRunnerSnapshot,
  type PublicPlayer,
  type PublicRoomState,
  type Role,
} from '@hunt/shared';
import { haversineDistanceMeters } from './geo.js';

export const MAX_ACCURACY_FOR_TAG_METERS = 50;
export const ROOM_IDLE_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const ENDED_ROOM_TTL_MS = 5 * 60 * 1000; // 5 minutes for "Play again" before full purge
export const MAX_ROOMS = 5000;
export const MAX_PLAYERS_PER_ROOM = 50;

function hashToken(token: string): Buffer {
  return crypto.createHash('sha256').update(token).digest();
}

function generateReconnectToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Strip ASCII control chars & zero-width characters
  return raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

export function isValidLocation(loc: unknown): loc is LocationUpdate {
  if (!loc || typeof loc !== 'object') return false;
  const l = loc as Record<string, unknown>;
  return (
    typeof l.lat === 'number' &&
    Number.isFinite(l.lat) &&
    l.lat >= -90 &&
    l.lat <= 90 &&
    typeof l.lng === 'number' &&
    Number.isFinite(l.lng) &&
    l.lng >= -180 &&
    l.lng <= 180 &&
    typeof l.accuracy === 'number' &&
    Number.isFinite(l.accuracy) &&
    l.accuracy >= 0 &&
    l.accuracy <= 100_000
  );
}

export interface InternalPlayer {
  id: string;
  name: string;
  role: Role;
  status: 'HIDING' | 'CAUGHT';
  connected: boolean;
  socketId: string | null;
  reconnectTokenHash: Buffer;
  location: LocationUpdate | null; // Latest position ONLY (no history)
  weakGps: boolean;
  lastPingAt: number | null;
  pingsUsed: number;
  tagsCount: number;
  caughtAt: number | null;
  outOfBoundsSince: number | null;
}

export interface InternalRoom {
  code: string;
  hostId: string;
  phase: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  settings: HostSettings;
  lastBroadcastRadius: number;
  players: Map<string, InternalPlayer>;
  countdownEndsAt: number | null;
  gameStartedAt: number | null;
  gameEndsAt: number | null;
  endedAt: number | null;
  lastActivityAt: number;
}

export interface TickEvents {
  stateChangedRooms: string[];
  outOfBoundsWarnings: Array<{
    socketId: string;
    outside: boolean;
    secondsRemaining: number | null;
  }>;
  caughtEvents: Array<{
    roomCode: string;
    playerId: string;
    playerName: string;
    byHunterName: string | null;
    reason: 'TAGGED' | 'OUT_OF_BOUNDS';
  }>;
  endedGames: Array<{
    roomCode: string;
    summary: GameEndSummary;
  }>;
  deletedRooms: string[];
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[crypto.randomInt(0, ROOM_CODE_CHARS.length)];
  }
  return code;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function sanitizeSettings(
  base: HostSettings,
  patch?: Partial<HostSettings>
): HostSettings {
  if (!patch) return { ...base };
  return {
    center: patch.center
      ? {
          lat: clamp(Number(patch.center.lat) || base.center.lat, -90, 90),
          lng: clamp(Number(patch.center.lng) || base.center.lng, -180, 180),
        }
      : { ...base.center },
    radiusMeters: clamp(
      Number(patch.radiusMeters ?? base.radiusMeters) || base.radiusMeters,
      200,
      5000
    ),
    shrinkZone:
      patch.shrinkZone !== undefined
        ? Boolean(patch.shrinkZone)
        : base.shrinkZone,
    minRadiusMeters: clamp(
      Number(patch.minRadiusMeters ?? base.minRadiusMeters) ||
        base.minRadiusMeters,
      30,
      2000
    ),
    durationSeconds: clamp(
      Number(patch.durationSeconds ?? base.durationSeconds) ||
        base.durationSeconds,
      60,
      7200
    ),
    headStartSeconds: clamp(
      patch.headStartSeconds !== undefined
        ? Number(patch.headStartSeconds)
        : base.headStartSeconds,
      0,
      600
    ),
    hunterCount: clamp(
      Math.floor(Number(patch.hunterCount ?? base.hunterCount) || 1),
      1,
      20
    ),
    pingCooldownSeconds: clamp(
      Number(patch.pingCooldownSeconds ?? base.pingCooldownSeconds) ||
        base.pingCooldownSeconds,
      5,
      300
    ),
    pingDurationSeconds: 4, // Fixed per spec
    pingRadiusMeters:
      patch.pingRadiusMeters === null
        ? null
        : patch.pingRadiusMeters !== undefined
          ? clamp(Number(patch.pingRadiusMeters) || 200, 50, 5000)
          : base.pingRadiusMeters,
    tagDistanceMeters: clamp(
      Number(patch.tagDistanceMeters ?? base.tagDistanceMeters) ||
        base.tagDistanceMeters,
      3,
      50
    ),
    outOfBoundsGraceSeconds: clamp(
      Number(patch.outOfBoundsGraceSeconds ?? base.outOfBoundsGraceSeconds) ||
        base.outOfBoundsGraceSeconds,
      5,
      120
    ),
  };
}

export class GameEngine {
  private rooms = new Map<string, InternalRoom>();
  private socketIndex = new Map<
    string,
    { roomCode: string; playerId: string }
  >();
  private nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): InternalRoom | undefined {
    if (typeof code !== 'string') return undefined;
    return this.rooms.get(code.trim().toUpperCase());
  }

  getSocketBinding(
    socketId: string
  ): { roomCode: string; playerId: string } | undefined {
    return this.socketIndex.get(socketId);
  }

  toPublicPlayer(p: InternalPlayer): PublicPlayer {
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      status: p.status,
      connected: p.connected,
      weakGps: p.weakGps,
      outOfBoundsSince: p.outOfBoundsSince,
      pingsUsed: p.pingsUsed,
      tagsCount: p.tagsCount,
      caughtAt: p.caughtAt,
    };
  }

  getCurrentRadiusMeters(room: InternalRoom, now: number = this.nowFn()): number {
    if (
      room.phase !== 'PLAYING' ||
      !room.settings.shrinkZone ||
      room.gameStartedAt === null ||
      room.gameEndsAt === null
    ) {
      return room.settings.radiusMeters;
    }
    const total = room.gameEndsAt - room.gameStartedAt;
    if (total <= 0) return room.settings.radiusMeters;
    const progress = clamp((now - room.gameStartedAt) / total, 0, 1);
    const minRadius = Math.min(
      room.settings.radiusMeters,
      room.settings.minRadiusMeters
    );
    return Math.round(
      room.settings.radiusMeters -
        (room.settings.radiusMeters - minRadius) * progress
    );
  }

  toPublicRoomState(room: InternalRoom): PublicRoomState {
    return {
      code: room.code,
      hostId: room.hostId,
      phase: room.phase,
      settings: { ...room.settings, center: { ...room.settings.center } },
      currentRadiusMeters: this.getCurrentRadiusMeters(room),
      players: Array.from(room.players.values()).map((p) =>
        this.toPublicPlayer(p)
      ),
      countdownEndsAt: room.countdownEndsAt,
      gameEndsAt: room.gameEndsAt,
      gameStartedAt: room.gameStartedAt,
    };
  }

  createRoom(
    socketId: string,
    playerName: string,
    existingPlayerId?: string,
    settingsPatch?: Partial<HostSettings>
  ): ActionAck<{
    room: PublicRoomState;
    playerId: string;
    reconnectToken: string;
  }> {
    if (this.rooms.size >= MAX_ROOMS) {
      return {
        ok: false,
        error: 'Server is at room capacity. Please try again later.',
      };
    }

    const cleanName = sanitizePlayerName(playerName);
    if (!cleanName) {
      return { ok: false, error: 'Player name is required.' };
    }

    // Leave previous socket binding if any
    this.handleDisconnect(socketId);

    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const now = this.nowFn();
    const playerId =
      typeof existingPlayerId === 'string' && existingPlayerId.length <= 64
        ? existingPlayerId
        : crypto.randomUUID();
    const reconnectToken = generateReconnectToken();
    const host: InternalPlayer = {
      id: playerId,
      name: cleanName,
      role: 'HUNTER',
      status: 'HIDING',
      connected: true,
      socketId,
      reconnectTokenHash: hashToken(reconnectToken),
      location: null,
      weakGps: false,
      lastPingAt: null,
      pingsUsed: 0,
      tagsCount: 0,
      caughtAt: null,
      outOfBoundsSince: null,
    };

    const settings = sanitizeSettings(DEFAULT_HOST_SETTINGS, settingsPatch);
    const room: InternalRoom = {
      code,
      hostId: playerId,
      phase: 'LOBBY',
      settings,
      lastBroadcastRadius: settings.radiusMeters,
      players: new Map([[playerId, host]]),
      countdownEndsAt: null,
      gameStartedAt: null,
      gameEndsAt: null,
      endedAt: null,
      lastActivityAt: now,
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return {
      ok: true,
      data: {
        room: this.toPublicRoomState(room),
        playerId,
        reconnectToken,
      },
    };
  }

  joinRoom(
    socketId: string,
    roomCode: string,
    playerName: string,
    existingPlayerId?: string,
    reconnectToken?: string
  ): ActionAck<{
    room: PublicRoomState;
    playerId: string;
    reconnectToken: string;
  }> {
    if (typeof roomCode !== 'string') {
      return { ok: false, error: 'Invalid room code.' };
    }
    const code = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return { ok: false, error: 'Room code must be 6 characters.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room not found.' };
    }

    const now = this.nowFn();
    room.lastActivityAt = now;

    // Reconnect existing player by playerId + constant-time reconnectToken check
    if (existingPlayerId && room.players.has(existingPlayerId)) {
      const existing = room.players.get(existingPlayerId)!;
      if (
        typeof reconnectToken !== 'string' ||
        !crypto.timingSafeEqual(
          hashToken(reconnectToken),
          existing.reconnectTokenHash
        )
      ) {
        return {
          ok: false,
          error: 'Session verification failed. Please join as a new player.',
        };
      }

      if (existing.socketId && existing.socketId !== socketId) {
        this.socketIndex.delete(existing.socketId);
      }
      existing.connected = true;
      existing.socketId = socketId;
      const cleanUpdate = sanitizePlayerName(playerName);
      if (cleanUpdate) {
        existing.name = cleanUpdate;
      }
      this.socketIndex.set(socketId, { roomCode: code, playerId: existing.id });
      return {
        ok: true,
        data: {
          room: this.toPublicRoomState(room),
          playerId: existing.id,
          reconnectToken,
        },
      };
    }

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Game has already started.' };
    }
    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, error: 'Room is full.' };
    }

    const cleanName = sanitizePlayerName(playerName);
    if (!cleanName) {
      return { ok: false, error: 'Player name is required.' };
    }

    const playerId =
      typeof existingPlayerId === 'string' && existingPlayerId.length <= 64
        ? existingPlayerId
        : crypto.randomUUID();
    const newToken = generateReconnectToken();
    const player: InternalPlayer = {
      id: playerId,
      name: cleanName,
      role: 'RUNNER',
      status: 'HIDING',
      connected: true,
      socketId,
      reconnectTokenHash: hashToken(newToken),
      location: null,
      weakGps: false,
      lastPingAt: null,
      pingsUsed: 0,
      tagsCount: 0,
      caughtAt: null,
      outOfBoundsSince: null,
    };

    room.players.set(playerId, player);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return {
      ok: true,
      data: {
        room: this.toPublicRoomState(room),
        playerId,
        reconnectToken: newToken,
      },
    };
  }

  updateSettings(
    socketId: string,
    patch: Partial<HostSettings>
  ): ActionAck<PublicRoomState> {
    const ctx = this.getAuthorizedHostContext(socketId);
    if (!ctx.ok || !ctx.room) return { ok: false, error: ctx.error };
    if (ctx.room.phase !== 'LOBBY') {
      return { ok: false, error: 'Settings can only be changed in the lobby.' };
    }

    ctx.room.settings = sanitizeSettings(ctx.room.settings, patch);
    ctx.room.lastActivityAt = this.nowFn();
    return { ok: true, data: this.toPublicRoomState(ctx.room) };
  }

  assignRole(
    socketId: string,
    targetPlayerId: string,
    role: Role
  ): ActionAck<PublicRoomState> {
    if (role !== 'HUNTER' && role !== 'RUNNER') {
      return { ok: false, error: 'Invalid role.' };
    }
    const ctx = this.getAuthorizedHostContext(socketId);
    if (!ctx.ok || !ctx.room) return { ok: false, error: ctx.error };
    if (ctx.room.phase !== 'LOBBY') {
      return { ok: false, error: 'Roles can only be changed in the lobby.' };
    }

    const target = ctx.room.players.get(targetPlayerId);
    if (!target) return { ok: false, error: 'Player not found.' };

    target.role = role;
    ctx.room.lastActivityAt = this.nowFn();
    return { ok: true, data: this.toPublicRoomState(ctx.room) };
  }

  randomizeRoles(socketId: string): ActionAck<PublicRoomState> {
    const ctx = this.getAuthorizedHostContext(socketId);
    if (!ctx.ok || !ctx.room) return { ok: false, error: ctx.error };
    if (ctx.room.phase !== 'LOBBY') {
      return { ok: false, error: 'Roles can only be randomized in the lobby.' };
    }

    const players = Array.from(ctx.room.players.values());
    if (players.length < 2) {
      return { ok: false, error: 'Need at least 2 players to randomize roles.' };
    }

    // Fisher-Yates shuffle
    for (let i = players.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [players[i], players[j]] = [players[j], players[i]];
    }

    const desiredHunters = clamp(
      ctx.room.settings.hunterCount,
      1,
      players.length - 1
    );
    players.forEach((p, idx) => {
      p.role = idx < desiredHunters ? 'HUNTER' : 'RUNNER';
    });

    ctx.room.lastActivityAt = this.nowFn();
    return { ok: true, data: this.toPublicRoomState(ctx.room) };
  }

  startGame(socketId: string): ActionAck<PublicRoomState> {
    const ctx = this.getAuthorizedHostContext(socketId);
    if (!ctx.ok || !ctx.room) return { ok: false, error: ctx.error };

    const room = ctx.room;
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Game already started.' };
    }

    const players = Array.from(room.players.values());
    if (players.length < 2) {
      return { ok: false, error: 'Need at least 2 players to start.' };
    }

    const hunters = players.filter((p) => p.role === 'HUNTER');
    const runners = players.filter((p) => p.role === 'RUNNER');
    if (hunters.length === 0 || runners.length === 0) {
      return {
        ok: false,
        error: 'Need at least 1 Hunter and 1 Runner to start.',
      };
    }

    const now = this.nowFn();
    for (const p of players) {
      p.status = 'HIDING';
      p.lastPingAt = null;
      p.pingsUsed = 0;
      p.tagsCount = 0;
      p.caughtAt = null;
      p.outOfBoundsSince = null;
    }

    room.endedAt = null;
    room.lastActivityAt = now;

    if (room.settings.headStartSeconds > 0) {
      room.phase = 'COUNTDOWN';
      room.countdownEndsAt = now + room.settings.headStartSeconds * 1000;
      room.gameStartedAt = null;
      room.gameEndsAt = null;
    } else {
      room.phase = 'PLAYING';
      room.countdownEndsAt = null;
      room.gameStartedAt = now;
      room.gameEndsAt = now + room.settings.durationSeconds * 1000;
    }

    return { ok: true, data: this.toPublicRoomState(room) };
  }

  updateLocation(
    socketId: string,
    loc: LocationUpdate
  ): {
    roomCode?: string;
    outOfBoundsWarning?: { outside: boolean; secondsRemaining: number | null };
    hunterTagAvailability?: Array<{
      socketId: string;
      available: boolean;
      count: number;
    }>;
  } {
    if (!isValidLocation(loc)) return {};
    const binding = this.socketIndex.get(socketId);
    if (!binding) return {};
    const room = this.rooms.get(binding.roomCode);
    if (!room) return {};
    const player = room.players.get(binding.playerId);
    if (!player) return {};

    const now = this.nowFn();
    room.lastActivityAt = now;

    // Store ONLY latest location
    player.location = {
      lat: loc.lat,
      lng: loc.lng,
      accuracy: loc.accuracy,
      timestamp: loc.timestamp || now,
    };
    player.weakGps = loc.accuracy > MAX_ACCURACY_FOR_TAG_METERS;

    let outOfBoundsWarning:
      | { outside: boolean; secondsRemaining: number | null }
      | undefined;

    if (
      room.phase === 'PLAYING' &&
      player.role === 'RUNNER' &&
      player.status === 'HIDING'
    ) {
      const distFromCenter = haversineDistanceMeters(
        player.location,
        room.settings.center
      );
      const currentRadius = this.getCurrentRadiusMeters(room, now);
      if (distFromCenter > currentRadius) {
        if (player.outOfBoundsSince === null) {
          player.outOfBoundsSince = now;
        }
        const elapsedSec = (now - player.outOfBoundsSince) / 1000;
        const remaining = Math.max(
          0,
          Math.ceil(room.settings.outOfBoundsGraceSeconds - elapsedSec)
        );
        outOfBoundsWarning = { outside: true, secondsRemaining: remaining };
      } else if (player.outOfBoundsSince !== null) {
        player.outOfBoundsSince = null;
        outOfBoundsWarning = { outside: false, secondsRemaining: null };
      }
    }

    const hunterTagAvailability: Array<{
      socketId: string;
      available: boolean;
      count: number;
    }> = [];

    if (room.phase === 'PLAYING') {
      for (const other of room.players.values()) {
        if (other.role === 'HUNTER' && other.socketId) {
          const count = this.countTaggableRunners(room, other);
          hunterTagAvailability.push({
            socketId: other.socketId,
            available: count > 0,
            count,
          });
        }
      }
    }

    return {
      roomCode: room.code,
      outOfBoundsWarning,
      hunterTagAvailability,
    };
  }

  private countTaggableRunners(
    room: InternalRoom,
    hunter: InternalPlayer
  ): number {
    if (
      !hunter.location ||
      hunter.location.accuracy > MAX_ACCURACY_FOR_TAG_METERS
    ) {
      return 0;
    }
    let count = 0;
    for (const p of room.players.values()) {
      if (
        p.role === 'RUNNER' &&
        p.status === 'HIDING' &&
        p.location &&
        p.location.accuracy <= MAX_ACCURACY_FOR_TAG_METERS
      ) {
        const d = haversineDistanceMeters(hunter.location, p.location);
        if (d <= room.settings.tagDistanceMeters) {
          count++;
        }
      }
    }
    return count;
  }

  ping(socketId: string): {
    ack: ActionAck<PingResult>;
    roomCode?: string;
    hunterName?: string;
    revealedRunnerSocketIds?: string[];
  } {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return { ack: { ok: false, error: 'Not in a room.' } };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ack: { ok: false, error: 'Room not found.' } };
    const hunter = room.players.get(binding.playerId);
    if (!hunter) return { ack: { ok: false, error: 'Player not found.' } };

    if (room.phase !== 'PLAYING') {
      return {
        ack: { ok: false, error: 'Ping is only available during live play.' },
      };
    }
    if (hunter.role !== 'HUNTER') {
      return { ack: { ok: false, error: 'Only hunters can ping.' } };
    }

    const now = this.nowFn();
    room.lastActivityAt = now;

    const cooldownMs = room.settings.pingCooldownSeconds * 1000;
    if (hunter.lastPingAt !== null && now < hunter.lastPingAt + cooldownMs) {
      const waitSec = Math.ceil((hunter.lastPingAt + cooldownMs - now) / 1000);
      return {
        ack: { ok: false, error: `Ping on cooldown (${waitSec}s remaining).` },
      };
    }

    hunter.lastPingAt = now;
    hunter.pingsUsed += 1;

    const runners: PingRunnerSnapshot[] = [];
    const revealedRunnerSocketIds: string[] = [];

    for (const p of room.players.values()) {
      if (p.role === 'RUNNER' && p.status === 'HIDING' && p.location) {
        if (room.settings.pingRadiusMeters !== null) {
          if (!hunter.location) continue;
          const dist = haversineDistanceMeters(hunter.location, p.location);
          if (dist > room.settings.pingRadiusMeters) continue;
        }
        runners.push({
          playerId: p.id,
          name: p.name,
          lat: p.location.lat,
          lng: p.location.lng,
          accuracy: p.location.accuracy,
          timestamp: p.location.timestamp,
        });
        if (p.socketId) {
          revealedRunnerSocketIds.push(p.socketId);
        }
      }
    }

    const result: PingResult = {
      runners,
      pingedAt: now,
      expiresAt: now + room.settings.pingDurationSeconds * 1000,
      cooldownEndsAt: now + cooldownMs,
    };

    return {
      ack: { ok: true, data: result },
      roomCode: room.code,
      hunterName: hunter.name,
      revealedRunnerSocketIds,
    };
  }

  tag(socketId: string): {
    ack: ActionAck<{ caughtPlayerId: string; caughtPlayerName: string }>;
    roomCode?: string;
    hunterName?: string;
    roomState?: PublicRoomState;
    gameEnded?: GameEndSummary;
  } {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return { ack: { ok: false, error: 'Not in a room.' } };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ack: { ok: false, error: 'Room not found.' } };
    const hunter = room.players.get(binding.playerId);
    if (!hunter) return { ack: { ok: false, error: 'Player not found.' } };

    if (room.phase !== 'PLAYING') {
      return { ack: { ok: false, error: 'Game is not active.' } };
    }
    if (hunter.role !== 'HUNTER') {
      return { ack: { ok: false, error: 'Only hunters can tag.' } };
    }
    if (!hunter.location) {
      return { ack: { ok: false, error: 'Waiting for your GPS location.' } };
    }
    if (hunter.location.accuracy > MAX_ACCURACY_FOR_TAG_METERS) {
      return {
        ack: {
          ok: false,
          error: 'Your GPS accuracy is too weak (>50m) to tag.',
        },
      };
    }

    const now = this.nowFn();
    room.lastActivityAt = now;

    let closestRunner: InternalPlayer | null = null;
    let closestDist = Infinity;

    for (const p of room.players.values()) {
      if (p.role === 'RUNNER' && p.status === 'HIDING' && p.location) {
        if (p.location.accuracy > MAX_ACCURACY_FOR_TAG_METERS) continue;
        const d = haversineDistanceMeters(hunter.location, p.location);
        if (d <= room.settings.tagDistanceMeters && d < closestDist) {
          closestDist = d;
          closestRunner = p;
        }
      }
    }

    if (!closestRunner) {
      return {
        ack: {
          ok: false,
          error: `No runner within ${room.settings.tagDistanceMeters}m (or GPS accuracy > 50m).`,
        },
      };
    }

    closestRunner.status = 'CAUGHT';
    closestRunner.caughtAt = now;
    closestRunner.outOfBoundsSince = null;
    hunter.tagsCount += 1;

    const gameEnded = this.checkAllRunnersCaught(room, now);

    return {
      ack: {
        ok: true,
        data: {
          caughtPlayerId: closestRunner.id,
          caughtPlayerName: closestRunner.name,
        },
      },
      roomCode: room.code,
      hunterName: hunter.name,
      roomState: this.toPublicRoomState(room),
      gameEnded: gameEnded ?? undefined,
    };
  }

  private checkAllRunnersCaught(
    room: InternalRoom,
    now: number
  ): GameEndSummary | null {
    const runners = Array.from(room.players.values()).filter(
      (p) => p.role === 'RUNNER'
    );
    const anyHiding = runners.some((r) => r.status === 'HIDING');
    if (!anyHiding) {
      return this.endGame(room, 'HUNTER', 'ALL_CAUGHT', now);
    }
    return null;
  }

  private endGame(
    room: InternalRoom,
    winner: Role,
    reason: 'ALL_CAUGHT' | 'TIME_EXPIRED',
    now: number
  ): GameEndSummary {
    room.phase = 'ENDED';
    room.endedAt = now;
    const startedAt = room.gameStartedAt ?? now;
    const totalDuration = Math.max(0, Math.round((now - startedAt) / 1000));

    const playerStats = Array.from(room.players.values()).map((p) => {
      let survivalTimeSeconds = totalDuration;
      if (p.role === 'RUNNER' && p.caughtAt !== null) {
        survivalTimeSeconds = Math.max(
          0,
          Math.round((p.caughtAt - startedAt) / 1000)
        );
      }
      // Wipe location data immediately when game ends (privacy requirement)
      p.location = null;
      p.lastPingAt = null;
      p.outOfBoundsSince = null;

      return {
        id: p.id,
        name: p.name,
        role: p.role,
        status: p.status,
        pingsUsed: p.pingsUsed,
        tagsCount: p.tagsCount,
        survivalTimeSeconds,
      };
    });

    return {
      winner,
      reason,
      durationSeconds: totalDuration,
      players: playerStats,
    };
  }

  playAgain(socketId: string): ActionAck<PublicRoomState> {
    const ctx = this.getAuthorizedHostContext(socketId);
    if (!ctx.ok || !ctx.room) return { ok: false, error: ctx.error };

    const room = ctx.room;
    room.phase = 'LOBBY';
    room.countdownEndsAt = null;
    room.gameStartedAt = null;
    room.gameEndsAt = null;
    room.endedAt = null;
    room.lastActivityAt = this.nowFn();

    for (const p of room.players.values()) {
      p.status = 'HIDING';
      p.location = null;
      p.lastPingAt = null;
      p.pingsUsed = 0;
      p.tagsCount = 0;
      p.caughtAt = null;
      p.outOfBoundsSince = null;
    }

    return { ok: true, data: this.toPublicRoomState(room) };
  }

  leaveGame(socketId: string): {
    roomCode?: string;
    roomState?: PublicRoomState;
    gameEnded?: GameEndSummary;
  } {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return {};
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return {};

    const player = room.players.get(binding.playerId);
    if (player) {
      player.location = null; // Immediately stop tracking & wipe location
      room.players.delete(binding.playerId);
    }

    if (room.players.size === 0) {
      this.rooms.delete(room.code);
      return {};
    }

    if (room.hostId === binding.playerId) {
      const nextHost = room.players.values().next().value;
      if (nextHost) room.hostId = nextHost.id;
    }

    let gameEnded: GameEndSummary | undefined;
    if (room.phase === 'PLAYING') {
      const summary = this.checkAllRunnersCaught(room, this.nowFn());
      if (summary) gameEnded = summary;
    }

    return {
      roomCode: room.code,
      roomState: this.toPublicRoomState(room),
      gameEnded,
    };
  }

  handleDisconnect(socketId: string): {
    roomCode?: string;
    roomState?: PublicRoomState;
  } {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return {};
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return {};

    const player = room.players.get(binding.playerId);
    if (player && player.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
    }

    return {
      roomCode: room.code,
      roomState: this.toPublicRoomState(room),
    };
  }

  tick(): TickEvents {
    const now = this.nowFn();
    const events: TickEvents = {
      stateChangedRooms: [],
      outOfBoundsWarnings: [],
      caughtEvents: [],
      endedGames: [],
      deletedRooms: [],
    };

    for (const [code, room] of this.rooms.entries()) {
      // Idle or post-end cleanup
      if (
        now - room.lastActivityAt >= ROOM_IDLE_TTL_MS ||
        (room.phase === 'ENDED' &&
          room.endedAt !== null &&
          now - room.endedAt >= ENDED_ROOM_TTL_MS)
      ) {
        this.rooms.delete(code);
        events.deletedRooms.push(code);
        continue;
      }

      if (
        room.phase === 'COUNTDOWN' &&
        room.countdownEndsAt !== null &&
        now >= room.countdownEndsAt
      ) {
        room.phase = 'PLAYING';
        room.countdownEndsAt = null;
        room.gameStartedAt = now;
        room.gameEndsAt = now + room.settings.durationSeconds * 1000;
        room.lastActivityAt = now;
        events.stateChangedRooms.push(code);
      }

      if (room.phase === 'PLAYING') {
        let roomChanged = false;
        const currentRadius = this.getCurrentRadiusMeters(room, now);
        if (currentRadius !== room.lastBroadcastRadius) {
          room.lastBroadcastRadius = currentRadius;
          roomChanged = true;
        }

        // Check out-of-bounds (including stationary runners caught by shrinking zone)
        for (const p of room.players.values()) {
          if (p.role === 'RUNNER' && p.status === 'HIDING') {
            if (p.location) {
              const dist = haversineDistanceMeters(
                p.location,
                room.settings.center
              );
              if (dist > currentRadius) {
                if (p.outOfBoundsSince === null) {
                  p.outOfBoundsSince = now;
                }
              } else if (p.outOfBoundsSince !== null) {
                p.outOfBoundsSince = null;
                if (p.socketId) {
                  events.outOfBoundsWarnings.push({
                    socketId: p.socketId,
                    outside: false,
                    secondsRemaining: null,
                  });
                }
              }
            }

            if (p.outOfBoundsSince !== null) {
              const elapsedSec = (now - p.outOfBoundsSince) / 1000;
              const remaining = Math.max(
                0,
                Math.ceil(room.settings.outOfBoundsGraceSeconds - elapsedSec)
              );
              if (elapsedSec >= room.settings.outOfBoundsGraceSeconds) {
                p.status = 'CAUGHT';
                p.caughtAt = now;
                p.outOfBoundsSince = null;
                roomChanged = true;
                events.caughtEvents.push({
                  roomCode: code,
                  playerId: p.id,
                  playerName: p.name,
                  byHunterName: null,
                  reason: 'OUT_OF_BOUNDS',
                });
              } else if (p.socketId) {
                events.outOfBoundsWarnings.push({
                  socketId: p.socketId,
                  outside: true,
                  secondsRemaining: remaining,
                });
              }
            }
          }
        }

        const allCaught = this.checkAllRunnersCaught(room, now);
        if (allCaught) {
          events.endedGames.push({ roomCode: code, summary: allCaught });
          events.stateChangedRooms.push(code);
          continue;
        }

        if (room.gameEndsAt !== null && now >= room.gameEndsAt) {
          const summary = this.endGame(room, 'RUNNER', 'TIME_EXPIRED', now);
          events.endedGames.push({ roomCode: code, summary });
          events.stateChangedRooms.push(code);
          continue;
        }

        if (roomChanged) {
          events.stateChangedRooms.push(code);
        }
      }
    }

    return events;
  }

  private getAuthorizedHostContext(socketId: string): {
    ok: boolean;
    error?: string;
    room?: InternalRoom;
  } {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== binding.playerId) {
      return { ok: false, error: 'Only the host can perform this action.' };
    }
    return { ok: true, room };
  }
}
