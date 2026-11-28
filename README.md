# HUNT — Real-World Location Hide & Seek PWA

Mobile-first, real-time outdoor hide-and-seek game built with React, TypeScript, Tailwind CSS, Leaflet, Socket.IO, and `vite-plugin-pwa`.

## Project Structure

- `/shared` — Shared TypeScript types and Socket.IO event contracts (`@hunt/shared`)
- `/server` — Node.js + Express + Socket.IO authoritative game server (`@hunt/server`)
- `/client` — React + Vite + Tailwind + Leaflet + PWA frontend (`@hunt/client`)

## Local Development

1. Install dependencies:
   ```bash
   npm install --workspaces --include-workspace-root
   ```
2. Start the backend server (port `3001`):
   ```bash
   npm run dev:server
   ```
3. In a second terminal, start the frontend dev server (port `5173`, proxies `/socket.io` to `3001`):
   ```bash
   npm run dev:client
   ```
4. Run server rule tests:
   ```bash
   npm test --workspace=server
   ```

## Testing With Two Browser Tabs (Dev Mock-Location Mode)

You can test the full Hunter/Runner flow without walking around:

1. Open `http://localhost:5173/?mock=1` in **Tab 1** (or click **Dev Mock GPS** on the landing screen).
2. Open `http://localhost:5173/?mock=1` in **Tab 2** (use a Private/Incognito window or another browser profile so each tab gets its own `localStorage` `playerId`).
3. In Tab 1, click **Create Game**, keep the default map center, and create the room.
4. In Tab 2, click **Join Game** and enter the 6-character room code.
5. In the Lobby, assign Tab 1 as **HUNTER** and Tab 2 as **RUNNER**, set Head Start to `0` (or wait out the countdown), and tap **Start Game**.
6. Use the **MOCK GPS** bar at the bottom (or tap anywhere on the map) in both tabs:
   - Tap **PING** on the Hunter tab to see the Runner's red pulsing marker for **4 seconds** with the countdown bar.
   - Move the Runner within 10m of the Hunter (tap **Center** on both tabs) to enable the **TAG** button and catch the Runner.
   - Tap **Outside** on the Runner tab to trigger the out-of-bounds warning and 15s disqualification countdown.

## Production Deployment (HTTPS Required)

Geolocation (`navigator.geolocation`) and PWA installation require **HTTPS**.

### 1. Deploy Backend (Render or Railway)

#### Render (`render.yaml` included)
1. Push this repository to GitHub.
2. In Render, click **New -> Blueprint** and select your repo (or create a **Web Service**):
   - **Build Command**: `npm install --workspaces --include-workspace-root && npm run build --workspace=server`
   - **Start Command**: `npm run start --workspace=server`
   - **Health Check Path**: `/health`
3. Set environment variable `CLIENT_ORIGIN` to your frontend URL (e.g. `https://your-hunt-app.vercel.app`).
4. Note your Render HTTPS URL (e.g. `https://hunt-server.onrender.com`).

#### Railway
1. Create a new project from your GitHub repo.
2. Set the build command to `npm install --workspaces --include-workspace-root && npm run build --workspace=server` and start command to `npm run start --workspace=server`.
3. Set `CLIENT_ORIGIN` to your frontend HTTPS URL and enable public networking.

### 2. Deploy Frontend (Vercel or Netlify)

#### Vercel (`vercel.json` included)
1. Import the repo in Vercel (root directory `.`).
2. `vercel.json` automatically sets:
   - **Build Command**: `npm run build --workspace=client`
   - **Output Directory**: `client/dist`
3. Add environment variable:
   - `VITE_SERVER_URL=https://your-backend-url.onrender.com`
4. Deploy.

#### Netlify (`netlify.toml` included)
1. Import the repo in Netlify.
2. `netlify.toml` automatically sets `npm run build --workspace=client` and publish directory `client/dist`.
3. Add environment variable `VITE_SERVER_URL=https://your-backend-url.onrender.com`.
4. Deploy.
