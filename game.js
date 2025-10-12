// Client-side game logic for Bad Hockey Multiplayer
// This will be extended to support multiplayer and chat

let socket;
let multiplayerCode = null;
let isMultiplayer = false;
let playerIndex = 0;
let multiplayerReady = [false, false];

function setupMultiplayer(code, index) {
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
  socket = io();

  // Mobile touch controls
  if ('ontouchstart' in window) {
    const gameCanvas = document.getElementById('gameCanvas');
    if (gameCanvas) {
      let touchStartX = 0, touchStartY = 0;
      gameCanvas.addEventListener('touchstart', e => {
        if (e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      });
      gameCanvas.addEventListener('touchmove', e => {
        if (e.touches.length === 1) {
          const dx = e.touches[0].clientX - touchStartX;
          const dy = e.touches[0].clientY - touchStartY;
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            // Move controlled player
            let controlled = teamA.players[userControlledIndex];
            let speed = controlled.speed || 200;
            let mag = Math.sqrt(dx*dx + dy*dy);
            controlled.container.body.setVelocity((dx/mag)*speed, (dy/mag)*speed);
            sendPlayerMove(controlled.container.x, controlled.container.y);
          }
        }
      });
      gameCanvas.addEventListener('touchend', e => {
        let controlled = teamA.players[userControlledIndex];
        controlled.container.body.setVelocity(0,0);
      });
    }
  }

  // Chat logic
  const chatInput = document.getElementById('chatInput');
  const sendChatBtn = document.getElementById('sendChatBtn');
  const chatMessages = document.getElementById('chatMessages');
  sendChatBtn.onclick = () => {
    if (chatInput.value.trim()) {
      socket.emit('chat', chatInput.value.trim());
      chatInput.value = '';
    }
  };
  socket.on('chat', msg => {
    const div = document.createElement('div');
    div.textContent = msg;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });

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
        { name: "Cale Makar",      position: "Defense", isDefense: true,  speed: 220, passSkill: 80, shotSkill: 75 },
        { name: "Shea Weber",      position: "Defense", isDefense: true,  speed: 170, passSkill: 50, shotSkill: 85 }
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
        { name: "Miro Heiskanen",    position: "Defense", isDefense: true,  speed: 210, passSkill: 70, shotSkill: 70 },
        { name: "Esa Lindell",       position: "Defense", isDefense: true,  speed: 170, passSkill: 55, shotSkill: 60 }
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
        { name: "Victor Hedman",   position: "Defense", isDefense: true,  speed: 200, passSkill: 70, shotSkill: 80 },
        { name: "Erik Karlsson",   position: "Defense", isDefense: true,  speed: 190, passSkill: 65, shotSkill: 78 }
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
        { name: "Adam Fox",        position: "Defense", isDefense: true,  speed: 200, passSkill: 65, shotSkill: 70 },
        { name: "Quinn Hughes",    position: "Defense", isDefense: true,  speed: 190, passSkill: 60, shotSkill: 70 }
      ],
      goalies: [
        { name: "Connor Hellebuyck", position: "Goalie", speed: 120, passSkill: 30, shotSkill: 20 }
      ]
    }
  };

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
    document.getElementById('gameCanvas').style.display = 'block';
    if (phaserGame) {
      phaserGame.destroy(true);
      phaserGame = null;
    }
    phaserGame = new Phaser.Game({
      type: Phaser.AUTO,
      width: 900,
      height: 540,
      parent: 'gameCanvas',
      physics: {
        default: 'arcade',
        arcade: { gravity: { y: 0 }, debug: false }
      },
      scene: MyHockeyScene
    });
  }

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

  class MyHockeyScene extends Phaser.Scene {
    constructor() {
      super({ key: 'MyHockeyScene' });
    }

    create() {
      // Build teams
      const teamASelect = document.getElementById('teamASelect');
      const teamBSelect = document.getElementById('teamBSelect');
      this.teamA = buildTeam(teamASelect.value, true);
      this.teamB = buildTeam(teamBSelect.value, false);
      this.isGameActive = true;
      this.isPaused = false;
      this.hasPuck = null;
      this.gameTimer = 180; // 3 min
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
        this.userControlledIndex = (this.userControlledIndex + 1) % this.teamA.players.length;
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
      this.updateScoreboard();
      // Overlap for puck pickup
      [...this.teamA.players, this.teamA.goalie].forEach(p => {
        this.physics.add.overlap(p.container, this.puck, () => {
          if (!this.hasPuck) {
            this.hasPuck = p;
            this.puck.body.setVelocity(0,0);
            logEvent(`${p.name} picked up the puck!`);
          }
        });
      });
      [...this.teamB.players, this.teamB.goalie].forEach(p => {
        this.physics.add.overlap(p.container, this.puck, () => {
          if (!this.hasPuck) {
            this.hasPuck = p;
            this.puck.body.setVelocity(0,0);
            logEvent(`${p.name} picked up the puck!`);
          }
        });
      });
      // Timer event
      this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          if (!this.isGameActive || this.isPaused) return;
          this.gameTimer--;
          this.updateScoreboard();
          if (this.gameTimer <= 0) {
            this.isGameActive = false;
            this.scoreText.setText("Time's up!");
            logEvent(`Game Over! Final Score: ${this.teamA.name} ${this.teamA.goals} - ${this.teamB.goals} ${this.teamB.name}`);
          }
        }
      });
      // Press SPACE to shoot if you have the puck
      this.input.keyboard.on('keydown-SPACE', () => {
        if (this.hasPuck && this.isGameActive && !this.isPaused) {
          this.attemptShot(this.hasPuck);
        }
      });
    }

    update() {
      if (!this.isGameActive || this.isPaused) return;
      // User control for Team A
      let controlled = this.teamA.players[this.userControlledIndex];
      let moveX = 0, moveY = 0, speed = controlled.speed || 200;
      if (this.userControlKeys.left.isDown || this.userControlKeys.left2.isDown) moveX -= 1;
      if (this.userControlKeys.right.isDown || this.userControlKeys.right2.isDown) moveX += 1;
      if (this.userControlKeys.up.isDown || this.userControlKeys.up2.isDown) moveY -= 1;
      if (this.userControlKeys.down.isDown || this.userControlKeys.down2.isDown) moveY += 1;
      if (moveX !== 0 || moveY !== 0) {
        let mag = Math.sqrt(moveX*moveX + moveY*moveY);
        controlled.container.body.setVelocity((moveX/mag)*speed, (moveY/mag)*speed);
        if (controlled.container.playerSprite) {
          controlled.container.playerSprite.rotation = Math.atan2(moveY, moveX);
        }
        sendPlayerMove(controlled.container.x, controlled.container.y);
      }
      // Puck friction if free
      if (!this.hasPuck) {
        this.puck.body.velocity.x *= 0.985;
        this.puck.body.velocity.y *= 0.985;
        // Puck rotation based on velocity
        let vel = this.puck.body.velocity;
        let speed = Math.sqrt(vel.x*vel.x + vel.y*vel.y);
        this.puck.rotation += speed * 0.002;
      } else {
        // stick to carrier
        this.puck.x = this.hasPuck.container.x;
        this.puck.y = this.hasPuck.container.y;
        this.puck.rotation = 0;
      }
      // Puck trail logic
      this.puckTrail.push({x: this.puck.x, y: this.puck.y, t: this.time.now});
        if (this.puckTrail.length > this.puckTrailMax) this.puckTrail.shift();
      // AI (skip controlled player)
      this.teamA.players.forEach((p, idx) => {
        if (idx !== this.userControlledIndex) this.decideMovement(p, this.puck.x > 600);
      });
      this.updateTeamAI(this.teamB, this.teamA);
      this.checkGoals();
      // Render puck trail after all updates
      this.renderPuckTrail();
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
      let forwardCount = 0;
      let defenseCount = 0;
      team.players.forEach(p => {
        let x, y;
        if (!p.isDefense) {
          x = baseX;
          y = baseY + (forwardCount*40 - 40);
          forwardCount++;
        } else {
          x = team.isTeamA ? 200 : 1000;
          y = baseY + (defenseCount*50 - 25);
          defenseCount++;
        }
        const cont = this.createPlayerContainer(x, y, team.color, p.isDefense ? "D" : "F");
        p.container = cont;
        p.originalPosition = { x, y };
        p.team = team;
      });
      const gx = team.isTeamA ? 100 : 1100;
      const gy = 350;
      const gCont = this.createPlayerContainer(gx, gy, 0xffffff, "G");
      team.goalie.container = gCont;
      team.goalie.originalPosition = { x: gx, y: gy };
      team.goalie.team = team;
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

    updateScoreboard() {
      this.scoreText.setText(
        `${this.teamA.name}: ${this.teamA.goals} - TIME: ${this.gameTimer}s - ${this.teamB.name}: ${this.teamB.goals}`
      );
    }

    // --- AI and gameplay helpers ---
    updateTeamAI(myTeam, oppTeam) {
      const puckX = this.puck.x;
      const isOffensive = myTeam.isTeamA ? (puckX > 600) : (puckX < 600);
      myTeam.players.forEach(p => {
        if (!p.container) return;
        if (this.hasPuck === p) {
          this.handlePuckCarrier(p);
        } else {
          if (p.isDefense) {
            let netX = myTeam.isTeamA ? 100 : 1100;
            let netY = 350;
            let puckX = this.puck.x, puckY = this.puck.y;
            let t = 0.7;
            let targetX = netX + (puckX - netX) * t + Phaser.Math.Between(-30,30);
            let targetY = netY + (puckY - netY) * t + Phaser.Math.Between(-30,30);
            this.movePlayerTowards(p, targetX, targetY, p.speed*0.7);
          } else {
            let oppNetX = myTeam.isTeamA ? 1150 : 50;
            let oppNetY = 350;
            let offsetX = Phaser.Math.Between(-60,60);
            let offsetY = Phaser.Math.Between(-80,80);
            let baseX = isOffensive ? oppNetX-120 : p.originalPosition.x;
            let baseY = isOffensive ? oppNetY+offsetY : p.originalPosition.y;
            let distToPuck = Phaser.Math.Distance.Between(p.container.x, p.container.y, this.puck.x, this.puck.y);
            if (distToPuck > 120) {
              this.movePlayerTowards(p, baseX+offsetX, baseY, p.speed*0.8);
            } else {
              this.chasePuck(p, isOffensive);
            }
          }
        }
      });
      this.defendGoal(myTeam.goalie);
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
      let angle = Phaser.Math.Angle.Between(player.container.x, player.container.y, tx, ty);
      player.container.body.setVelocity(
        Math.cos(angle)*spd,
        Math.sin(angle)*spd
      );
      if (player.container.playerSprite) {
        player.container.playerSprite.rotation = angle + Phaser.Math.Between(-0.1, 0.1);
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

    findOpenTeammate(carrier, teammates) {
      const passRange = 300;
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
    }

    attemptShot(player) {
      if (this.hasPuck !== player) return;
      logEvent(`${player.name} takes a shot!`);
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
      let angle = Phaser.Math.Angle.Between(player.container.x, player.container.y, goalX, 350);
      let shotSpeed = 400 + (player.shotSkill||50);
      this.puck.body.setVelocity(Math.cos(angle)*shotSpeed, Math.sin(angle)*shotSpeed);
      this.hasPuck = null;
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
      this.updateScoreboard();
    }

    handleGoalScored(scoringTeam) {
      this.isGameActive = false;
      logEvent(`GOAL!!! ${scoringTeam.name} scored!`);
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
    }

    resetPositions(team) {
      team.players.forEach(p => {
        p.container.x = p.originalPosition.x;
        p.container.y = p.originalPosition.y;
        p.container.body.setVelocity(0,0);
      });
      team.goalie.container.x = team.goalie.originalPosition.x;
      team.goalie.container.y = team.goalie.originalPosition.y;
      team.goalie.container.body.setVelocity(0,0);
    }
  }
});
