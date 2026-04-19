const express = require('express');
const cors = require('cors');
const { getLatestLocation } = require('./store/locationStore');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/location', (req, res) => {
    const latestLocation = getLatestLocation();

    if (!latestLocation) {
      return res.status(404).json({
        message: 'No location data received yet',
      });
    }

    return res.json(latestLocation);
  });

  return app;
}

module.exports = createApp;
