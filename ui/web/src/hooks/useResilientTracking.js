import { useEffect, useMemo, useRef, useState } from 'react';
import { BUS_STOPS, ROUTE_POINTS } from '../data/routeData';

const LOCATION_API_URL = 'http://localhost:3000/location';
const PREDICTIVE_AFTER_MS = 5000;
const STALE_AFTER_MS = 15000;
const MIN_MOVING_SPEED_MPS = 4.5;
const MAX_MOVING_SPEED_MPS = 16;
const ETA_BLEND_LIVE_WEIGHT = 0.4;
const ETA_BLEND_SEGMENT_WEIGHT = 0.6;
const ETA_SMOOTHING_ALPHA = 0.24;
const ETA_MAX_DROP_MINUTES = 2;
const ETA_MAX_RISE_MINUTES = 3;
const SEGMENT_LOOKAHEAD_COUNT = 4;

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

function normalizePoint(point) {
  if (Array.isArray(point) && point.length >= 2) {
    const lat = Number(point[0]);
    const lng = Number(point[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  if (point && typeof point === 'object') {
    const lat = Number(point.lat);
    const lng = Number(point.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }
  return null;
}

const ROUTE_POINTS_NORMALIZED = ROUTE_POINTS.map(normalizePoint).filter(Boolean);
const DEFAULT_SPEED_MPS = 7.5;
const SEGMENT_HISTORY_LIMIT = 30;

function segmentKey(index) {
  return `${index}-${index + 1}`;
}

function normalizeSpeedMps(speed) {
  if (!Number.isFinite(speed) || speed <= 0) {
    return DEFAULT_SPEED_MPS;
  }
  // If value is likely km/h, convert to m/s.
  if (speed > 40) {
    return speed / 3.6;
  }
  return speed;
}

function smoothSpeedMps(previousMps, nextMps) {
  const prev = Number.isFinite(previousMps) ? previousMps : nextMps;
  return prev * 0.75 + nextMps * 0.25;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function snapPointToRoute(point) {
  if (ROUTE_POINTS_NORMALIZED.length < 2) {
    return { index: 0, progress: 0, point: ROUTE_POINTS_NORMALIZED[0] || point };
  }

  let best = {
    index: 0,
    progress: 0,
    point: ROUTE_POINTS_NORMALIZED[0],
    distance: Number.MAX_SAFE_INTEGER,
  };

  for (let i = 0; i < ROUTE_POINTS_NORMALIZED.length - 1; i += 1) {
    const a = ROUTE_POINTS_NORMALIZED[i];
    const b = ROUTE_POINTS_NORMALIZED[i + 1];
    const segmentMeters = Math.max(1e-6, haversineMeters(a, b));

    let bestT = 0;
    let bestD = Number.MAX_SAFE_INTEGER;
    const steps = 21;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const projected = {
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
      };
      const d = haversineMeters(point, projected);
      if (d < bestD) {
        bestD = d;
        bestT = t;
      }
    }

    const t = bestT;
    const projected = {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    };
    const d = haversineMeters(point, projected);
    if (d < best.distance) {
      best = { index: i, progress: t, point: projected, distance: d };
    }
  }

  return { index: best.index, progress: best.progress, point: best.point };
}

function routeDistanceMeters(startIndex, startProgress, endIndex, endProgress) {
  if (ROUTE_POINTS_NORMALIZED.length < 2) {
    return 0;
  }

  if (endIndex < startIndex) {
    return 0;
  }

  let distance = 0;

  if (startIndex === endIndex) {
    const start = ROUTE_POINTS_NORMALIZED[startIndex];
    const end = ROUTE_POINTS_NORMALIZED[startIndex + 1];
    const segmentMeters = Math.max(1, haversineMeters(start, end));
    return Math.max(0, (endProgress - startProgress) * segmentMeters);
  }

  const firstStart = ROUTE_POINTS_NORMALIZED[startIndex];
  const firstEnd = ROUTE_POINTS_NORMALIZED[startIndex + 1];
  const firstSegment = Math.max(1, haversineMeters(firstStart, firstEnd));
  distance += (1 - startProgress) * firstSegment;

  for (let i = startIndex + 1; i < endIndex; i += 1) {
    const a = ROUTE_POINTS_NORMALIZED[i];
    const b = ROUTE_POINTS_NORMALIZED[i + 1];
    distance += Math.max(1, haversineMeters(a, b));
  }

  const lastStart = ROUTE_POINTS_NORMALIZED[endIndex];
  const lastEnd = ROUTE_POINTS_NORMALIZED[endIndex + 1];
  const lastSegment = Math.max(1, haversineMeters(lastStart, lastEnd));
  distance += endProgress * lastSegment;

  return Math.max(0, distance);
}

function advanceAlongRoute(routeIndex, segmentProgress, distanceMeters) {
  if (ROUTE_POINTS_NORMALIZED.length < 2) {
    return {
      index: 0,
      progress: 0,
      point: ROUTE_POINTS_NORMALIZED[0] || { lat: 13.0827, lng: 80.2707 },
    };
  }

  let index = routeIndex;
  let progress = segmentProgress;
  let remaining = distanceMeters;

  while (remaining > 0 && index < ROUTE_POINTS_NORMALIZED.length - 1) {
    const start = ROUTE_POINTS_NORMALIZED[index];
    const end = ROUTE_POINTS_NORMALIZED[index + 1];
    const segmentLength = Math.max(1, haversineMeters(start, end));
    const segmentRemaining = segmentLength * (1 - progress);

    if (remaining < segmentRemaining) {
      progress += remaining / segmentLength;
      remaining = 0;
    } else {
      remaining -= segmentRemaining;
      index += 1;
      progress = 0;
    }
  }

  const start = ROUTE_POINTS_NORMALIZED[Math.min(index, ROUTE_POINTS_NORMALIZED.length - 2)];
  const end = ROUTE_POINTS_NORMALIZED[Math.min(index + 1, ROUTE_POINTS_NORMALIZED.length - 1)];
  const lat = start.lat + (end.lat - start.lat) * progress;
  const lng = start.lng + (end.lng - start.lng) * progress;
  return { index, progress, point: { lat, lng } };
}

export default function useResilientTracking(defaultPosition) {
  const [networkMode, setNetworkMode] = useState('strong');
  const [latencySeconds, setLatencySeconds] = useState(2);
  const [comparisonMode, setComparisonMode] = useState(false);
  const [realPoint, setRealPoint] = useState(defaultPosition);
  const [normalPoint, setNormalPoint] = useState(defaultPosition);
  const [displayPoint, setDisplayPoint] = useState(defaultPosition);
  const [lastMeta, setLastMeta] = useState({
    speed: 0,
    heading: 0,
    timestamp: Date.now(),
    network_mode: 'strong',
    sequence_id: 0,
    buffered: false,
  });
  const [lastRealUpdateMs, setLastRealUpdateMs] = useState(() => Date.now());
  const [predictiveActive, setPredictiveActive] = useState(false);
  const [trustStatus, setTrustStatus] = useState('live');
  const [bufferCount, setBufferCount] = useState(0);
  const [syncStatus, setSyncStatus] = useState('synced');
  const [batchSync, setBatchSync] = useState({ original: 0, compressed: 0 });
  const [packetsReceived, setPacketsReceived] = useState(0);
  const [modeTicks, setModeTicks] = useState({ strong: 1, weak: 0, offline: 0 });
  const [dataSavedPercent, setDataSavedPercent] = useState(0);
  const [routeState, setRouteState] = useState({ index: 0, progress: 0 });
  const [displaySpeedKmh, setDisplaySpeedKmh] = useState(0);

  const recentMetaRef = useRef([]);
  const failureTimerRef = useRef(null);
  const bufferCountRef = useRef(0);
  const lastSequenceRef = useRef(null);
  const lastRouteIndexRef = useRef(0);
  const lastRouteProgressRef = useRef(0);
  const lastSnappedPointRef = useRef(null);
  const lastSampleTimeRef = useRef(Date.now());
  const segmentSpeedHistoryRef = useRef(new Map());
  const segmentDistanceCacheRef = useRef([]);
  const etaSmoothingRef = useRef(new Map());

  const stopRouteIndexes = useMemo(
    () =>
      BUS_STOPS.map((stop) => {
        const point = normalizePoint(stop) || defaultPosition;
        const snapped = snapPointToRoute(point);
        return { ...stop, lat: point.lat, lng: point.lng, routeIndexResolved: snapped.index };
      }),
    [defaultPosition]
  );

  useEffect(() => {
    if (ROUTE_POINTS_NORMALIZED.length < 2) {
      segmentDistanceCacheRef.current = [];
      return;
    }
    segmentDistanceCacheRef.current = ROUTE_POINTS_NORMALIZED.slice(0, -1).map((point, index) => {
      const nextPoint = ROUTE_POINTS_NORMALIZED[index + 1];
      return Math.max(1, haversineMeters(point, nextPoint));
    });
  }, []);

  function rememberSegmentSample(index, speedMps, timestamp) {
    if (!Number.isFinite(index) || index < 0 || index >= ROUTE_POINTS_NORMALIZED.length - 1) {
      return;
    }
    const normalized = normalizeSpeedMps(speedMps);
    const key = segmentKey(index);
    const existing = segmentSpeedHistoryRef.current.get(key) || [];
    const next = [...existing.slice(-(SEGMENT_HISTORY_LIMIT - 1)), { speedMps: normalized, timestamp }];
    segmentSpeedHistoryRef.current.set(key, next);
    console.log(`Learning segment speed: ${key} -> ${(normalized * 3.6).toFixed(1)} km/h`);
  }

  function getSegmentSpeedMps(startIndex) {
    if (!Number.isFinite(startIndex) || startIndex < 0 || startIndex >= ROUTE_POINTS_NORMALIZED.length - 1) {
      return DEFAULT_SPEED_MPS;
    }
    const key = segmentKey(startIndex);
    const history = segmentSpeedHistoryRef.current.get(key) || [];
    if (!history.length) {
      return DEFAULT_SPEED_MPS;
    }

    const speeds = history
      .map((item) => (typeof item === 'number' ? item : item?.speedMps))
      .filter((n) => Number.isFinite(n) && n > 0);

    if (!speeds.length) {
      return DEFAULT_SPEED_MPS;
    }

    const avg = speeds.reduce((sum, value) => sum + value, 0) / speeds.length;
    return Math.max(1, avg);
  }

  function getLookaheadSpeedMps(startIndex, liveSpeedMps) {
    const segmentSpeeds = [];

    for (let offset = 0; offset < SEGMENT_LOOKAHEAD_COUNT; offset += 1) {
      const index = startIndex + offset;
      if (index >= ROUTE_POINTS_NORMALIZED.length - 1) {
        break;
      }
      segmentSpeeds.push(getSegmentSpeedMps(index));
    }

    const learnedAverageMps = segmentSpeeds.length
      ? segmentSpeeds.reduce((sum, speed) => sum + speed, 0) / segmentSpeeds.length
      : DEFAULT_SPEED_MPS;
    const liveComponentMps = normalizeSpeedMps(liveSpeedMps);
    const blendedMps =
      liveComponentMps * ETA_BLEND_LIVE_WEIGHT + learnedAverageMps * ETA_BLEND_SEGMENT_WEIGHT;

    return clamp(blendedMps, MIN_MOVING_SPEED_MPS, MAX_MOVING_SPEED_MPS);
  }

  function smoothEtaMinutes(key, nextMinutes) {
    const normalizedNext = Math.max(1, nextMinutes);
    const previous = etaSmoothingRef.current.get(key);

    if (!Number.isFinite(previous)) {
      etaSmoothingRef.current.set(key, normalizedNext);
      return Math.round(normalizedNext);
    }

    const bounded = clamp(
      normalizedNext,
      Math.max(1, previous - ETA_MAX_DROP_MINUTES),
      previous + ETA_MAX_RISE_MINUTES
    );
    const smoothed = previous * (1 - ETA_SMOOTHING_ALPHA) + bounded * ETA_SMOOTHING_ALPHA;
    etaSmoothingRef.current.set(key, smoothed);
    return Math.max(1, Math.round(smoothed));
  }

  function estimateEtaMinutes(distanceMeters, startIndex, startProgress, endIndex, endProgress, liveSpeedKmh, usePredictiveModel) {
    const learnedMinutes = calculateEtaMinutesAlongRoute(startIndex, startProgress, endIndex, endProgress);
    const blendedSpeedMps = getLookaheadSpeedMps(startIndex, liveSpeedKmh / 3.6);
    const liveMinutes = distanceMeters / Math.max(blendedSpeedMps, 1) / 60;

    if (usePredictiveModel) {
      return Math.max(1, learnedMinutes);
    }

    return Math.max(1, liveMinutes * 0.55 + learnedMinutes * 0.45);
  }

  function calculateEtaMinutesAlongRoute(startIndex, startProgress, endIndex, endProgress) {
    if (ROUTE_POINTS_NORMALIZED.length < 2) {
      return 0;
    }

    if (endIndex < startIndex) {
      return 0;
    }

    let seconds = 0;

    if (startIndex === endIndex) {
      const start = ROUTE_POINTS_NORMALIZED[startIndex];
      const end = ROUTE_POINTS_NORMALIZED[startIndex + 1];
      const segmentMeters = Math.max(1, haversineMeters(start, end));
      const effectiveMeters = Math.max(0, (endProgress - startProgress) * segmentMeters);
      const speedMps = getSegmentSpeedMps(startIndex);
      seconds += effectiveMeters / Math.max(speedMps, 1);
      return Math.max(0, seconds / 60);
    }

    const firstStart = ROUTE_POINTS_NORMALIZED[startIndex];
    const firstEnd = ROUTE_POINTS_NORMALIZED[startIndex + 1];
    const firstSegment = Math.max(1, haversineMeters(firstStart, firstEnd));
    const firstMeters = (1 - startProgress) * firstSegment;
    seconds += firstMeters / Math.max(getSegmentSpeedMps(startIndex), 1);

    for (let i = startIndex + 1; i < endIndex; i += 1) {
      const segmentMeters = segmentDistanceCacheRef.current[i] || 1;
      seconds += segmentMeters / Math.max(getSegmentSpeedMps(i), 1);
    }

    const lastStart = ROUTE_POINTS_NORMALIZED[endIndex];
    const lastEnd = ROUTE_POINTS_NORMALIZED[endIndex + 1];
    const lastSegment = Math.max(1, haversineMeters(lastStart, lastEnd));
    const lastMeters = endProgress * lastSegment;
    seconds += lastMeters / Math.max(getSegmentSpeedMps(endIndex), 1);

    return Math.max(0, seconds / 60);
  }

  useEffect(() => {
    bufferCountRef.current = bufferCount;
  }, [bufferCount]);

  useEffect(() => {
    if (failureTimerRef.current) {
      return () => clearTimeout(failureTimerRef.current);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const intervalMs = networkMode === 'strong' ? 2000 : networkMode === 'weak' ? 4000 : 2000;

    const fetchLocation = async () => {
      if (networkMode === 'offline') {
        setBufferCount((prev) => prev + 1);
        setSyncStatus('pending');
        return;
      }

      try {
        const response = await fetch(LOCATION_API_URL);
        if (!response.ok) {
          return;
        }
        
        const data = await response.json();
        console.log(data);

        // 🔥 ADD THIS BLOCK
        const age = Date.now() - data.timestamp;

        if (age > 10000) {
          console.log("Stale data → switching to prediction");

          setPredictiveActive(true);

          // simulate stale state immediately
          setLastRealUpdateMs((prev) => prev - 6000);

          return; // 🚨 VERY IMPORTANT
        }

        await new Promise((resolve) => setTimeout(resolve, latencySeconds * 1000));

        if (typeof data.lat !== 'number' || typeof data.lng !== 'number') {
          return;
        }

        const point = { lat: data.lat, lng: data.lng };
        const rawSpeedMps = normalizeSpeedMps(data.speed);
        const speedMps = smoothSpeedMps(lastMeta.speed, rawSpeedMps);
        const nextMeta = {
          speed: speedMps,
          heading: Number.isFinite(data.heading) ? data.heading : 0,
          timestamp: Number.isFinite(data.timestamp) ? data.timestamp : Date.now(),
          network_mode: data.network_mode || networkMode,
          sequence_id: Number.isFinite(data.sequence_id) ? data.sequence_id : 0,
          buffered: Boolean(data.buffered),
        };

        const isDuplicateBySequence =
          Number.isFinite(nextMeta.sequence_id) &&
          lastSequenceRef.current !== null &&
          nextMeta.sequence_id === lastSequenceRef.current;

        const snapped = snapPointToRoute(point);
        const now = Date.now();
        const previousSnapped = lastSnappedPointRef.current;
        const previousTime = lastSampleTimeRef.current;

        if (previousSnapped) {
          const deltaMeters = haversineMeters(previousSnapped, snapped.point);
          const deltaSeconds = Math.max(0.5, (now - previousTime) / 1000);
          const impliedSpeedMps = deltaMeters / deltaSeconds;
          const learnedSpeedMps = normalizeSpeedMps(impliedSpeedMps);

          const prevIndex = lastRouteIndexRef.current;
          const prevProgress = lastRouteProgressRef.current;

          if (snapped.index > prevIndex) {
            const firstSegmentMeters = Math.max(
              1,
              haversineMeters(ROUTE_POINTS_NORMALIZED[prevIndex], ROUTE_POINTS_NORMALIZED[prevIndex + 1])
            );
            const firstRemaining = (1 - prevProgress) * firstSegmentMeters;
            const firstSpeed = firstRemaining / Math.max(deltaSeconds, 0.5);
            rememberSegmentSample(prevIndex, firstSpeed, now);

            for (let i = prevIndex + 1; i < snapped.index; i += 1) {
              rememberSegmentSample(i, learnedSpeedMps, now);
            }

            if (snapped.index > prevIndex + 1) {
              const lastSegmentMeters = Math.max(
                1,
                haversineMeters(ROUTE_POINTS_NORMALIZED[snapped.index], ROUTE_POINTS_NORMALIZED[snapped.index + 1])
              );
              const lastPortion = snapped.progress * lastSegmentMeters;
              const lastSpeed = lastPortion / Math.max(deltaSeconds, 0.5);
              rememberSegmentSample(snapped.index, lastSpeed, now);
            } else {
              rememberSegmentSample(snapped.index, learnedSpeedMps, now);
            }
          } else if (snapped.index === prevIndex) {
            rememberSegmentSample(snapped.index, learnedSpeedMps, now);
          }

          const gpsKmh = Math.max(0, speedMps * 3.6);
          const impliedKmh = Math.max(0, impliedSpeedMps * 3.6);
          const blendedKmh = gpsKmh > 1 ? gpsKmh : impliedKmh;
          setDisplaySpeedKmh((prev) => {
            if (!prev) {
              return Math.max(1, Math.round(blendedKmh));
            }
            return Math.max(1, Math.round(prev * 0.8 + blendedKmh * 0.2));
          });
        } else {
          const gpsKmh = Math.max(0, speedMps * 3.6);
          setDisplaySpeedKmh((prev) => {
            const next = gpsKmh > 1 ? gpsKmh : prev || 18;
            return Math.max(1, Math.round(next));
          });
        }

        lastSnappedPointRef.current = snapped.point;
        lastSampleTimeRef.current = now;
        lastRouteIndexRef.current = snapped.index;
        lastRouteProgressRef.current = snapped.progress;

        setRouteState({ index: snapped.index, progress: snapped.progress });
        setRealPoint(point);
        setDisplayPoint(snapped.point);
        setNormalPoint(snapped.point);
        setLastMeta(nextMeta);
        setLastRealUpdateMs(Date.now());
        setPredictiveActive(false);

        if (!isDuplicateBySequence) {
          setPacketsReceived((prev) => prev + 1);
          if (Number.isFinite(nextMeta.sequence_id)) {
            lastSequenceRef.current = nextMeta.sequence_id;
          }
        }

        if (nextMeta.buffered) {
          setSyncStatus('batching');
        } else if (bufferCountRef.current > 0 && networkMode !== 'offline') {
          setSyncStatus('batching');
        } else {
          setSyncStatus('synced');
        }

        recentMetaRef.current = [...recentMetaRef.current.slice(-9), nextMeta];
      } catch {
        // Keep last known point and let predictive mode handle continuity.
        console.log("Fetch failed → possible offline");

        // simulate offline trigger ONLY if not already manual
        if (networkMode !== 'offline') {
          setPredictiveActive(true);
          setLastRealUpdateMs((prev) => prev - 6000);
        }
      }
    };

    fetchLocation();
    const interval = setInterval(fetchLocation, intervalMs);
    return () => clearInterval(interval);
  }, [lastMeta.speed, networkMode, latencySeconds]);

  useEffect(() => {
    if (networkMode === 'offline' || bufferCount === 0 || syncStatus === 'batching') {
      return;
    }

    const compressed = Math.max(1, Math.ceil(bufferCount / 5));
    setBatchSync({ original: bufferCount, compressed });
    setSyncStatus('batching');

    const timer = setTimeout(() => {
      setBufferCount(0);
      bufferCountRef.current = 0;
      setSyncStatus('synced');
    }, 1600);

    return () => clearTimeout(timer);
  }, [bufferCount, networkMode, syncStatus]);

  useEffect(() => {
    const interval = setInterval(() => {
      setModeTicks((prev) => ({ ...prev, [networkMode]: prev[networkMode] + 1 }));
    }, 2000);
    return () => clearInterval(interval);
  }, [networkMode]);

  useEffect(() => {
    const total = modeTicks.strong + modeTicks.weak + modeTicks.offline;
    if (!total) {
      return;
    }
    const strongWeight = modeTicks.strong * 0;
    const weakWeight = modeTicks.weak * 45;
    const offlineWeight = modeTicks.offline * 100;
    setDataSavedPercent(Math.round((strongWeight + weakWeight + offlineWeight) / total));
  }, [modeTicks]);

  useEffect(() => {
    const interval = setInterval(() => {
      const age = Date.now() - lastRealUpdateMs;
      const offlineImmediate = networkMode === 'offline';
      const staleLive = age > PREDICTIVE_AFTER_MS;
      const shouldPredict = offlineImmediate || staleLive;

      if (shouldPredict) {
        setPredictiveActive(true);
        if (networkMode === 'offline') {
          console.log('Offline prediction active');
        }
        setDisplayPoint(() => {
          const segmentSpeed = getSegmentSpeedMps(routeState.index);
          console.log(`Using predicted speed for segment ${segmentKey(routeState.index)}`);
          const stepMeters = Math.max(segmentSpeed, 1);
          const next = advanceAlongRoute(routeState.index, routeState.progress, stepMeters);
          setRouteState({ index: next.index, progress: next.progress });
          lastRouteIndexRef.current = next.index;
          lastRouteProgressRef.current = next.progress;
          lastSnappedPointRef.current = next.point;
          setDisplaySpeedKmh((prev) => {
            const nextKmh = segmentSpeed * 3.6;
            if (!prev) {
              return Math.max(1, Math.round(nextKmh));
            }
            return Math.max(1, Math.round(prev * 0.85 + nextKmh * 0.15));
          });
          return next.point;
        });
      }

      if (predictiveActive) {
        setTrustStatus('estimated');
      } else if (age > STALE_AFTER_MS) {
        setTrustStatus('stale');
      } else {
        setTrustStatus('live');
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [defaultPosition, lastMeta.heading, lastMeta.speed, lastRealUpdateMs, networkMode, predictiveActive, realPoint, routeState]);

  const liveSpeedKmh = displaySpeedKmh;

  const stopEtas = useMemo(() => {
    const currentIndex = routeState.index;
    const currentProgress = routeState.progress;

    return stopRouteIndexes.map((stop) => {
      const stopSnap = snapPointToRoute({ lat: stop.lat, lng: stop.lng });
      const remainingMeters = routeDistanceMeters(
        currentIndex,
        currentProgress,
        stopSnap.index,
        stopSnap.progress
      );

      const rawEtaMinutes = estimateEtaMinutes(
        remainingMeters,
        currentIndex,
        currentProgress,
        stopSnap.index,
        stopSnap.progress,
        liveSpeedKmh,
        networkMode === 'offline' || predictiveActive
      );
      const etaMinutes = smoothEtaMinutes(`stop:${stop.name}`, rawEtaMinutes);

      const status =
        remainingMeters < 120
          ? 'passed'
          : remainingMeters < 900
            ? 'next'
            : 'upcoming';
      return { ...stop, etaMinutes, status, remainingMeters };
    });
  }, [liveSpeedKmh, networkMode, predictiveActive, routeState.index, routeState.progress, stopRouteIndexes]);

  const nextStop = useMemo(() => {
    const candidates = stopEtas
      .filter((stop) => stop.remainingMeters > 150)
      .sort((a, b) => a.remainingMeters - b.remainingMeters);
    return candidates[0] || stopEtas[stopEtas.length - 1];
  }, [stopEtas]);

  const destinationEtaMinutes = useMemo(() => {
    const destinationStop = stopRouteIndexes[stopRouteIndexes.length - 1];
    const stopSnap = snapPointToRoute({ lat: destinationStop.lat, lng: destinationStop.lng });
    const remainingMeters = routeDistanceMeters(
      routeState.index,
      routeState.progress,
      stopSnap.index,
      stopSnap.progress
    );
    const rawEtaMinutes = estimateEtaMinutes(
      remainingMeters,
      routeState.index,
      routeState.progress,
      stopSnap.index,
      stopSnap.progress,
      liveSpeedKmh,
      networkMode === 'offline' || predictiveActive
    );

    return smoothEtaMinutes('destination', rawEtaMinutes);
  }, [liveSpeedKmh, networkMode, predictiveActive, routeState.index, routeState.progress, stopRouteIndexes]);

  const confidence = useMemo(() => {
    if (networkMode === 'offline' && predictiveActive) {
      return 32;
    }
    if (predictiveActive) {
      return 42;
    }
    if (networkMode === 'weak') {
      return 68;
    }
    if (networkMode === 'offline') {
      return 30;
    }
    const freshnessPenalty = Math.min(20, Math.floor((Date.now() - lastRealUpdateMs) / 1000));
    return Math.max(55, 95 - freshnessPenalty);
  }, [networkMode, predictiveActive, lastRealUpdateMs]);

  const etaUncertaintyPercent = useMemo(() => {
    if (predictiveActive || networkMode === 'offline') {
      return 24;
    }
    if (networkMode === 'weak') {
      return 16;
    }
    return 12;
  }, [networkMode, predictiveActive]);

  function simulateFailure() {
    setNetworkMode('offline');
    setPredictiveActive(true);
    setSyncStatus('pending');
    if (failureTimerRef.current) {
      clearTimeout(failureTimerRef.current);
    }
    failureTimerRef.current = setTimeout(() => {
      setNetworkMode('strong');
      setSyncStatus('syncing');
    }, 6000);
  }

  return {
    displayPoint,
    normalPoint,
    realPoint,
    networkMode,
    setNetworkMode,
    comparisonMode,
    setComparisonMode,
    predictiveActive,
    predictionModeActive: predictiveActive || networkMode === 'offline',
    trustStatus,
    etaMinutes: destinationEtaMinutes,
    destinationEtaMinutes,
    stopEtas,
    nextStop,
    liveSpeedKmh,
    confidence,
    bufferCount,
    syncStatus,
    batchSync,
    packetsReceived,
    dataSavedPercent,
    latencySeconds,
    setLatencySeconds,
    etaUncertaintyPercent,
    efficiencyMode: networkMode === 'strong' ? 'full' : networkMode === 'weak' ? 'reduced' : 'offline',
    networkLabel:
      networkMode === 'offline' || predictiveActive
        ? '🔴 Offline'
        : networkMode === 'weak'
          ? '🟡 Weak'
          : '🟢 Strong',
    normalSystemOffline: networkMode === 'offline' || predictiveActive,
    simulateFailure,
    routePoints: ROUTE_POINTS_NORMALIZED,
  };
}
