import io from 'socket.io-client';

const URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const socket = io(URL, {
  autoConnect: false,
});

export function connectSocket() {
  socket.connect();
}

export function onSocketEvent(event, handler) {
  socket.on(event, handler);
  return () => socket.off(event, handler);
}

export function onConnectionChange(handler) {
  socket.on('connect', () => handler(true));
  socket.on('disconnect', () => handler(false));
  return () => {
    socket.off('connect');
    socket.off('disconnect');
  };
}

export function disconnectSocket() {
  socket.disconnect();
}

export default socket;
