const mqtt = require('mqtt');
const config = require('../config');
const normalizeLocation = require('./normalizeLocation');
const { setLatestLocation, getLatestLocation } = require('../store/locationStore');

function startMqttSubscriber() {
  console.log(`[MQTT] Connecting to ${config.mqttUrl}`);

  const client = mqtt.connect(config.mqttUrl, {
    clean: true,
    connectTimeout: 4000,
    reconnectPeriod: 1000,
  });

  client.on('connect', () => {
    console.log('[MQTT] Connected');
    if (String(config.mqttUrl).includes('hivemq.com')) {
      console.log('Connected to public MQTT broker');
    }
    client.subscribe(config.mqttTopic, (error) => {
      if (error) {
        console.error(`[MQTT] Subscribe failed for "${config.mqttTopic}"`, error);
        return;
      }
      console.log(`[MQTT] Subscribed to "${config.mqttTopic}"`);
    });
  });

  client.on('message', (topic, messageBuffer) => {
    try {
      const rawMessage = messageBuffer.toString();
      console.log(`[MQTT] Received on "${topic}": ${rawMessage}`);

      const parsed = JSON.parse(rawMessage);
      const normalized = normalizeLocation(parsed);
      setLatestLocation(normalized);

      console.log('[STORE] Current latest location:', getLatestLocation());
    } catch (error) {
      console.error('[MQTT] Failed to process incoming message', error);
    }
  });

  client.on('error', (error) => {
    console.error('[MQTT] Connection error', error);
  });

  client.on('reconnect', () => {
    console.log('[MQTT] Reconnecting...');
  });

  return client;
}

module.exports = startMqttSubscriber;
