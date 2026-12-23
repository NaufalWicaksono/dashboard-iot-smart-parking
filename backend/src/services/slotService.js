const { emitSlotUpdate } = require('../socket/io');
const env = require('../config/env');
const { pool } = require('../config/db');

const SLOT_LABELS = { 1: 'H01', 2: 'H02', 3: 'H03' };

const occupiedListeners = [];

function onSlotOccupied(listener) {
  occupiedListeners.push(listener);
}

function notifyOccupied(number) {
  for (const listener of occupiedListeners) {
    try {
      listener(number);
    } catch (err) {
      console.error('[SLOT] Listener error:', err.message);
    }
  }
}

const slots = {
  1: { slot: 'H01', number: 1, status: 'UNKNOWN', rawStatus: 'UNKNOWN', stableSince: null, distance: null },
  2: { slot: 'H02', number: 2, status: 'UNKNOWN', rawStatus: 'UNKNOWN', stableSince: null, distance: null },
  3: { slot: 'H03', number: 3, status: 'UNKNOWN', rawStatus: 'UNKNOWN', stableSince: null, distance: null },
};

function handleSlotStatus(number, payload) {
  const n = Number(number);
  if (!slots[n]) return;
  const status = String(payload).trim().toUpperCase();
  if (status !== 'EMPTY' && status !== 'OCCUPIED') return;
  updateStableStatus(n, status);
}

function handleSlotDistance(number, payload) {
  const n = Number(number);
  if (!slots[n]) return;

  const distance = parseFloat(payload);
  if (Number.isNaN(distance)) return;

  slots[n].distance = Math.round(distance * 100) / 100;
  const sensorStatus = distance <= 5 ? 'OCCUPIED' : distance > 10 ? 'EMPTY' : null;
  if (sensorStatus) updateStableStatus(n, sensorStatus);
  emitSlotUpdate({ ...slots[n] });
}

function persistSlotStatus(number, status) {
  pool.execute('UPDATE parking_slots SET status = ?, updated_at = NOW() WHERE slot_code = ?', [status, SLOT_LABELS[number]])
    .catch((err) => console.error('[SLOT] Gagal menyimpan status slot:', err.message));
}

function updateStableStatus(number, status) {
  const slot = slots[number];
  const now = Date.now();
  if (slot.rawStatus !== status) {
    slot.rawStatus = status;
    slot.stableSince = now;
  }
  if (slot.status === status || now - slot.stableSince < env.slotStableMs) return;
  slot.status = status;
  persistSlotStatus(number, status);
  console.log(`[SLOT] Slot ${SLOT_LABELS[number]} -> ${status} (stabil)`);
  emitSlotUpdate({ ...slot });
  if (status === 'OCCUPIED') notifyOccupied(number);
}

function evaluateStableStatuses() {
  const now = Date.now();
  for (const slot of Object.values(slots)) {
    if (!slot.stableSince) continue;
    if (slot.status === slot.rawStatus) continue;
    if (slot.rawStatus !== 'EMPTY' && slot.rawStatus !== 'OCCUPIED') continue;
    if (now - slot.stableSince < env.slotStableMs) continue;

    slot.status = slot.rawStatus;
    persistSlotStatus(slot.number, slot.status);
    console.log(`[SLOT] Slot ${slot.slot} -> ${slot.status} (stabil)`);
    emitSlotUpdate({ ...slot });
    if (slot.status === 'OCCUPIED') notifyOccupied(slot.number);
  }
}

function getSlots() {
  return Object.values(slots);
}

function isSlotStable(number, status) {
  const slot = slots[Number(number)];
  return Boolean(slot && slot.status === status && slot.stableSince && Date.now() - slot.stableSince >= env.slotStableMs);
}

module.exports = { handleSlotStatus, handleSlotDistance, getSlots, isSlotStable, onSlotOccupied, evaluateStableStatuses };
