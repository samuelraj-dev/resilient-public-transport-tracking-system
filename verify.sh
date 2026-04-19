#!/bin/bash

# Comprehensive verification script for Transit Tracking System

echo "=================================================="
echo "🚍 Transit Tracking System - Verification Script"
echo "=================================================="
echo ""

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

TOTAL_CHECKS=0
PASSED_CHECKS=0

check() {
    TOTAL_CHECKS=$((TOTAL_CHECKS + 1))
    local name=$1
    local command=$2
    
    echo -n "[$TOTAL_CHECKS] $name... "
    
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC}"
        PASSED_CHECKS=$((PASSED_CHECKS + 1))
        return 0
    else
        echo -e "${RED}✗${NC}"
        return 1
    fi
}

echo -e "${BLUE}=== PROJECT STRUCTURE ===${NC}"

check "Backend directory exists" "[ -d backend ]"
check "Frontend directory exists" "[ -d ui/web ]"
check "Backend package.json exists" "[ -f backend/package.json ]"
check "Frontend package.json exists" "[ -f ui/web/package.json ]"
check "Backend server.js exists" "[ -f backend/server.js ]"
check "Backend simulator.js exists" "[ -f backend/simulator.js ]"
check "Frontend App.jsx exists" "[ -f ui/web/src/App.jsx ]"
check "MapView component exists" "[ -f ui/web/src/components/MapView.jsx ]"
check "Dashboard component exists" "[ -f ui/web/src/components/Dashboard.jsx ]"

echo ""
echo -e "${BLUE}=== CONFIGURATION FILES ===${NC}"

check "Docker Compose config exists" "[ -f docker-compose.yml ]"
check "Mosquitto config exists" "[ -f mosquitto.conf ]"
check "Backend Dockerfile exists" "[ -f backend/Dockerfile ]"
check "Frontend Dockerfile exists" "[ -f ui/web/Dockerfile ]"

echo ""
echo -e "${BLUE}=== DOCUMENTATION ===${NC}"

check "README.md exists" "[ -f README.md ]"
check "SETUP.md exists" "[ -f SETUP.md ]"
check "API.md exists" "[ -f API.md ]"
check "DEVELOPMENT.md exists" "[ -f DEVELOPMENT.md ]"
check "IMPLEMENTATION_SUMMARY.md exists" "[ -f IMPLEMENTATION_SUMMARY.md ]"

echo ""
echo -e "${BLUE}=== SCRIPTS ===${NC}"

check "Start script exists" "[ -f start.sh ]"
check "Health check script exists" "[ -f health-check.sh ]"
check "Gitignore exists" "[ -f .gitignore ]"

echo ""
echo -e "${BLUE}=== NODE DEPENDENCIES ===${NC}"

if [ -d backend/node_modules ]; then
    check "Backend dependencies installed" "[ -d backend/node_modules/express ]"
else
    TOTAL_CHECKS=$((TOTAL_CHECKS + 1))
    echo -n "[10] Backend dependencies installed... ${YELLOW}⚠ Not installed${NC}"
    echo ""
fi

if [ -d ui/web/node_modules ]; then
    check "Frontend dependencies installed" "[ -d ui/web/node_modules/react ]"
else
    TOTAL_CHECKS=$((TOTAL_CHECKS + 1))
    echo -n "[11] Frontend dependencies installed... ${YELLOW}⚠ Not installed${NC}"
    echo ""
fi

echo ""
echo -e "${BLUE}=== SOURCE CODE QUALITY ===${NC}"

# Check for syntax in key files
if command -v node &> /dev/null; then
    check "Backend server.js syntax" "node -c backend/server.js"
    check "Backend simulator.js syntax" "node -c backend/simulator.js"
fi

echo ""
echo -e "${BLUE}=== EXTERNAL SERVICES ===${NC}"

check "Docker installed" "command -v docker"
check "Docker Compose installed" "command -v docker-compose"
check "Node.js installed" "command -v node"
check "npm installed" "command -v npm"
check "Mosquitto installed" "command -v mosquitto"

echo ""
echo "=================================================="
echo -e "${BLUE}SUMMARY${NC}"
echo "=================================================="
echo -e "Passed: ${GREEN}$PASSED_CHECKS${NC}/$TOTAL_CHECKS checks"

if [ $PASSED_CHECKS -eq $TOTAL_CHECKS ]; then
    echo -e "${GREEN}✓ All checks passed!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. cd transit-tracking"
    echo "2. docker-compose up"
    echo "3. Open http://localhost:5173"
    exit 0
else
    FAILED=$((TOTAL_CHECKS - PASSED_CHECKS))
    echo -e "${RED}✗ $FAILED checks failed${NC}"
    echo ""
    echo "To fix:"
    echo "1. Install missing dependencies: npm install (in each directory)"
    echo "2. Install Docker: https://www.docker.com/products/docker-desktop"
    echo "3. Install Mosquitto: https://mosquitto.org/download/"
    exit 1
fi
