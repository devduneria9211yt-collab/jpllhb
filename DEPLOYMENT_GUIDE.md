# Google Cloud Platform Deployment Guide

This guide will help you deploy your Minecraft bot on Google Cloud Platform's **Always Free** e2-micro instance.

## Prerequisites

- Google account
- Credit/debit card (for verification only - you won't be charged if you stay within free tier limits)
- Your bot code ready

---

## Step 1: Create Google Cloud Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Sign in with your Google account
3. Click **"Get started for free"** or **"Try for free"**
4. Enter your billing information (required for verification, but you won't be charged)
5. Complete the signup process

> **Note**: New users get $300 credit for 90 days, plus the Always Free tier

---

## Step 2: Create a New VM Instance

1. In Google Cloud Console, go to **Compute Engine** → **VM instances**
2. Click **"Create Instance"**
3. Configure your instance:

### Instance Configuration:

- **Name**: `minecraft-bot` (or any name you prefer)
- **Region**: Choose one of the Always Free regions:
  - `us-west1` (Oregon)
  - `us-central1` (Iowa)
  - `us-east1` (South Carolina)
- **Zone**: Any zone in the selected region (e.g., `us-west1-b`)

### Machine Configuration:

- **Series**: E2
- **Machine type**: `e2-micro` (2 vCPU, 1 GB memory) ✅ **Always Free**

### Boot Disk:

- Click **"Change"**
- **Operating System**: Ubuntu
- **Version**: Ubuntu 22.04 LTS
- **Boot disk type**: Standard persistent disk
- **Size**: 30 GB (maximum for free tier)

### Firewall:

- ✅ Check **"Allow HTTP traffic"**
- ✅ Check **"Allow HTTPS traffic"**

4. Click **"Create"** and wait for the instance to start

---

## Step 3: Connect to Your VM

1. In the VM instances list, find your instance
2. Click the **SSH** button next to your instance
3. A browser-based SSH terminal will open

---

## Step 4: Install Node.js and Dependencies

Run these commands in the SSH terminal:

```bash
# Update system packages
sudo apt update && sudo apt upgrade -y

# Install Node.js 18.x (LTS)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version
npm --version

# Install PM2 (process manager to keep bot running)
sudo npm install -g pm2

# Install Git
sudo apt install -y git
```

---

## Step 5: Upload Your Bot Code

### Option A: Using Git (Recommended)

If your code is on GitHub:

```bash
# Clone your repository
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
cd YOUR_REPO
```

### Option B: Manual Upload

1. In the SSH window, click the **gear icon** (⚙️) in the top-right
2. Select **"Upload file"**
3. Upload your bot files one by one, or create a zip file and upload it:

```bash
# If you uploaded a zip file
sudo apt install -y unzip
unzip bot.zip
cd bot
```

### Option C: Create Files Manually

```bash
# Create project directory
mkdir minecraft-bot
cd minecraft-bot

# Create package.json
nano package.json
```

Then paste your `package.json` content, press `Ctrl+X`, then `Y`, then `Enter` to save.

Repeat for `bot.js` and `.env`:

```bash
nano bot.js
# Paste bot.js content, save with Ctrl+X, Y, Enter

nano .env
# Paste your environment variables, save with Ctrl+X, Y, Enter
```

---

## Step 6: Configure Environment Variables

Create your `.env` file:

```bash
nano .env
```

Add your configuration:

```env
MINECRAFT_USERNAME=YourUsername
MINECRAFT_PASSWORD=YourPassword
MINECRAFT_EMAIL=your_email@example.com
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

Save with `Ctrl+X`, then `Y`, then `Enter`.

---

## Step 7: Install Bot Dependencies

```bash
# Install npm packages
npm install

# Verify installation
ls node_modules
```

---

## Step 8: Configure Firewall for Health Check

```bash
# Allow port 3000 for health check server
sudo ufw allow 3000/tcp
sudo ufw enable
```

Or configure in GCP Console:
1. Go to **VPC Network** → **Firewall**
2. Click **"Create Firewall Rule"**
3. Name: `allow-bot-health-check`
4. Targets: All instances in the network
5. Source IP ranges: `0.0.0.0/0`
6. Protocols and ports: `tcp:3000`
7. Click **"Create"**

---

## Step 9: Start Your Bot with PM2

```bash
# Start the bot
pm2 start bot.js --name minecraft-bot

# View logs
pm2 logs minecraft-bot

# Check status
pm2 status

# Make PM2 start on system boot
pm2 startup
# Copy and run the command it outputs

pm2 save
```

---

## Step 10: Verify Bot is Running

### Check Health Endpoint:

```bash
# Get your external IP
curl ifconfig.me

# Test health check (replace with your IP)
curl http://YOUR_EXTERNAL_IP:3000
```

You should see:
```json
{
  "status": "online",
  "service": "Pika Network Bot",
  "timestamp": "2025-11-20T..."
}
```

### Monitor Logs:

```bash
# Real-time logs
pm2 logs minecraft-bot

# Last 100 lines
pm2 logs minecraft-bot --lines 100

# Stop viewing logs: Ctrl+C
```

---

## Useful PM2 Commands

```bash
# View status
pm2 status

# View logs
pm2 logs

# Restart bot
pm2 restart minecraft-bot

# Stop bot
pm2 stop minecraft-bot

# Delete bot from PM2
pm2 delete minecraft-bot

# Monitor CPU/Memory
pm2 monit
```

---

## Keeping Your Instance Running 24/7

Your e2-micro instance in the Always Free tier will run 24/7 at no cost as long as:
- You stay in a free tier region (us-west1, us-central1, us-east1)
- You use only 1 e2-micro instance
- Your disk is ≤ 30 GB standard persistent disk
- Your egress traffic stays within free tier limits (1 GB/month to most regions)

---

## Updating Your Bot

```bash
# SSH into your instance
# Navigate to bot directory
cd minecraft-bot

# Stop the bot
pm2 stop minecraft-bot

# Pull latest changes (if using Git)
git pull

# Or edit files manually
nano bot.js

# Restart the bot
pm2 restart minecraft-bot

# View logs
pm2 logs minecraft-bot
```

---

## Troubleshooting

### Bot Not Connecting to Minecraft Server

```bash
# Check if bot is running
pm2 status

# View error logs
pm2 logs minecraft-bot --err

# Restart bot
pm2 restart minecraft-bot
```

### "VPN/Proxy Detected" Error

Unfortunately, GCP IPs might still be flagged by some Minecraft servers. If this happens:
- Try creating a new instance in a different zone
- Contact the Minecraft server admins to whitelist your IP
- Consider using Oracle Cloud instead (less likely to be flagged)

### Out of Memory Errors

The e2-micro has only 1GB RAM. If you get memory errors:

```bash
# Add swap space
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# Make it permanent
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### Check Disk Space

```bash
df -h
```

---

## Cost Monitoring

To ensure you stay within free tier:

1. Go to **Billing** → **Budgets & alerts**
2. Create a budget alert for $0.01
3. You'll be notified if any charges occur

---

## Security Best Practices

```bash
# Update system regularly
sudo apt update && sudo apt upgrade -y

# Configure automatic security updates
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades

# Don't share your .env file or credentials
```

---

## Need Help?

- View bot logs: `pm2 logs minecraft-bot`
- Check bot status: `pm2 status`
- Restart bot: `pm2 restart minecraft-bot`
- View system resources: `pm2 monit`

---

## Summary

✅ Free e2-micro instance in Always Free tier  
✅ Ubuntu 22.04 LTS  
✅ Node.js 18.x installed  
✅ PM2 for process management  
✅ Bot runs 24/7 automatically  
✅ Auto-restart on crashes  
✅ Easy log monitoring  

Your bot should now be running on Google Cloud Platform!
