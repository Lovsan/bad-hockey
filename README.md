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


## Bad Hockey 2.0 — UI and international teams

The `feature/bad-hockey-2-ui-teams` branch introduces the first 2.0 foundation while retaining Phaser 3 and the existing match implementation.

### Included in this branch

- Responsive dark sports-broadcast visual refresh and sticky navigation.
- New international team overview section.
- Eight additional selectable nations: Norway, Czechia, Slovakia, Switzerland, Germany, Denmark, Latvia, and Great Britain.
- Separate `teams-expanded.js` roster data file, loaded before `game.js`.
- Expanded rosters use fictional player profiles and gameplay ratings. They are not real-world national-team rosters.

### Run locally

1. Check out `feature/bad-hockey-2-ui-teams`.
2. Run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000`.

The original team-selection controls and Phaser match start remain in place. The expanded teams are merged into the existing team registry before the selectors are rendered.

### Next development steps

- Replace fictional roster entries with a maintained, licensed player-data source if real rosters are desired.
- Add team crests, home/away kits, player portraits and detailed roster filtering.
- Add automated smoke tests for team selection and game startup.
- Continue with the tournament and season navigation screens in a later milestone.

### Deployment security reminder

Do not commit Discord webhook URLs or other secrets. Store webhook credentials in server-side environment variables and rotate any credential that has previously been committed to a public repository.
