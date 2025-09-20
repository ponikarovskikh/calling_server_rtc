// server/server.js — версия для Render.com
const express = require('express');
const http = require('http'); // ← возвращаем http (Render сам обернёт в HTTPS)
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();

// Путь к public
const publicPath = path.join(__dirname, '../public');
if (!fs.existsSync(publicPath)) {
  console.error('❌ Папка public не найдена:', publicPath);
  process.exit(1);
}
if (!fs.existsSync(path.join(publicPath, 'index.html'))) {
  console.error('❌ Файл index.html не найден');
  process.exit(1);
}

app.use(express.static(publicPath));

app.get('/', (req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

// Создаём HTTP сервер (Render сам обернёт его в HTTPS)
const server = http.createServer(app);

// Socket.IO — настраиваем для работы через прокси (Render использует reverse proxy)
const io = socketIo(server, {
  cors: {
    origin: "*", // Для теста. В продакшене лучше указать точные домены.
    methods: ["GET", "POST"]
  },
  transports: ['websocket'], // Только WebSocket для стабильности
});

// Логи
const log = {
  info: (msg) => console.log(`\x1b[36m[${new Date().toISOString()}] ℹ️  ${msg}\x1b[0m`),
  success: (msg) => console.log(`\x1b[32m[${new Date().toISOString()}] ✅ ${msg}\x1b[0m`),
  warn: (msg) => console.log(`\x1b[33m[${new Date().toISOString()}] ⚠️  ${msg}\x1b[0m`),
  error: (msg) => console.log(`\x1b[31m[${new Date().toISOString()}] ❌ ${msg}\x1b[0m`),
  signal: (msg) => console.log(`\x1b[35m[${new Date().toISOString()}] 📩 ${msg}\x1b[0m`),
  user: (msg) => console.log(`\x1b[34m[${new Date().toISOString()}] 👤 ${msg}\x1b[0m`)
};

// Храним комнаты
const rooms = {};

io.on('connection', (socket) => {
  log.success(`Новое подключение: ${socket.id}`);

  socket.on('join-room', (roomId) => {
    if (!roomId) {
      log.warn(`Попытка подключения без roomId от ${socket.id}`);
      return;
    }

    socket.join(roomId);
    log.user(`Пользователь ${socket.id} присоединился к комнате "${roomId}"`);

    socket.to(roomId).emit('user-connected', socket.id);
    log.info(`Отправлено "user-connected" для ${socket.id} в комнату ${roomId}`);

    socket.on('disconnect', () => {
      socket.to(roomId).emit('user-disconnected', socket.id);
      log.user(`Пользователь ${socket.id} отключился из комнаты "${roomId}"`);
    });
  });

  socket.on('signal', (data) => {
    if (!data || !data.type || !data.roomId) {
      log.error(`Некорректный сигнал от ${socket.id}:`, data);
      return;
    }

    log.signal(`Тип: "${data.type}" | Комната: "${data.roomId}" | От: ${socket.id}`);

    try {
      socket.to(data.roomId).emit('signal', data);
      log.info(`Сигнал "${data.type}" переслан в комнату "${data.roomId}"`);
    } catch (err) {
      log.error(`Ошибка при пересылке сигнала: ${err.message}`);
    }
  });

  socket.on('error', (err) => {
    log.error(`Ошибка сокета ${socket.id}: ${err.message}`);
  });
});

server.on('error', (err) => {
  log.error(`Ошибка HTTP сервера: ${err.message}`);
});

// Render назначает порт через process.env.PORT
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  log.success(`🚀 Сигнальный сервер запущен на порту ${PORT}`);
  log.info(`🌐 Открой в браузере: https://твой-сайт.onrender.com`);
});