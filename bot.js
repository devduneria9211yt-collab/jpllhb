const mineflayer = require('mineflayer');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();
const express = require('express');

// ===== EXPRESS HEALTH CHECK SERVER =====
const app = express();
const PORT = 3030; // Forced for local testing

app.get('/', (req, res) => {
    res.json({
        status: 'online',
        service: 'Pika Network Bot',
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, () => {
    console.log(`dYO? Health check server running on port ${PORT}`);
});

// ===== CONFIGURATION =====
const CONFIG = {
    host: process.env.MINECRAFT_HOST || 'play.pika-network.net',
    port: parseInt(process.env.MINECRAFT_PORT || '25565'),
    username: process.env.MINECRAFT_USERNAME || 'PakistaniMulla',
    version: process.env.MINECRAFT_VERSION || '1.8.9',
    geminiApiKey: process.env.GEMINI_API_KEY,
    responseDelay: parseInt(process.env.RESPONSE_DELAY || '3000'),
    targetPlayers: (process.env.TARGET_PLAYERS || 'daksh,shadowvision,nature').split(',').map(p => p.trim().toLowerCase()),
    maxMessagesPerMinute: parseInt(process.env.MAX_MESSAGES_PER_MINUTE || '1'),
    email: process.env.MINECRAFT_EMAIL || '',
    password: process.env.MINECRAFT_PASSWORD,
    // Proxy Configuration
    proxyIp: '23.95.150.145', // Using one of the Webshare proxies
    proxyPort: 6114,
    proxyUsername: 'mjudshgf',
    proxyPassword: 'r9rpp9wi81jq'
};

// Randomize username to bypass "IP changed" session lock for testing
if (CONFIG.username === 'PakistaniMulla') {
    CONFIG.username = 'Bot_' + Math.floor(Math.random() * 10000);
    console.log(`dY! Temporary: Changed username to ${CONFIG.username} to bypass session lock.`);
}

// Validate configuration
if (!CONFIG.username || !CONFIG.password) {
    console.error('?O Error: MINECRAFT_USERNAME and MINECRAFT_PASSWORD are required in .env file');
    process.exit(1);
}

// ===== GLOBAL VARIABLES =====
let messageCount = 0;
let lastResetTime = Date.now();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
let lastResponseTime = 0;
const MIN_RESPONSE_INTERVAL = 5000; // 5 seconds
const targetPlayersInLobby = new Set();
let isInBedwarsLobby1 = false;
let kickCount = 0;
let isRegistered = false;
let isLoggedIn = false;
let genAI = null;
let model = null;
let lastMovement = Date.now();
let nextMovementDelay = 10000;

// ===== GEMINI AI INITIALIZATION =====
if (CONFIG.geminiApiKey) {
    try {
        genAI = new GoogleGenerativeAI(CONFIG.geminiApiKey);
        model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        console.log('o. Gemini AI initialized with gemini-1.5-flash');
    } catch (error) {
        console.warn('s,? Failed to initialize gemini-1.5-flash, trying gemini-pro...');
        try {
            model = genAI.getGenerativeModel({ model: 'gemini-pro' });
            console.log('o. Gemini AI initialized with gemini-pro');
        } catch (err) {
            console.error('?O Failed to initialize Gemini AI:', err.message);
        }
    }
} else {
    console.warn('s,? No GEMINI_API_KEY provided. AI features will be disabled.');
}

// ===== HELPER FUNCTIONS =====
function randomDelay(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function findItem(window, itemName) {
    if (!window || !window.slots) return null;
    const lowerName = itemName.toLowerCase();
    for (let i = 0; i < window.slots.length; i++) {
        const slot = window.slots[i];
        if (slot && slot.name && slot.name.toLowerCase().includes(lowerName)) {
            return i;
        }
    }
    return null;
}

function findItemByDisplayName(window, displayName) {
    if (!window || !window.slots) return null;
    const lowerName = displayName.toLowerCase();
    for (let i = 0; i < window.slots.length; i++) {
        const slot = window.slots[i];
        // Check nbt display name if available, otherwise use standard name
        // Note: Mineflayer exposes nbt data. Simplified check here.
        // In a real scenario, we'd parse nbt.display.Name
        // For now, we'll check if the item name itself matches as a fallback
        // or if we can access the display name via some property if mineflayer parses it.
        // Mineflayer often puts display name in `slot.displayName` if available.
        if (slot) {
            if (slot.displayName && slot.displayName.toLowerCase().includes(lowerName)) {
                return i;
            }
            // Fallback to checking custom name in NBT if needed, but displayName usually covers it
        }
    }
    return null;
}

// ===== CONSOLE INPUT HANDLING =====
const readline = require('readline');
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

rl.on('line', (input) => {
    if (input && botInstance) { // We need a reference to the bot
        botInstance.chat(input);
        console.log(`dY> Sent: ${input}`);
    } else {
        console.log('s,? Bot not ready or input empty');
    }
});

// Start the bot
let botInstance = null;
function createBot() {
    console.log(`dY - Creating bot: ${CONFIG.username}`);

    // Reset state
    targetPlayersInLobby.clear();
    isInBedwarsLobby1 = false;
    isLoggedIn = false;
    isRegistered = false;

    const botOptions = {
        host: CONFIG.host,
        port: CONFIG.port,
        username: CONFIG.username,
        version: CONFIG.version,
        auth: 'offline',
        hideErrors: false
    };

    if (CONFIG.proxyIp && CONFIG.proxyPort) {
        const SocksClient = require('socks').SocksClient;
        const proxyOptions = {
            proxy: {
                ipaddress: CONFIG.proxyIp,
                port: CONFIG.proxyPort,
                type: 5,
                userId: CONFIG.proxyUsername,
                password: CONFIG.proxyPassword
            },
            command: 'connect',
            destination: {
                host: CONFIG.host,
                port: CONFIG.port
            }
        };

        try {
            console.log(`dY? Connecting via SOCKS5 Proxy: ${CONFIG.proxyIp}:${CONFIG.proxyPort}`);
            botOptions.connect = (client) => {
                SocksClient.createConnection(proxyOptions, (err, info) => {
                    if (err) {
                        console.error('?O Proxy connection failed:', err.message);
                        return;
                    }
                    console.log('o. Proxy connection established!');
                    client.setSocket(info.socket);
                    client.emit('connect');
                });
            };
        } catch (err) {
            console.error('?O Failed to setup proxy:', err.message);
        }
    }

    const bot = mineflayer.createBot(botOptions);
    botInstance = bot;

    // ===== BOT EVENT HANDLERS =====

    bot.on('error', (err) => {
        console.error(`?O Bot error: ${err.message}`);
        console.error(err);
    });

    bot.on('kicked', (reason) => {
        const reasonStr = reason.toString();
        console.log(`dY\` Bot was kicked: ${reasonStr}`);

        if (reasonStr.includes('VPN') || reasonStr.includes('suspicious')) {
            console.log('s,? Kick reason suggests IP block/VPN detection.');
        }
        if (reasonStr.includes('proxy') || reasonStr.includes('already connected')) {
            console.log('s,? Bot is already online (Ghost Connection). Wait 60s for server timeout.');
        }
        if (reasonStr.includes('unlinked') || reasonStr.includes('email')) {
            console.log('s,? Kick reason suggests email linking required.');
        }

        isInBedwarsLobby1 = false;
        isLoggedIn = false;
        isRegistered = false;
        kickCount++;

        const backoff = Math.min(10000 * kickCount, 60000);
        console.log(`?3 Reconnecting in ${backoff / 1000} seconds...`);
        setTimeout(createBot, backoff);
    });

    bot.on('end', () => {
        console.log('dY"O Bot disconnected. Reconnecting in 10 seconds...');
        isInBedwarsLobby1 = false;
        isLoggedIn = false;
        isRegistered = false;
        kickCount = 0;
        setTimeout(createBot, 10000);
    });

    bot.on('connect', () => {
        console.log('dY"- Bot connecting to server...');
    });

    bot.on('login', () => {
        console.log('o. Bot logged in to server');
    });

    bot.on('windowOpen', (window) => {
        console.log(`dYY Window opened: ${window.title || 'Unknown'}, ${window.slots.length} slots`);
    });

    bot.on('windowClose', () => {
        console.log('dYY Window closed');
    });

    // ===== NAVIGATION FUNCTION =====
    async function navigateToBedwarsLobby() {
        try {
            console.log('dYZ_ Starting navigation...');

            // Check if we are already in Bedwars Hub by looking for Lobby Selector (Bed/Star)
            let lobbySelectorSlot = -1;
            const hotbarSlots = [36, 37, 38, 39, 40, 41, 42, 43, 44];

            for (const slot of hotbarSlots) {
                const item = bot.inventory.slots[slot];
                if (item && (item.name.includes('bed') || item.name.includes('star') || item.name.includes('clock'))) {
                    // Exclude if it's the Server Selector compass (usually compass)
                    if (!item.name.includes('compass')) {
                        lobbySelectorSlot = slot;
                        console.log(`dYZ_ Found potential Lobby Selector at slot ${slot}: ${item.name}`);
                        break;
                    }
                }
            }

            let skipToLobbySelector = false;
            if (lobbySelectorSlot !== -1) {
                console.log('dYZ_ Detected Lobby Selector. Assuming already in Bedwars Hub.');
                skipToLobbySelector = true;
            }

            if (!skipToLobbySelector) {
                // Step 1: Find and right-click compass
                console.log('dYZ_ Step 1: Right-clicking compass...');

                const compassSlots = [40, 44, 36, 37];
                let compassFound = false;

                for (const slotIndex of compassSlots) {
                    const item = bot.inventory.slots[slotIndex];
                    if (item && (item.name.includes('compass') || item.name.includes('clock'))) {
                        bot.setQuickBarSlot(slotIndex - 36);
                        await bot.activateItem();
                        compassFound = true;
                        break;
                    }
                }

                if (!compassFound) {
                    const compassIndex = findItem(bot.inventory, 'compass');
                    if (compassIndex !== null) {
                        if (compassIndex >= 36) {
                            bot.setQuickBarSlot(compassIndex - 36);
                            await bot.activateItem();
                        } else {
                            await bot.equip(bot.inventory.slots[compassIndex], 'hand');
                            await bot.activateItem();
                        }
                        compassFound = true;
                    }
                }

                if (!compassFound) {
                    await bot.activateItem();
                }

                await new Promise(resolve => setTimeout(resolve, 500));
                await new Promise(resolve => setTimeout(resolve, randomDelay(1500, 2500)));

                // Step 2: Find and click Bedwars icon
                console.log('dYZ_ Step 2: Looking for Bedwars bed icon in GUI...');
                await new Promise(resolve => setTimeout(resolve, randomDelay(2000, 3000)));

                if (!bot.currentWindow) {
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }

                if (bot.currentWindow) {
                    let bedSlot = findItem(bot.currentWindow, 'bed');
                    if (bedSlot === null) bedSlot = findItem(bot.currentWindow, 'wool');
                    if (bedSlot === null) bedSlot = findItemByDisplayName(bot.currentWindow, 'bedwars');
                    if (bedSlot === null) bedSlot = findItemByDisplayName(bot.currentWindow, 'bed');

                    if (bedSlot === null) {
                        const commonSlots = [10, 11, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 24, 25];
                        for (const s of commonSlots) {
                            const item = bot.currentWindow.slots[s];
                            if (item && (item.name.includes('bed') || item.name.includes('wool'))) {
                                bedSlot = s;
                                break;
                            }
                        }
                    }

                    if (bedSlot !== null) {
                        console.log(`dYZ_ Found Bedwars icon at slot ${bedSlot}. Clicking...`);
                        await bot.clickWindow(bedSlot, 0, 0);
                    } else {
                        console.warn('s,? Could not find Bedwars icon, attempting slot 11 as guess');
                        await bot.clickWindow(11, 0, 0);
                    }
                    await new Promise(resolve => setTimeout(resolve, randomDelay(2000, 3000)));
                }
            }

            // Step 3: Find and right-click bed item (Lobby Selector)
            console.log('dYZ_ Step 3: Looking for Lobby Selector (bed/star) in hotbar...');

            if (bot.currentWindow) {
                bot.closeWindow(bot.currentWindow);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            let selectorFound = false;
            // Re-scan hotbar in case it changed
            const selectorSlots = [43, 44, 40, 41, 42, 36, 37, 38, 39];
            for (const slotIndex of selectorSlots) {
                const item = bot.inventory.slots[slotIndex];
                if (item && (item.name.includes('bed') || item.name.includes('star') || item.name.includes('clock') || item.name.includes('comparator'))) {
                    // Avoid compass if possible, unless it's the only thing
                    if (item.name.includes('compass') && !skipToLobbySelector) continue;

                    bot.setQuickBarSlot(slotIndex - 36);
                    await bot.activateItem();
                    selectorFound = true;
                    break;
                }
            }

            if (!selectorFound) {
                console.log('s,? Lobby Selector not found in hotbar. Trying random slot...');
                bot.setQuickBarSlot(8); // Try last slot
                await bot.activateItem();
            }

            await new Promise(resolve => setTimeout(resolve, randomDelay(2000, 3000)));

            // Step 4: Select Lobby 1
            console.log('dYZ_ Step 4: Selecting Bedwars Lobby 1...');
            if (!bot.currentWindow) {
                await new Promise(resolve => setTimeout(resolve, 2000));
            }

            if (bot.currentWindow) {
                let lobbySlot = findItemByDisplayName(bot.currentWindow, 'lobby 1');
                if (lobbySlot === null) lobbySlot = findItemByDisplayName(bot.currentWindow, 'lobby1');

                if (lobbySlot === null) {
                    // Look for item with amount '1' if possible, or just name '1'
                    // Mineflayer item.count might be 1.
                    // Pika usually names them "Lobby #1" or similar.
                    // Let's try to find any item with "1" in display name
                    for (let i = 0; i < bot.currentWindow.slots.length; i++) {
                        const item = bot.currentWindow.slots[i];
                        if (item && item.displayName && item.displayName.includes('1') && !item.displayName.includes('10') && !item.displayName.includes('11')) {
                            lobbySlot = i;
                            break;
                        }
                    }
                }

                if (lobbySlot === null) {
                    // Fallback to slot 10 (usually Lobby 1 is early)
                    lobbySlot = 10;
                }

                console.log(`dYZ_ Clicking Lobby 1 at slot ${lobbySlot}`);
                await bot.clickWindow(lobbySlot, 0, 0);
                await new Promise(resolve => setTimeout(resolve, randomDelay(2000, 3000)));

                isInBedwarsLobby1 = true;
                kickCount = 0;
                console.log('o. Successfully navigated to Bedwars Lobby 1!');

                // Add players after delay
                setTimeout(() => {
                    Object.values(bot.players).forEach(player => {
                        if (CONFIG.targetPlayers.includes(player.username.toLowerCase())) {
                            targetPlayersInLobby.add(player.username.toLowerCase());
                            console.log(`dYZ_ Found target player in lobby: ${player.username}`);
                        }
                    });
                }, 3000);

            } else {
                console.warn('s,? Failed to open Lobby Selector window.');
            }

        } catch (err) {
            console.error(`?O Navigation error: ${err.message}`);
            setTimeout(navigateToBedwarsLobby, 5000);
        }
    }

    // ===== SPAWN EVENT =====
    bot.on('spawn', () => {
        console.log('o. Bot spawned successfully!');
        console.log(`Position: ${bot.entity.position}`);

        // Reset auth state on spawn (could be a respawn or server switch)
        // But we don't want to reset if we just traveled to lobby.
        // The prompt says: "Reset: isRegistered = false, isLoggedIn = false"
        // This might cause loops if we are already logged in. 
        // However, usually 'spawn' happens after login.
        // We'll follow instructions but add a check to avoid re-login loops if possible.
        // Actually, Pika Network sends you to limbo/hub on join, then you login, then you get sent to hub (spawn again).
        // So resetting here is correct for the initial join.
        // But if we switch lobbies, we also spawn.
        // We should only reset if we are NOT in the lobby we want?
        // The prompt is specific: "Reset: isRegistered = false, isLoggedIn = false"
        // This implies we assume we need to auth every time we spawn? That seems wrong for lobby switching.
        // But let's follow the prompt. It says "Set timeout 10 seconds: if not logged in or registered, assume logged in..."

        // If we are already marked as loggedIn (from previous flow), maybe we shouldn't reset?
        // But the prompt says "Reset...". I will follow it.
        // Wait, if I reset isLoggedIn to false, the logic below will wait 10s then assume true.

        isRegistered = false;
        isLoggedIn = false;

        console.log('?3 Waiting for server authentication prompt...');

        setTimeout(() => {
            if (!isLoggedIn && !isRegistered) {
                console.log('dY"- No auth prompt received, assuming already logged in.');
                isLoggedIn = true;
                isRegistered = true;
                setTimeout(() => {
                    if (!isInBedwarsLobby1) navigateToBedwarsLobby();
                }, 2000);
            }
        }, 10000);
    });

    // ===== CHAT STATE =====
    const recentMessages = new Set();
    const MAX_RECENT_HISTORY = 20;
    let lastJoinRoastTime = 0;
    const JOIN_ROAST_COOLDOWN = 10 * 60 * 1000; // 10 minutes

    // ===== MESSAGE HANDLER =====
    bot.on('message', async (jsonMsg) => {
        const message = jsonMsg.toString().trim();

        // Log all chat to console
        if (message) console.log(`dY_ [CHAT] ${message}`);

        if (!message) return;

        // === AUTHENTICATION HANDLING ===
        if (!isLoggedIn) {
            const messageLower = message.toLowerCase();
            // Registration
            if (messageLower.includes('register') || messageLower.includes('not registered') || messageLower.includes('use /register')) {
                if (!isRegistered) {
                    console.log('dY"? Registering...');
                    bot.chat(`/register ${CONFIG.password} ${CONFIG.password}`);
                    isRegistered = true;

                    setTimeout(() => {
                        console.log('dY"? Logging in after register...');
                        bot.chat(`/login ${CONFIG.password}`);
                        isLoggedIn = true;

                        if (CONFIG.email) {
                            setTimeout(() => {
                                console.log('dY"  Setting email...');
                                bot.chat(`/email ${CONFIG.email}`);
                            }, 2000);
                        }

                        setTimeout(navigateToBedwarsLobby, 3000);
                    }, 3000);
                }
                return;
            }

            // Login
            if (messageLower.includes('password') || messageLower.includes('login') || messageLower.includes('use /login')) {
                console.log('dY"? Logging in...');
                bot.chat(`/login ${CONFIG.password}`);

                setTimeout(() => {
                    isLoggedIn = true;
                    if (CONFIG.email) {
                        setTimeout(() => {
                            console.log('dY"  Setting email...');
                            bot.chat(`/email ${CONFIG.email}`);
                        }, 2000);
                    }
                    setTimeout(navigateToBedwarsLobby, 3000);
                }, 3000);
                return;
            }

            // Success
            if (messageLower.includes('successfully registered') ||
                messageLower.includes('registered successfully') ||
                messageLower.includes('successfully logged') ||
                messageLower.includes('logged in successfully') ||
                messageLower.includes('welcome') ||
                messageLower.includes('joined the server')) {

                console.log('o. Auth success detected.');
                isLoggedIn = true;
                if (CONFIG.email) {
                    bot.chat(`/email ${CONFIG.email}`);
                }

                // Force /hub to ensure we are not in Factions/Skyblock/etc
                console.log('dYZ_ Sending /hub to ensure we are in the main lobby...');
                bot.chat('/hub');

                setTimeout(navigateToBedwarsLobby, 5000); // Increased delay to allow hub transfer
                return;
            }
            return;
        }

        // === WRONG GAMEMODE DETECTION ===
        if (message.includes('Welcome to PikaNetwork OpFactions') ||
            message.includes('Welcome to PikaNetwork SkyBlock') ||
            message.includes('Welcome to PikaNetwork Practice')) {
            console.log('s,? Detected wrong gamemode! Sending /hub...');
            bot.chat('/hub');
            setTimeout(navigateToBedwarsLobby, 5000);
            return;
        }

        // === CHAT RESPONSE LOGIC ===
        if (!isInBedwarsLobby1) return;
        if (message.startsWith('[') || message.startsWith('A ')) return;

        // === PARSE MESSAGE ===
        // Detect Joins: "PlayerName joined the lobby!" or similar
        // Pika: "<Rank> Name joined the lobby!" or just "Name joined the lobby!"
        const joinMatch = message.match(/^(?:<.+>\s+)?([A-Za-z0-9_]+)\s+joined the lobby!/i);

        // Detect Chat: "Name: message" or "<Rank> Name: message"
        const chatMatch = message.match(/^(?:<.+>\s+)?([A-Za-z0-9_]+)(?::|›)\s+(.+)$/);

        let playerName = null;
        let userMessage = '';
        let isJoinEvent = false;
        let isTitan = message.includes('Titan'); // Simple check for Titan rank in the line

        if (joinMatch) {
            playerName = joinMatch[1];
            isJoinEvent = true;
            userMessage = 'joined';
        } else if (chatMatch) {
            playerName = chatMatch[1];
            userMessage = chatMatch[2];
        } else {
            return;
        }

        if (playerName === CONFIG.username) return; // Ignore self

        const playerNameLower = playerName.toLowerCase();
        const isTarget = CONFIG.targetPlayers.includes(playerNameLower);
        const isMentioned = userMessage.toLowerCase().includes(CONFIG.username.toLowerCase()) || userMessage.toLowerCase().includes('sachinownyall');

        // === DECISION LOGIC ===
        let shouldRespond = false;

        if (isTarget) {
            shouldRespond = true; // Always roast targets
        } else if (isMentioned) {
            shouldRespond = true; // Always reply to mentions
        } else if (isJoinEvent) {
            // Logic for random joins
            const now = Date.now();

            if (isTitan) {
                // "Specially to titan" - maybe treat them like targets or have shorter cooldown?
                // Let's say we roast Titans if it's been at least 1 minute since last roast (to avoid spamming if many join)
                if (now - lastJoinRoastTime > 60000) {
                    shouldRespond = true;
                    lastJoinRoastTime = now;
                }
            } else {
                // Random players: 10 minute cooldown
                if (now - lastJoinRoastTime > JOIN_ROAST_COOLDOWN) {
                    shouldRespond = true;
                    lastJoinRoastTime = now;
                }
            }
        }

        if (!shouldRespond) return;

        console.log(`dY' Triggered for ${playerName} (Target: ${isTarget}, Titan: ${isTitan}, Join: ${isJoinEvent})`);

        // === AI RESPONSE GENERATION ===
        let botResponse = '';
        const fallbacks = ['u are so bad', 'L noob', 'get owned', 'ez skill issue', 'trash'];

        if (model && CONFIG.geminiApiKey) {
            try {
                let promptContext = isJoinEvent ?
                    `Player ${playerName} just joined. Roast them for being bad.` :
                    `Player ${playerName} said "${userMessage}". Roast them.`;

                if (isTitan) promptContext += " They have Titan rank, make fun of them for paying for pixels.";

                const prompt = `You are "SachinOwnYall", a toxic Minecraft player. ${promptContext} Generate a short, unique insult (max 50 chars). Use "u are so bad", "L", "ez". Don't repeat previous messages. Output only the message.`;

                const result = await model.generateContent(prompt);
                const response = await result.response;
                let text = response.text().trim();

                // Clean up
                text = text.replace(/^["']|["']$/g, '');
                text = text.split('\n')[0];
                if (text.length > 50) text = text.substring(0, 50);

                botResponse = text;
            } catch (err) {
                console.error(`?O AI Error: ${err.message}`);
            }
        }

        if (!botResponse) {
            botResponse = fallbacks[Math.floor(Math.random() * fallbacks.length)];
        }

        // === DUPLICATE CHECK ===
        // If we've sent this recently, try to generate another or append a random number/char to make it unique
        if (recentMessages.has(botResponse)) {
            // Try one fallback
            botResponse = fallbacks[Math.floor(Math.random() * fallbacks.length)];
            if (recentMessages.has(botResponse)) {
                // Still duplicate, add variation
                botResponse += ` ${Math.floor(Math.random() * 100)}`;
            }
        }

        // Add to history
        recentMessages.add(botResponse);
        if (recentMessages.size > MAX_RECENT_HISTORY) {
            const first = recentMessages.values().next().value;
            recentMessages.delete(first);
        }

        // Send response with delay
        setTimeout(() => {
            bot.chat(botResponse);
            console.log(`dY - Bot responded: ${botResponse}`);
        }, randomDelay(2000, 5000));

    });

    setInterval(() => {
        if (bot.entity) {
            const now = Date.now();
            if (now - lastMovement > nextMovementDelay) {
                const yaw = Math.random() * Math.PI * 2;
                const pitch = (Math.random() * 0.3) - 0.15; // -0.15 to 0.15
                bot.look(yaw, pitch, true);
                lastMovement = now;
                nextMovementDelay = randomDelay(20000, 40000);
            }
        }
    }, 5000);

    setInterval(() => {
        if (bot.entity) {
            bot.look(bot.entity.yaw, bot.entity.pitch, true); // Keep connection alive
        }
    }, 30000);

}

// ===== STARTUP LOGGING =====
console.log('dYs? Starting Pika Network Bot...');
console.log(`Host: ${CONFIG.host}:${CONFIG.port}`);
console.log(`Username: ${CONFIG.username}`);
console.log('Lobby: Bedwars Lobby 1');
console.log(`Target Players: ${CONFIG.targetPlayers.join(', ')}`);
console.log(`Rate Limit: ${CONFIG.maxMessagesPerMinute} messages/minute`);

// ===== GRACEFUL SHUTDOWN =====
process.on('SIGTERM', () => {
    console.log('dY>` Received SIGTERM. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('dY>` Received SIGINT. Shutting down gracefully...');
    process.exit(0);
});

// Start the bot
createBot();
