# 🏒 Bad Hockey 🏒 

Welcome to **Bad Hockey**, the ultimate 4 Nations hockey game! Control your favorite team and experience exciting hockey action right in your browser.

## 🎮 How to Play

### Quick Start
1. Open `index.html` in your browser to access the landing page
2. Choose your game mode:
   - **AI vs AI**: Watch two teams battle it out automatically
   - **Multiplayer**: Take control of Team A and play against AI

### Multiplayer Controls
- **Arrow Keys**: Move your controlled player
- **SPACE**: Pass to teammate or shoot (context-aware)
- **TAB**: Switch control between players on your team
- **P**: Pause/Resume the game

## 🚀 Current Status

The game is playable and features:
- ✅ Full multiplayer player control
- ✅ AI vs AI mode
- ✅ 4 international teams (Canada, Finland, Sweden, USA)
- ✅ Real player stats and abilities
- ✅ Responsive design for desktop and mobile
- ✅ Webhook integration for live game notifications
- ✅ Beautiful landing page

### 🎮 Game Modes

**AI vs AI Mode** (`game-v1.0.html`)
- Watch AI-controlled teams compete
- Perfect for observing gameplay mechanics
- No player input required

**Multiplayer Mode** (`game-multiplayer.html`)
- Control Team A with keyboard
- AI controls Team B and assists your teammates
- Full tactical control over one team

## 🔔 Webhook Integration

Get real-time Discord notifications for game events!

To enable webhooks, edit the `WEBHOOK_CONFIG` in either game file:

```javascript
const WEBHOOK_CONFIG = {
  enabled: true,
  url: 'YOUR_DISCORD_WEBHOOK_URL_HERE'
};
```

Webhook notifications include:
- 🎮 Game start (teams, duration)
- ⚡ Goals scored (scorer, current score, time remaining)
- 🏆 Game end (final score, winner)

## 🛠️ Features

- **Player Attributes**: Each player has unique speed, passing, and shooting skills based on real hockey stars
- **Dynamic AI**: Intelligent positioning, passing plays, and strategic decision-making
- **Multiplayer Control**: Full keyboard control of one team with AI assistance
- **Mobile Responsive**: Play on desktop, tablet, or mobile devices
- **Visual Feedback**: Score updates, event log, and animations

## 🚧 Development Status

The game is in active development! While it's playable and fun, expect some quirks as we continue to polish and improve. We're working hard to have a fully polished version ready for the **4 Nations Tournament**.

### 🎯 Future Plans

- **Online Multiplayer**: Play against friends over the internet
- **Localization**: Support for multiple languages (Swedish, English, French)
- **NHL Mode**: Expanding to include NHL teams after the 4 Nations Tournament
- **Enhanced Graphics**: Improved animations and visual effects
- **3D Version**: Exploring a 3D version using modern game engines

## 🤝 How You Can Help 🤝

If you're interested in the project and want to contribute, let us know! Whether you're a coder, a designer, or just someone who really loves hockey, we'd love to have you on board. Plus, you'll get bragging rights when the game becomes the next big thing.

## 📅 Release Timeline 📅

Our goal is to have the main version ready by the time the **4 Nations Tournament** begins. Fingers crossed, we'll make it! If not, well, there's always next season.

## 🎉 Final Thoughts 🎉

Thanks for checking out **Bad Hockey**! It's my first visual game, so please be kind (or at least constructive) with your feedback. And remember, even if the game is a bit buggy now, it's all part of the journey. After all, even the best hockey players started out falling on the ice.

Let's make this game a slap shot success! 🏒🥅
