import './App.css';
import MapView from './components/MapView';
import Dashboard from './components/Dashboard';
import StopTimeline from './components/StopTimeline';
import useResilientTracking from './hooks/useResilientTracking';

const CHENNAI_CENTER = { lat: 13.0827, lng: 80.2707 };

function App() {
  const tracking = useResilientTracking(CHENNAI_CENTER);

  return (
    <div className="app-container">
      <div className="map-section">
        <div className="map-stack">
          <StopTimeline stops={tracking.stopEtas} />
          <MapView
            center={CHENNAI_CENTER}
          resilientPosition={tracking.displayPoint}
          normalPosition={tracking.normalPoint}
          trustStatus={tracking.trustStatus}
          predictionModeActive={tracking.predictionModeActive}
          comparisonMode={tracking.comparisonMode}
          normalSystemOffline={tracking.normalSystemOffline}
          routePoints={tracking.routePoints}
          stopEtas={tracking.stopEtas}
          />
        </div>
      </div>
      <aside className="dashboard-section">
        <Dashboard
          busPosition={tracking.displayPoint}
          networkMode={tracking.networkMode}
          networkLabel={tracking.networkLabel}
          setNetworkMode={tracking.setNetworkMode}
          predictiveActive={tracking.predictiveActive}
          predictionModeActive={tracking.predictionModeActive}
          liveSpeedKmh={tracking.liveSpeedKmh}
          etaMinutes={tracking.etaMinutes}
          destinationEtaMinutes={tracking.destinationEtaMinutes}
          etaUncertaintyPercent={tracking.etaUncertaintyPercent}
          nextStop={tracking.nextStop}
          confidence={tracking.confidence}
          bufferCount={tracking.bufferCount}
          syncStatus={tracking.syncStatus}
          batchSync={tracking.batchSync}
          packetsReceived={tracking.packetsReceived}
          dataSavedPercent={tracking.dataSavedPercent}
          efficiencyMode={tracking.efficiencyMode}
          latencySeconds={tracking.latencySeconds}
          setLatencySeconds={tracking.setLatencySeconds}
          trustStatus={tracking.trustStatus}
          comparisonMode={tracking.comparisonMode}
          setComparisonMode={tracking.setComparisonMode}
          simulateFailure={tracking.simulateFailure}
        />
      </aside>
    </div>
  );
}

export default App;
