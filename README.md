# 🏒 Bad Hockey

Arcade-style 4 Nations hockey with AI tactics, configurable gameplay, multiplayer chat scaffolding, and Discord webhook notifications. Runs in the browser with a simple Node server.

## ⏱ Quick Start

- Local server (recommended for webhooks/chat):
  1) Install deps: `npm install`
  2) Start server: `npm start`
  3) Open http://localhost:3000

- Static preview (no server features): open `index.html` directly in a browser.

## 🧭 What’s in here

- `index.html` — single-page landing + in-page game UI (team select, Settings, chat, Start Match)
- `game.js` — gameplay and AI (Phaser), settings wiring, debug overlays
- `server.js` — Express + Socket.io (chat scaffold, webhook endpoints)
- `admin.html` — simple page to configure webhook URL + Channel ID
- `style.css` — UI theme
- `game-v1.0-old.html`, `game-multiplayer-old.html` — legacy single-file builds for reference

## 🎮 Play basics

- Use the landing page to pick teams and click Start Match.
- SPACE triggers context-aware pass/shot for the puck carrier.
- The AI handles teammates, line play, goalie saves, faceoffs, periods, and intermissions.

## � Settings (persisted)

Open the Settings panel on the landing page. Values persist via localStorage.

- Shot Accuracy, Shot Power
- Pass Lane Tolerance, AI Pass Frequency
- Goalie Difficulty, Period Length
- Debug: Show Pass Lanes, Pass Lane Difficulty Colors, Show Shot Cone
- Developer Mode (reveals):
  - Pass Range (px)
  - Assist Window (ms)
  - Smart Passing (best-target selection with pass-lane scoring)
  - Breakout Plays (defensive-zone outlet/support positioning)

## � Debug overlays

- Pass lanes are color-coded by openness (red → yellow → green). Best pass gets a thicker highlight when Smart Passing is on.
- Shot cone shows expected spread based on Shot Accuracy.

## 🔔 Discord webhooks

With the server running:

- Visit `admin.html` to set the Webhook URL and Channel ID.
- Server emits events like user connect/disconnect, chat, new game, goal scored, and game end.

Note: For production, move secrets to environment variables; the current setup is for local/dev.

## 📦 Tech

- Frontend: Phaser 3 (Arcade Physics), vanilla JS/CSS
- Backend: Node.js + Express + Socket.io, Axios for webhook POSTs

## � Status & next

Playable with tactics like roles/zone positioning, smart passing, goalie saves, periods/intermissions, faceoffs, stats, and leaderboard basics. Ongoing work includes richer set plays, special teams, and additional dev tools (pause/frame-step, per-player HUDs).

## License

MIT
