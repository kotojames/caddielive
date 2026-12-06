# LongeGolf Club — Live Score System

## Prerequisites
- Node.js 18+
- npm

## Setup

```bash
# Install all dependencies
cd server
npm install
cd ../client
npm install
```

## Running

### Start backend (port 3001)
```bash
cd server
node server.js
```

### Start frontend (port 5173)
```bash
cd client
npm run dev
```

Open http://localhost:5173 in your browser.

## Admin Access
- Go to http://localhost:5173/admin
- Password: `longegolf2026` (change via ADMIN_PASSWORD in server/.env)

## Features
- Live leaderboard with real-time Socket.io updates
- Stroke play and Stableford scoring
- 18-hole and 9-hole rounds
- Multiple simultaneous tournaments
- Hole-by-hole scorecard entry
- Mobile/tablet friendly
