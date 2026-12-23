const mqtt = require('mqtt');
const env = require('../config/env');
const { handleRfidIn, processRfidOut } = require('../services/parkingService');
const { handleSlotStatus, handleSlotDistance } = require('../services/slotService');
const { emitDeviceEvent } = require('../socket/io');

const TOPIC_RFID_IN = 'smartparking/rfid/in/uid';
const TOPIC_RFID_OUT = 'smartparking/rfid/out/uid';
const TOPIC_RFID_LEGACY = 'smartparking/rfid';
const TOPIC_OUT_RESULT = 'smartparking/rfid/out/result';
const TOPIC_GATE_IN_CMD = 'smartparking/gate/in/cmd';
const TOPIC_GATE_OUT_CMD = 'smartparking/gate/out/cmd';
const TOPIC_GATE_LEGACY_CMD = 'smartparking/palang';
const TOPIC_GATE_IN_STATUS = 'smartparking/gate/in/status';
const TOPIC_GATE_OUT_STATUS = 'smartparking/gate/out/status';
const TOPIC_GATE_OBSTACLE = 'smartparking/gate/in/obstacle';
const TOPIC_SLOT_STATUS = 'smartparking/slot/+';
const TOPIC_SLOT_DISTANCE = 'smartparking/slot/+/distance';
let client = null;

function publishMqtt(topic, payload, options = {}) {
  if (!client || !client.connected) return false;
  client.publish(topic, String(payload), { retain: false, ...options }, (err) => {
    if (err) console.error(`[MQTT] Gagal publish ${topic}:`, err.message);
  });
  return true;
}

function publishGateOpen(gate = 'in', correlationId) {
  const topic = gate === 'out' ? TOPIC_GATE_OUT_CMD : TOPIC_GATE_IN_CMD;
  return publishMqtt(topic, correlationId ? JSON.stringify({ command: 'OPEN', correlation_id: correlationId }) : 'OPEN');
}

function connectMqtt() {
  const options = { host: env.mqtt.host, port: env.mqtt.port, reconnectPeriod: 3000 };
  if (env.mqtt.username) { options.username = env.mqtt.username; options.password = env.mqtt.password; }
  client = mqtt.connect(options);
  client.on('connect', () => {
    console.log(`[MQTT] Terhubung ke broker ${env.mqtt.host}:${env.mqtt.port}`);
    client.subscribe([TOPIC_RFID_IN, TOPIC_RFID_OUT, TOPIC_RFID_LEGACY, TOPIC_SLOT_STATUS, TOPIC_SLOT_DISTANCE, TOPIC_GATE_IN_STATUS, TOPIC_GATE_OUT_STATUS, TOPIC_GATE_OBSTACLE]);
  });
  client.on('message', async (topic, payload) => {
    const message = payload.toString().trim();
    if (topic === TOPIC_RFID_IN) { emitDeviceEvent('rfid:update', message.toUpperCase()); await handleRfidIn(message); return; }
    if (topic === TOPIC_RFID_OUT) { let data; try { data = JSON.parse(message); } catch { const parts = message.split('|'); data = { uid: parts[0], correlation_id: parts[1] }; } await processRfidOut(data.uid || data.rfid_uid, data.correlation_id); return; }
    if (topic === TOPIC_RFID_LEGACY) { emitDeviceEvent('rfid:update', message.toUpperCase()); await handleRfidIn(message); return; }
    if (topic === TOPIC_GATE_IN_STATUS || topic === TOPIC_GATE_OUT_STATUS) { emitDeviceEvent('gate:status', message.toUpperCase()); return; }
    if (topic === TOPIC_GATE_OBSTACLE) { emitDeviceEvent('gate:obstacle', message.toUpperCase()); return; }
    const statusMatch = topic.match(/^smartparking\/slot\/(\d+)$/);
    if (statusMatch) { handleSlotStatus(statusMatch[1], message); return; }
    const distanceMatch = topic.match(/^smartparking\/slot\/(\d+)\/distance$/);
    if (distanceMatch) handleSlotDistance(distanceMatch[1], message);
  });
  client.on('error', (err) => console.error('[MQTT] Error:', err.message));
  client.on('reconnect', () => console.log('[MQTT] Mencoba reconnect...'));
  return client;
}

module.exports = { connectMqtt, publishMqtt, publishGateOpen, TOPIC_OUT_RESULT, TOPIC_GATE_LEGACY_CMD };
