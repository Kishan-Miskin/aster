export type Role = 'RUNNER' | 'HUNTER';

export type PlayerStatus = 'HIDING' | 'CAUGHT';

export type GamePhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LocationUpdate extends LatLng {
  accuracy: number;
  timestamp: number;
}

export interface HostSettings {
  center: LatLng;
  radiusMeters: number; // 200 to 5000
  shrinkZone: boolean; // PUBG-style gradual zone shrink
  minRadiusMeters: number; // final zone radius when shrinkZone is true
  durationSeconds: number; // default 1800 (30 min), supports 30-60+ min
  headStartSeconds: number; // default 60
  hunterCount: number; // default 1
  pingCooldownSeconds: number; // default 30
  pingDurationSeconds: number; // fixed 4
  pingRadiusMeters: number | null; // null = whole play area
  tagDistanceMeters: number; // default 10
  outOfBoundsGraceSeconds: number; // default 15
}

export const DEFAULT_HOST_SETTINGS: HostSettings = {
  center: { lat: 37.7749, lng: -122.4194 },
  radiusMeters: 500,
  shrinkZone: true,
  minRadiusMeters: 75,
  durationSeconds: 1800,
  headStartSeconds: 60,
  hunterCount: 1,
  pingCooldownSeconds: 30,
  pingDurationSeconds: 4,
  pingRadiusMeters: null,
  tagDistanceMeters: 10,
  outOfBoundsGraceSeconds: 15,
};

/**
 * Public player info broadcast to the room.
 * SECURITY: Never includes live coordinates!
 */
export interface PublicPlayer {
  id: string;
  name: string;
  role: Role;
  status: PlayerStatus;
  connected: boolean;
  weakGps: boolean;
  outOfBoundsSince: number | null;
  pingsUsed: number;
  tagsCount: number;
  caughtAt: number | null;
}

export interface PublicRoomState {
  code: string;
  hostId: string;
  phase: GamePhase;
  settings: HostSettings;
  currentRadiusMeters: number;
  players: PublicPlayer[];
  countdownEndsAt: number | null;
  gameEndsAt: number | null;
  gameStartedAt: number | null;
}

export interface PingRunnerSnapshot {
  playerId: string;
  name: string;
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

export interface PingResult {
  runners: PingRunnerSnapshot[];
  pingedAt: number;
  expiresAt: number;
  cooldownEndsAt: number;
}

export interface PlayerGameStat {
  id: string;
  name: string;
  role: Role;
  status: PlayerStatus;
  pingsUsed: number;
  tagsCount: number;
  survivalTimeSeconds: number;
}

export interface GameEndSummary {
  winner: Role;
  reason: 'ALL_CAUGHT' | 'TIME_EXPIRED';
  durationSeconds: number;
  players: PlayerGameStat[];
}

export interface ActionAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface CreateRoomPayload {
  playerName: string;
  playerId?: string;
  settings?: Partial<HostSettings>;
}

export interface JoinRoomPayload {
  roomCode: string;
  playerName: string;
  playerId?: string;
  reconnectToken?: string;
}

export interface ClientToServerEvents {
  create_room: (
    payload: CreateRoomPayload,
    cb: (
      res: ActionAck<{
        room: PublicRoomState;
        playerId: string;
        reconnectToken: string;
      }>
    ) => void
  ) => void;
  join_room: (
    payload: JoinRoomPayload,
    cb: (
      res: ActionAck<{
        room: PublicRoomState;
        playerId: string;
        reconnectToken: string;
      }>
    ) => void
  ) => void;
  update_settings: (
    settings: Partial<HostSettings>,
    cb?: (res: ActionAck) => void
  ) => void;
  assign_role: (
    payload: { targetPlayerId: string; role: Role },
    cb?: (res: ActionAck) => void
  ) => void;
  randomize_roles: (cb?: (res: ActionAck) => void) => void;
  start_game: (cb?: (res: ActionAck) => void) => void;
  location_update: (loc: LocationUpdate) => void;
  ping: (cb?: (res: ActionAck<PingResult>) => void) => void;
  tag: (cb?: (res: ActionAck<{ caughtPlayerId: string; caughtPlayerName: string }>) => void) => void;
  play_again: (cb?: (res: ActionAck) => void) => void;
  leave_game: (cb?: (res: ActionAck) => void) => void;
}

export interface ServerToClientEvents {
  room_state: (room: PublicRoomState) => void;
  ping_alert: (payload: { byHunterName: string; revealedAt: number }) => void;
  tag_available: (payload: { available: boolean; count: number }) => void;
  player_caught: (payload: {
    playerId: string;
    playerName: string;
    byHunterName: string | null;
    reason: 'TAGGED' | 'OUT_OF_BOUNDS';
  }) => void;
  out_of_bounds_warning: (payload: {
    outside: boolean;
    secondsRemaining: number | null;
  }) => void;
  game_ended: (summary: GameEndSummary) => void;
  error_message: (message: string) => void;
}
