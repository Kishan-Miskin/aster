import { describe, it, expect } from 'vitest';
import { GameEngine, ROOM_IDLE_TTL_MS } from './gameEngine.js';

function setupLiveGame(opts?: {
  headStartSeconds?: number;
  pingCooldownSeconds?: number;
  pingRadiusMeters?: number | null;
  tagDistanceMeters?: number;
  durationSeconds?: number;
  outOfBoundsGraceSeconds?: number;
}) {
  let now = 1_000_000;
  const engine = new GameEngine(() => now);
  const advance = (ms: number) => {
    now += ms;
  };

  const created = engine.createRoom('s-host', 'Alice', 'p-host', {
    center: { lat: 37.7749, lng: -122.4194 },
    radiusMeters: 500,
    headStartSeconds: opts?.headStartSeconds ?? 0,
    pingCooldownSeconds: opts?.pingCooldownSeconds ?? 30,
    pingRadiusMeters: opts?.pingRadiusMeters ?? null,
    tagDistanceMeters: opts?.tagDistanceMeters ?? 10,
    durationSeconds: opts?.durationSeconds ?? 900,
    outOfBoundsGraceSeconds: opts?.outOfBoundsGraceSeconds ?? 15,
  });
  expect(created.ok).toBe(true);
  const code = created.data!.room.code;

  const j1 = engine.joinRoom('s-r1', code, 'Bob', 'p-r1');
  const j2 = engine.joinRoom('s-r2', code, 'Carol', 'p-r2');
  expect(j1.ok && j2.ok).toBe(true);

  engine.assignRole('s-host', 'p-host', 'HUNTER');
  engine.assignRole('s-host', 'p-r1', 'RUNNER');
  engine.assignRole('s-host', 'p-r2', 'RUNNER');

  const started = engine.startGame('s-host');
  expect(started.ok).toBe(true);

  return {
    engine,
    code,
    r1Token: j1.data!.reconnectToken,
    advance,
    getNow: () => now,
  };
}

describe('GameEngine rules', () => {
  it('enforces ping cooldown and returns snapshot only in ping response', () => {
    const { engine, advance } = setupLiveGame({ pingCooldownSeconds: 30 });

    engine.updateLocation('s-host', {
      lat: 37.7749,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });
    engine.updateLocation('s-r1', {
      lat: 37.7755,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });

    // Public room state must NEVER expose coordinates
    const room = engine.getRoom(
      engine.getSocketBinding('s-host')!.roomCode
    )!;
    const pub = engine.toPublicRoomState(room);
    for (const p of pub.players) {
      expect((p as unknown as Record<string, unknown>).location).toBeUndefined();
    }

    const p1 = engine.ping('s-host');
    expect(p1.ack.ok).toBe(true);
    expect(p1.ack.data!.runners).toHaveLength(1);
    expect(p1.ack.data!.runners[0].playerId).toBe('p-r1');
    expect(p1.ack.data!.expiresAt - p1.ack.data!.pingedAt).toBe(4000);

    // Immediate second ping must fail due to 30s cooldown
    advance(10_000);
    const p2 = engine.ping('s-host');
    expect(p2.ack.ok).toBe(false);
    expect(p2.ack.error).toContain('cooldown');

    // After 30s, ping succeeds again
    advance(20_000);
    const p3 = engine.ping('s-host');
    expect(p3.ack.ok).toBe(true);
  });

  it('filters ping results by optional pingRadiusMeters', () => {
    const { engine } = setupLiveGame({ pingRadiusMeters: 100 });

    engine.updateLocation('s-host', {
      lat: 37.7749,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });
    // ~55m north (within 100m)
    engine.updateLocation('s-r1', {
      lat: 37.7754,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });
    // ~333m north (outside 100m)
    engine.updateLocation('s-r2', {
      lat: 37.7779,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });

    const res = engine.ping('s-host');
    expect(res.ack.ok).toBe(true);
    expect(res.ack.data!.runners.map((r) => r.playerId)).toEqual(['p-r1']);
  });

  it('verifies tag distance (<=10m) and ignores accuracy > 50m', () => {
    const { engine } = setupLiveGame({ tagDistanceMeters: 10 });

    engine.updateLocation('s-host', {
      lat: 37.7749,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });
    // ~55m away -> too far
    engine.updateLocation('s-r1', {
      lat: 37.7754,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });

    const tooFar = engine.tag('s-host');
    expect(tooFar.ack.ok).toBe(false);

    // Move within ~5m but with weak GPS accuracy (>50m) -> rejected
    engine.updateLocation('s-r1', {
      lat: 37.77494,
      lng: -122.4194,
      accuracy: 65,
      timestamp: 2000,
    });
    const weakGps = engine.tag('s-host');
    expect(weakGps.ack.ok).toBe(false);

    // Good accuracy within ~5m -> tag succeeds
    engine.updateLocation('s-r1', {
      lat: 37.77494,
      lng: -122.4194,
      accuracy: 8,
      timestamp: 3000,
    });
    const tagged = engine.tag('s-host');
    expect(tagged.ack.ok).toBe(true);
    expect(tagged.ack.data!.caughtPlayerId).toBe('p-r1');
    expect(tagged.gameEnded).toBeUndefined(); // p-r2 still hiding

    // Tag second runner -> HUNTER wins
    engine.updateLocation('s-r2', {
      lat: 37.77493,
      lng: -122.4194,
      accuracy: 8,
      timestamp: 4000,
    });
    const tagged2 = engine.tag('s-host');
    expect(tagged2.ack.ok).toBe(true);
    expect(tagged2.gameEnded?.winner).toBe('HUNTER');
    expect(tagged2.gameEnded?.reason).toBe('ALL_CAUGHT');
  });

  it('disqualifies runner after out-of-bounds grace period and awards RUNNER win on timer expiry', () => {
    const { engine, advance } = setupLiveGame({
      durationSeconds: 120,
      outOfBoundsGraceSeconds: 15,
    });

    // r1 goes outside 500m radius (~1110m north)
    engine.updateLocation('s-r1', {
      lat: 37.7849,
      lng: -122.4194,
      accuracy: 10,
      timestamp: 1000,
    });
    // r2 stays inside
    engine.updateLocation('s-r2', {
      lat: 37.775,
      lng: -122.4194,
      accuracy: 10,
      timestamp: 1000,
    });

    advance(10_000);
    let tick = engine.tick();
    expect(tick.caughtEvents).toHaveLength(0);

    // Past 15s grace -> r1 caught by out of bounds
    advance(6_000);
    tick = engine.tick();
    expect(tick.caughtEvents).toHaveLength(1);
    expect(tick.caughtEvents[0].playerId).toBe('p-r1');
    expect(tick.caughtEvents[0].reason).toBe('OUT_OF_BOUNDS');
    expect(tick.endedGames).toHaveLength(0);

    // Advance past 120s game duration -> r2 survived -> RUNNER wins
    advance(110_000);
    tick = engine.tick();
    expect(tick.endedGames).toHaveLength(1);
    expect(tick.endedGames[0].summary.winner).toBe('RUNNER');
    expect(tick.endedGames[0].summary.reason).toBe('TIME_EXPIRED');
  });

  it('preserves role on reconnect with valid token, rejects hijacking, and cleans up idle rooms', () => {
    const { engine, code, r1Token, advance } = setupLiveGame();

    engine.handleDisconnect('s-r1');

    // Attempt hijack without valid token -> rejected
    const hijack = engine.joinRoom('s-attacker', code, 'Eve', 'p-r1', 'wrong-token');
    expect(hijack.ok).toBe(false);

    // Reconnect with valid token -> succeeds & preserves role
    const rejoined = engine.joinRoom('s-r1-new', code, 'Bob', 'p-r1', r1Token);
    expect(rejoined.ok).toBe(true);
    const bob = rejoined.data!.room.players.find((p) => p.id === 'p-r1');
    expect(bob?.role).toBe('RUNNER');
    expect(bob?.connected).toBe(true);

    // Idle 30 min deletes room
    advance(ROOM_IDLE_TTL_MS + 1000);
    const tick = engine.tick();
    expect(tick.deletedRooms).toContain(code);
    expect(engine.getRoom(code)).toBeUndefined();
  });

  it('shrinks the zone linearly over game duration and catches stationary runners outside the shrinking boundary', () => {
    const { engine, code, advance } = setupLiveGame({
      durationSeconds: 1800,
      outOfBoundsGraceSeconds: 15,
    });
    const room = engine.getRoom(code)!;

    // Runner sits ~300m north (inside initial 500m, outside 75m final radius)
    engine.updateLocation('s-r1', {
      lat: 37.7776,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });
    // Second runner sits at center
    engine.updateLocation('s-r2', {
      lat: 37.7749,
      lng: -122.4194,
      accuracy: 5,
      timestamp: 1000,
    });

    expect(engine.getCurrentRadiusMeters(room)).toBe(500);

    // Advance halfway (900s) -> radius should be ~288m, so r1 (~300m) is now outside
    advance(900_000);
    expect(engine.getCurrentRadiusMeters(room)).toBe(288);
    let tick = engine.tick();
    expect(tick.outOfBoundsWarnings.some((w) => w.outside)).toBe(true);

    // Advance past 15s grace -> r1 disqualified by shrinking zone
    advance(16_000);
    tick = engine.tick();
    expect(tick.caughtEvents).toHaveLength(1);
    expect(tick.caughtEvents[0].playerId).toBe('p-r1');
    expect(tick.caughtEvents[0].reason).toBe('OUT_OF_BOUNDS');
  });
});
