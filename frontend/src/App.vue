<template>
  <main class="public-app">
    <header class="hero">
      <div class="brand-mark">SP</div>
      <div><p class="eyebrow">SMART PARKING</p><h1>Temukan tempat parkir Anda</h1><p class="hero-copy">Parkir di slot yang tersedia. Pop-up konfirmasi muncul otomatis saat kendaraan terdeteksi.</p></div>
      <span class="conn-badge" :class="{ online: connected }"><span class="dot"></span>{{ connected ? 'Live' : 'Offline' }}</span>
    </header>

    <section class="status-bar"><span class="live-pulse"></span><span>Status slot real-time</span><span class="status-note">Sensor diperbarui otomatis</span></section>
    <section class="system-status">
      <div><span class="status-caption">PALANG</span><strong :class="gateStatus === 'OPEN' ? 'text-open' : ''">{{ gateStatus === 'OPEN' ? 'Terbuka' : 'Tertutup' }}</strong></div>
      <div><span class="status-caption">SENSOR PALANG</span><strong :class="obstacle === 'DETECTED' ? 'text-warning' : ''">{{ obstacle === 'DETECTED' ? 'Objek terdeteksi' : 'Area aman' }}</strong></div>
      <div><span class="status-caption">RFID TERAKHIR</span><strong>{{ lastRfid || 'Belum ada' }}</strong></div>
    </section>
    <p v-if="error" class="alert error">{{ error }}</p>
    <section class="slots-grid">
      <button v-for="slot in slots" :key="slot.number" class="slot-card" :class="slot.available ? 'available' : slot.status === 'OCCUPIED' ? 'occupied' : 'unknown'" :disabled="!slot.awaiting_confirmation" @click="slot.awaiting_confirmation && choose(slot)">
        <span class="slot-light"></span><span class="slot-label">{{ slot.slot_code }}</span><span class="slot-state">{{ slot.available ? 'Available' : slot.status === 'OCCUPIED' ? 'Occupied' : 'No data' }}</span><span class="slot-hint">{{ slot.available ? 'Slot kosong' : slot.status === 'OCCUPIED' ? (slot.awaiting_confirmation ? 'Ketuk untuk konfirmasi' : 'Slot sedang digunakan') : 'Menunggu data sensor' }}</span>
      </button>
    </section>

    <div v-if="selected && !showForm" class="modal-backdrop"><section class="modal-card"><span class="modal-icon">🅿️</span><h2>Apakah Anda parkir di {{ selected.slot_code }}?</h2><p>Kendaraan terdeteksi di slot ini. Konfirmasi lokasi parkir Anda.</p><div class="modal-actions"><button class="button secondary" @click="cancel">TIDAK</button><button class="button primary" @click="showForm = true">YA, LANJUTKAN</button></div></section></div>
    <div v-if="showForm" class="modal-backdrop"><section class="modal-card"><button class="close-button" @click="cancel">×</button><p class="eyebrow">KONFIRMASI {{ selected.slot_code }}</p><h2>Masukkan nomor WhatsApp</h2><p>Nomor digunakan untuk mengirim konfirmasi lokasi parkir.</p><form @submit.prevent="submit"><label for="phone">Nomor WhatsApp</label><input id="phone" v-model="phone" type="tel" placeholder="628xxxxxxxxxx" required autocomplete="tel" /><p v-if="formError" class="form-error">{{ formError }}</p><button class="button primary full" :disabled="submitting">{{ submitting ? 'Memproses...' : 'Konfirmasi Parkir' }}</button></form></section></div>
    <div v-if="success" class="modal-backdrop"><section class="modal-card success-card"><span class="success-icon">✓</span><h2>Parkir berhasil dikonfirmasi</h2><p>Lokasi Anda: <strong>{{ success.slot_code }}</strong></p><p class="muted">Notifikasi Telegram sudah diproses.</p><button class="button primary full" @click="success = null">Kembali ke dashboard</button></section></div>
    <footer>Smart Parking System <span>•</span> Public Dashboard</footer>
  </main>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { fetchParkingSlots, confirmParking } from './services/api.js';
import { connectSocket, disconnectSocket, onSocketEvent, onConnectionChange } from './services/socket.js';

const slots = ref([1, 2, 3].map((number) => ({ number, slot_code: `H0${number}`, status: 'UNKNOWN', available: false, awaiting_confirmation: false, has_session: false, stableSince: null })));
const connected = ref(false); const selected = ref(null); const showForm = ref(false); const phone = ref(''); const formError = ref(''); const error = ref(''); const submitting = ref(false); const success = ref(null); const gateStatus = ref('CLOSED'); const obstacle = ref('CLEAR'); const lastRfid = ref(''); const unsubscribers = [];

async function load() { try { slots.value = await fetchParkingSlots(); error.value = ''; } catch (err) { error.value = 'Dashboard belum terhubung ke server.'; } }
function choose(slot) { selected.value = slot; showForm.value = false; formError.value = ''; }
function cancel() { selected.value = null; showForm.value = false; phone.value = ''; }
async function submit() { submitting.value = true; formError.value = ''; try { success.value = await confirmParking(selected.value.slot_code, phone.value); cancel(); await load(); } catch (err) { formError.value = err.message; } finally { submitting.value = false; } }
onMounted(() => { connectSocket(); load(); unsubscribers.push(onConnectionChange((status) => { connected.value = status; if (status) load(); })); unsubscribers.push(onSocketEvent('slot:update', load)); unsubscribers.push(onSocketEvent('gate:status', (status) => { gateStatus.value = String(status).toUpperCase(); })); unsubscribers.push(onSocketEvent('gate:obstacle', (status) => { obstacle.value = String(status).toUpperCase(); })); unsubscribers.push(onSocketEvent('rfid:update', (uid) => { lastRfid.value = uid; })); });
onUnmounted(() => { unsubscribers.forEach((unsubscribe) => unsubscribe()); disconnectSocket(); });
</script>
