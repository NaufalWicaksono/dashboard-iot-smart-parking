require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5183')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'smart_parking_db',
  },
  mqtt: {
    host: process.env.MQTT_HOST || '127.0.0.1',
    port: parseInt(process.env.MQTT_PORT || '1883', 10),
    username: process.env.MQTT_USERNAME || '',
    password: process.env.MQTT_PASSWORD || '',
  },
  feePerHour: parseInt(process.env.FEE_PER_HOUR || '2000', 10),
  rfidCooldownMs: parseInt(process.env.RFID_COOLDOWN_MS || '5000', 10),
  slotStableMs: parseInt(process.env.SLOT_STABLE_MS || '3000', 10),
  whatsapp: {
    provider: process.env.WHATSAPP_PROVIDER || 'selfhost',
    sessionPath: process.env.WA_SESSION_PATH || '/app/.wwebjs_auth',
    callmebotKey: process.env.CALLMEBOT_API_KEY || '',
    callmebotUrl: process.env.CALLMEBOT_API_URL || 'https://api.callmebot.com/whatsapp.php',
    fonnteToken: process.env.FONNTE_TOKEN || '',
    fonnteUrl: process.env.FONNTE_API_URL || 'https://api.fonnte.com/send',
    toNumber: process.env.WHATSAPP_TO_NUMBER || '6285286274300',
  },
  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN || '',
    chatId: process.env.TELEGRAM_CHAT_ID || '',
  },
};
