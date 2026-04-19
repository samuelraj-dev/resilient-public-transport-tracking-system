import './Dashboard.css';

const modeOptions = ['strong', 'weak', 'offline'];

const Dashboard = ({
  busPosition,
  networkMode,
  networkLabel,
  setNetworkMode,
  predictiveActive,
  predictionModeActive,
  liveSpeedKmh,
  etaMinutes,
  destinationEtaMinutes,
  etaUncertaintyPercent,
  nextStop,
  confidence,
  bufferCount,
  syncStatus,
  batchSync,
  packetsReceived,
  dataSavedPercent,
  efficiencyMode,
  latencySeconds,
  setLatencySeconds,
  trustStatus,
  comparisonMode,
  setComparisonMode,
  simulateFailure,
}) => {
  const formatCoordinate = (value) => {
    return typeof value === 'number' ? value.toFixed(6) : 'N/A';
  };

  const syncLabel =
    syncStatus === 'pending'
      ? '⏳ Sync Pending'
      : syncStatus === 'batching'
        ? `⚡ Batch Sync (${batchSync.original} packets compressed -> ${batchSync.compressed} packets)`
        : '✅ Synced';
  const trustLabel =
    trustStatus === 'live' ? '🟢 Live' : trustStatus === 'estimated' ? '🟡 Estimated' : '🔴 Stale';
  const operatingStatus = predictionModeActive ? 'Prediction Mode Active' : 'Live MQTT Feed';
  const etaValue = destinationEtaMinutes ?? etaMinutes;

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Resilient Transit Intelligence</h2>
        <p className="subheader">Network: {networkLabel}</p>
        <p className="subheader accent">System Mode: Self-Healing Active</p>
      </div>

      <div className="dashboard-content">
        <div className="hero-stat">
          <div className="hero-stat-copy">
            <label>Next Stop</label>
            <div className="hero-stat-title">{nextStop?.name || 'Awaiting telemetry'}</div>
            <div className="hero-stat-caption">{nextStop?.etaMinutes ?? '-'} min to arrival</div>
          </div>
          <div className="hero-stat-metrics">
            <div className="hero-chip">
              <span>ETA</span>
              <strong>{etaValue} min</strong>
            </div>
            <div className="hero-chip">
              <span>Trust</span>
              <strong>{trustLabel}</strong>
            </div>
          </div>
        </div>

        <div className="stat-item">
          <label>Network Simulator</label>
          <div className="mode-buttons">
            {modeOptions.map((mode) => (
              <button
                key={mode}
                className={`mode-btn ${networkMode === mode ? 'active' : ''}`}
                onClick={() => setNetworkMode(mode)}
                type="button"
              >
                {mode === 'strong' ? '🟢 Strong' : mode === 'weak' ? '🟡 Weak' : '🔴 Offline'}
              </button>
            ))}
          </div>
        </div>

        <div className="stat-grid stat-grid-primary">
          <div className="stat-item">
            <label>Operating Status</label>
            <p className="stat-value">
              {operatingStatus}
            </p>
          </div>
          <div className="stat-item">
            <label>Speed</label>
            <p className="stat-value">{liveSpeedKmh || '-'} km/h</p>
          </div>
          <div className="stat-item">
            <label>Final ETA</label>
            <p className="stat-value">{etaValue} min (+/-{etaUncertaintyPercent}%)</p>
          </div>
          <div className="stat-item">
            <label>Confidence</label>
            <p className="stat-value">{confidence}%</p>
          </div>
          <div className="stat-item">
            <label>Sync State</label>
            <p className="stat-value">{syncLabel}</p>
          </div>
          <div className="stat-item">
            <label>Buffered</label>
            <p className="stat-value">{bufferCount} msgs</p>
          </div>
        </div>

        <div className="stat-grid stat-grid-secondary">
          <div className="stat-item compact">
            <label>Position</label>
            <p className="stat-value">
              {formatCoordinate(busPosition?.lat)}, {formatCoordinate(busPosition?.lng)}
            </p>
          </div>
          <div className="stat-item compact">
            <label>Packets</label>
            <p className="stat-value">{packetsReceived}</p>
          </div>
          <div className="stat-item compact">
            <label>Data Saved</label>
            <p className="stat-value">{dataSavedPercent}%</p>
          </div>
          <div className="stat-item compact">
            <label>Efficiency</label>
            <p className="stat-value">{efficiencyMode}</p>
          </div>
        </div>

        <div className="actions actions-inline">
          <button type="button" className="action-btn secondary" onClick={() => setComparisonMode(!comparisonMode)}>
            {comparisonMode ? 'Hide Comparison' : 'Show Comparison'}
          </button>
          <button type="button" className="action-btn danger" onClick={simulateFailure}>
            Simulate Failure
          </button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
