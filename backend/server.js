const http = require('http');
const { Server } = require('socket.io');
const config = require('./config');
const { db, closeConnection } = require('./db/database');
const { createApp } = require('./app');
const { isSupabaseConfigured } = require('./db/supabase');
const { reminderScheduler } = require('./services/reminderScheduler');
const { startBackups } = require('./services/backupService');
const { resolveChannel } = require('./utils/socketChannels');

// 1. Initialize HTTP Server
const server = http.createServer();

// 2. Initialize Socket.IO attached to HTTP server. Clients only ever send a
// tiny join payload, so the buffer is capped well below the 1 MB default.
const io = new Server(server, {
  cors: {
    origin: config.allowedOrigins,
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 10 * 1024
});



// 3. Attach Socket.IO real-time channels
io.on('connection', (socket) => {
  console.log(`[Socket.IO] Student client connected: ${socket.id}`);

  socket.on('join_commute_channel', (data) => {
    // Channel names come straight from the client: constrain shape and count.
    const result = resolveChannel(data, socket.rooms.size);
    if (!result.ok) {
      socket.emit('channel_error', { message: result.reason });
      return;
    }
    const channel = result.channel;

    socket.join(channel);
    console.log(`[Socket.IO] Socket ${socket.id} joined channel: ${channel}`);
    socket.emit('channel_joined', { channel, status: 'connected' });
  });

  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Student client disconnected: ${socket.id}`);
  });
});

// 4. Create Express app with Socket.IO instance and attach to HTTP server
const app = createApp({ io, checkBreachedPasswords: // Only a real server run calls the breach list, not tests that import this file
  require.main === module && process.env.PASSWORD_BREACH_CHECK !== 'off' });
server.on('request', app);

// 5. Graceful shutdown handler
let isShuttingDown = false;
let stopBackups = () => {};

function setupGracefulShutdown() {
  const handleSignal = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`\n[Shutdown] Received ${signal}. Initiating graceful shutdown...`);

    // Safety timeout in case open connections stall
    const forceExitTimer = setTimeout(() => {
      console.error('[Shutdown] Shutdown timed out (5000ms). Forcefully exiting process.');
      process.exit(1);
    }, 5000);
    forceExitTimer.unref();

    closeServer()
      .then(() => {
        console.log('[Shutdown] Graceful shutdown completed cleanly. Exiting.');
        process.exit(0);
      })
      .catch((err) => {
        console.error('[Shutdown] Error during graceful shutdown:', err.message);
        process.exit(1);
      });
  };

  process.once('SIGTERM', () => handleSignal('SIGTERM'));
  process.once('SIGINT', () => handleSignal('SIGINT'));
}

/**
 * Starts the HTTP and Socket.IO server.
 * Idempotent: avoids starting multiple listeners if already listening.
 *
 * @param {number} [port=config.port]
 * @param {string} [host=config.host]
 * @returns {Promise<http.Server>}
 */
async function startServer(port = config.port, host = config.host) {
  if (server.listening) {
    console.warn(`[Server] Server is already listening on ${host}:${port}`);
    return server;
  }

  return new Promise((resolve, reject) => {
    const errorHandler = (err) => {
      console.error('\n' + '='.repeat(60));
      console.error(' FATAL SERVER BOOTSTRAP ERROR');
      console.error('='.repeat(60));
      console.error(` Failed to bind to ${host}:${port}: ${err.message}`);
      console.error('='.repeat(60) + '\n');
      reject(err);
    };

    server.once('error', errorHandler);

    server.listen(port, host, () => {
      server.removeListener('error', errorHandler);

      console.log(`=======================================================`);
      console.log(` Smart Student Commute Companion Server Running`);
      console.log(` Host: ${host}`);
      console.log(` Port: ${port}`);
      console.log(` City: Mumbai Public Transit Network (GTFS)`);
      console.log(` Socket.IO: Ready for Live Student Reports`);
      console.log(` Environment: ${config.nodeEnv}`);
      console.log(` Gemini AI: ${config.geminiApiKey ? 'Configured (Active)' : 'Not configured (Deterministic fallback active)'}`);
      console.log(` Database: ${isSupabaseConfigured() ? `Supabase PostgreSQL (Active: ${config.supabase?.url})` : `SQLite (${config.database.path})`}`);
      console.log(`=======================================================`);

      // Due reminders and commute disruption alerts are only ever delivered by
      // this loop (the process endpoints are manual triggers), so a running
      // server must start it. Tests that import the app never reach here.
      if (!config.isTest) {
        reminderScheduler.startScheduler();
        stopBackups = startBackups(db, config.database.path);
      }
      resolve(server);
    });
  });
}

/**
 * Cleanly closes the HTTP server, Socket.IO server, and database connection.
 *
 * @returns {Promise<void>}
 */
async function closeServer() {
  return new Promise((resolve) => {
    const finalize = () => {
      try {
        reminderScheduler.stopScheduler();
        stopBackups();
      } catch (e) {}

      try {
        if (io) io.close();
      } catch (e) {}

      try {
        closeConnection();
      } catch (e) {}

      resolve();
    };

    if (server.listening) {
      // Live sockets and idle keep-alive connections would hold close() open
      io.disconnectSockets(true);
      server.close((err) => {
        if (err) {
          console.error('[Server] Error while closing HTTP server:', err.message);
        }
        finalize();
      });
      server.closeIdleConnections?.();
    } else {
      finalize();
    }
  });
}

// Setup termination signal listeners
setupGracefulShutdown();

// 6. Only auto-start listener if executed directly as script (e.g. node server.js)
if (require.main === module) {
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled promise rejection:', reason?.message || reason);
  });
  startServer().catch(() => {
    process.exit(1);
  });
}

module.exports = {
  app,
  server,
  io,
  startServer,
  closeServer
};
