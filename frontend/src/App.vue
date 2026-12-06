<template>
  <div>
    <header class="app-header">
      <div>
        <h1>Smart Parking System</h1>
        <div class="subtitle">Monitoring parkir real-time</div>
      </div>
      <span class="conn-badge" :class="{ online: connected }">
        <span class="dot"></span>
        {{ connected ? 'Terhubung' : 'Terputus' }}
      </span>
    </header>

    <section class="section">
      <h2 class="section-title">Parking Slot Monitoring</h2>
      <SlotMonitoring :slots="slots" />
    </section>

    <section class="section">
      <h2 class="section-title">Parking History</h2>
      <ParkingHistory :transactions="transactions" />
    </section>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import SlotMonitoring from './components/SlotMonitoring.vue';
import ParkingHistory from './components/ParkingHistory.vue';
import { fetchSlots, fetchTransactions } from './services/api.js';
import { connectSocket, onSocketEvent, onConnectionChange } from './services/socket.js';

const connected = ref(false);
const slots = ref([
  { slot: 'A', number: 1, status: 'UNKNOWN', distance: null },
  { slot: 'B', number: 2, status: 'UNKNOWN', distance: null },
  { slot: 'C', number: 3, status: 'UNKNOWN', distance: null },
]);
const transactions = ref([]);

const unsubscribers = [];

async function loadInitial() {
  try {
    const [slotData, txData] = await Promise.all([fetchSlots(), fetchTransactions()]);
    if (Array.isArray(slotData) && slotData.length > 0) {
      slots.value = slotData;
    }
    transactions.value = txData;
  } catch (err) {
    console.error('Gagal memuat data awal:', err);
  }
}

function upsertTransaction(tx) {
  const idx = transactions.value.findIndex((t) => t.id === tx.id);
  if (idx >= 0) {
    transactions.value[idx] = { ...transactions.value[idx], ...tx };
  } else {
    transactions.value.unshift(tx);
  }
}

onMounted(() => {
  connectSocket();
  loadInitial();

  unsubscribers.push(
    onConnectionChange((status) => {
      connected.value = status;
      if (status) loadInitial();
    })
  );

  unsubscribers.push(
    onSocketEvent('slot:update', (payload) => {
      const idx = slots.value.findIndex((s) => s.number === payload.number);
      if (idx >= 0) {
        slots.value[idx] = { ...slots.value[idx], ...payload };
      }
    })
  );

  unsubscribers.push(
    onSocketEvent('transaction:new', (tx) => {
      upsertTransaction({ ...tx, exit_time: null, duration_minutes: null, fee: 0 });
    })
  );

  unsubscribers.push(
    onSocketEvent('transaction:completed', (tx) => {
      upsertTransaction(tx);
    })
  );
});

onUnmounted(() => {
  unsubscribers.forEach((fn) => fn());
});
</script>
