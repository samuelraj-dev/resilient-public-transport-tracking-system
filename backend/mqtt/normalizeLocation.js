function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeLocation(payload = {}) {
  return {
    bus_id: payload.bus_id || 'UNKNOWN_BUS',
    lat: toNumber(payload.lat, 0),
    lng: toNumber(payload.lng, 0),
    timestamp: payload.timestamp || Date.now(),
    speed: toNumber(payload.speed, 0),
    heading: toNumber(payload.heading, 0),
    network_mode: payload.network_mode || 'unknown',
    sequence_id: toNumber(payload.sequence_id, 0),
    buffered: Boolean(payload.buffered),
  };
}

module.exports = normalizeLocation;
