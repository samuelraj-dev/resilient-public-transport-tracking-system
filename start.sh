#!/bin/bash

# Transit Tracking System - Quick Start Script

echo "🚍 Transit Tracking System - Quick Start"
echo "========================================"

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker Desktop."
    exit 1
fi

echo "✓ Docker found"

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed."
    exit 1
fi

echo "✓ Docker Compose found"
echo ""

# Start services
echo "🚀 Starting services with Docker Compose..."
echo ""

docker-compose up -d

if [ $? -eq 0 ]; then
    echo ""
    echo "✓ Services started successfully!"
    echo ""
    echo "📍 Access points:"
    echo "  - Frontend: http://localhost:5173"
    echo "  - Backend API: http://localhost:3000"
    echo "  - MQTT Broker: mqtt://localhost:1883"
    echo ""
    echo "📊 Backend Health: curl http://localhost:3000/health"
    echo "📊 Bus Location: curl http://localhost:3000/location"
    echo ""
    echo "🛑 To stop: docker-compose down"
    echo ""
else
    echo "❌ Failed to start services"
    exit 1
fi
