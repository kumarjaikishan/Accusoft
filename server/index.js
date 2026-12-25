try {
  require('dotenv').config();
} catch (err) {
  // Loaded via Node.js native --env-file or system environment in production
}
const connectDB = require('./conn/conn')
// require('./utils/nodecron')
// require('./test');
const express = require('express');
const mongoose = require('mongoose');
const compression = require('compression');
const app = express();
const port = process.env.PORT || 5000;
const cors = require('cors');
const helmet = require('helmet');
const errorHandler = require('./utils/errorHandler');
const route = require('./router/route');
const cookieParser = require("cookie-parser");

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
];

// Trust first reverse proxy (Nginx) so req.ip and rate limiters see real client IPs
app.set('trust proxy', 1);

// 🛡️ Zero-overhead security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(compression());

app.use(cors({
  origin: allowedOrigins,  // frontend URL
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());
app.use("/api", route);

// 404 handler — must be BEFORE the error handler
app.use((req, res, next) => {
  next({ statusCode: 404, message: 'Endpoint not found' });
});

app.use(errorHandler);

let server;
let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received: closing HTTP server and MongoDB connection...`);

  const forceExit = setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
  forceExit.unref();

  const closeDb = () =>
    mongoose.connection.close()
      .then(() => {
        clearTimeout(forceExit);
        process.exit(0);
      })
      .catch((err) => {
        console.error('Error closing MongoDB connection:', err.message);
        clearTimeout(forceExit);
        process.exit(1);
      });

  if (server) {
    server.close(closeDb);
  } else {
    closeDb();
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

connectDB().then(() => {
  server = app.listen(port, () => {
    console.log(`server listening at ${port}`);
  });
});
