# LongeGolf Club — Live Score System

## Prerequisites
- Node.js 18+
- npm

## Setup

```bash
npm run install:all
```

## Running locally

```bash
npm run server
npm run client
```

Open `http://localhost:5173` for the public live-score site.

## Public links
- Public tournament list: `https://YOUR-DOMAIN/`
- Public live board: `https://YOUR-DOMAIN/live/TOURNAMENT_ID`
- Public scorecard: `https://YOUR-DOMAIN/scorecard/TOURNAMENT_ID/PLAYER_ID`

Public pages do not show Admin or Scorer navigation.

## Private management links
- Admin login: `https://YOUR-DOMAIN/admin`
- Scorer portal: `https://YOUR-DOMAIN/scorer`

Share the public live-board URL only with viewers. Do not share the Admin or Scorer URLs publicly.

Set strong deployment environment variables:

```env
NODE_ENV=production
PORT=3001
ADMIN_USERNAME=your-admin-username
ADMIN_PASSWORD=your-strong-password
TOKEN_SECRET=your-long-random-secret
```

## Production deployment

Build the client and start the server:

```bash
npm run build
cd server
node server.js
```

The server serves the built client and API from the same domain. The database is stored at `server/golf.db`; back up this file before redeployments.
