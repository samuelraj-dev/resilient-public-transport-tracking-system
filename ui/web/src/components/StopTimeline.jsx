import './StopTimeline.css';

const StopTimeline = ({ stops = [] }) => {
  return (
    <div className="stop-timeline" aria-label="Stop ETA timeline">
      {/* <div className="stop-timeline-track" aria-hidden="true" /> */}
      <div className="stop-timeline-scroll">
        {stops.map((stop, index) => {
          const isPassed = stop.status === 'passed';
          const isNext = stop.status === 'next';

          return (
            <div className="stop-timeline-segment" key={stop.name}>
              {index > 0 ? <div className="stop-timeline-arrow" aria-hidden="true" /> : null}

              <div
                className={[
                  'stop-timeline-pill',
                  isPassed ? 'is-passed' : '',
                  isNext ? 'is-next' : '',
                  !isPassed && !isNext ? 'is-upcoming' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="stop-timeline-name">{stop.name}</div>
                <div className="stop-timeline-meta">
                  {isPassed ? (
                    <span className="stop-timeline-check" aria-label="Passed">
                      ✅
                    </span>
                  ) : (
                    <span className="stop-timeline-eta">{stop.etaMinutes}m</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StopTimeline;
