import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GameEndSummary,
  HostSettings,
  LocationUpdate,
  PingResult,
  PublicRoomState,
  Role,
} from '@hunt/shared';
import {
  getSocket,
  getStoredPlayerId,
  getStoredPlayerName,
  getStoredReconnectToken,
  getStoredRoomCode,
  setStoredPlayerName,
  setStoredReconnectToken,
  setStoredRoomCode,
} from './lib/socket';
import {
  triggerCaughtFeedback,
  triggerPingFeedback,
  triggerRevealedFeedback,
  triggerTagFeedback,
} from './lib/feedback';
import { useGeolocation } from './lib/useGeolocation';
import { LandingScreen } from './components/LandingScreen';
import { PrivacyModal } from './components/PrivacyModal';
import { PermissionsScreen } from './components/PermissionsScreen';
import { CreateGameScreen } from './components/CreateGameScreen';
import { JoinGameScreen } from './components/JoinGameScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { CountdownScreen } from './components/CountdownScreen';
import { RunnerScreen } from './components/RunnerScreen';
import { HunterScreen } from './components/HunterScreen';
import { EndScreen } from './components/EndScreen';

type PreGameView = 'landing' | 'permissions' | 'create' | 'join';

export function App() {
  const socket = useMemo(() => getSocket(), []);
  const playerId = useMemo(() => getStoredPlayerId(), []);

  const urlParams = useMemo(
    () => new URLSearchParams(window.location.search),
    []
  );
  const initialRoomParam = urlParams.get('room')?.toUpperCase() || '';

  const [view, setView] = useState<PreGameView>('landing');
  const [intendedAction, setIntendedAction] = useState<'create' | 'join'>(() =>
    initialRoomParam ? 'join' : 'create'
  );
  const autoPromptedRef = useRef(false);

  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [endSummary, setEndSummary] = useState<GameEndSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [muted, setMuted] = useState(false);

  // Live game states
  const [tagAvailable, setTagAvailable] = useState(false);
  const [pingAlertAt, setPingAlertAt] = useState<number | null>(null);
  const [outOfBounds, setOutOfBounds] = useState<{
    outside: boolean;
    secondsRemaining: number | null;
  }>({ outside: false, secondsRemaining: null });

  // Dev Mock GPS state
  const [mockMode, setMockMode] = useState(() => urlParams.get('mock') === '1');
  const [mockLocation, setMockLocation] = useState<LocationUpdate>({
    lat: 37.7749,
    lng: -122.4194,
    accuracy: 5,
    timestamp: Date.now(),
  });

  const trackingActive =
    room !== null && (room.phase === 'COUNTDOWN' || room.phase === 'PLAYING');

  const handleLocationEmit = useCallback(
    (loc: LocationUpdate) => {
      socket.emit('location_update', loc);
    },
    [socket]
  );

  const {
    permissionState,
    location: myLocation,
    weakGps,
    error: gpsError,
    requestPermission,
  } = useGeolocation({
    tracking: trackingActive,
    mockMode,
    mockLocation,
    onLocationEmit: handleLocationEmit,
  });

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Only auto-open Join flow if the user explicitly opened an invite link (?room=CODE)
  useEffect(() => {
    if (room || view !== 'landing' || autoPromptedRef.current) return;
    if (!initialRoomParam) return;

    const timer = setTimeout(() => {
      if (autoPromptedRef.current) return;
      autoPromptedRef.current = true;
      setIntendedAction('join');
      if (permissionState === 'granted' || mockMode) {
        setView('join');
      } else {
        setView('permissions');
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [room, view, initialRoomParam, permissionState, mockMode]);

  // Socket listeners
  useEffect(() => {
    const onRoomState = (nextRoom: PublicRoomState) => {
      setRoom(nextRoom);
      if (nextRoom.phase === 'LOBBY') {
        setEndSummary(null);
        setTagAvailable(false);
        setOutOfBounds({ outside: false, secondsRemaining: null });
      }
    };

    const onPingAlert = (payload: { revealedAt: number }) => {
      setPingAlertAt(payload.revealedAt);
      triggerRevealedFeedback(muted);
    };

    const onTagAvailable = (payload: { available: boolean }) => {
      setTagAvailable(payload.available);
    };

    const onOutOfBounds = (payload: {
      outside: boolean;
      secondsRemaining: number | null;
    }) => {
      setOutOfBounds(payload);
    };

    const onPlayerCaught = (payload: { playerId: string }) => {
      if (payload.playerId === playerId) {
        triggerCaughtFeedback(muted);
      } else {
        triggerTagFeedback(muted);
      }
    };

    const onGameEnded = (summary: GameEndSummary) => {
      setEndSummary(summary);
      setTagAvailable(false);
      setOutOfBounds({ outside: false, secondsRemaining: null });
    };

    socket.on('room_state', onRoomState);
    socket.on('ping_alert', onPingAlert);
    socket.on('tag_available', onTagAvailable);
    socket.on('out_of_bounds_warning', onOutOfBounds);
    socket.on('player_caught', onPlayerCaught);
    socket.on('game_ended', onGameEnded);

    return () => {
      socket.off('room_state', onRoomState);
      socket.off('ping_alert', onPingAlert);
      socket.off('tag_available', onTagAvailable);
      socket.off('out_of_bounds_warning', onOutOfBounds);
      socket.off('player_caught', onPlayerCaught);
      socket.off('game_ended', onGameEnded);
    };
  }, [socket, playerId, muted]);

  // Reconnect to previous room on reload if stored
  useEffect(() => {
    const lastRoom = getStoredRoomCode();
    const savedName = getStoredPlayerName();
    const reconnectToken = getStoredReconnectToken();
    if (!lastRoom || !reconnectToken || initialRoomParam) return;

    const tryReconnect = () => {
      socket.emit(
        'join_room',
        {
          roomCode: lastRoom,
          playerName: savedName || 'Player',
          playerId,
          reconnectToken,
        },
        (res) => {
          if (res.ok && res.data) {
            setRoom(res.data.room);
          } else {
            setStoredRoomCode(null);
            setStoredReconnectToken(null);
          }
        }
      );
    };

    if (socket.connected) {
      tryReconnect();
    } else {
      socket.once('connect', tryReconnect);
    }
  }, [socket, playerId, initialRoomParam]);

  const startAction = (action: 'create' | 'join') => {
    setError(null);
    setIntendedAction(action);
    if (permissionState === 'granted' || mockMode) {
      setView(action);
    } else {
      setView('permissions');
    }
  };

  const handleRequestPermission = async () => {
    setLoading(true);
    const res = await requestPermission();
    setLoading(false);
    if (res.granted) {
      setView(intendedAction);
    }
  };

  const handleCreateRoom = (playerName: string, settings: HostSettings) => {
    if (!socket.connected) {
      setError('Not connected to server. Make sure the backend server is running.');
      return;
    }
    setLoading(true);
    setError(null);
    setStoredPlayerName(playerName);
    socket.emit('create_room', { playerName, playerId, settings }, (res) => {
      setLoading(false);
      if (res.ok && res.data) {
        setRoom(res.data.room);
        setStoredRoomCode(res.data.room.code);
        setStoredReconnectToken(res.data.reconnectToken);
      } else {
        setError(res.error || 'Failed to create room.');
      }
    });
  };

  const handleJoinRoom = (playerName: string, roomCode: string) => {
    if (!socket.connected) {
      setError('Not connected to server. Make sure the backend server is running.');
      return;
    }
    setLoading(true);
    setError(null);
    setStoredPlayerName(playerName);
    socket.emit('join_room', { playerName, roomCode, playerId }, (res) => {
      setLoading(false);
      if (res.ok && res.data) {
        setRoom(res.data.room);
        setStoredRoomCode(res.data.room.code);
        setStoredReconnectToken(res.data.reconnectToken);
      } else {
        setError(res.error || 'Failed to join room.');
      }
    });
  };

  const handleLeaveGame = () => {
    socket.emit('leave_game', () => {
      setRoom(null);
      setEndSummary(null);
      setTagAvailable(false);
      setOutOfBounds({ outside: false, secondsRemaining: null });
      setStoredRoomCode(null);
      setStoredReconnectToken(null);
      setView('landing');
    });
  };

  const handlePing = (): Promise<PingResult | null> => {
    return new Promise((resolve) => {
      socket.emit('ping', (res) => {
        if (res.ok && res.data) {
          triggerPingFeedback(muted);
          resolve(res.data);
        } else {
          setError(res.error || 'Ping failed');
          resolve(null);
        }
      });
    });
  };

  const handleTag = (): Promise<void> => {
    return new Promise((resolve) => {
      socket.emit('tag', (res) => {
        if (res.ok) {
          triggerTagFeedback(muted);
        } else {
          setError(res.error || 'Tag failed');
        }
        resolve();
      });
    });
  };

  // Render active room phases
  if (room) {
    const me = room.players.find((p) => p.id === playerId);

    if (room.phase === 'ENDED' && endSummary) {
      return (
        <EndScreen
          summary={endSummary}
          isHost={room.hostId === playerId}
          onPlayAgain={() => socket.emit('play_again')}
          onLeave={handleLeaveGame}
        />
      );
    }

    if (room.phase === 'LOBBY') {
      return (
        <LobbyScreen
          room={room}
          myPlayerId={playerId}
          error={error}
          onAssignRole={(targetPlayerId: string, role: Role) =>
            socket.emit('assign_role', { targetPlayerId, role })
          }
          onRandomizeRoles={() => socket.emit('randomize_roles')}
          onStartGame={() =>
            socket.emit('start_game', (res) => {
              if (!res.ok) setError(res.error || 'Cannot start game');
            })
          }
          onLeaveGame={handleLeaveGame}
        />
      );
    }

    if (room.phase === 'COUNTDOWN' && me) {
      return (
        <CountdownScreen
          room={room}
          myRole={me.role}
          myLocation={myLocation}
          mockMode={mockMode}
          onMockLocationChange={setMockLocation}
          onLeaveGame={handleLeaveGame}
        />
      );
    }

    if (room.phase === 'PLAYING' && me) {
      if (me.role === 'HUNTER') {
        return (
          <HunterScreen
            room={room}
            me={me}
            myLocation={myLocation}
            weakGps={weakGps}
            tagAvailable={tagAvailable}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onPing={handlePing}
            onTag={handleTag}
            mockMode={mockMode}
            onMockLocationChange={setMockLocation}
            onLeaveGame={handleLeaveGame}
          />
        );
      }

      return (
        <RunnerScreen
          room={room}
          me={me}
          myLocation={myLocation}
          weakGps={weakGps}
          pingAlertAt={pingAlertAt}
          outOfBounds={outOfBounds}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          mockMode={mockMode}
          onMockLocationChange={setMockLocation}
          onLeaveGame={handleLeaveGame}
        />
      );
    }
  }

  return (
    <>
      {view === 'landing' && (
        <LandingScreen
          onCreateClick={() => startAction('create')}
          onJoinClick={() => startAction('join')}
          onOpenPrivacy={() => setShowPrivacy(true)}
          mockMode={mockMode}
          onToggleMockMode={() => setMockMode((m) => !m)}
          offline={offline}
        />
      )}

      {view === 'permissions' && (
        <PermissionsScreen
          permissionState={permissionState}
          error={gpsError}
          loading={loading}
          onRequest={handleRequestPermission}
          onBack={() => {
            autoPromptedRef.current = true;
            if (window.location.search.includes('room=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            setView('landing');
          }}
        />
      )}

      {view === 'create' && (
        <CreateGameScreen
          initialName={getStoredPlayerName()}
          myLocation={myLocation}
          loading={loading}
          error={error}
          onSubmit={handleCreateRoom}
          onBack={() => setView('landing')}
        />
      )}

      {view === 'join' && (
        <JoinGameScreen
          initialName={getStoredPlayerName()}
          initialCode={initialRoomParam}
          loading={loading}
          error={error}
          onSubmit={handleJoinRoom}
          onBack={() => setView('landing')}
        />
      )}

      {showPrivacy && <PrivacyModal onClose={() => setShowPrivacy(false)} />}
    </>
  );
}
