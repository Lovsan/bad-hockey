// Client-side game logic for Bad Hockey Multiplayer
// This will be extended to support multiplayer and chat

let socket;
let multiplayerCode = null;
let isMultiplayer = false;
let playerIndex = 0;
let multiplayerReady = [false, false];
let currentUsername = null;

function setupMultiplayer(code, index) {
  if (typeof io === 'undefined') {
    alert('Multiplayer requires the Node server. Please run npm start to enable sockets.');
    return;
  }
  socket = io();
  multiplayerCode = code;
  isMultiplayer = true;
  playerIndex = index;

  socket.emit('join_game', { code }, (success) => {
    if (!success) {
      alert('Failed to join game.');
      return;
    }
    socket.emit('player_ready', { code, index });
  });

  socket.on('player_ready', ({ index }) => {
    multiplayerReady[index] = true;
    if (multiplayerReady[0] && multiplayerReady[1]) {
      startPhaserGame();
    }
  });

  socket.on('player_move', ({ index, x, y }) => {
    if (index !== playerIndex) {
      if (index === 0) {
        // Team A
        teamA.players[0].container.x = x;
        teamA.players[0].container.y = y;
      } else {
        // Team B
        teamB.players[0].container.x = x;
        teamB.players[0].container.y = y;
      }
    }
  });

  socket.on('puck_update', ({ x, y }) => {
    puck.x = x;
    puck.y = y;
  });
}

function sendPlayerMove(x, y) {
  if (isMultiplayer && socket) {
    socket.emit('player_move', { code: multiplayerCode, index: playerIndex, x, y });
  }
}

function sendPuckUpdate(x, y) {
  if (isMultiplayer && socket) {
    socket.emit('puck_update', { code: multiplayerCode, x, y });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  if (typeof io !== 'undefined') {
    socket = io();
  } else {
    socket = null;
  }
  // Username/Login UI
  const loginModal = document.getElementById('loginModal');
  const loginBtn = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const confirmLoginBtn = document.getElementById('confirmLoginBtn');
  const cancelLoginBtn = document.getElementById('cancelLoginBtn');
  const usernameInput = document.getElementById('usernameInput');
  const currentUser = document.getElementById('currentUser');

  function renderUserBar() {
    if (currentUsername) {
      currentUser.innerHTML = `<span class="username-chip">👤 ${currentUsername}</span>`;
      loginBtn.style.display = 'none';
      logoutBtn.style.display = 'inline-block';
    } else {
      currentUser.innerHTML = '';
      loginBtn.style.display = 'inline-block';
      logoutBtn.style.display = 'none';
    }
  }

  function openLogin() {
    loginModal.style.display = 'flex';
    document.body.classList.add('modal-open');
    usernameInput.value = localStorage.getItem('bh_username') || '';
    setTimeout(()=>usernameInput.focus(), 50);
  }
  function closeLogin() {
    loginModal.style.display = 'none';
    document.body.classList.remove('modal-open');
  }
  async function doLogin() {
    const name = (usernameInput.value || '').trim().replace(/\s+/g,' ');
    if (!name) return;
    try {
      const res = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name })
      });
      if (!res.ok) throw new Error('Login failed');
      const data = await res.json();
      currentUsername = data.username;
      localStorage.setItem('bh_username', currentUsername);
        socket?.emit('set_username', { username: currentUsername });
      renderUserBar();
      closeLogin();
    } catch (e) {
      alert('Could not set username. Please try another name.');
    }
  }
  loginBtn?.addEventListener('click', openLogin);
  cancelLoginBtn?.addEventListener('click', closeLogin);
  confirmLoginBtn?.addEventListener('click', doLogin);
  logoutBtn?.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    currentUsername = null;
    localStorage.removeItem('bh_username');
    renderUserBar();
  });
  // Auto-login from localStorage if present
  const saved = localStorage.getItem('bh_username');
  if (saved) {
    currentUsername = saved;
    socket?.emit('set_username', { username: currentUsername });
  }
  renderUserBar();

  // Mobile touch controls for player movement and shooting
  if ('ontouchstart' in window) {
    const gameCanvas = document.getElementById('gameCanvas');
    if (gameCanvas) {
      let touchStartX = 0, touchStartY = 0;
      let lastMove = 0;
      gameCanvas.addEventListener('touchstart', e => {
        if (e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
          lastMove = Date.now();
        }
      });
      gameCanvas.addEventListener('touchmove', e => {
        if (e.touches.length === 1) {
          const dx = e.touches[0].clientX - touchStartX;
          const dy = e.touches[0].clientY - touchStartY;
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            const scene = window.phaserGame?.scene?.scenes?.[0];
            if (!scene || !scene.teamA) return;
            const onIce = scene.teamA.players.filter(p=>p.onIce);
            const controlled = onIce.length ? onIce[scene.userControlledIndex % onIce.length] : null;
            if (controlled?.container?.body) {
              const speed = controlled.speed || 200;
              const mag = Math.max(1, Math.sqrt(dx*dx + dy*dy));
              controlled.container.body.setVelocity((dx/mag)*speed, (dy/mag)*speed);
              sendPlayerMove(controlled.container.x, controlled.container.y);
            }
            lastMove = Date.now();
          }
        }
      });
      gameCanvas.addEventListener('touchend', e => {
        const scene = window.phaserGame?.scene?.scenes?.[0];
        const onIce = scene?.teamA?.players?.filter(p=>p.onIce) || [];
        const controlled = onIce.length ? onIce[scene.userControlledIndex % onIce.length] : null;
        if (controlled?.container?.body) controlled.container.body.setVelocity(0,0);
        // If quick tap, treat as shoot
        if (Date.now() - lastMove < 200) {
          if (window.phaserGame && window.phaserGame.scene && window.phaserGame.scene.scenes) {
            let scene = window.phaserGame.scene.scenes[0];
            if (scene && scene.hasPuck && scene.isGameActive && !scene.isPaused) {
              scene.attemptShot(scene.hasPuck);
            }
          }
        }
      });
    }
  }

  // Chat logic
  const chatInput = document.getElementById('chatInput');
  const sendChatBtn = document.getElementById('sendChatBtn');
  const chatMessages = document.getElementById('chatMessages');
  sendChatBtn.onclick = () => {
    if (chatInput.value.trim()) {
      if (!socket) {
        alert('Chat requires the server. Run npm start to enable chat.');
        return;
      }
      socket.emit('chat', chatInput.value.trim());
      chatInput.value = '';
    }
  };
  socket?.on('chat', msg => {
    const div = document.createElement('div');
    div.textContent = msg;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });
  socket?.on('system', payload => {
    const div = document.createElement('div');
    div.style.opacity = '0.8';
    div.textContent = payload.message;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });

  // Server status indicator
  const serverStatusDot = document.getElementById('serverStatusDot');
  const serverStatusText = document.getElementById('serverStatusText');
  const setServerStatus = (ok) => {
    if (!serverStatusDot || !serverStatusText) return;
    serverStatusDot.style.background = ok ? '#00c853' : '#999';
    serverStatusText.textContent = ok ? 'Online' : 'Offline';
  };
  setServerStatus(!!socket);
  socket?.on('connect', () => setServerStatus(true));
  socket?.on('disconnect', () => setServerStatus(false));

  /*******************************************
   * 1) Roster Data & Team Selection
   *******************************************/
  const ALL_TEAMS = {
    "CANADA": {
      color: 0xff0000, // red
      players: [
        { name: "Connor McDavid",  position: "Forward", isDefense: false, speed: 230, passSkill: 90, shotSkill: 100 },
        { name: "Sidney Crosby",   position: "Forward", isDefense: false, speed: 210, passSkill: 85, shotSkill: 85 },
        { name: "Nathan MacKinnon",position: "Forward", isDefense: false, speed: 225, passSkill: 85, shotSkill: 90 },
        { name: "Mitch Marner",    position: "Forward", isDefense: false, speed: 205, passSkill: 90, shotSkill: 80 },
        { name: "Brad Marchand",   position: "Forward", isDefense: false, speed: 200, passSkill: 78, shotSkill: 82 },
        { name: "Brayden Point",   position: "Forward", isDefense: false, speed: 215, passSkill: 80, shotSkill: 86 },
        { name: "Cale Makar",      position: "Defense", isDefense: true,  speed: 220, passSkill: 80, shotSkill: 75 },
        { name: "Shea Weber",      position: "Defense", isDefense: true,  speed: 170, passSkill: 50, shotSkill: 85 },
        { name: "Morgan Rielly",   position: "Defense", isDefense: true,  speed: 190, passSkill: 70, shotSkill: 72 },
        { name: "Drew Doughty",    position: "Defense", isDefense: true,  speed: 185, passSkill: 68, shotSkill: 76 }
      ],
      goalies: [
        { name: "Carey Price", position: "Goalie", speed: 120, passSkill: 30, shotSkill: 20 }
      ]
    },
    "FINLAND": {
      color: 0x0000ff, // blue
      players: [
        { name: "Aleksander Barkov", position: "Forward", isDefense: false, speed: 220, passSkill: 85, shotSkill: 85 },
        { name: "Mikko Rantanen",    position: "Forward", isDefense: false, speed: 215, passSkill: 80, shotSkill: 90 },
        { name: "Sebastian Aho",     position: "Forward", isDefense: false, speed: 220, passSkill: 85, shotSkill: 85 },
        { name: "Patrik Laine",      position: "Forward", isDefense: false, speed: 205, passSkill: 70, shotSkill: 92 },
        { name: "Teuvo Teravainen",  position: "Forward", isDefense: false, speed: 205, passSkill: 82, shotSkill: 78 },
        { name: "Jesse Puljujarvi",  position: "Forward", isDefense: false, speed: 200, passSkill: 65, shotSkill: 74 },
        { name: "Miro Heiskanen",    position: "Defense", isDefense: true,  speed: 210, passSkill: 70, shotSkill: 70 },
        { name: "Esa Lindell",       position: "Defense", isDefense: true,  speed: 170, passSkill: 55, shotSkill: 60 },
        { name: "Rasmus Ristolainen",position: "Defense", isDefense: true,  speed: 175, passSkill: 60, shotSkill: 68 },
        { name: "Olli Maatta",       position: "Defense", isDefense: true,  speed: 165, passSkill: 58, shotSkill: 62 }
      ],
      goalies: [
        { name: "Juuse Saros", position: "Goalie", speed: 120, passSkill: 30, shotSkill: 20 }
      ]
    },
    "SWEDEN": {
      color: 0xffff00, // yellow
      players: [
        { name: "Filip Forsberg",  position: "Forward", isDefense: false, speed: 210, passSkill: 80, shotSkill: 88 },
        { name: "Mika Zibanejad",  position: "Forward", isDefense: false, speed: 215, passSkill: 80, shotSkill: 85 },
        { name: "Elias Pettersson",position: "Forward", isDefense: false, speed: 220, passSkill: 90, shotSkill: 90 },
        { name: "William Nylander", position: "Forward", isDefense: false, speed: 210, passSkill: 84, shotSkill: 87 },
        { name: "Gabriel Landeskog",position: "Forward", isDefense: false, speed: 205, passSkill: 78, shotSkill: 84 },
        { name: "William Karlsson", position: "Forward", isDefense: false, speed: 205, passSkill: 76, shotSkill: 82 },
        { name: "Victor Hedman",   position: "Defense", isDefense: true,  speed: 200, passSkill: 70, shotSkill: 80 },
        { name: "Erik Karlsson",   position: "Defense", isDefense: true,  speed: 190, passSkill: 65, shotSkill: 78 },
        { name: "Hampus Lindholm", position: "Defense", isDefense: true,  speed: 185, passSkill: 66, shotSkill: 72 },
        { name: "Mattias Ekholm",  position: "Defense", isDefense: true,  speed: 180, passSkill: 64, shotSkill: 74 }
      ],
      goalies: [
        { name: "Henrik Lundqvist", position: "Goalie", speed: 120, passSkill: 30, shotSkill: 20 }
      ]
    },
    "USA": {
      color: 0x00ff00, // green
      players: [
        { name: "Auston Matthews", position: "Forward", isDefense: false, speed: 220, passSkill: 85, shotSkill: 90 },
        { name: "Jack Eichel",     position: "Forward", isDefense: false, speed: 210, passSkill: 80, shotSkill: 88 },
        { name: "Matthew Tkachuk", position: "Forward", isDefense: false, speed: 205, passSkill: 75, shotSkill: 85 },
        { name: "Patrick Kane",    position: "Forward", isDefense: false, speed: 205, passSkill: 88, shotSkill: 86 },
        { name: "Kyle Connor",     position: "Forward", isDefense: false, speed: 210, passSkill: 76, shotSkill: 88 },
        { name: "Johnny Gaudreau", position: "Forward", isDefense: false, speed: 200, passSkill: 84, shotSkill: 82 },
        { name: "Adam Fox",        position: "Defense", isDefense: true,  speed: 200, passSkill: 65, shotSkill: 70 },
        { name: "Quinn Hughes",    position: "Defense", isDefense: true,  speed: 190, passSkill: 60, shotSkill: 70 },
        { name: "John Carlson",    position: "Defense", isDefense: true,  speed: 185, passSkill: 68, shotSkill: 76 },
        { name: "Jacob Trouba",    position: "Defense", isDefense: true,  speed: 180, passSkill: 62, shotSkill: 74 }
      ],
      goalies: [
        { name: "Connor Hellebuyck", position: "Goalie", speed: 120, passSkill: 30, shotSkill: 20 }
      ]
    }
  };

  // Merge the Bad Hockey 2.0 international expansion before building team selectors.
  Object.assign(ALL_TEAMS, window.BH_EXTRA_TEAMS || {});

  // Team selection UI
  function renderTeamSelection() {
    const container = document.getElementById('teamSelection');
    container.innerHTML = `
      <div class="team-panel">
        <h2>Team A</h2>
        <label>Select Team:</label><br>
        <select id="teamASelect"></select>
        <div id="teamARoster" class="roster"></div>
      </div>
      <div class="team-panel">
        <h2>Team B</h2>
        <label>Select Team:</label><br>
        <select id="teamBSelect"></select>
        <div id="teamBRoster" class="roster"></div>
      </div>
    `;
    const teamASelect = document.getElementById('teamASelect');
    const teamBSelect = document.getElementById('teamBSelect');
    Object.keys(ALL_TEAMS).forEach(k => {
      let optA = document.createElement('option');
      optA.value = k; optA.textContent = k;
      teamASelect.appendChild(optA);
      let optB = document.createElement('option');
      optB.value = k; optB.textContent = k;
      teamBSelect.appendChild(optB);
    });
    teamASelect.selectedIndex = 0;
    teamBSelect.selectedIndex = 1;
    teamASelect.onchange = () => updateTeamRoster('A');
    teamBSelect.onchange = () => updateTeamRoster('B');
    updateTeamRoster('A');
    updateTeamRoster('B');
  }

  function updateTeamRoster(side) {
    const selectEl = (side === 'A') ? document.getElementById('teamASelect') : document.getElementById('teamBSelect');
    const rosterDiv = (side === 'A') ? document.getElementById('teamARoster') : document.getElementById('teamBRoster');
    const teamKey = selectEl.value;
    const data = ALL_TEAMS[teamKey];
    if (!data) {
      rosterDiv.innerHTML = `<p style="color:red">No data for ${teamKey}</p>`;
      return;
    }
    let html = `<h3>${teamKey} Roster</h3><ul>`;
    data.players.forEach(p => {
      const pos = p.isDefense ? "Defense" : "Forward";
      html += `<li><strong>${p.name}</strong> (${pos})<br>Speed:${p.speed}, Pass:${p.passSkill}, Shot:${p.shotSkill}</li>`;
    });
    data.goalies.forEach(g => {
      html += `<li><strong>${g.name}</strong> (Goalie)<br>Speed:${g.speed}, Pass:${g.passSkill}, Shot:${g.shotSkill}</li>`;
    });
    html += `</ul>`;
    rosterDiv.innerHTML = html;
  }

  renderTeamSelection();
  document.getElementById('startGameBtn').onclick = startPhaserGame;

  // Event log helper
  function logEvent(msg) {
    const logDiv = document.getElementById('eventLog');
    logDiv.innerHTML = `<div>${msg}</div>` + logDiv.innerHTML;
    // keep last 25 lines
    let lines = logDiv.querySelectorAll('div');
    if (lines.length > 25) {
      for (let i = 25; i < lines.length; i++) logDiv.removeChild(lines[i]);
    }
  }

  // Phaser game setup
  let phaserGame = null;
  function startPhaserGame() {
    if (typeof Phaser === 'undefined') {
      alert('Game engine failed to load. Check your internet connection or run via npm start.');
      return;
    }
    document.getElementById('gameCanvas').style.display = 'block';
    if (phaserGame) {
      phaserGame.destroy(true);
      phaserGame = null;
    }
    phaserGame = new Phaser.Game({
      type: Phaser.AUTO,
      width: 1200,
      height: 700,
      parent: 'gameCanvas',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1200, height: 700 },
      physics: {
        default: 'arcade',
        arcade: { gravity: { y: 0 }, debug: false }
      },
      scene: MyHockeyScene
    });
    // Expose for dev helpers
    window.phaserGame = phaserGame;
  }
  // Expose to window for Start Match button
  window.startPhaserGame = startPhaserGame;

  // Helper to build a "team" object from ALL_TEAMS data
  function buildTeam(teamKey, isTeamA) {
    const data = ALL_TEAMS[teamKey];
    return {
      name: teamKey,
      color: data.color,
      players: data.players.map(p => ({
        ...p, container: null, originalPosition: {x:0, y:0}
      })),
      goalie: {
        ...data.goalies[0], container: null, originalPosition: {x:0, y:0}
      },
      goals: 0,
      isTeamA
    };
  }

  let sounds = {};
  let music;
  let audioCtx = null;

  function preloadSounds(scene) {
    // Prefer local assets if present; otherwise try remote. Usage is guarded.
    const audioBaseLocal = '';
    const audioBaseCdn = 'https://cdn.jsdelivr.net/gh/loyso/bad-hockey-assets';
    scene.load.audio('goal', `${audioBaseLocal}goal.mp3`);
    scene.load.audio('shot', `${audioBaseLocal}shot.mp3`);
    scene.load.audio('pass', `${audioBaseLocal}pass.mp3`);
    scene.load.audio('bgmusic', `${audioBaseLocal}bgmusic.mp3`);
    // Also queue CDN as alternate keys (optional future use)
    scene.load.audio('goal_cdn', `${audioBaseCdn}/goal.mp3`);
    scene.load.audio('shot_cdn', `${audioBaseCdn}/shot.mp3`);
    scene.load.audio('pass_cdn', `${audioBaseCdn}/pass.mp3`);
    scene.load.audio('bgmusic_cdn', `${audioBaseCdn}/bgmusic.mp3`);
  }

  class MyHockeyScene extends Phaser.Scene {
    constructor() {
      super({ key: 'MyHockeyScene' });
    }
    preload() {
      preloadSounds(this);
      // Particle texture is generated at runtime to avoid loader errors when missing
    }
    create() {
      // Safe audio creation with local->CDN fallback
      const hasAudio = (k) => !!(this.cache?.audio && (this.cache.audio.has?.(k) || this.cache.audio.exists?.(k)));
      const pickAudioKey = (base) => {
        if (hasAudio(base)) return base;
        const cdn = `${base}_cdn`;
        return hasAudio(cdn) ? cdn : null;
      };
      const safeAddSound = (base, cfg) => {
        const key = pickAudioKey(base);
        return key ? this.sound.add(key, cfg) : null;
      };
      sounds.goal = safeAddSound('goal');
      sounds.shot = safeAddSound('shot');
      sounds.pass = safeAddSound('pass');
      music = safeAddSound('bgmusic', { loop: true, volume: 0.5 });
      if (music) { try { music.play(); } catch(e) {} }
      // Prepare WebAudio fallback if needed
      if (!this.sound || !this.sound.locked) {
        try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
      }
      // Ensure a local particle texture exists even if remote load failed
      if (!this.textures?.exists?.('goalParticle')) {
        const gfx = this.make.graphics({ x:0, y:0, add:false });
        gfx.fillStyle(0xfff176, 1);
        gfx.fillCircle(16, 16, 8);
        gfx.lineStyle(2, 0xff8f00, 1);
        gfx.strokeCircle(16, 16, 8);
        gfx.generateTexture('goalParticle', 32, 32);
        gfx.destroy();
      }
      // Build teams
      const teamASelect = document.getElementById('teamASelect');
      const teamBSelect = document.getElementById('teamBSelect');
      this.teamA = buildTeam(teamASelect.value, true);
      this.teamB = buildTeam(teamBSelect.value, false);
  this.isGameActive = true;
  this.isPaused = false;
  this.frameCounter = 0;
  this.hasPuck = null;
  // Period system (short for demo)
  this.totalPeriods = 3;
  this.period = 1;
  this.periodDurationSec = (window.BH_SETTINGS?.periodLen) || 90;
  this.gameTimer = this.periodDurationSec;
      this.eventLog = [];
      this.userControlledIndex = 0;
      this.userControlKeys = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        right: Phaser.Input.Keyboard.KeyCodes.D,
        up2: Phaser.Input.Keyboard.KeyCodes.UP,
        down2: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left2: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right2: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        switch: Phaser.Input.Keyboard.KeyCodes.TAB
      });
      this.input.keyboard.on('keydown-TAB', (event) => {
        event.preventDefault();
        const onIceA = this.teamA.players.filter(p=>p.onIce);
        if (!onIceA.length) return;
        this.userControlledIndex = (this.userControlledIndex + 1) % onIceA.length;
        this.updateUserLabel();
      });
      // Manual line change (Team A) with 'L'
      this.input.keyboard.on('keydown-L', () => {
        if ((window.BH_SETTINGS?.lineChangesMode||'auto') !== 'manual') return;
        this.requestLineChange(this.teamA);
      });
      // Manual line change (Team B) with 'O'
      this.input.keyboard.on('keydown-O', () => {
        if ((window.BH_SETTINGS?.lineChangesMode||'auto') !== 'manual') return;
        const ctx = this.getTacticalContext(this.teamB);
        const safe = !(ctx.possession==='us' && ctx.zone==='offensive');
        if (safe) this.requestLineChange(this.teamB);
      });
      // Puck trail
      this.puckTrail = [];
      this.puckTrailMax = 30;
      // Create Rink
      this.createField();
      // Create Players
      this.createTeamPlayers(this.teamA);
      this.createTeamPlayers(this.teamB);
      // Create Puck
      this.createPuck();
      // Create UI (score text, timer)
      this.createUI();
  // FPS counter (Dev Mode only)
  this.fpsText = this.add.text(1160, 18, '', { fontSize: '12px', color: '#fff', backgroundColor:'#000', padding:{x:6,y:3} }).setOrigin(1,0);
  this.fpsText.setDepth(220);
  // Username + controlled player label above controlled player
  this.userNameLabel = this.add.text(0, 0, currentUsername ? currentUsername : '', { fontSize: '14px', color: '#fffa', stroke: '#000', strokeThickness: 3, backgroundColor: '#0008', padding: {x:6,y:3} }).setOrigin(0.5, 1.2);
      this.updateScoreboard();
  // Lines widget (top center)
  this.linesWidget = this.add.text(600, 30, '', { fontSize: '16px', color: '#fff', backgroundColor: '#000', padding: {x:10,y:6} }).setOrigin(0.5);
  this.linesWidget.setDepth(210);
      // Manual Change Lines button Team A (bottom-right)
      this.changeLinesBtn = this.add.text(1120, 580, 'Change Lines', { fontSize: '16px', color: '#fff', backgroundColor: '#900', padding: {x:10,y:6} })
        .setOrigin(1,1).setInteractive({ useHandCursor: true });
      this.changeLinesBtn.setDepth(210);
      this.changeLinesBtn.on('pointerdown', () => {
        if ((window.BH_SETTINGS?.lineChangesMode||'auto') !== 'manual') return;
        const ctx = this.getTacticalContext(this.teamA);
        const safe = !(ctx.possession==='us' && ctx.zone==='offensive');
        if (safe) this.requestLineChange(this.teamA);
      });
      // Manual Change Lines button Team B (bottom-left)
      this.changeLinesBtnB = this.add.text(80, 580, 'Change Lines', { fontSize: '16px', color: '#fff', backgroundColor: '#090', padding: {x:10,y:6} })
        .setOrigin(0,1).setInteractive({ useHandCursor: true });
      this.changeLinesBtnB.setDepth(210);
      this.changeLinesBtnB.on('pointerdown', () => {
        if ((window.BH_SETTINGS?.lineChangesMode||'auto') !== 'manual') return;
        const ctx = this.getTacticalContext(this.teamB);
        const safe = !(ctx.possession==='us' && ctx.zone==='offensive');
        if (safe) this.requestLineChange(this.teamB);
      });
      // Overlap for puck pickup
      [...this.teamA.players, this.teamA.goalie].forEach(p => {
        this.physics.add.overlap(p.container, this.puck, () => {
          if (!this.hasPuck) {
            this.hasPuck = p;
            this.puck.body.setVelocity(0,0);
            logEvent(`${p.name} picked up the puck!`);
            // One-timer: quick pass received in the slot triggers immediate shot
            const now = this.time.now;
            const quick = (p._lastPassTime && (now - p._lastPassTime) < 600);
            if (quick && !p.isDefense && this.isGameActive && !this.isPaused) {
              const goalX = p.container.x < 600 ? 1150 : 50;
              const dNet = Phaser.Math.Distance.Between(p.container.x, p.container.y, goalX, 350);
              if (dNet < 180) {
                this.time.delayedCall(60, () => {
                  if (this.hasPuck === p && this.isGameActive && !this.isPaused) {
                    this.attemptShot(p, { accBonus: 8 });
                  }
                });
              }
            }
          }
        });
      });
      [...this.teamB.players, this.teamB.goalie].forEach(p => {
        this.physics.add.overlap(p.container, this.puck, () => {
          if (!this.hasPuck) {
            this.hasPuck = p;
            this.puck.body.setVelocity(0,0);
            logEvent(`${p.name} picked up the puck!`);
            // One-timer for Team B as well
            const now = this.time.now;
            const quick = (p._lastPassTime && (now - p._lastPassTime) < 600);
            if (quick && !p.isDefense && this.isGameActive && !this.isPaused) {
              const goalX = p.container.x < 600 ? 1150 : 50;
              const dNet = Phaser.Math.Distance.Between(p.container.x, p.container.y, goalX, 350);
              if (dNet < 180) {
                this.time.delayedCall(60, () => {
                  if (this.hasPuck === p && this.isGameActive && !this.isPaused) {
                    this.attemptShot(p, { accBonus: 8 });
                  }
                });
              }
            }
          }
        });
      });
      // Dev Mode pause/frame-step controls
      this.stepOnce = false;
      this.input.keyboard.on('keydown-P', () => {
        if (!window.BH_SETTINGS?.devMode) return;
        this.isPaused = !this.isPaused;
        this.updatePauseOverlay();
      });
      this.input.keyboard.on('keydown-PERIOD', () => {
        if (!window.BH_SETTINGS?.devMode) return;
        if (this.isPaused) {
          this.stepOnce = true;
        }
      });
      // Dev Mode runtime toggle (F9): updates settings, checkbox, dev panel visibility
      this.input.keyboard.on('keydown-F9', () => {
        const settings = window.BH_SETTINGS || (window.BH_SETTINGS = {});
        settings.devMode = !settings.devMode;
        try { localStorage.setItem('bh_settings', JSON.stringify(settings)); } catch(e) {}
        const cb = document.getElementById('devMode');
        if (cb) {
          cb.checked = !!settings.devMode;
          cb.dispatchEvent(new Event('input'));
        }
        // If we turn off Dev Mode while paused, hide overlay
        this.updatePauseOverlay();
        if (settings.devMode) {
          this.showDevHints();
          this.time.delayedCall(2000, () => { this.hideDevHints(); });
        } else {
          this.hideDevHints();
        }
      });
      // Quick help overlay (H)
      this.input.keyboard.on('keydown-H', () => {
        this.showHelpOverlay();
      });
      // Pause menu (Esc)
      this.input.keyboard.on('keydown-ESC', () => {
        this.togglePauseMenu();
      });
      // Timer event (handles periods and intermission)
      this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          if (!this.isGameActive || this.isPaused) return;
          this.gameTimer--;
          this.updateScoreboard();
          if (this.gameTimer <= 0) {
            if (this.period < this.totalPeriods) {
              this.isPaused = true;
              this.period++;
              // Apply updated period length from settings between periods
              this.periodDurationSec = (window.BH_SETTINGS?.periodLen) || this.periodDurationSec;
              this.gameTimer = this.periodDurationSec;
              this.showOverlay(`Intermission — Starting P${this.period}...`);
              this.time.delayedCall(2200, () => {
                this.hideOverlay();
                this.startFaceoff('center');
                this.isPaused = false;
              });
            } else {
              this.isGameActive = false;
              this.scoreText.setText("Final");
              logEvent(`Game Over! Final Score: ${this.teamA.name} ${this.teamA.goals} - ${this.teamB.goals} ${this.teamB.name}`);
            }
          }
        }
      });
      // Press SPACE to shoot if you have the puck
      this.input.keyboard.on('keydown-SPACE', () => {
        if (this.hasPuck && this.isGameActive && !this.isPaused) {
          this.attemptShot(this.hasPuck);
        }
      });
      // Opening faceoff
      this.startFaceoff('center');
      // Show Dev hints briefly if Dev Mode is enabled
      if (window.BH_SETTINGS?.devMode) {
        this.showDevHints();
        this.time.delayedCall(2500, () => { this.hideDevHints(); });
      }
    }

    update() {
      if (!this.isGameActive) return;
      if (this.isPaused) {
        if (window.BH_SETTINGS?.devMode && this.stepOnce) {
          this.stepOnce = false;
          this.doGameStep();
          this.frameCounter++;
          this.updatePauseOverlay();
        }
        return;
      }
      this.doGameStep();
      this.frameCounter++;
      // Update FPS counter
      if (this.fpsText) {
        const show = !!window.BH_SETTINGS?.devMode;
        this.fpsText.setVisible(show);
        if (show) {
          const fps = Math.round(this.game.loop.actualFps || 0);
          this.fpsText.setText(`${fps} FPS`);
        }
      }
    }

    doGameStep() {
      // Smoother player movement: add friction and velocity clamping
      this.teamA.players.concat(this.teamB.players).forEach(p => {
        if (p.container && p.container.body) {
          // light friction
          p.container.body.velocity.x *= 0.985;
          p.container.body.velocity.y *= 0.985;
          // Clamp max speed
          const maxSpeed = 300;
          if (Math.abs(p.container.body.velocity.x) > maxSpeed) {
            p.container.body.velocity.x = Math.sign(p.container.body.velocity.x) * maxSpeed;
          }
          if (Math.abs(p.container.body.velocity.y) > maxSpeed) {
            p.container.body.velocity.y = Math.sign(p.container.body.velocity.y) * maxSpeed;
          }
        }
      });
      // Smoother puck physics: add friction, velocity clamp, and bounce
      if (!this.hasPuck) {
        this.puck.body.velocity.x *= 0.9935;
        this.puck.body.velocity.y *= 0.9935;
        if (Math.abs(this.puck.body.velocity.x) > 400) {
          this.puck.body.velocity.x = Math.sign(this.puck.body.velocity.x) * 400;
        }
        if (Math.abs(this.puck.body.velocity.y) > 400) {
          this.puck.body.velocity.y = Math.sign(this.puck.body.velocity.y) * 400;
        }
        // Add slight random irregularity for realism (rare)
        if ((Math.abs(this.puck.body.velocity.x) > 120 || Math.abs(this.puck.body.velocity.y) > 120) && Phaser.Math.Between(0,5)===0) {
          this.puck.body.velocity.x += Phaser.Math.Between(-1,1);
          this.puck.body.velocity.y += Phaser.Math.Between(-1,1);
        }
        let vel = this.puck.body.velocity;
        let speed = Math.sqrt(vel.x*vel.x + vel.y*vel.y);
        this.puck.rotation += speed * 0.003;
      } else {
        this.puck.x = this.hasPuck.container.x;
        this.puck.y = this.hasPuck.container.y;
        this.puck.rotation = 0;
      }
      // Puck trail logic
      this.puckTrail.push({x: this.puck.x, y: this.puck.y, t: this.time.now});
        if (this.puckTrail.length > this.puckTrailMax) this.puckTrail.shift();
      // Team AI for both sides (Team A respects user-controlled index)
      this.updateTeamAI(this.teamA, this.teamB);
      this.updateTeamAI(this.teamB, this.teamA);
      // Goalie save attempts when puck is loose and heading to net
      if (!this.hasPuck) {
        this.tryGoalieSave(this.teamA);
        this.tryGoalieSave(this.teamB);
      }
      this.checkGoals();
      // Render puck trail after all updates
      this.renderPuckTrail();
      // Optional pass lane debug
      this.renderPassDebug();
      // Optional shot cone overlay
      this.renderShotCone();
      // Dev HUD labels
      this.updateDevHUDs();
  this.updateLinesWidget();
  this.updateChangeLinesButton();
      // Update username label to follow user-controlled player
      if (this.userNameLabel && this.teamA?.players?.length) {
        const aOnIce = this.teamA.players.filter(pp=>pp.onIce);
        const p = aOnIce[this.userControlledIndex % Math.max(1,aOnIce.length)];
        if (p?.container) {
          const shortName = (p.name || '').split(' ').slice(-1)[0] || p.name || 'Player';
          const role = p.role || (p.isDefense?'D':'F');
          const label = currentUsername ? `${currentUsername} · ${role} ${shortName}` : `${role} ${shortName}`;
          this.userNameLabel.setText(label);
          this.userNameLabel.setPosition(p.container.x, p.container.y - 28);
          this.userNameLabel.setVisible(true);
        } else {
          this.userNameLabel.setVisible(false);
        }
      }

      // Possession tracking
      if (this.hasPuck && this.hasPuck.team) {
        if (gameStats.possessionTeam !== this.hasPuck.team.name) {
          if (gameStats.possessionTeam && gameStats.possessionStart) {
            const elapsed = (this.time.now - gameStats.possessionStart) / 1000;
            if (gameStats.possessionTeam === this.teamA.name) gameStats.teamA.possession += elapsed;
            else if (gameStats.possessionTeam === this.teamB.name) gameStats.teamB.possession += elapsed;
          }
          gameStats.possessionTeam = this.hasPuck.team.name;
          gameStats.possessionStart = this.time.now;
        }
      }

      if (!this.isGameActive && !this.isPaused && this.gameTimer <= 0) {
        showSummaryScreen(this, this.teamA, this.teamB);
      }
    }

    updateChangeLinesButton() {
      const manual = (window.BH_SETTINGS?.lineChangesMode||'auto') === 'manual';
      if (this.changeLinesBtn) this.changeLinesBtn.setVisible(manual);
      if (this.changeLinesBtnB) this.changeLinesBtnB.setVisible(manual);
      if (!manual) return;
      // Team A state
      if (this.changeLinesBtn) {
        const ctxA = this.getTacticalContext(this.teamA);
        const safeA = !(ctxA.possession==='us' && ctxA.zone==='offensive');
        this.changeLinesBtn.setAlpha(safeA ? 1.0 : 0.5);
        this.changeLinesBtn.setText(safeA ? 'Change Lines' : 'Change Lines (wait)');
      }
      // Team B state
      if (this.changeLinesBtnB) {
        const ctxB = this.getTacticalContext(this.teamB);
        const safeB = !(ctxB.possession==='us' && ctxB.zone==='offensive');
        this.changeLinesBtnB.setAlpha(safeB ? 1.0 : 0.5);
        this.changeLinesBtnB.setText(safeB ? 'Change Lines' : 'Change Lines (wait)');
      }
    }

    updateLinesWidget() {
      if (!this.linesWidget) return;
      const fIdxA = (this.teamA.currentForwardLine||0)+1;
      const dIdxA = (this.teamA.currentDefensePair||0)+1;
      const fIdxB = (this.teamB.currentForwardLine||0)+1;
      const dIdxB = (this.teamB.currentDefensePair||0)+1;
      // Recommend change if elapsed > 1.25x line length or multiple players below 35% stamina
      const maxSec = (window.BH_SETTINGS?.lineLengthSec)||40;
      const elapsedA = (this.time.now - (this.teamA._lineStartTime||this.time.now))/1000;
      const tiredA = this.teamA.players.filter(p=>p.onIce && (p.stamina||100) < 35).length >= 2;
      const suggestA = elapsedA > maxSec*1.25 || tiredA;
      const markA = suggestA ? ' ⏱' : '';
      const elapsedB = (this.time.now - (this.teamB._lineStartTime||this.time.now))/1000;
      const tiredB = this.teamB.players.filter(p=>p.onIce && (p.stamina||100) < 35).length >= 2;
      const suggestB = elapsedB > maxSec*1.25 || tiredB;
      const markB = suggestB ? ' ⏱' : '';
      this.linesWidget.setText(`A F${fIdxA}/D${dIdxA}${markA}   |   B F${fIdxB}/D${dIdxB}${markB}`);
      this.linesWidget.setVisible(true);
    }

    updatePauseOverlay() {
      if (!this.pauseLabel) {
        this.pauseLabel = this.add.text(600, 100, 'PAUSED (Dev)', { fontSize: '26px', color: '#fff', backgroundColor: '#000', padding: {x:12,y:6} }).setOrigin(0.5);
        this.pauseLabel.setDepth(250);
      }
      const show = !!this.isPaused && !!window.BH_SETTINGS?.devMode;
      if (show) {
        const fc = this.frameCounter || 0;
        this.pauseLabel.setText(`PAUSED (Dev)  •  frame ${fc}`);
      }
      this.pauseLabel.setVisible(show);
    }

    // --- MyHockeyScene helpers ---
    renderPuckTrail() {
      if (!this.puckTrailGfx) {
        this.puckTrailGfx = this.add.graphics();
        this.puckTrailGfx.setDepth(1);
      }
      let g = this.puckTrailGfx;
      g.clear();
      if (!this.puckTrail || !this.puckTrail.length) return;
      for (let i = 0; i < this.puckTrail.length; i++) {
        let pt = this.puckTrail[i];
        let alpha = (i+1) / this.puckTrail.length * 0.5;
        let color = Phaser.Display.Color.Interpolate.ColorWithColor(
          {r:0, g:255, b:255},
          {r:255, g:0, b:255},
          this.puckTrail.length,
          i
        );
        let colInt = Phaser.Display.Color.GetColor(color.r, color.g, color.b);
        g.fillStyle(colInt, alpha);
        g.fillCircle(pt.x, pt.y, 10 - i*0.2);
      }
    }

    renderPassDebug() {
      if (!this.passDebugGfx) {
        this.passDebugGfx = this.add.graphics();
        this.passDebugGfx.setDepth(2);
      }
      const g = this.passDebugGfx;
      g.clear();
      if (!window.BH_SETTINGS?.showPassDebug) return;
      const carrier = this.hasPuck;
      if (!carrier || !carrier.team) return;
      const mates = carrier.team.players.filter(p => p !== carrier && p.container);
      const tol = (window.BH_SETTINGS?.passLaneTol) || 32;
      let bestTo = null;
      if (window.BH_SETTINGS?.smartPassing && this.debugBestPass && this.debugBestPass.from===carrier) {
        bestTo = this.debugBestPass.to;
      }
      mates.forEach(m => {
        // Compute min distance of each opponent to the segment to gauge difficulty
        const oppTeam = carrier.team.isTeamA ? this.teamB : this.teamA;
        const ax = carrier.container.x, ay = carrier.container.y;
        const bx = m.container.x, by = m.container.y;
        let minD = Infinity;
        for (const opp of oppTeam.players) {
          const d = this.pointToSegmentDistance(opp.container.x, opp.container.y, ax, ay, bx, by);
          if (d < minD) minD = d;
        }
        const open = minD >= tol;
        let color = open ? 0x00ff66 : 0xff3366; // default
        if (window.BH_SETTINGS?.passLaneDifficultyColors) {
          // red < tol, yellow near tol, green well above
          if (minD < tol) color = 0xff3366;
          else if (minD < tol * 1.5) color = 0xffd166; // yellow
          else color = 0x06d6a0; // green
        }
  const thick = (bestTo===m) ? 4 : 2;
  g.lineStyle(thick, color, 0.95);
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.strokePath();
        g.fillStyle(color, 0.9);
        g.fillCircle(bx, by, 4);
      });
    }

    renderShotCone() {
      if (!window.BH_SETTINGS?.showShotCone) return;
      if (!this.shotConeGfx) {
        this.shotConeGfx = this.add.graphics();
        this.shotConeGfx.setDepth(2);
      }
      const g = this.shotConeGfx;
      g.clear();
      const carrier = this.hasPuck;
      if (!carrier) return;
      const goalX = carrier.container.x < 600 ? 1150 : 50;
      const baseAngle = Phaser.Math.Angle.Between(carrier.container.x, carrier.container.y, goalX, 350);
      const skill = carrier.shotSkill || 50;
      const acc = (window.BH_SETTINGS?.shotAccuracy ?? 70);
      const spreadBaseDeg = 12 - Math.min(10, Math.floor(skill/10));
      const spreadFactor = 1.5 - (acc/100);
      const spread = Phaser.Math.DegToRad(Math.max(1.5, spreadBaseDeg * spreadFactor));
      const r = 160;
      const a1 = baseAngle - spread;
      const a2 = baseAngle + spread;
      const x = carrier.container.x, y = carrier.container.y;
      g.lineStyle(2, 0x66a3ff, 0.9);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a1)*r, y + Math.sin(a1)*r);
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a2)*r, y + Math.sin(a2)*r);
      g.strokePath();
      g.fillStyle(0x66a3ff, 0.15);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a1)*r, y + Math.sin(a1)*r);
      g.lineTo(x + Math.cos(a2)*r, y + Math.sin(a2)*r);
      g.closePath();
      g.fillPath();
    }

    createField() {
      this.physics.world.setBounds(50, 100, 1100, 500);
      let g = this.add.graphics();
      g.fillStyle(0x222222, 1);
      g.fillRect(0, 0, 1200, 700);
      g.lineStyle(4, 0xffffff, 1);
      g.strokeRoundedRect(50, 100, 1100, 500, 50);
      g.lineStyle(2, 0xff0000, 1);
      g.beginPath(); g.moveTo(600, 100); g.lineTo(600, 600); g.strokePath();
      g.lineStyle(2, 0x0000ff, 1);
      g.beginPath(); g.moveTo(350, 100); g.lineTo(350, 600); g.strokePath();
      g.beginPath(); g.moveTo(850, 100); g.lineTo(850, 600); g.strokePath();
      g.lineStyle(2, 0xffffff, 1);
      g.strokeRect(50, 250, 100, 200);
      g.strokeRect(1050, 250, 100, 200);
    }

    createTeamPlayers(team) {
      const baseX = team.isTeamA ? 300 : 900;
      const baseY = 350;
      // Build lines: 3 forward lines (LW-C-RW) and 2 D pairs (LD-RD)
      const F = team.players.filter(p=>!p.isDefense);
      const D = team.players.filter(p=>p.isDefense);
      // Ensure roles within each line
      const roleF = ['LW','C','RW'];
      const roleD = ['LD','RD'];
      team.lines = { forwards: [], defense: [] };
      for (let i=0; i<Math.min(3, Math.floor(F.length/3)); i++) {
        const seg = F.slice(i*3, i*3+3);
        seg.forEach((p, idx)=> p.role = roleF[idx] || 'F');
        team.lines.forwards.push(seg);
      }
      for (let i=0; i<Math.min(2, Math.floor(D.length/2)); i++) {
        const seg = D.slice(i*2, i*2+2);
        seg.forEach((p, idx)=> p.role = roleD[idx] || 'D');
        team.lines.defense.push(seg);
      }
      // If not enough, fallback assign first 3F and 2D roles
      if (!team.lines.forwards.length && F.length) {
        const seg = F.slice(0, Math.min(3, F.length));
        seg.forEach((p, idx)=> p.role = roleF[idx] || 'F');
        team.lines.forwards.push(seg);
      }
      if (!team.lines.defense.length && D.length) {
        const seg = D.slice(0, Math.min(2, D.length));
        seg.forEach((p, idx)=> p.role = roleD[idx] || 'D');
        team.lines.defense.push(seg);
      }
      team.currentForwardLine = 0;
      team.currentDefensePair = 0;
      const placeSkater = (p) => {
        let x, y;
        if (!p.isDefense) {
          x = baseX + (p.role==='C'?0:(p.role==='LW'?-20:20));
          y = baseY + (p.role==='C'?0:(p.role==='LW'?-60:60));
        } else {
          x = team.isTeamA ? 200 : 1000;
          y = baseY + (p.role==='LD'?-40:40);
        }
        const cont = this.createPlayerContainer(x, y, team.color, p.role || (p.isDefense?"D":"F"));
        p.container = cont;
        p.originalPosition = { x, y };
        p.team = team;
        p.stamina = 100;
        p.onIce = true;
        // Dev HUD label (role + energy), toggled in Dev Mode
        p.devHud = this.add.text(x, y - 36, '', { fontSize: '12px', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
        p.devHud.setDepth(5);
        p.devHud.setVisible(false);
        // Dev stamina bar
        p.stamBg = this.add.rectangle(x, y + 22, 30, 4, 0x000000, 0.6).setOrigin(0.5);
        p.stamFill = this.add.rectangle(x, y + 22, 28, 3, 0x00ff88, 0.9).setOrigin(0.5);
        p.stamBg.setDepth(4);
        p.stamFill.setDepth(4);
        p.stamBg.setVisible(false);
        p.stamFill.setVisible(false);
      };
      // Spawn current on-ice units
      const onIce = [];
      (team.lines.forwards[team.currentForwardLine] || []).forEach(p=>onIce.push(p));
      (team.lines.defense[team.currentDefensePair] || []).forEach(p=>onIce.push(p));
      onIce.forEach(placeSkater);
      // Bench the rest without containers yet
      team.players.forEach(p => {
        if (!onIce.includes(p)) {
          p.onIce = false;
        }
      });
      // Goalie
      const gx = team.isTeamA ? 100 : 1100;
      const gy = 350;
      const gCont = this.createPlayerContainer(gx, gy, 0xffffff, "G");
      team.goalie.container = gCont;
      team.goalie.originalPosition = { x: gx, y: gy };
      team.goalie.team = team;
      // Line change timers
      team._lineStartTime = this.time.now;
    }

    createPlayerContainer(x, y, color, labelText) {
      let key = 'player_' + color;
      if (!this.textures.exists(key)) {
        let gfx = this.make.graphics({x:0, y:0, add:false});
        gfx.fillStyle(color, 1);
        gfx.fillCircle(16, 16, 16);
        gfx.lineStyle(2, 0x000000);
        gfx.strokeCircle(16, 16, 16);
        gfx.generateTexture(key, 32, 32);
        gfx.destroy();
      }
      let sprite = this.add.sprite(0, 0, key);
      sprite.setScale(1);
      let txt = this.add.text(0, -22, labelText, {
        fontSize: '14px', color: '#fff', fontStyle: 'bold', stroke: '#000', strokeThickness: 2
      }).setOrigin(0.5);
      let container = this.add.container(x, y, [sprite, txt]);
      this.physics.add.existing(container);
      container.body.setCircle(16);
      container.body.setCollideWorldBounds(true);
      container.playerSprite = sprite;
      return container;
    }

    createPuck() {
      this.puck = this.add.graphics();
      this.puck.x = 600;
      this.puck.y = 350;
      this.puck.fillStyle(0x000000);
      this.puck.lineStyle(2, 0xffffff);
      this.puck.fillCircle(0, 0, 8);
      this.puck.strokeCircle(0, 0, 8);
      this.physics.add.existing(this.puck);
      this.puck.body.setCircle(8);
      this.puck.body.setCollideWorldBounds(true);
      this.puck.body.setBounce(1,1);
      this.puck.body.setVelocity(0,0);
    }

    createUI() {
      this.scoreText = this.add.text(600, 60, "", {
        fontSize: "28px", fill: "#fff", backgroundColor: "#000",
        padding: { x: 20, y: 10 }
      }).setOrigin(0.5);
    }

    updateUserLabel() {
      if (!this.userNameLabel) return;
      this.userNameLabel.setText(currentUsername || '');
    }

    updateScoreboard() {
      this.scoreText.setText(
        `P${this.period}  ${this.teamA.name}: ${this.teamA.goals}  —  ${this.gameTimer}s  —  ${this.teamB.name}: ${this.teamB.goals}`
      );
    }

    updateDevHUDs() {
      const show = !!window.BH_SETTINGS?.devMode;
      const updateOne = (p) => {
        if (!p.devHud || !p.container) return;
        const energy = Math.round(p.stamina || 0);
        const role = p.role || (p.isDefense ? 'D' : 'F');
        p.devHud.setPosition(p.container.x, p.container.y - 36);
        p.devHud.setText(`${role}  E:${energy}`);
        const col = energy > 66 ? '#00ff88' : energy > 33 ? '#ffd166' : '#ff4d4d';
        p.devHud.setColor(col);
        p.devHud.setVisible(show);
        // Stamina bars
        if (p.stamBg && p.stamFill) {
          p.stamBg.setPosition(p.container.x, p.container.y + 22);
          p.stamFill.setPosition(p.container.x, p.container.y + 22);
          const w = Phaser.Math.Clamp((energy/100) * 28, 1, 28);
          p.stamFill.width = w;
          const c = energy > 66 ? 0x00ff88 : energy > 33 ? 0xffd166 : 0xff4d4d;
          p.stamFill.fillColor = c;
          p.stamBg.setVisible(show);
          p.stamFill.setVisible(show);
        }
      };
      this.teamA.players.forEach(updateOne);
      this.teamB.players.forEach(updateOne);
    }

    // --- AI and gameplay helpers ---
    updateTeamAI(myTeam, oppTeam) {
      const context = this.getTacticalContext(myTeam);
      // Separation to avoid bunching
      this.applySeparation(myTeam);
      myTeam.players.filter(p=>p.onIce).forEach((p, idx) => {
        if (!p.container) return;
        // Do not override user-controlled player on Team A
        if (myTeam.isTeamA) {
          const aOnIce = myTeam.players.filter(pp=>pp.onIce);
          if (idx === this.userControlledIndex) return;
        }
        if (this.hasPuck === p) {
          this.puckCarrierBehavior(p, context);
        } else {
          const target = this.roleTargetPosition(p, context);
          this.movePlayerTowards(p, target.x, target.y, (p.speed||200) * this.staminaFactor(p));
        }
      });
      this.defendGoal(myTeam.goalie);
      // Auto line change by time / stamina
      const mode = (window.BH_SETTINGS?.lineChangesMode)||'auto';
      if (mode === 'auto') {
        const maxSec = (window.BH_SETTINGS?.lineLengthSec)||40;
        const elapsed = (this.time.now - (myTeam._lineStartTime||this.time.now)) / 1000;
        const tired = myTeam.players.filter(p=>p.onIce).some(p => (p.stamina||100) < 40);
        if (elapsed > maxSec || tired) {
          // Prefer changes when we don't have clear possession in O-zone
          const ctx = this.getTacticalContext(myTeam);
          const safe = !(ctx.possession==='us' && ctx.zone==='offensive');
          if (safe) this.requestLineChange(myTeam);
        }
      }
    }

    requestLineChange(team) {
      // Swap to next lines
      const fCount = Math.max(1, team.lines.forwards.length || 0);
      const dCount = Math.max(1, team.lines.defense.length || 0);
      team.currentForwardLine = (team.currentForwardLine + 1) % fCount;
      team.currentDefensePair = (team.currentDefensePair + 1) % dCount;
      // Remove current on-ice containers
      team.players.filter(p=>p.onIce).forEach(p => {
        p.onIce = false;
        if (p.container) { p.container.destroy(); p.container = null; }
        if (p.devHud) { p.devHud.destroy(); p.devHud = null; }
        if (p.stamBg) { p.stamBg.destroy(); p.stamBg = null; }
        if (p.stamFill) { p.stamFill.destroy(); p.stamFill = null; }
      });
      // Place new on-ice units
      const baseX = team.isTeamA ? 300 : 900;
      const baseY = 350;
      const placeSkater = (p) => {
        let x, y;
        if (!p.isDefense) {
          x = baseX + (p.role==='C'?0:(p.role==='LW'?-20:20));
          y = baseY + (p.role==='C'?0:(p.role==='LW'?-60:60));
        } else {
          x = team.isTeamA ? 200 : 1000;
          y = baseY + (p.role==='LD'?-40:40);
        }
        const cont = this.createPlayerContainer(x, y, team.color, p.role || (p.isDefense?"D":"F"));
        p.container = cont;
        p.originalPosition = { x, y };
        p.onIce = true;
        // Dev HUD
        p.devHud = this.add.text(x, y - 36, '', { fontSize: '12px', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
        p.devHud.setDepth(5);
        p.devHud.setVisible(false);
        // Dev stamina bar
        p.stamBg = this.add.rectangle(x, y + 22, 30, 4, 0x000000, 0.6).setOrigin(0.5);
        p.stamFill = this.add.rectangle(x, y + 22, 28, 3, 0x00ff88, 0.9).setOrigin(0.5);
        p.stamBg.setDepth(4);
        p.stamFill.setDepth(4);
        p.stamBg.setVisible(false);
        p.stamFill.setVisible(false);
      };
      const onIce = [];
      (team.lines.forwards[team.currentForwardLine] || []).forEach(p=>onIce.push(p));
      (team.lines.defense[team.currentDefensePair] || []).forEach(p=>onIce.push(p));
      onIce.forEach(placeSkater);
      team._lineStartTime = this.time.now;
      // Reset user control index to 0 within on-ice set
      if (team.isTeamA) this.userControlledIndex = 0;
      // Toast notify
      this.showLineChangeToast(team);
    }

    staminaFactor(player) {
      // Simple stamina: declines when moving fast, regens when idle
      const v = player.container.body.velocity;
      const spd = Math.hypot(v.x, v.y);
      if (spd > (player.speed||200)*0.6) player.stamina = Math.max(0, player.stamina - 0.08);
      else player.stamina = Math.min(100, player.stamina + 0.12);
      const factor = 0.7 + 0.3 * (player.stamina/100);
      return factor;
    }

    getTacticalContext(team) {
      const hasPuckTeam = this.hasPuck?.team || null;
      const possession = hasPuckTeam ? (hasPuckTeam === team ? 'us' : 'them') : 'loose';
      const puckX = this.puck.x, puckY = this.puck.y;
      const attackingRight = team.isTeamA; // Team A attacks right by default
      const zone = attackingRight ? (puckX<400?'defensive':(puckX<800?'neutral':'offensive'))
                                  : (puckX>800?'defensive':(puckX>400?'neutral':'offensive'));
      const oppNetX = team.isTeamA ? 1150 : 50;
      const ourNetX = team.isTeamA ? 100 : 1100;
      const blueOur = team.isTeamA ? 350 : 850;
      const blueOpp = team.isTeamA ? 850 : 350;
      return { possession, zone, puckX, puckY, oppNetX, ourNetX, blueOur, blueOpp, attackingRight };
    }

    roleTargetPosition(player, ctx) {
      const yTop = 250, yMid = 350, yBot = 450;
      const pointX = ctx.attackingRight ? ctx.blueOpp + 10 : ctx.blueOpp - 10;
      const offHashX = ctx.attackingRight ? ctx.oppNetX - 180 : ctx.oppNetX + 180;
      const neutralX = ctx.attackingRight ? 600 + 40 : 600 - 40;
      const defX = ctx.attackingRight ? ctx.blueOur - 60 : ctx.blueOur + 60;
      const jitter = (min,max)=>Phaser.Math.Between(min,max);
      const role = player.role || (player.isDefense?'D':'F');
      if (window.BH_SETTINGS?.breakoutPlays && ctx.possession==='us' && ctx.zone==='defensive') {
        const wallX = ctx.attackingRight ? ctx.blueOur - 20 : ctx.blueOur + 20;
        if (role==='LD') return { x: ctx.ourNetX + (ctx.attackingRight? 40 : -40), y: yMid + jitter(-20,20) };
        if (role==='RD') return { x: defX - (ctx.attackingRight? 30 : -30), y: yTop + jitter(-10,10) };
        if (role==='LW') return { x: wallX, y: yTop + jitter(-20,10) };
        if (role==='RW') return { x: wallX, y: yBot + jitter(-10,20) };
        if (role==='C')  return { x: defX - 20, y: yMid + jitter(-12,12) };
      }
      if (ctx.possession === 'us') {
        if (ctx.zone === 'offensive') {
          if (role==='LW') return { x: offHashX + jitter(-20,20), y: yTop + jitter(-20,20) };
          if (role==='RW') return { x: offHashX + jitter(-20,20), y: yBot + jitter(-20,20) };
          if (role==='C')  return { x: offHashX + jitter(-40,40), y: yMid + jitter(-30,30) };
          if (role==='LD') return { x: pointX + jitter(-20,10),   y: yTop + jitter(-20,20) };
          if (role==='RD') return { x: pointX + jitter(-20,10),   y: yBot + jitter(-20,20) };
        } else if (ctx.zone === 'neutral') {
          if (role==='LW') return { x: neutralX + jitter(-40,10), y: yTop };
          if (role==='RW') return { x: neutralX + jitter(-40,10), y: yBot };
          if (role==='C')  return { x: neutralX + jitter(-40,10), y: yMid };
          if (role==='LD') return { x: defX, y: yTop };
          if (role==='RD') return { x: defX, y: yBot };
        } else { // defensive
          if (role==='LD') return { x: defX - 40, y: yTop + 20 };
          if (role==='RD') return { x: defX - 40, y: yBot - 20 };
          if (role==='C')  return { x: defX - 10, y: yMid };
          if (role==='LW') return { x: defX - 20, y: yTop };
          if (role==='RW') return { x: defX - 20, y: yBot };
        }
      } else if (ctx.possession === 'them') {
        // Backcheck/defensive shape
        if (ctx.zone === 'offensive') {
          // Puck in O-zone but they have it => forecheck
          if (role==='LW' || role==='RW') {
            return { x: ctx.puckX + (role==='LW'?-40:40), y: ctx.puckY + (role==='LW'?-20:20) };
          }
          if (role==='C') return { x: ctx.puckX - (ctx.attackingRight?60:-60), y: yMid };
          if (role==='LD') return { x: pointX, y: yTop };
          if (role==='RD') return { x: pointX, y: yBot };
        } else {
          // Neutral/defensive: collapse to slot and cover lanes
          if (role==='LD') return { x: defX - 40, y: yTop + 10 };
          if (role==='RD') return { x: defX - 40, y: yBot - 10 };
          if (role==='C')  return { x: defX - 10, y: yMid };
          if (role==='LW') return { x: defX - 20, y: yTop };
          if (role==='RW') return { x: defX - 20, y: yBot };
        }
      } else { // loose puck
        // Closest forward pressures, others support lanes
        const isForward = !player.isDefense;
        if (isForward) {
          const d = Phaser.Math.Distance.Between(player.container.x, player.container.y, ctx.puckX, ctx.puckY);
          if (d < 220) return { x: ctx.puckX, y: ctx.puckY };
          if (player.role==='LW') return { x: neutralX, y: yTop };
          if (player.role==='RW') return { x: neutralX, y: yBot };
          return { x: neutralX, y: yMid };
        } else {
          return { x: defX, y: player.role==='LD'?yTop:yBot };
        }
      }
      // Fallback: original position
      return { x: player.originalPosition.x, y: player.originalPosition.y };
    }

    applySeparation(team) {
      const sepDist = 36;
      for (let i=0;i<team.players.length;i++) {
        for (let j=i+1;j<team.players.length;j++) {
          const a = team.players[i], b = team.players[j];
          const dx = a.container.x - b.container.x;
          const dy = a.container.y - b.container.y;
          const d2 = dx*dx + dy*dy;
          if (d2 > 0 && d2 < sepDist*sepDist) {
            const d = Math.sqrt(d2);
            const nx = dx/d, ny = dy/d;
            a.container.body.velocity.x += nx*20;
            a.container.body.velocity.y += ny*20;
            b.container.body.velocity.x -= nx*20;
            b.container.body.velocity.y -= ny*20;
          }
        }
      }
    }

    puckCarrierBehavior(player, ctx) {
      // Choose lane based on role and pressure, drive wide then cut to net
      const laneY = player.role==='LW' ? 270 : (player.role==='RW' ? 430 : 350);
      const advanceX = ctx.attackingRight ? Math.max(this.puck.x, ctx.blueOpp + 40) : Math.min(this.puck.x, ctx.blueOpp - 40);
      const targetX = ctx.attackingRight ? Math.min(ctx.oppNetX - 80, advanceX + 60) : Math.max(ctx.oppNetX + 80, advanceX - 60);
      const targetY = Phaser.Math.Linear(this.puck.y, laneY, 0.2);
      this.movePlayerTowards(player, targetX, targetY, (player.speed||200) * this.staminaFactor(player));
      // Decision: pass if a teammate is clearly open, shoot if in slot
      const distToNet = Phaser.Math.Distance.Between(player.container.x, player.container.y, ctx.oppNetX, 350);
      const inSlot = distToNet < 160;
      if (inSlot && Phaser.Math.Between(0,100) < 25) {
        this.attemptShot(player);
        return;
      }
      let mate = null;
      if (window.BH_SETTINGS?.smartPassing) {
        const best = this.getBestPassTarget(player, player.team.players, ctx);
        this.debugBestPass = best && best.mate ? { from: player, to: best.mate } : null;
        mate = best && best.score > 0.5 ? best.mate : null;
      } else {
        mate = this.findOpenTeammate(player, player.team.players);
      }
      if (mate && this.isPassOpen(player, mate)) {
        const angleToMate = Math.abs(Phaser.Math.Angle.Between(player.container.x, player.container.y, mate.container.x, mate.container.y));
        const basePass = inSlot ? 10 : 22;
        const scaled = Math.floor(basePass * ((window.BH_SETTINGS?.aiPassFreqPct || 100)/100));
        if (Phaser.Math.Between(0,100) < scaled || (angleToMate < 1.0 && Phaser.Math.Between(0,100) < 40)) {
          this.passPuck(player, mate);
        }
      }
    }

    isPassOpen(from, to) {
      const oppTeam = from.team.isTeamA ? this.teamB : this.teamA;
      const ax = from.container.x, ay = from.container.y;
      const bx = to.container.x, by = to.container.y;
      const maxBlockDist = (window.BH_SETTINGS?.passLaneTol) || 32;
      for (const opp of oppTeam.players) {
        const px = opp.container.x, py = opp.container.y;
        const d = this.pointToSegmentDistance(px, py, ax, ay, bx, by);
        if (d < maxBlockDist) return false;
      }
      return true;
    }

    pointToSegmentDistance(px, py, x1, y1, x2, y2) {
      const vx = x2 - x1, vy = y2 - y1;
      const wx = px - x1, wy = py - y1;
      const c1 = vx*wx + vy*wy;
      if (c1 <= 0) return Math.hypot(px - x1, py - y1);
      const c2 = vx*vx + vy*vy;
      if (c2 <= c1) return Math.hypot(px - x2, py - y2);
      const b = c1 / c2;
      const bx2 = x1 + b*vx, by2 = y1 + b*vy;
      return Math.hypot(px - bx2, py - by2);
    }

    minLaneDistance(from, to, oppTeam) {
      const ax = from.container.x, ay = from.container.y;
      const bx = to.container.x, by = to.container.y;
      let minD = Infinity;
      for (const opp of oppTeam.players) {
        const d = this.pointToSegmentDistance(opp.container.x, opp.container.y, ax, ay, bx, by);
        if (d < minD) minD = d;
      }
      return minD;
    }

    getBestPassTarget(carrier, teammates, ctx) {
      const passRange = (window.BH_SETTINGS?.passRange) || 300;
      const tol = (window.BH_SETTINGS?.passLaneTol) || 32;
      const oppTeam = carrier.team.isTeamA ? this.teamB : this.teamA;
      let best = { mate: null, score: -1, minD: 0 };
      for (const m of teammates) {
        if (m === carrier || !m.container) continue;
        const d = Phaser.Math.Distance.Between(carrier.container.x, carrier.container.y, m.container.x, m.container.y);
        if (d > passRange) continue;
        const minD = this.minLaneDistance(carrier, m, oppTeam);
        const openness = Phaser.Math.Clamp(minD / tol, 0, 2);
        const passSkill = (m.passSkill||50)/100;
        const dx = (ctx.attackingRight ? (m.container.x - carrier.container.x) : (carrier.container.x - m.container.x));
        const progress = Phaser.Math.Clamp(dx / 200, -1, 1);
        const mid = 185; const width = 120;
        const distScore = Math.max(0, 1 - Math.abs(d - mid)/width);
        const raw = 0.55*openness + 0.2*progress + 0.15*distScore + 0.1*passSkill;
        if (raw > best.score) best = { mate: m, score: raw, minD };
      }
      return best;
    }

    decideMovement(player, isOffensive) {
      let dist = Phaser.Math.Distance.Between(
        player.container.x, player.container.y,
        this.puck.x, this.puck.y
      );
      if (!this.hasPuck && dist < 400) {
        this.chasePuck(player, isOffensive);
      } else {
        this.maintainPosition(player);
      }
    }

    chasePuck(player, canCrossCenter) {
      const px = this.puck.x;
      const isTeamA = player.team.isTeamA;
      if (!canCrossCenter) {
        if (isTeamA && px>600) {
          this.movePlayerClamped(player, { x: 600, y: this.puck.y });
          return;
        }
        if (!isTeamA && px<600) {
          this.movePlayerClamped(player, { x: 600, y: this.puck.y });
          return;
        }
      }
      this.movePlayerTowards(player, this.puck.x, this.puck.y, player.speed);
    }

    movePlayerClamped(player, target) {
      this.movePlayerTowards(player, target.x, target.y, player.speed);
    }

    movePlayerTowards(player, tx, ty, spd) {
      const body = player.container.body;
      const angle = Phaser.Math.Angle.Between(player.container.x, player.container.y, tx, ty);
      const vx = Math.cos(angle) * spd;
      const vy = Math.sin(angle) * spd;
      // Smooth velocity interpolation to reduce jitter
      const lerp = 0.25;
      body.setVelocity(
        body.velocity.x + (vx - body.velocity.x) * lerp,
        body.velocity.y + (vy - body.velocity.y) * lerp
      );
      if (player.container.playerSprite) {
        player.container.playerSprite.rotation = angle + Phaser.Math.Between(-0.06, 0.06);
      }
    }

    handlePuckCarrier(player) {
      let netX = player.team.isTeamA ? 1050 : 50;
      this.movePlayerTowards(player, netX, 350, player.speed);
      let distToNet = Phaser.Math.Distance.Between(player.container.x, player.container.y, netX, 350);
      if (distToNet < 120) {
        if (Phaser.Math.Between(1,100) < 30) {
          this.attemptShot(player);
        }
        return;
      }
      if (Phaser.Math.Between(1,100) < 5) {
        let mate = this.findOpenTeammate(player, player.team.players);
        if (mate) this.passPuck(player, mate);
      }
      if (Phaser.Math.Between(1,100) < 5) {
        this.attemptShot(player);
      }
    }

    maintainPosition(player) {
      let dist = Phaser.Math.Distance.Between(
        player.container.x, player.container.y,
        player.originalPosition.x, player.originalPosition.y
      );
      if (dist > 50) {
        this.movePlayerTowards(player, player.originalPosition.x, player.originalPosition.y, (player.speed||200)*0.3);
      } else {
        player.container.body.setVelocity(0,0);
        if (player.container.playerSprite) {
          player.container.playerSprite.rotation = 0;
        }
      }
    }

    defendGoal(goalie) {
      let gx = goalie.container.x, gy = goalie.container.y;
      let py = this.puck.y;
      const maxY = 80;
      let targetY = Phaser.Math.Clamp(py, goalie.originalPosition.y - maxY, goalie.originalPosition.y + maxY);
      let dy = targetY - gy;
      let spd = (goalie.speed||120)*0.4;
      if (Math.abs(dy)>5) {
        goalie.container.body.setVelocityY(dy>0 ? spd : -spd);
      } else {
        goalie.container.body.setVelocityY(0);
      }
    }

    tryGoalieSave(team) {
      const goalie = team.goalie;
      const netLeft = team.isTeamA; // Team A net on left
      const zoneX = netLeft ? 160 : 1040;
      const nearNet = netLeft ? (this.puck.x < zoneX) : (this.puck.x > zoneX);
      if (!nearNet) return;
      const vx = this.puck.body.velocity.x;
      const towardNet = netLeft ? (vx < -80) : (vx > 80);
      if (!towardNet) return;
      const dToGoalie = Phaser.Math.Distance.Between(goalie.container.x, goalie.container.y, this.puck.x, this.puck.y);
      if (dToGoalie > 110) return;
      const puckSpeed = Math.hypot(this.puck.body.velocity.x, this.puck.body.velocity.y);
  let base = 55 + (goalie.speed||120)*0.05 - Math.min(30, (puckSpeed-300)/10);
  const diff = (window.BH_SETTINGS?.goalieDiffPct || 100)/100;
  base *= diff;
  const chance = Phaser.Math.Clamp(base, 10, 85);
      if (Phaser.Math.Between(0,100) <= chance) {
        // Deflect puck away from net area
        const deflectX = netLeft? goalie.container.x + 140 : goalie.container.x - 140;
        const deflectY = goalie.container.y + Phaser.Math.Between(-90,90);
        const outAngle = Phaser.Math.Angle.Between(this.puck.x, this.puck.y, deflectX, deflectY);
        const newSpeed = Math.max(260, puckSpeed * 0.7);
        this.puck.body.setVelocity(Math.cos(outAngle)*newSpeed, Math.sin(outAngle)*newSpeed);
        if (team.isTeamA) gameStats.teamA.saves++; else gameStats.teamB.saves++;
        logEvent(`${goalie.name} makes a save!`);
      }
    }

    findOpenTeammate(carrier, teammates) {
      const passRange = (window.BH_SETTINGS?.passRange) || 300;
      let possible = teammates.filter(p => p !== carrier && p.container);
      possible = possible.filter(p => {
        let d = Phaser.Math.Distance.Between(carrier.container.x, carrier.container.y, p.container.x, p.container.y);
        return d < passRange;
      });
      if (!possible.length) return null;
      possible.sort((a,b)=>(b.passSkill||50)-(a.passSkill||50));
      return possible[0];
    }

    passPuck(carrier, target) {
      if (this.hasPuck !== carrier) return;
      logEvent(`${carrier.name} passes to ${target.name}`);
      if (sounds.pass) sounds.pass.play();
  else this.playTone('pass');
      if (carrier.container.playerSprite) {
        this.tweens.add({
          targets: carrier.container.playerSprite,
          scale: 1.3,
          duration: 120,
          yoyo: true,
          repeat: 0
        });
      }
      let angle = Phaser.Math.Angle.Between(
        carrier.container.x, carrier.container.y,
        target.container.x, target.container.y
      );
      let speed = 300 + (carrier.passSkill||50);
      this.puck.body.setVelocity(Math.cos(angle)*speed, Math.sin(angle)*speed);
      this.hasPuck = null;
      if (carrier.team.isTeamA) gameStats.teamA.passes++;
      else gameStats.teamB.passes++;
  // Count assists if target scores soon
  const windowMs = (window.BH_SETTINGS?.assistWindow) || 3000;
  target._lastPassTime = this.time.now;
  target._assistWindowMs = windowMs;
    }

    attemptShot(player, opts) {
      if (this.hasPuck !== player) return;
      logEvent(`${player.name} takes a shot!`);
  if (sounds.shot) sounds.shot.play();
  else this.playTone('shot');
      if (player.container.playerSprite) {
        this.tweens.add({
          targets: player.container.playerSprite,
          scale: 1.4,
          duration: 100,
          yoyo: true,
          repeat: 0
        });
      }
  let goalX = player.container.x<600 ? 1150 : 50;
  let baseAngle = Phaser.Math.Angle.Between(player.container.x, player.container.y, goalX, 350);
  const skill = player.shotSkill || 50;
  const baseAcc = (window.BH_SETTINGS?.shotAccuracy ?? 70);
  const accBonus = Math.max(0, Math.min(30, (opts && opts.accBonus) ? opts.accBonus : 0));
  const accSetting = Math.min(100, baseAcc + accBonus);
  const spreadBaseDeg = 12 - Math.min(10, Math.floor(skill/10));
  const spreadFactor = 1.5 - (accSetting/100); // higher accuracy => tighter spread
  const spread = Phaser.Math.DegToRad(Math.max(1.5, spreadBaseDeg * spreadFactor));
  const angle = baseAngle + Phaser.Math.FloatBetween(-spread, spread);
  const powerPct = (window.BH_SETTINGS?.shotPowerPct || 100)/100;
  let shotSpeed = (360 + skill) * powerPct;
  this.puck.body.setVelocity(Math.cos(angle)*shotSpeed, Math.sin(angle)*shotSpeed);
      this.hasPuck = null;
      if (player.team.isTeamA) gameStats.teamA.shots++;
      else gameStats.teamB.shots++;
    }

    checkGoals() {
      if (this.puck.x<50 && this.puck.y>250 && this.puck.y<450) {
        this.teamB.goals++;
        this.handleGoalScored(this.teamB);
      }
      else if (this.puck.x>1150 && this.puck.y>250 && this.puck.y<450) {
        this.teamA.goals++;
        this.handleGoalScored(this.teamA);
      }
      // Track steals only here; saves are counted in tryGoalieSave()
      // Track steals: if puck changes possession
      if (this.hasPuck && this.hasPuck.team) {
        if (gameStats.possessionTeam && gameStats.possessionTeam !== this.hasPuck.team.name) {
          if (this.hasPuck.team.isTeamA) gameStats.teamA.steals++;
          else gameStats.teamB.steals++;
        }
      }
  this.updateScoreboard();
    }

    handleGoalScored(scoringTeam) {
      this.isGameActive = false;
      logEvent(`GOAL!!! ${scoringTeam.name} scored!`);
  if (sounds.goal) sounds.goal.play();
  else this.playTone('goal');
      // Score flash
      this.tweens.add({
        targets: this.scoreText,
        backgroundColor: '#ff0',
        duration: 200,
        yoyo: true,
        repeat: 4,
        onComplete: () => {
          this.scoreText.setBackgroundColor('#000');
        }
      });
      // Particle celebration
      let emitter = null;
      if (this.textures?.exists?.('goalParticle')) {
        emitter = this.add.particles(0, 0, 'goalParticle', {
        x: { min: 400, max: 800 },
        y: { min: 200, max: 400 },
        speed: { min: 100, max: 300 },
        angle: { min: 0, max: 360 },
        scale: { start: 1, end: 0 },
        lifespan: 800,
        quantity: 40,
        blendMode: 'ADD'
        });
        this.time.delayedCall(1200, () => { emitter && emitter.stop && emitter.stop(); });
      } else {
        this.spawnGoalConfetti();
      }
      this.tweens.add({
        targets: this.scoreText,
        backgroundColor: "#0f0",
        duration: 200,
        yoyo: true,
        repeat: 4,
        onComplete: () => {
          this.scoreText.setBackgroundColor("#000");
        }
      });
      this.time.addEvent({
        delay: 2000,
        callback: () => {
          this.resetPositions(this.teamA);
          this.resetPositions(this.teamB);
          this.puck.x=600; this.puck.y=350;
          this.puck.body.setVelocity(0,0);
          this.hasPuck = null;
          this.isGameActive = true;
        }
      });
      // Check for assist
      let scoringTeamStats = scoringTeam.isTeamA ? gameStats.teamA : gameStats.teamB;
      let lastPasser = null;
      scoringTeam.players.forEach(p => {
        const win = p._assistWindowMs || 3000;
        if (p._lastPassTime && this.time.now - p._lastPassTime < win) {
          scoringTeamStats.assists++;
          lastPasser = p.name;
          p._lastPassTime = null;
          p._assistWindowMs = null;
        }
      });
    }

    resetPositions(team) {
      team.players.filter(p=>p.onIce && p.container).forEach(p => {
        p.container.x = p.originalPosition.x;
        p.container.y = p.originalPosition.y;
        p.container.body.setVelocity(0,0);
      });
      team.goalie.container.x = team.goalie.originalPosition.x;
      team.goalie.container.y = team.goalie.originalPosition.y;
      team.goalie.container.body.setVelocity(0,0);
    }

    // --- Faceoff and overlays ---
    startFaceoff(kind) {
      const cx = 600, cy = 350;
      this.placeFaceoffPositions(this.teamA, true, cx, cy);
      this.placeFaceoffPositions(this.teamB, false, cx, cy);
      this.puck.x = cx; this.puck.y = cy;
      this.puck.body.setVelocity(0,0);
      this.hasPuck = null;
      this.isPaused = true;
      this.showOverlay('Faceoff');
      this.time.delayedCall(1200, () => {
        this.hideOverlay();
        const v = 160;
        const ang = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
        this.puck.body.setVelocity(Math.cos(ang)*v, Math.sin(ang)*v);
        this.isPaused = false;
      });
    }

    placeFaceoffPositions(team, isLeft, cx, cy) {
      const dir = isLeft ? -1 : 1;
      const spots = {
        'C': { x: cx + dir*24, y: cy },
        'LW': { x: cx + dir*90, y: cy - 50 },
        'RW': { x: cx + dir*90, y: cy + 50 },
        'LD': { x: cx + dir*160, y: cy - 40 },
        'RD': { x: cx + dir*160, y: cy + 40 }
      };
      team.players.filter(p=>p.onIce && p.container).forEach(p => {
        const r = p.role || (p.isDefense? 'D': 'F');
        const s = spots[r] || { x: cx + dir*140, y: cy };
        p.container.x = s.x; p.container.y = s.y;
        p.container.body.setVelocity(0,0);
      });
      team.goalie.container.x = isLeft ? 100 : 1100;
      team.goalie.container.y = 350;
      team.goalie.container.body.setVelocity(0,0);
    }

    showOverlay(text) {
      if (!this.overlay) {
        this.overlay = this.add.text(600, 120, text, { fontSize: '28px', color: '#fff', backgroundColor: '#000', padding: {x:12,y:8} }).setOrigin(0.5);
        this.overlay.setDepth(200);
      } else {
        this.overlay.setText(text);
        this.overlay.setVisible(true);
      }
    }
    hideOverlay() { if (this.overlay) this.overlay.setVisible(false); }

    showDevHints() {
      const text = 'Dev: F9 toggle • P pause • . step';
      if (!this.devHints) {
        this.devHints = this.add.text(600, 140, text, { fontSize: '18px', color: '#fff', backgroundColor: '#000', padding: {x:10,y:6} }).setOrigin(0.5);
        this.devHints.setDepth(260);
      } else {
        this.devHints.setText(text);
        this.devHints.setVisible(true);
      }
    }
    hideDevHints() { if (this.devHints) this.devHints.setVisible(false); }

    // Toast overlay for line changes
    showLineChangeToast(team) {
      const fIdx = ((team.currentForwardLine||0) + 1);
      const dIdx = ((team.currentDefensePair||0) + 1);
      const who = team.isTeamA ? 'Team A' : 'Team B';
      const msg = `${who} switched to F${fIdx}/D${dIdx}`;
      const col = this.teamColorToCss(team?.color);
      if (!this.lineToast) {
        this.lineToast = this.add.text(600, 86, msg, { fontSize: '18px', color: col, backgroundColor: '#000', padding: {x:10,y:6} }).setOrigin(0.5);
        this.lineToast.setDepth(230);
      } else {
        this.lineToast.setText(msg);
        if (col) {
          this.lineToast.setStyle({ color: col });
        }
        this.lineToast.setVisible(true);
        this.lineToast.setAlpha(1);
      }
      // Simple fade-out
      this.tweens.killTweensOf(this.lineToast);
      this.tweens.add({
        targets: this.lineToast,
        alpha: 0,
        delay: 900,
        duration: 500,
        onComplete: () => { if (this.lineToast) this.lineToast.setVisible(false); }
      });
    }

    teamColorToCss(colorInt) {
      if (typeof colorInt !== 'number') return '#fff';
      const r = (colorInt >> 16) & 0xff;
      const g = (colorInt >> 8) & 0xff;
      const b = colorInt & 0xff;
      const toHex = (n) => n.toString(16).padStart(2, '0');
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }

    // --- Fallback helpers ---
    playTone(kind) {
      try {
        const ctx = audioCtx || (audioCtx = new (window.AudioContext || window.webkitAudioContext)());
        if (!ctx) return;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = kind==='goal' ? 'triangle' : (kind==='shot' ? 'square' : 'sine');
        const base = kind==='goal' ? 440 : (kind==='shot' ? 660 : 520);
        o.frequency.value = base;
        g.gain.value = 0.06;
        o.connect(g); g.connect(ctx.destination);
        o.start();
        const dur = kind==='goal' ? 0.35 : (kind==='shot' ? 0.15 : 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        o.stop(ctx.currentTime + dur + 0.02);
      } catch(e) {}
    }

    spawnGoalConfetti() {
      const colors = [0xff5252, 0x40c4ff, 0xffd740, 0x69f0ae, 0xb388ff];
      for (let i=0;i<28;i++) {
        const x = Phaser.Math.Between(440, 760);
        const y = Phaser.Math.Between(220, 420);
        const c = this.add.circle(x, y, Phaser.Math.Between(3,5), colors[i%colors.length]);
        c.setDepth(180);
        const dx = Phaser.Math.Between(-160, 160);
        const dy = Phaser.Math.Between(-120, 120);
        this.tweens.add({ targets: c, x: x+dx, y: y+dy, alpha: 0, duration: 900, ease: 'Quad.easeOut', onComplete: () => c.destroy() });
      }
    }

    // --- Help & Pause Menu ---
    showHelpOverlay() {
      const text = 'WASD/Arrows: Move  •  Space: Shoot  •  TAB: Switch  •  L/O: Change Lines (Manual)  •  Esc: Menu  •  H: Help  •  P/. & F9: Dev';
      if (!this.helpOverlay) {
        this.helpOverlay = this.add.text(600, 520, text, { fontSize: '14px', color: '#fff', backgroundColor: '#000', padding: {x:10,y:6} }).setOrigin(0.5);
        this.helpOverlay.setDepth(260);
      } else {
        this.helpOverlay.setText(text);
        this.helpOverlay.setVisible(true);
        this.helpOverlay.setAlpha(1);
      }
      this.tweens.killTweensOf(this.helpOverlay);
      this.tweens.add({ targets: this.helpOverlay, alpha: 0, delay: 2500, duration: 500, onComplete: () => this.helpOverlay && this.helpOverlay.setVisible(false) });
    }

    buildPauseMenu() {
      if (this.pauseMenu) return;
      const bgW=480, bgH=320;
      const cont = this.add.container(600, 320);
      const bg = this.add.rectangle(0, 0, bgW, bgH, 0x111111, 0.95).setStrokeStyle(2, 0x990000);
      const title = this.add.text(0, -bgH/2 + 28, 'Pause', { fontSize: '24px', color: '#ffdddd' }).setOrigin(0.5);
      const makeBtn = (y, label, onClick) => {
        const t = this.add.text(0, y, label, { fontSize: '16px', color: '#fff', backgroundColor:'#222', padding:{x:8,y:6} }).setOrigin(0.5).setInteractive({useHandCursor:true});
        t.on('pointerdown', onClick);
        return t;
      };
      const resumeBtn = makeBtn(-120, 'Resume', () => this.togglePauseMenu(false));
      const passLanesBtn = makeBtn(-50, '', () => { const s=window.BH_SETTINGS||{}; s.showPassDebug=!s.showPassDebug; this.updatePauseMenuLabels(); try{localStorage.setItem('bh_settings', JSON.stringify(s));}catch(e){} });
      const shotConeBtn = makeBtn(-10, '', () => { const s=window.BH_SETTINGS||{}; s.showShotCone=!s.showShotCone; this.updatePauseMenuLabels(); try{localStorage.setItem('bh_settings', JSON.stringify(s));}catch(e){} });
      const smartPassBtn = makeBtn(30, '', () => { const s=window.BH_SETTINGS||{}; s.smartPassing=!s.smartPassing; this.updatePauseMenuLabels(); try{localStorage.setItem('bh_settings', JSON.stringify(s));}catch(e){} });
      const breakoutBtn = makeBtn(70, '', () => { const s=window.BH_SETTINGS||{}; s.breakoutPlays=!s.breakoutPlays; this.updatePauseMenuLabels(); try{localStorage.setItem('bh_settings', JSON.stringify(s));}catch(e){} });
      const linesModeBtn = makeBtn(110, '', () => { const s=window.BH_SETTINGS||{}; s.lineChangesMode = (s.lineChangesMode==='manual'?'auto':'manual'); this.updatePauseMenuLabels(); try{localStorage.setItem('bh_settings', JSON.stringify(s));}catch(e){} });
      const restartBtn = makeBtn(150, 'Restart Match', () => { this.togglePauseMenu(false); this.scene.restart(); });
      const muteBtn = makeBtn(190, '', () => { const muted = !this.sound.mute; this.sound.mute = muted; if (this.fpsText) { /* no-op */ } this.updatePauseMenuLabels(); });
      cont.add([bg, title, resumeBtn, passLanesBtn, shotConeBtn, smartPassBtn, breakoutBtn, linesModeBtn, restartBtn, muteBtn]);
      cont.setDepth(300);
      cont.setVisible(false);
      this.pauseMenu = { cont, passLanesBtn, shotConeBtn, smartPassBtn, breakoutBtn, linesModeBtn, muteBtn };
      this.updatePauseMenuLabels();
    }

    updatePauseMenuLabels() {
      if (!this.pauseMenu) return;
      const s = window.BH_SETTINGS || {};
      this.pauseMenu.passLanesBtn.setText(`Show Pass Lanes: ${s.showPassDebug? 'On':'Off'}`);
      this.pauseMenu.shotConeBtn.setText(`Show Shot Cone: ${s.showShotCone? 'On':'Off'}`);
      this.pauseMenu.smartPassBtn.setText(`Smart Passing: ${s.smartPassing? 'On':'Off'}`);
      this.pauseMenu.breakoutBtn.setText(`Breakout Plays: ${s.breakoutPlays? 'On':'Off'}`);
      this.pauseMenu.linesModeBtn.setText(`Line Changes: ${s.lineChangesMode==='manual'?'Manual':'Auto'}`);
      if (this.pauseMenu.muteBtn) this.pauseMenu.muteBtn.setText(`Audio: ${this.sound.mute ? 'Muted' : 'On'}`);
    }

    togglePauseMenu(force) {
      this.buildPauseMenu();
      const show = (typeof force==='boolean') ? force : !(this.pauseMenu?.cont.visible);
      this.pauseMenu.cont.setVisible(show);
      this.isPaused = show || this.isPaused; // entering menu pauses; leaving resumes
      if (!show) this.isPaused = false;
    }
  }

  let gameStats = {
    teamA: { shots: 0, passes: 0, possession: 0, steals: 0, saves: 0, assists: 0 },
    teamB: { shots: 0, passes: 0, possession: 0, steals: 0, saves: 0, assists: 0 },
    possessionStart: null,
    possessionTeam: null
  };

  let leaderboard = [];

  function showSummaryScreen(scene, teamA, teamB) {
    const summary = scene.add.container(450, 270);
    const bg = scene.add.rectangle(0, 0, 600, 400, 0x222222, 0.95).setOrigin(0.5);
    const title = scene.add.text(0, -160, 'Game Summary', { fontSize: '32px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    const statsText = scene.add.text(0, -80,
      `${teamA.name} vs ${teamB.name}\n\n` +
      `Shots: ${gameStats.teamA.shots} - ${gameStats.teamB.shots}\n` +
      `Passes: ${gameStats.teamA.passes} - ${gameStats.teamB.passes}\n` +
      `Possession: ${Math.round(gameStats.teamA.possession)}s - ${Math.round(gameStats.teamB.possession)}s\n` +
      `Steals: ${gameStats.teamA.steals} - ${gameStats.teamB.steals}\n` +
      `Saves: ${gameStats.teamA.saves} - ${gameStats.teamB.saves}\n` +
      `Assists: ${gameStats.teamA.assists} - ${gameStats.teamB.assists}\n` +
      `Final Score: ${teamA.goals} - ${teamB.goals}`,
      { fontSize: '22px', color: '#fff', align: 'center' }).setOrigin(0.5);
    const closeBtn = scene.add.text(0, 120, 'Close', { fontSize: '24px', color: '#ff0000', backgroundColor: '#fff', padding: { x: 20, y: 10 } }).setOrigin(0.5).setInteractive();
    closeBtn.on('pointerdown', () => { summary.destroy(); });
    summary.add([bg, title, statsText, closeBtn]);
    summary.setDepth(100);
  }

  function showPostGameStats(stats) {
    const statsDiv = document.getElementById('postGameStats');
    if (!statsDiv) return;
    statsDiv.innerHTML = `
      <h2>Game Stats</h2>
      <table>
        <tr><th></th><th>Team A</th><th>Team B</th></tr>
        <tr><td>Shots</td><td>${stats.teamA.shots}</td><td>${stats.teamB.shots}</td></tr>
        <tr><td>Passes</td><td>${stats.teamA.passes}</td><td>${stats.teamB.passes}</td></tr>
        <tr><td>Possession (sec)</td><td>${Math.round(stats.teamA.possession/1000)}</td><td>${Math.round(stats.teamB.possession/1000)}</td></tr>
        <tr><td>Steals</td><td>${stats.teamA.steals}</td><td>${stats.teamB.steals}</td></tr>
        <tr><td>Saves</td><td>${stats.teamA.saves}</td><td>${stats.teamB.saves}</td></tr>
        <tr><td>Assists</td><td>${stats.teamA.assists}</td><td>${stats.teamB.assists}</td></tr>
      </table>
    `;
  }

  function endGame() {
    this.isGameActive = false;
    document.getElementById('gameCanvas').style.display = 'none';
    showSummaryScreen(this, this.teamA, this.teamB);
    // Add to leaderboard
    leaderboard.push({
      teamA: gameStats.teamA,
      teamB: gameStats.teamB,
      date: new Date().toLocaleString()
    });
    // Sort leaderboard by teamA shots (example)
    leaderboard.sort((a, b) => b.teamA.shots - a.teamA.shots);
    showPostGameStats(gameStats);
    document.getElementById('postGameStats').style.display = 'block';
    showLeaderboard();
  }

  function showLeaderboard() {
    const statsDiv = document.getElementById('postGameStats');
    if (!statsDiv) return;
    let html = statsDiv.innerHTML;
    html += `<h3>Leaderboard (Top 5)</h3><table><tr><th>Date</th><th>Team A Shots</th><th>Team B Shots</th></tr>`;
    leaderboard.slice(0,5).forEach(entry => {
      html += `<tr><td>${entry.date}</td><td>${entry.teamA.shots}</td><td>${entry.teamB.shots}</td></tr>`;
    });
    html += `</table>`;
    statsDiv.innerHTML = html;
  }

  function startGame() {
    document.getElementById('gameCanvas').style.display = 'block';
    document.getElementById('postGameStats').style.display = 'none';
    // ...existing code...
  }
});
