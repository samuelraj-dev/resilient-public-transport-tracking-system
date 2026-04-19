let latestLocation = null;

function setLatestLocation(location) {
  latestLocation = location;
}

function getLatestLocation() {
  return latestLocation;
}

module.exports = {
  setLatestLocation,
  getLatestLocation,
};
