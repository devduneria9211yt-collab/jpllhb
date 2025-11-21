# Pika Network Minecraft Bot

A Node.js Minecraft bot that connects to Pika Network, navigates to Bedwars Lobby 1, and uses Gemini AI to generate trash talk messages.

## Features

- 🤖 Automatic connection to Pika Network
- 🎮 Auto-navigation to Bedwars Lobby 1
- 💬 AI-powered trash talk using Google Gemini
- 🎯 Target specific players
- 🔄 Auto-reconnect on disconnect
- 🛡️ Rate limiting to avoid spam/mutes
- 📝 Manual commands support
- 🏥 Health check endpoint for hosting

## Prerequisites

- Node.js 18.x or higher
- Minecraft account (offline mode)
- Google Gemini API key (optional, for AI features)

## Installation

1. Clone this repository:
```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
cd YOUR_REPO
```

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file from template:
```bash
cp .env.example .env
```

4. Edit `.env` and add your credentials:
```env
MINECRAFT_USERNAME=your_username
MINECRAFT_PASSWORD=your_password
MINECRAFT_EMAIL=your_email_optional
GEMINI_API_KEY=your_gemini_api_key
PORT=3000
```

## Usage

### Run Locally

```bash
node bot.js
```

### Run with PM2 (recommended for 24/7)

```bash
npm install -g pm2
pm2 start bot.js --name minecraft-bot
pm2 logs minecraft-bot
```

## Manual Commands

The bot supports these commands in chat:

- `!go` - Navigate to Bedwars Lobby 1
- `!lobby` - Return to main lobby
- `!here` - Bot confirms it's online
- `!trash <player>` - Trash talk a specific player

## Deployment

See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for instructions on deploying to:
- Google Cloud Platform (Free Tier)
- Oracle Cloud (Free Tier)
- Other hosting platforms

## Configuration

Edit the `CONFIG` object in `bot.js` to customize:

- `host` - Server address (default: `pika.host`)
- `targetPlayers` - Players to auto-trash talk
- `maxMessagesPerMinute` - Rate limit (default: 3)
- `responseDelay` - Delay before responding (default: 3000ms)

## Health Check

The bot runs a health check server on port 3000:

```bash
curl http://localhost:3000
```

Response:
```json
{
  "status": "online",
  "service": "Pika Network Bot",
  "timestamp": "2025-11-20T..."
}
```

## Troubleshooting

### Bot gets kicked for VPN/Proxy

- Use a dedicated server (GCP, Oracle Cloud) instead of shared hosting
- Avoid using VPN on your hosting server
- Contact server admins to whitelist your IP

### Bot doesn't respond

- Check if you're in Bedwars Lobby 1
- Verify Gemini API key is valid
- Check rate limits (max 3 messages/minute)

### Connection errors

- Verify server address is correct (`pika.host`)
- Check your internet connection
- Ensure Minecraft version is 1.8.9

## License

MIT

## Disclaimer

This bot is for educational purposes only. Use responsibly and follow the server's rules. Excessive trash talking may result in mutes or bans.
