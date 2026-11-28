import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@hunt/shared';
import { GameEngine } from './gameEngine.js';

const PORT = Number(process.env.PORT) || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';
const RAW_CLIENT_ORIGIN = process.env.CLIENT_ORIGIN?.trim() || '';
const ALLOWED_ORIGINS = RAW_CLIENT_ORIGIN
  ? RAW_CLIENT_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : [];

const corsOriginHandler = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) => {
  // Allow same-origin / server-to-server / native requests with no Origin header
  if (!origin) return callback(null, true);
  if (ALLOWED_ORIGINS.length > 0) {
    return callback(null, ALLOWED_ORIGINS.includes(origin));
  }
  if (!IS_PROD) {
    return callback(null, true);
  }
  return callback(new Error('CORS origin not allowed'), false);
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(self), camera=(), microphone=()'
  );
  if (IS_PROD) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }
  next();
});

app.use(cors({ origin: corsOriginHandler }));
app.use(express.json({ limit: '16kb' }));

const engine = new GameEngine();

// Simple in-memory per-key sliding-window rate limiter
function createRateLimiter(maxHits: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= maxHits) {
      buckets.set(key, hits);
      return false;
    }
    hits.push(now);
    buckets.set(key, hits);
    return true;
  };
}

const roomActionLimiter = createRateLimiter(15, 10_000); // 15 room actions / 10s per socket
const createRoomIpLimiter = createRateLimiter(10, 60_000); // 10 room creations / min per IP
const locationLimiter = createRateLimiter(2, 1_500); // max ~1.3 loc updates/sec per socket

// Industry-standard versioned REST endpoints
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'hunt-server', timestamp: Date.now() });
});

app.get('/api/v1/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'hunt-server',
    version: '1.0.0',
    activeRooms: engine.getRoomCount(),
    timestamp: Date.now(),
  });
});

app.get('/api/v1/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    return res.status(400).json({ ok: false, error: 'Invalid room code format.' });
  }
  const room = engine.getRoom(code);
  if (!room) {
    return res.status(404).json({ ok: false, error: 'Room not found.' });
  }
  return res.json({
    ok: true,
    data: {
      code: room.code,
      phase: room.phase,
      playerCount: room.players.size,
      joinable: room.phase === 'LOBBY',
    },
  });
});

// Serve built client PWA from the same server when client/dist exists (single-host deployment)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateDistDirs = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(__dirname, '../../../client/dist'),
];
const clientDistDir = candidateDistDirs.find((d) =>
  fs.existsSync(path.join(d, 'index.html'))
);
if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/socket.io') ||
      req.path.startsWith('/api/') ||
      req.path === '/health'
    ) {
      return next();
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  maxHttpBufferSize: 16 * 1024, // 16KB payload cap
  cors: {
    origin: corsOriginHandler,
    methods: ['GET', 'POST'],
  },
});

function broadcastRoomState(roomCode: string): void {
  const room = engine.getRoom(roomCode);
  if (!room) return;
  io.to(roomCode).emit('room_state', engine.toPublicRoomState(room));
}

io.on('connection', (socket) => {
  const clientIp =
    (socket.handshake.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    socket.handshake.address;

  socket.on('create_room', (payload, cb) => {
    if (!createRoomIpLimiter(clientIp) || !roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded. Slow down.' });
    }
    const res = engine.createRoom(
      socket.id,
      payload?.playerName,
      payload?.playerId,
      payload?.settings
    );
    if (res.ok && res.data) {
      socket.join(res.data.room.code);
    }
    cb?.(res);
  });

  socket.on('join_room', (payload, cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded. Slow down.' });
    }
    const res = engine.joinRoom(
      socket.id,
      payload?.roomCode,
      payload?.playerName,
      payload?.playerId,
      payload?.reconnectToken
    );
    if (res.ok && res.data) {
      socket.join(res.data.room.code);
      broadcastRoomState(res.data.room.code);
    }
    cb?.(res);
  });

  socket.on('update_settings', (settings, cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.updateSettings(socket.id, settings);
    if (res.ok && res.data) {
      broadcastRoomState(res.data.code);
    }
    cb?.({ ok: res.ok, error: res.error });
  });

  socket.on('assign_role', (payload, cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.assignRole(
      socket.id,
      payload?.targetPlayerId,
      payload?.role
    );
    if (res.ok && res.data) {
      broadcastRoomState(res.data.code);
    }
    cb?.({ ok: res.ok, error: res.error });
  });

  socket.on('randomize_roles', (cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.randomizeRoles(socket.id);
    if (res.ok && res.data) {
      broadcastRoomState(res.data.code);
    }
    cb?.({ ok: res.ok, error: res.error });
  });

  socket.on('start_game', (cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.startGame(socket.id);
    if (res.ok && res.data) {
      broadcastRoomState(res.data.code);
    }
    cb?.({ ok: res.ok, error: res.error });
  });

  socket.on('location_update', (loc) => {
    if (!locationLimiter(socket.id)) return;
    const result = engine.updateLocation(socket.id, loc);
    if (result.outOfBoundsWarning) {
      socket.emit('out_of_bounds_warning', result.outOfBoundsWarning);
    }
    if (result.hunterTagAvailability) {
      for (const item of result.hunterTagAvailability) {
        io.to(item.socketId).emit('tag_available', {
          available: item.available,
          count: item.count,
        });
      }
    }
  });

  socket.on('ping', (cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.ping(socket.id);
    // SECURITY: Runner positions are sent ONLY via cb to the requesting hunter
    cb?.(res.ack);
    if (res.ack.ok && res.ack.data && res.revealedRunnerSocketIds) {
      for (const runnerSocketId of res.revealedRunnerSocketIds) {
        io.to(runnerSocketId).emit('ping_alert', {
          byHunterName: res.hunterName ?? 'Hunter',
          revealedAt: res.ack.data.pingedAt,
        });
      }
      if (res.roomCode) {
        broadcastRoomState(res.roomCode);
      }
    }
  });

  socket.on('tag', (cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.tag(socket.id);
    cb?.(res.ack);
    if (res.ack.ok && res.ack.data && res.roomCode) {
      io.to(res.roomCode).emit('player_caught', {
        playerId: res.ack.data.caughtPlayerId,
        playerName: res.ack.data.caughtPlayerName,
        byHunterName: res.hunterName ?? 'Hunter',
        reason: 'TAGGED',
      });
      broadcastRoomState(res.roomCode);
      if (res.gameEnded) {
        io.to(res.roomCode).emit('game_ended', res.gameEnded);
      }
    }
  });

  socket.on('play_again', (cb) => {
    if (!roomActionLimiter(socket.id)) {
      return cb?.({ ok: false, error: 'Rate limit exceeded.' });
    }
    const res = engine.playAgain(socket.id);
    if (res.ok && res.data) {
      broadcastRoomState(res.data.code);
    }
    cb?.({ ok: res.ok, error: res.error });
  });

  socket.on('leave_game', (cb) => {
    const binding = engine.getSocketBinding(socket.id);
    const res = engine.leaveGame(socket.id);
    if (binding) {
      socket.leave(binding.roomCode);
    }
    if (res.roomCode && res.roomState) {
      broadcastRoomState(res.roomCode);
      if (res.gameEnded) {
        io.to(res.roomCode).emit('game_ended', res.gameEnded);
      }
    }
    cb?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const res = engine.handleDisconnect(socket.id);
    if (res.roomCode) {
      broadcastRoomState(res.roomCode);
    }
  });
});

// 1-second game loop tick for countdowns, out-of-bounds, shrinking zone, timers, and idle cleanup
const tickInterval = setInterval(() => {
  const events = engine.tick();
  for (const w of events.outOfBoundsWarnings) {
    io.to(w.socketId).emit('out_of_bounds_warning', {
      outside: w.outside,
      secondsRemaining: w.secondsRemaining,
    });
  }
  for (const c of events.caughtEvents) {
    io.to(c.roomCode).emit('player_caught', {
      playerId: c.playerId,
      playerName: c.playerName,
      byHunterName: c.byHunterName,
      reason: c.reason,
    });
  }
  for (const code of events.stateChangedRooms) {
    broadcastRoomState(code);
  }
  for (const ended of events.endedGames) {
    io.to(ended.roomCode).emit('game_ended', ended.summary);
  }
}, 1000);

function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  clearInterval(tickInterval);
  io.close(() => {
    server.close(() => {
      process.exit(0);
    });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

server.listen(PORT, () => {
  console.log(`HUNT server listening on http://localhost:${PORT}`);
});

export default app;
