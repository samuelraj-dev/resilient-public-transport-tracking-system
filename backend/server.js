const createApp = require('./app');
const config = require('./config');
const startMqttSubscriber = require('./mqtt/subscriber');

console.log('[INIT] Starting backend service...');
console.log(`[CONFIG] HTTP port: ${config.port}`);
console.log(`[CONFIG] MQTT broker: ${config.mqttUrl}`);
console.log(`[CONFIG] MQTT topic: ${config.mqttTopic}`);

const app = createApp();
const mqttClient = startMqttSubscriber();

const server = app.listen(config.port, () => {
  console.log(`[HTTP] Server listening on http://localhost:${config.port}`);
  console.log('[HTTP] Endpoint: GET /location');
});

function shutdown(signal) {
  console.log(`[SHUTDOWN] Received ${signal}, closing services...`);

  if (mqttClient) {
    mqttClient.end(true);
  }

  server.close(() => {
    console.log('[SHUTDOWN] HTTP server closed');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
