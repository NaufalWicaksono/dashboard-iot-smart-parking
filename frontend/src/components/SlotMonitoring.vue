<template>
  <div class="slots-grid">
    <div
      v-for="s in slots"
      :key="s.number"
      class="slot-card"
      :class="cardClass(s)"
    >
      <span class="indicator"></span>
      <div class="slot-name">Slot {{ s.slot }}</div>
      <span class="slot-status" :class="statusClass(s)">{{ statusLabel(s) }}</span>
      <div class="slot-distance">
        Jarak sensor
        <strong>{{ distanceLabel(s) }}</strong>
      </div>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  slots: {
    type: Array,
    required: true,
  },
});

function cardClass(s) {
  if (s.status === 'OCCUPIED') return 'occupied';
  if (s.status === 'EMPTY') return 'empty';
  return '';
}

function statusClass(s) {
  if (s.status === 'OCCUPIED') return 'terisi';
  if (s.status === 'EMPTY') return 'kosong';
  return 'unknown';
}

function statusLabel(s) {
  if (s.status === 'OCCUPIED') return 'TERISI';
  if (s.status === 'EMPTY') return 'KOSONG';
  return 'MEMANTAU';
}

function distanceLabel(s) {
  if (s.distance === null || s.distance === undefined) return '--';
  return `${s.distance} cm`;
}
</script>
