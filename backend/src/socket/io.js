const { Server } = require('socket.io');
let io = null;

function initSocket(httpServer, corsOrigin) {
  io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
  });
  return io;
}

function getIO() {
  return io;
}

function emitSlotUpdate(payload) {
  if (io) io.emit('slot:update', payload);
}

function emitTransactionEvent(event, payload) {
  if (io) io.emit(event, payload);
}

function emitDeviceEvent(event, payload) {
  if (io) io.emit(event, payload);
}

module.exports = { initSocket, getIO, emitSlotUpdate, emitTransactionEvent, emitDeviceEvent };
