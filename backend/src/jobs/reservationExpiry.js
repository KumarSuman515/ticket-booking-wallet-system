const { releaseExpiredReservations } = require('../services/bookingService');

const INTERVAL_MS = 60 * 1000; // run every 60 seconds

let timer = null;

function start() {
  console.log('[ReservationExpiry] Job started — checking every 60s');

  const run = async () => {
    try {
      const released = await releaseExpiredReservations();
      if (released > 0) {
        console.log(`[ReservationExpiry] Released ${released} expired reservation(s)`);
      }
    } catch (err) {
      console.error('[ReservationExpiry] Error:', err.message);
    }
  };

  // Run immediately on startup, then on interval
  run();
  timer = setInterval(run, INTERVAL_MS);
}

function stop() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { start, stop };
