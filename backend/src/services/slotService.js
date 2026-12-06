const { emitSlotUpdate } = require('../socket/io');

const SLOT_LABELS = { 1: 'A', 2: 'B', 3: 'C' };

const slots = {
  1: { slot: 'A', number: 1, status: 'UNKNOWN', distance: null },
  2: { slot: 'B', number: 2, status: 'UNKNOWN', distance: null },
  3: { slot: 'C', number: 3, status: 'UNKNOWN', distance: null },
};

function handleSlotStatus(number, payload) {
  const n = Number(number);
  if (!slots[n]) return;

  const status = String(payload).trim().toUpperCase();
  if (status !== 'EMPTY' && status !== 'OCCUPIED') return;

  const changed = slots[n].status !== status;
  slots[n].status = status;

  if (changed) {
    console.log(`[SLOT] Slot ${SLOT_LABELS[n]} -> ${status}`);
    emitSlotUpdate({ ...slots[n] });
  }
}

function handleSlotDistance(number, payload) {
  const n = Number(number);
  if (!slots[n]) return;

  const distance = parseFloat(payload);
  if (Number.isNaN(distance)) return;

  slots[n].distance = Math.round(distance * 100) / 100;
  emitSlotUpdate({ ...slots[n] });
}

function getSlots() {
  return Object.values(slots);
}

module.exports = { handleSlotStatus, handleSlotDistance, getSlots };
