import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, LocateFixed } from 'lucide-react';
import type { LatLng, LocationUpdate, PingRunnerSnapshot, Role } from '@hunt/shared';

interface GameMapProps {
  center: LatLng;
  radiusMeters: number;
  initialRadiusMeters?: number;
  myLocation: LocationUpdate | null;
  myRole?: Role;
  pingRunners?: PingRunnerSnapshot[] | null;
  interactiveCenter?: boolean;
  onCenterChange?: (center: LatLng) => void;
  mockMode?: boolean;
  onMockTeleport?: (loc: LatLng) => void;
  className?: string;
}

export function GameMap({
  center,
  radiusMeters,
  initialRadiusMeters,
  myLocation,
  myRole = 'RUNNER',
  pingRunners = null,
  interactiveCenter = false,
  onCenterChange,
  mockMode = false,
  onMockTeleport,
  className = 'h-full w-full',
}: GameMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const outerCircleRef = useRef<L.Circle | null>(null);
  const centerMarkerRef = useRef<L.Marker | null>(null);
  const myMarkerRef = useRef<L.Marker | null>(null);
  const myAccuracyRef = useRef<L.Circle | null>(null);
  const pingLayerRef = useRef<L.LayerGroup | null>(null);
  const [autoFollow, setAutoFollow] = useState(true);

  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;
  const onMockTeleportRef = useRef(onMockTeleport);
  onMockTeleportRef.current = onMockTeleport;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 16,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
      detectRetina: true,
    }).addTo(map);

    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    const outerCircle = L.circle([center.lat, center.lng], {
      radius: initialRadiusMeters ?? radiusMeters,
      color: '#71717a',
      fill: false,
      weight: 1.5,
      dashArray: '6 6',
      opacity: 0.65,
    }).addTo(map);

    const circle = L.circle([center.lat, center.lng], {
      radius: radiusMeters,
      color: myRole === 'HUNTER' ? '#ef4444' : '#10b981',
      fillColor: myRole === 'HUNTER' ? '#ef4444' : '#10b981',
      fillOpacity: 0.08,
      weight: 2.5,
    }).addTo(map);

    if (interactiveCenter) {
      map.fitBounds(circle.getBounds(), { padding: [24, 24] });
    }

    const pingLayer = L.layerGroup().addTo(map);

    map.on('dragstart', () => {
      setAutoFollow(false);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (interactiveCenter && onCenterChangeRef.current) {
        onCenterChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      } else if (mockMode && onMockTeleportRef.current) {
        onMockTeleportRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    mapRef.current = map;
    circleRef.current = circle;
    outerCircleRef.current = outerCircle;
    pingLayerRef.current = pingLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      circleRef.current = null;
      outerCircleRef.current = null;
      centerMarkerRef.current = null;
      myMarkerRef.current = null;
      myAccuracyRef.current = null;
      pingLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update play area circle (and dashed original boundary when shrinking)
  useEffect(() => {
    if (!circleRef.current || !outerCircleRef.current) return;
    circleRef.current.setLatLng([center.lat, center.lng]);
    circleRef.current.setRadius(radiusMeters);
    circleRef.current.setStyle({
      color: myRole === 'HUNTER' ? '#ef4444' : '#10b981',
      fillColor: myRole === 'HUNTER' ? '#ef4444' : '#10b981',
    });

    const showOuter =
      initialRadiusMeters !== undefined && initialRadiusMeters > radiusMeters;
    outerCircleRef.current.setLatLng([center.lat, center.lng]);
    outerCircleRef.current.setRadius(initialRadiusMeters ?? radiusMeters);
    outerCircleRef.current.setStyle({ opacity: showOuter ? 0.6 : 0 });
  }, [center.lat, center.lng, radiusMeters, initialRadiusMeters, myRole]);

  // Interactive center pin for Create Game
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (interactiveCenter) {
      if (!centerMarkerRef.current) {
        const icon = L.divIcon({
          className: '',
          html: '<div style="width:20px;height:20px;border-radius:9999px;background:#ffffff;border:3px solid #09090b;box-shadow:0 0 10px rgba(0,0,0,0.7);"></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        const marker = L.marker([center.lat, center.lng], {
          icon,
          draggable: true,
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onCenterChangeRef.current?.({ lat: pos.lat, lng: pos.lng });
        });
        centerMarkerRef.current = marker;
      } else {
        centerMarkerRef.current.setLatLng([center.lat, center.lng]);
      }
    } else if (centerMarkerRef.current) {
      centerMarkerRef.current.remove();
      centerMarkerRef.current = null;
    }
  }, [interactiveCenter, center.lat, center.lng]);

  // Update own position marker + GPS accuracy ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !myLocation) return;

    const dotClass = myRole === 'HUNTER' ? 'player-red-dot' : 'player-blue-dot';
    const icon = L.divIcon({
      className: '',
      html: `<div class="${dotClass}"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    if (!myMarkerRef.current) {
      myMarkerRef.current = L.marker([myLocation.lat, myLocation.lng], {
        icon,
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      myMarkerRef.current.setLatLng([myLocation.lat, myLocation.lng]);
      myMarkerRef.current.setIcon(icon);
    }

    if (!myAccuracyRef.current) {
      myAccuracyRef.current = L.circle([myLocation.lat, myLocation.lng], {
        radius: Math.max(3, myLocation.accuracy),
        color: '#60a5fa',
        fillColor: '#60a5fa',
        fillOpacity: 0.12,
        weight: 1,
      }).addTo(map);
    } else {
      myAccuracyRef.current.setLatLng([myLocation.lat, myLocation.lng]);
      myAccuracyRef.current.setRadius(Math.max(3, myLocation.accuracy));
    }

    if (autoFollow && !interactiveCenter) {
      map.panTo([myLocation.lat, myLocation.lng], { animate: true });
    }
  }, [myLocation, myRole, autoFollow, interactiveCenter]);

  // Update pinged runner snapshot markers (4-second window)
  useEffect(() => {
    const layer = pingLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!pingRunners || pingRunners.length === 0) return;

    for (const r of pingRunners) {
      const icon = L.divIcon({
        className: '',
        html: '<div class="hunter-ping-pulse"></div>',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      const marker = L.marker([r.lat, r.lng], { icon, zIndexOffset: 900 });
      marker.bindTooltip(r.name, {
        permanent: true,
        direction: 'top',
        offset: [0, -14],
        className:
          'bg-zinc-950 text-white border border-red-500 text-xs font-bold px-2 py-0.5 rounded',
      });
      marker.addTo(layer);
    }
  }, [pingRunners]);

  const handleRecentre = () => {
    const map = mapRef.current;
    if (!map) return;
    setAutoFollow(true);
    if (myLocation) {
      map.setView([myLocation.lat, myLocation.lng], Math.max(map.getZoom(), 17), {
        animate: true,
      });
    } else if (circleRef.current) {
      map.fitBounds(circleRef.current.getBounds(), { padding: [24, 24] });
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div ref={containerRef} className="h-full w-full z-0" />
      <div className="absolute right-3 bottom-24 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={handleRecentre}
          title="Recentre map"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-950/90 text-white border border-zinc-700 shadow-lg active:scale-95"
        >
          <Crosshair className="h-5 w-5" />
        </button>
        {!interactiveCenter && (
          <button
            type="button"
            onClick={() => setAutoFollow((v) => !v)}
            title={autoFollow ? 'Auto-follow ON' : 'Auto-follow OFF'}
            className={`flex h-12 w-12 items-center justify-center rounded-full border shadow-lg active:scale-95 ${
              autoFollow
                ? 'bg-white border-white text-zinc-950'
                : 'bg-zinc-950/90 border-zinc-700 text-zinc-400'
            }`}
          >
            <LocateFixed className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
