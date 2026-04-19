import React, { useState, useEffect, useRef } from 'react';

// Interpolate between two points
const interpolatePosition = (start, end, progress) => {
  return {
    lat: start.lat + (end.lat - start.lat) * progress,
    lng: start.lng + (end.lng - start.lng) * progress,
  };
};

// Calculate distance between two points (simplified)
const calculateDistance = (p1, p2) => {
  const lat = p2.lat - p1.lat;
  const lng = p2.lng - p1.lng;
  return Math.sqrt(lat * lat + lng * lng);
};

// Calculate bearing (heading) between two points
const calculateBearing = (p1, p2) => {
  const dLng = p2.lng - p1.lng;
  const y = Math.sin(dLng) * Math.cos(p2.lat);
  const x = Math.cos(p1.lat) * Math.sin(p2.lat) - Math.sin(p1.lat) * Math.cos(p2.lat) * Math.cos(dLng);
  return Math.atan2(y, x) * (180 / Math.PI);
};

const BusMarker = ({ routePoints, onPositionUpdate }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [interpolationProgress, setInterpolationProgress] = useState(0);
  const [busPosition, setBusPosition] = useState(null);
  const [speed, setSpeed] = useState(0);
  const [heading, setHeading] = useState(0);
  const intervalRef = useRef(null);
  const startTimeRef = useRef(Date.now());

  useEffect(() => {
    if (!routePoints || routePoints.length < 2) return;

    // Initialize position
    if (!busPosition) {
      const initialPos = {
        lat: routePoints[0].lat,
        lng: routePoints[0].lng,
        timestamp: Date.now(),
      };
      setBusPosition(initialPos);
      onPositionUpdate(initialPos);
    }
  }, [routePoints]);

  useEffect(() => {
    if (!routePoints || routePoints.length < 2) return;

    // Animation loop - move every 100ms for smooth animation
    intervalRef.current = setInterval(() => {
      setInterpolationProgress((prev) => {
        const nextProgress = prev + 0.1; // Adjust for 1-2 second movement

        if (nextProgress >= 1) {
          // Move to next waypoint
          setCurrentIndex((prevIndex) => (prevIndex + 1) % (routePoints.length - 1));
          return 0;
        }

        return nextProgress;
      });
    }, 100);

    return () => clearInterval(intervalRef.current);
  }, [routePoints]);

  // Update bus position based on interpolation
  useEffect(() => {
    if (!routePoints || routePoints.length < 2) return;

    const currentPoint = routePoints[currentIndex];
    const nextPoint = routePoints[(currentIndex + 1) % routePoints.length];

    const interpolated = interpolatePosition(currentPoint, nextPoint, interpolationProgress);
    
    // Calculate speed (simplified)
    const distance = calculateDistance(currentPoint, nextPoint);
    const calculatedSpeed = distance * 10; // Mock speed calculation
    
    // Calculate heading
    const bearing = calculateBearing(currentPoint, nextPoint);

    const newPosition = {
      lat: interpolated.lat,
      lng: interpolated.lng,
      timestamp: Date.now(),
    };

    setBusPosition(newPosition);
    setSpeed(calculatedSpeed);
    setHeading(bearing);
    onPositionUpdate(newPosition);
  }, [currentIndex, interpolationProgress, routePoints]);

  return {
    position: busPosition,
    speed,
    heading,
    currentIndex,
  };
};

export default BusMarker;
