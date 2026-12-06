<template>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>UID RFID</th>
          <th>Jam Masuk</th>
          <th>Jam Keluar</th>
          <th>Durasi</th>
          <th>Biaya</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="transactions.length === 0">
          <td colspan="6" class="empty-row">Belum ada transaksi</td>
        </tr>
        <tr v-for="tx in transactions" :key="tx.id">
          <td class="mono">{{ tx.rfid_uid }}</td>
          <td>{{ formatDateTime(tx.entry_time) }}</td>
          <td>{{ tx.exit_time ? formatDateTime(tx.exit_time) : '-' }}</td>
          <td>{{ formatDuration(tx) }}</td>
          <td>{{ formatFee(tx) }}</td>
          <td>
            <span class="badge" :class="tx.status === 'PARKING' ? 'parking' : 'completed'">
              {{ tx.status === 'PARKING' ? 'PARKING' : 'COMPLETED' }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
const props = defineProps({
  transactions: {
    type: Array,
    required: true,
  },
});

function formatDateTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(tx) {
  if (tx.status !== 'COMPLETED' || tx.duration_minutes === null) return '-';
  const minutes = tx.duration_minutes;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} menit`;
}

function formatFee(tx) {
  if (tx.status !== 'COMPLETED') return '-';
  const fee = Number(tx.fee) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(fee);
}
</script>
