const mqtt = require('mqtt');
const env = require('../config/env');
const { handleRfidTap } = require('../services/parkingService');
const { handleSlotStatus, handleSlotDistance } = require('../services/slotService');

const TOPIC_RFID = 'smartparking/rfid';
const TOPIC_PALANG = 'smartparking/palang';
const TOPIC_SLOT_STATUS = 'smartparking/slot/+';
const TOPIC_SLOT_DISTANCE = 'smartparking/slot/+/distance';

let client = null;

function publishGateOpen() {
  if (!client || !client.connected) {
    console.log('[MQTT] Tidak terhubung, perintah palang tidak terkirim');
    return;
  }
  client.publish(TOPIC_PALANG, 'OPEN', (err) => {
    if (err) console.error('[MQTT] Gagal kirim perintah palang:', err.message);
    else console.log('[MQTT] Perintah palang OPEN terkirim');
  });
}

function connectMqtt() {
  const options = {
    host: env.mqtt.host,
    port: env.mqtt.port,
    reconnectPeriod: 3000,
  };
  if (env.mqtt.username) {
    options.username = env.mqtt.username;
    options.password = env.mqtt.password;
  }

  client = mqtt.connect(options);

  client.on('connect', () => {
    console.log(`[MQTT] Terhubung ke broker ${env.mqtt.host}:${env.mqtt.port}`);
    client.subscribe([TOPIC_RFID, TOPIC_SLOT_STATUS, TOPIC_SLOT_DISTANCE], (err) => {
      if (err) console.error('[MQTT] Subscribe gagal:', err.message);
      else console.log('[MQTT] Subscribe topik RFID & slot berhasil');
    });
  });

  client.on('message', (topic, payload) => {
    const message = payload.toString();

    if (topic === TOPIC_RFID) {
      handleRfidTap(message);
      return;
    }

    const statusMatch = topic.match(/^smartparking\/slot\/(\d+)$/);
    if (statusMatch) {
      handleSlotStatus(statusMatch[1], message);
      return;
    }

    const distanceMatch = topic.match(/^smartparking\/slot\/(\d+)\/distance$/);
    if (distanceMatch) {
      handleSlotDistance(distanceMatch[1], message);
    }
  });

  client.on('error', (err) => {
    console.error('[MQTT] Error:', err.message);
  });

  client.on('reconnect', () => {
    console.log('[MQTT] Mencoba reconnect...');
  });

  return client;
}

module.exports = { connectMqtt, publishGateOpen };
