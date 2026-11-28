import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@hunt/shared';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

export type HuntSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: HuntSocket | null = null;

export function getSocket(): HuntSocket {
  if (!socketInstance) {
    socketInstance = io(SERVER_URL || undefined, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

const PLAYER_ID_KEY = 'hunt_player_id';
const PLAYER_NAME_KEY = 'hunt_player_name';
const LAST_ROOM_KEY = 'hunt_last_room';
const RECONNECT_TOKEN_KEY = 'hunt_reconnect_token';

export function getStoredPlayerId(): string {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function getStoredPlayerName(): string {
  return localStorage.getItem(PLAYER_NAME_KEY) || '';
}

export function setStoredPlayerName(name: string): void {
  localStorage.setItem(PLAYER_NAME_KEY, name);
}

export function getStoredRoomCode(): string {
  return localStorage.getItem(LAST_ROOM_KEY) || '';
}

export function setStoredRoomCode(code: string | null): void {
  if (code) {
    localStorage.setItem(LAST_ROOM_KEY, code);
  } else {
    localStorage.removeItem(LAST_ROOM_KEY);
  }
}

export function getStoredReconnectToken(): string {
  return localStorage.getItem(RECONNECT_TOKEN_KEY) || '';
}

export function setStoredReconnectToken(token: string | null): void {
  if (token) {
    localStorage.setItem(RECONNECT_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(RECONNECT_TOKEN_KEY);
  }
}
