import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocationUpdate } from '@hunt/shared';

export type GpsPermissionState = 'prompt' | 'granted' | 'denied' | 'unavailable';

interface UseGeolocationOptions {
  tracking: boolean;
  mockMode: boolean;
  mockLocation: LocationUpdate | null;
  onLocationEmit?: (loc: LocationUpdate) => void;
}

export function useGeolocation({
  tracking,
  mockMode,
  mockLocation,
  onLocationEmit,
}: UseGeolocationOptions) {
  const [permissionState, setPermissionState] = useState<GpsPermissionState>(
    typeof navigator !== 'undefined' && 'geolocation' in navigator
      ? 'prompt'
      : 'unavailable'
  );
  const [location, setLocation] = useState<LocationUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastEmitRef = useRef<number>(0);
  const emitCbRef = useRef(onLocationEmit);
  emitCbRef.current = onLocationEmit;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermissionState('unavailable');
      return;
    }
    if ('permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          setPermissionState(status.state as GpsPermissionState);
          status.onchange = () => {
            setPermissionState(status.state as GpsPermissionState);
          };
        })
        .catch(() => {});
    }
  }, []);

  const requestPermission = useCallback((): Promise<{
    granted: boolean;
    location: LocationUpdate | null;
  }> => {
    if (mockMode) {
      setPermissionState('granted');
      setError(null);
      const loc = mockLocation ?? {
        lat: 37.7749,
        lng: -122.4194,
        accuracy: 5,
        timestamp: Date.now(),
      };
      setLocation(loc);
      return Promise.resolve({ granted: true, location: loc });
    }

    if (!('geolocation' in navigator)) {
      setPermissionState('unavailable');
      setError('Geolocation is not supported on this device/browser.');
      return Promise.resolve({ granted: false, location: null });
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPermissionState('granted');
          setError(null);
          const loc: LocationUpdate = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp,
          };
          setLocation(loc);
          resolve({ granted: true, location: loc });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setPermissionState('denied');
            setError(
              'Location permission denied. Enable location access in your browser settings.'
            );
            resolve({ granted: false, location: null });
            return;
          }
          // Desktop/indoor fallback: try coarse fix briefly, then allow proceeding
          navigator.geolocation.getCurrentPosition(
            (pos2) => {
              setPermissionState('granted');
              setError(null);
              const loc2: LocationUpdate = {
                lat: pos2.coords.latitude,
                lng: pos2.coords.longitude,
                accuracy: pos2.coords.accuracy,
                timestamp: pos2.timestamp,
              };
              setLocation(loc2);
              resolve({ granted: true, location: loc2 });
            },
            () => {
              setPermissionState('granted');
              setError(null);
              resolve({ granted: true, location: null });
            },
            { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
          );
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    });
  }, [mockMode, mockLocation]);

  // Throttled emit helper (every 2 seconds)
  const maybeEmit = useCallback((loc: LocationUpdate) => {
    const now = Date.now();
    if (now - lastEmitRef.current >= 2000) {
      lastEmitRef.current = now;
      emitCbRef.current?.(loc);
    }
  }, []);

  // Mock location effect
  useEffect(() => {
    if (!tracking || !mockMode || !mockLocation) return;
    setLocation(mockLocation);
    setPermissionState('granted');
    setError(null);
    maybeEmit(mockLocation);

    const interval = setInterval(() => {
      const fresh: LocationUpdate = {
        ...mockLocation,
        timestamp: Date.now(),
      };
      emitCbRef.current?.(fresh);
      lastEmitRef.current = Date.now();
    }, 2000);

    return () => clearInterval(interval);
  }, [tracking, mockMode, mockLocation, maybeEmit]);

  // Real GPS watchPosition effect
  useEffect(() => {
    if (!tracking || mockMode) return;
    if (!('geolocation' in navigator)) {
      setPermissionState('unavailable');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionState('granted');
        setError(null);
        const loc: LocationUpdate = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        };
        setLocation(loc);
        maybeEmit(loc);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionState('denied');
          setError('Location permission denied.');
        } else {
          setError(err.message || 'Searching for GPS signal...');
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [tracking, mockMode, maybeEmit]);

  const effectiveLocation = mockMode ? mockLocation ?? location : location;
  const weakGps = effectiveLocation ? effectiveLocation.accuracy > 50 : false;

  return {
    permissionState,
    location: effectiveLocation,
    weakGps,
    error,
    requestPermission,
  };
}
