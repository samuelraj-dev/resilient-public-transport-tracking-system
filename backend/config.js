const teamSlug = (process.env.MQTT_TEAM || 'thinkroot').replace(/[^a-zA-Z0-9_-]/g, '');
const defaultTopic = `resilitrack/${teamSlug}/bus/location`;

const config = {
  port: Number(process.env.PORT) || 3000,
  mqttUrl: process.env.MQTT_URL || 'mqtt://broker.hivemq.com:1883',
  mqttTopic: process.env.MQTT_TOPIC || defaultTopic,
};

module.exports = config;
