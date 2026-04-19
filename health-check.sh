#!/bin/bash

# Transit Tracking System - Health Check Script

echo "🔍 Transit Tracking System - Health Check"
echo "=========================================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

check_service() {
    local name=$1
    local url=$2
    
    echo -n "Checking $name... "
    
    if curl -s "$url" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC}"
        return 0
    else
        echo -e "${RED}✗${NC}"
        return 1
    fi
}

# Check Backend
check_service "Backend Health" "http://localhost:3000/health"
BACKEND=$?

# Check Backend API
check_service "Backend API" "http://localhost:3000/location"
API=$?

# Check Frontend
check_service "Frontend" "http://localhost:5173"
FRONTEND=$?

echo ""
echo "📊 Results:"
echo "--------"

if [ $BACKEND -eq 0 ]; then
    echo -e "${GREEN}✓ Backend is running${NC}"
else
    echo -e "${RED}✗ Backend is not running${NC}"
fi

if [ $API -eq 0 ]; then
    echo -e "${GREEN}✓ API is responding${NC}"
    
    # Show current location
    echo ""
    echo "📍 Current Bus Location:"
    curl -s http://localhost:3000/location | jq .
else
    echo -e "${RED}✗ API is not responding${NC}"
fi

if [ $FRONTEND -eq 0 ]; then
    echo -e "${GREEN}✓ Frontend is running${NC}"
else
    echo -e "${RED}✗ Frontend is not running${NC}"
fi

echo ""

# Overall status
if [ $BACKEND -eq 0 ] && [ $API -eq 0 ] && [ $FRONTEND -eq 0 ]; then
    echo -e "${GREEN}✓ All systems operational!${NC}"
    echo ""
    echo "🌐 Open your browser and visit:"
    echo "  http://localhost:5173"
    exit 0
else
    echo -e "${RED}✗ Some services are not running${NC}"
    echo ""
    echo "Try:"
    echo "  1. docker-compose up -d"
    echo "  2. npm start (in backend/)"
    echo "  3. npm run dev (in ui/web/)"
    exit 1
fi
