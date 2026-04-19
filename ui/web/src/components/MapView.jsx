import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet default marker icon issue with Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Create custom bus icon
const busIcon = L.icon({
  iconUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="20" width="80" height="60" fill="%234CAF50" stroke="%23333" stroke-width="2" rx="10"/><circle cx="30" cy="75" r="8" fill="%23333"/><circle cx="70" cy="75" r="8" fill="%23333"/><rect x="15" y="25" width="70" height="20" fill="%238BC34A"/></svg>',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
});

const fadedBusIcon = L.icon({
  iconUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="20" width="80" height="60" fill="%2394A3B8" stroke="%23333" stroke-width="2" rx="10"/><circle cx="30" cy="75" r="8" fill="%23333"/><circle cx="70" cy="75" r="8" fill="%23333"/><rect x="15" y="25" width="70" height="20" fill="%23CBD5E1"/></svg>',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
});

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function haversineMeters(a, b) {
  const R = 6371000;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function SmoothMarker({ position, icon, label }) {
  const [animated, setAnimated] = useState(position);
  const animatedRef = useRef(position);

  useEffect(() => {
    animatedRef.current = animated;
  }, [animated]);

  useEffect(() => {
    let frame;
    const start = performance.now();
    const from = animatedRef.current;
    const to = position;
    const jumpMeters = haversineMeters(from, to);
    const durationMs = Math.min(2400, Math.max(650, 650 + jumpMeters * 6));

    const animate = (now) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - progress) * (1 - progress);
      setAnimated({
        lat: from.lat + (to.lat - from.lat) * eased,
        lng: from.lng + (to.lng - from.lng) * eased,
      });
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      }
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [position.lat, position.lng]);

  return (
    <Marker position={[animated.lat, animated.lng]} icon={icon}>
      <Popup>
        <div>
          <p><strong>{label}</strong></p>
          <p>Lat: {animated.lat.toFixed(6)}</p>
          <p>Lng: {animated.lng.toFixed(6)}</p>
        </div>
      </Popup>
    </Marker>
  );
}

function stopColor(status) {
  if (status === 'passed') return '#94a3b8';
  if (status === 'next') return '#facc15';
  return '#22d3ee';
}

function MapPane({ center, position, label, icon, disconnected = false, routePoints = [], stopEtas = [] }) {
  const mapCenter = useMemo(() => [center.lat, center.lng], [center.lat, center.lng]);
  const polyline = routePoints
    .filter((point) => Number.isFinite(point?.lat) && Number.isFinite(point?.lng))
    .map((point) => [point.lat, point.lng]);
  return (
    <div className={`map-pane ${disconnected ? 'map-pane-disconnected' : ''}`}>
      <div className="map-pane-title">{label}</div>
      {disconnected ? <div className="pane-disconnect-banner">❌ Connection Lost</div> : null}
      <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        {polyline.length > 1 ? (
          <Polyline positions={polyline} pathOptions={{ color: '#38bdf8', weight: 5, opacity: 0.65 }} />
        ) : null}
        {stopEtas.map((stop) => (
          <CircleMarker
            key={stop.name}
            center={[stop.lat, stop.lng]}
            radius={7}
            pathOptions={{ color: stopColor(stop.status), fillColor: stopColor(stop.status), fillOpacity: 0.9 }}
          >
            <Popup>
              <strong>{stop.name}</strong>
              <br />
              ETA: {stop.etaMinutes} min
            </Popup>
          </CircleMarker>
        ))}
        <SmoothMarker position={position} icon={icon} label={label} />
      </MapContainer>
    </div>
  );
}

const MapView = ({
  center,
  resilientPosition,
  normalPosition,
  trustStatus,
  predictionModeActive,
  comparisonMode,
  normalSystemOffline,
  routePoints,
  stopEtas,
}) => {
  const trustLabel =
    trustStatus === 'live'
      ? '🟢 Live'
      : trustStatus === 'estimated'
        ? '🟡 Estimated'
        : '🔴 Stale';

  return (
    <div className="map-container">
      <div className="map-overlays">
        <div className={`trust-indicator trust-${trustStatus}`}>Trust: {trustLabel}</div>
        {predictionModeActive ? (
          <div className="predictive-banner">⚠ Prediction Mode Active</div>
        ) : null}
      </div>
      {comparisonMode ? (
        <div className="comparison-layout">
          <MapPane
            center={center}
            position={normalPosition}
            label="Normal System"
            icon={fadedBusIcon}
            disconnected={normalSystemOffline}
            routePoints={routePoints}
            stopEtas={stopEtas}
          />
          <MapPane
            center={center}
            position={resilientPosition}
            label="Resilient System"
            icon={busIcon}
            routePoints={routePoints}
            stopEtas={stopEtas}
          />
        </div>
      ) : (
        <MapPane
          center={center}
          position={resilientPosition}
          label="Resilient Tracking"
          icon={busIcon}
          routePoints={routePoints}
          stopEtas={stopEtas}
        />
      )}
    </div>
  );
};

export default MapView;
