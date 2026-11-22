// =============================================================================
// ShareWise Permanent 100% Free WhatsApp Bot (Powered by Baileys)
// Zero API Costs • Works in Personal Chats & WhatsApp Groups • No Credit Card
// =============================================================================

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const path = require('path');
const fs = require('fs');
const qrcodeTerminal = require('qrcode-terminal');
const QRCode = require('qrcode');
const http = require('http');

const SHAREWISE_API_URL = 'https://sharewise-gules.vercel.app/api/whatsapp';
const AUTH_FOLDER = path.join(__dirname, 'auth_session');
const QR_HTML_PATH = path.join(__dirname, 'qr.html');
const PORT = 3005;

let latestQrString = null;
let isConnected = false;

// 1. Local Visual QR Server (Open in browser if terminal QR is hard to scan)
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  if (isConnected) {
    return res.end(`
      <html>
        <head><title>ShareWise WhatsApp Bot</title><meta http-equiv="refresh" content="5"></head>
        <body style="font-family: system-ui; text-align: center; padding: 50px; background: #0f172a; color: #fff;">
          <h1 style="color: #10b981;">🟢 ShareWise Bot Connected & Active!</h1>
          <p style="color: #94a3b8;">Your WhatsApp is linked. You can now text <strong>Dinner 600</strong> or <strong>Balance</strong> in any chat or group.</p>
        </body>
      </html>
    `);
  }

  if (!latestQrString) {
    return res.end(`
      <html>
        <head><title>ShareWise WhatsApp Bot</title><meta http-equiv="refresh" content="2"></head>
        <body style="font-family: system-ui; text-align: center; padding: 50px; background: #0f172a; color: #fff;">
          <h2>⏳ Generating WhatsApp QR Code...</h2>
          <p>Please wait 3 seconds and this page will refresh with the scan code.</p>
        </body>
      </html>
    `);
  }

  QRCode.toDataURL(latestQrString, { width: 320, margin: 2 }, (err, url) => {
    if (err) return res.end('<p>Error generating QR</p>');
    res.end(`
      <html>
        <head>
          <title>Scan WhatsApp QR - ShareWise Bot</title>
          <meta http-equiv="refresh" content="20">
          <meta name="viewport" content="width=device-width, initial-scale=1">
        </head>
        <body style="font-family: system-ui; text-align: center; padding: 30px; background: #0f172a; color: #fff;">
          <h2 style="color: #6366f1; margin-bottom: 5px;">📱 Link ShareWise WhatsApp Bot</h2>
          <p style="color: #94a3b8; font-size: 14px; margin-top: 0;">Open WhatsApp ➔ <strong>Settings</strong> (or 3 dots) ➔ <strong>Linked Devices</strong> ➔ <strong>Link a Device</strong> and scan this code:</p>
          <div style="background: #fff; padding: 15px; border-radius: 20px; display: inline-block; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
            <img src="${url}" alt="WhatsApp QR Code" style="display: block;" />
          </div>
          <p style="color: #64748b; font-size: 12px; margin-top: 20px;">Code refreshes automatically. Once scanned, you never need to scan again.</p>
        </body>
      </html>
    `);
  });
});

server.listen(PORT, () => {
  console.log(`\n=============================================================`);
  console.log(`🌐 Visual QR Code Page: http://localhost:${PORT}`);
  console.log(`=============================================================\n`);
});

// 2. Connect to WhatsApp via Baileys
async function startShareWiseBot() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);
  const { version, isLatest } = await fetchLatestBaileysVersion();

  console.log(`🤖 Starting ShareWise WhatsApp Bot (Baileys v${version.join('.')}, isLatest: ${isLatest})...`);

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }), // Silent logs to keep terminal clean
    printQRInTerminal: false,
    browser: ['ShareWise Assistant', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      latestQrString = qr;
      console.log('\n📲 SCAN THIS QR CODE IN WHATSAPP TO LINK BOT:');
      qrcodeTerminal.generate(qr, { small: true });
      console.log(`\n👉 OR open this link in your browser to scan cleanly:`);
      console.log(`   http://localhost:${PORT}\n`);
    }

    if (connection === 'close') {
      isConnected = false;
      const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log(`⚠️ Connection closed. Reason:`, lastDisconnect?.error?.message || 'unknown');
      if (shouldReconnect) {
        console.log('🔄 Reconnecting automatically in 4 seconds...');
        setTimeout(startShareWiseBot, 4000);
      } else {
        console.log('❌ Logged out from WhatsApp. Clear auth_session folder and restart to re-pair.');
      }
    } else if (connection === 'open') {
      isConnected = true;
      latestQrString = null;
      console.log('\n=============================================================');
      console.log('🎉 SHAREWISE WHATSAPP BOT IS LIVE & CONNECTED!');
      console.log('=============================================================');
      console.log('You can now send messages in direct chats or groups like:');
      console.log(' • "Dinner 600"');
      console.log(' • "Pizza 450 paid by Pushkar"');
      console.log(' • "Balance"');
      console.log(' • "Help"');
      console.log('=============================================================\n');
    }
  });

  // 3. Handle Incoming WhatsApp Messages
  sock.ev.on('messages.upsert', async (m) => {
    if (m.type !== 'notify') return;

    for (const msg of m.messages) {
      // Don't process status updates
      if (msg.key.remoteJid === 'status@broadcast') continue;

      // Extract message text
      const text = (
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        msg.message?.imageMessage?.caption ||
        ''
      ).trim();

      if (!text) continue;

      // Check if message looks like an expense or bot command
      const isCommand = /^(help|hi|hello|start|balance|status|debts|recent|groups|list|join|\b(?:dinner|lunch|breakfast|food|pizza|burger|chai|coffee|cafe|snacks|drinks|beer|party|cab|uber|ola|auto|petrol|diesel|travel|trip|flight|train|rent|flat|maid|grocery|groceries|blinkit|zepto|instamart|movie|recharge|spend|spent|paid)\b|\d+\s*(?:rs|₹|inr)?|\b(?:rs|₹|inr)\s*\d+)/i.test(text);

      // If message is in group, only trigger if command matches or bot is mentioned
      const isGroup = msg.key.remoteJid.endsWith('@g.us');
      if (isGroup && !isCommand) {
        continue;
      }

      if (!isCommand) continue;

      const senderPhone = (msg.key.participant || msg.key.remoteJid).replace(/[^0-9]/g, '');
      const pushName = msg.pushName || 'Member';

      console.log(`📩 Received from ${pushName} (${senderPhone}): "${text}"`);

      try {
        // Send to ShareWise serverless backend
        const res = await fetch(SHAREWISE_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            Body: text,
            From: `whatsapp:+${senderPhone}`,
            ProfileName: pushName
          })
        });

        const replyXml = await res.text();

        // Extract message from TwiML XML <Message>...</Message>
        const match = replyXml.match(/<Message>([\s\S]*?)<\/Message>/);
        let replyText = match ? match[1] : '';

        // Unescape XML entities
        replyText = replyText
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .trim();

        if (replyText) {
          // Reply directly to user / group
          await sock.sendMessage(msg.key.remoteJid, { text: replyText }, { quoted: msg });
          console.log(`📤 Replied to ${pushName}: "${replyText.split('\n')[0]}..."`);
        }
      } catch (err) {
        console.error('Error forwarding message to ShareWise:', err);
      }
    }
  });
}

startShareWiseBot().catch(err => {
  console.error('Fatal Bot Startup Error:', err);
});
