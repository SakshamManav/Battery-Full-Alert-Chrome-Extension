// offscreen.js — fully functional version

(async function main() {
  // Default configuration
  let cfg = { threshold: 100, sound: true, notifyOncePerCharge: true };

  // Request config from background script instead of direct storage access
  async function loadConfig() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_CONFIG' }, (response) => {
        if (response && response.config) {
          cfg = { ...cfg, ...response.config };
          console.log('Loaded config:', cfg);
        } else {
          console.warn('Could not load config from background — using defaults.');
        }
        resolve();
      });
    });
  }

  // Listen for config updates from background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'CONFIG_UPDATED') {
      cfg = { ...cfg, ...message.config };
      console.log('Config updated:', cfg);
    }
    if (message.type === 'REFRESH_BATTERY') {
      // If popup forwarded a reading, store it with a short TTL so shouldNotify can
      // use the user-initiated (authoritative) reading instead of a stale API value.
      if (typeof message.level === 'number') {
        lastForwardedReading = {
          level: message.level,
          charging: !!message.charging,
          ts: Date.now()
        };
        console.log('Offscreen: Received forwarded reading', lastForwardedReading);
      } else {
        (async () => {
          try {
            const fresh = await navigator.getBattery();
            console.log('Offscreen: REFRESH_BATTERY - level:', Math.round(fresh.level * 100) + '%', 'charging:', fresh.charging);
          } catch (e) {
            console.error('Offscreen: Error refreshing battery:', e);
          }
        })();
      }
    }
  });

  // Load initial config
  await loadConfig();

  // Audio element
  const ding = document.getElementById('ding');

  // Check for Battery API
  if (!('getBattery' in navigator)) {
    chrome?.runtime?.sendMessage({ type: 'BATTERY_UNSUPPORTED' });
    console.error('Battery Status API not supported in this context.');
    return;
  }

  try {
    let battery = await navigator.getBattery();
    let notifiedThisCycle = false;
    let initialCheckDone = false; // Skip first notification
    // Poll battery every 5s in case the API provides stale values
    setInterval(async () => {
      try {
        battery = await navigator.getBattery();
        console.log('Offscreen: polled battery - level:', Math.round(battery.level * 100) + '%', 'charging:', battery.charging);
      } catch (e) {
        console.error('Offscreen: poll battery error', e);
      }
    }, 5000);

    let lastForwardedReading = null; // { level, charging, ts }

    function shouldNotify() {
      // Prefer recently forwarded reading if available
      const now = Date.now();
      let level = battery.level * 100; // convert 0–1 to 0–100
      let charging = battery.charging;
      if (lastForwardedReading && (now - lastForwardedReading.ts) < 30_000) {
        level = lastForwardedReading.level * 100; // forwarded level is 0–1
        charging = lastForwardedReading.charging;
        console.log('Offscreen: using forwarded reading for shouldNotify');
      }
      const meetsThreshold = level >= (cfg.threshold || 100);

      console.log('Battery check - Level:', Math.round(level) + '%', 'Charging:', charging, 'Threshold:', cfg.threshold + '%', 'Meets threshold:', meetsThreshold, 'Notified this cycle:', notifiedThisCycle);

      if (!cfg.ignoreCharging) {
        if (!charging) {
          console.log('Not charging - resetting notification flag');
          notifiedThisCycle = false;
          return false;
        }
      } else {
        console.log('Ignoring charging state (configured)');
      }
      if (!meetsThreshold) {
        console.log('Below threshold - resetting notification flag');
        notifiedThisCycle = false;
        return false;
      }
      if (cfg.notifyOncePerCharge && notifiedThisCycle) {
        console.log('Already notified this charge cycle');
        return false;
      }
      console.log('Should notify - all conditions met');
      return true;
    }

    async function maybeNotify() {
      if (!initialCheckDone) {
        console.log('Initial check - skipping notification');
        initialCheckDone = true;
        return; // Skip first check on load
      }

      console.log('Checking if should notify...');
      if (shouldNotify()) {
        console.log('Triggering notification and sound');
        notifiedThisCycle = true;
        chrome?.runtime?.sendMessage({ type: 'BATTERY_FULL', level: battery.level });
  // Do not play audio from the offscreen context. The visible popup
  // (`alert.html`) will handle sound playback so the user hears it
  // immediately when the popup appears and can dismiss it.
  console.log('Offscreen: notification triggered (sound deferred to popup)');
      } else {
        console.log('Notification not needed');
      }
    }

  battery.addEventListener('levelchange', maybeNotify);
  battery.addEventListener('chargingchange', maybeNotify);

  // Initial check (won't notify due to initialCheckDone flag)
  maybeNotify();
  } catch (err) {
    console.error('Error accessing battery info:', err);
    chrome?.runtime?.sendMessage({ type: 'BATTERY_UNSUPPORTED' });
  }
})();
