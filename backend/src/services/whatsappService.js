const fs = require('fs');
const path = require('path');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const env = require('../config/env');

async function sendTelegramNotification(slotCode, recipientNumber) {
  const message = `SMART PARKING\n\nKonfirmasi parkir berhasil!\nLokasi Parkir: ${slotCode}\nID Telegram: ${env.telegram.chatId}`;
  const response = await fetch(`https://api.telegram.org/bot${env.telegram.token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.telegram.chatId, text: message }),
  });
  if (!response.ok) throw new Error(`Telegram HTTP ${response.status}`);
  return { sent: true };
}

let client;
let ready = false;

function normalizeNumber(value) {
  return String(value || '').replace(/[^\d]/g, '');
}

function clearProfileLocks(dataPath) {
  const dir = path.join(dataPath, 'session');
  for (const file of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
    try { fs.rmSync(path.join(dir, file), { force: true }); } catch (err) { /* ignore */ }
  }
}

function initWhatsApp() {
  if (env.whatsapp.provider !== 'selfhost') return;

  const dataPath = process.env.WA_SESSION_PATH || '/app/.wwebjs_auth';
  clearProfileLocks(dataPath);

  client = new Client({
    authStrategy: new LocalAuth({ dataPath }),
    puppeteer: {
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-software-rasterizer',
        '--no-zygote',
      ],
    },
  });

  client.on('qr', (qr) => {
    console.log('[WHATSAPP] Scan QR berikut dari WhatsApp > Perangkat tertaut:');
    qrcode.generate(qr, { small: true });
  });
  client.on('authenticated', () => console.log('[WHATSAPP] Authenticated'));
  client.on('ready', () => { ready = true; console.log('[WHATSAPP] Siap mengirim pesan'); });
  client.on('disconnected', (reason) => { ready = false; console.warn('[WHATSAPP] Terputus:', reason); });
  client.on('auth_failure', (message) => { ready = false; console.error('[WHATSAPP] Auth gagal:', message); });
  client.initialize().catch((err) => console.error('[WHATSAPP] Gagal initialize:', err.message));
}

async function sendParkingNotification(slotCode, recipientNumber) {
  if (env.telegram.token && env.telegram.chatId) return sendTelegramNotification(slotCode, recipientNumber);

  const message = `🅿️ SMART PARKING\n\nKonfirmasi parkir berhasil!\n\n📍 Lokasi Parkir: ${slotCode}\n📅 Tanggal: ${new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}\n\nTerima kasih telah menggunakan layanan Smart Parking. Selamat beraktivitas!`;
  const targetNumber = recipientNumber || env.whatsapp.toNumber;
  const target = `${normalizeNumber(targetNumber)}@c.us`;

  if (!ready) {
    console.warn('[WHATSAPP] Belum siap. Scan QR atau tunggu koneksi WhatsApp.');
    return { sent: false, skipped: true };
  }

  await client.sendMessage(target, message);
  console.log(`[WHATSAPP] Pesan terkirim ke ${env.whatsapp.toNumber}`);
  return { sent: true };
}

module.exports = { initWhatsApp, sendParkingNotification };
