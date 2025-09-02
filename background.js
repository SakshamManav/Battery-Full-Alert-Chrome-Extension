const OFFSCREEN_URL = 'offscreen.html';
let alertWindowId = null;


async function ensureOffscreen() {
// If Chrome exposes hasDocument, use it; otherwise try-catch creation
if (chrome.offscreen.hasDocument) {
const has = await chrome.offscreen.hasDocument();
if (has) return;
}
try {
await chrome.offscreen.createDocument({
url: OFFSCREEN_URL,
reasons: ['DOM_SCRAPING'],
justification: 'Monitor battery status to notify when full and play a sound.'
});
} catch (e) {
// Ignore if the offscreen document already exists
console.debug('ensureOffscreen:', e?.message || e);
}
}


chrome.runtime.onInstalled.addListener(async () => {
await ensureOffscreen();
// Set defaults on first install (won't overwrite if already set)
chrome.storage.sync.get(['threshold', 'sound', 'notifyOncePerCharge'], (cfg) => {
const defaults = {
threshold: typeof cfg.threshold === 'number' ? cfg.threshold : 100, // 100 = 100%
sound: typeof cfg.sound === 'boolean' ? cfg.sound : true,
notifyOncePerCharge: typeof cfg.notifyOncePerCharge === 'boolean' ? cfg.notifyOncePerCharge : true
 ,ignoreCharging: typeof cfg.ignoreCharging === 'boolean' ? cfg.ignoreCharging : false
};
chrome.storage.sync.set(defaults);
});
});


chrome.runtime.onStartup.addListener(ensureOffscreen);


// Messages from the offscreen document
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'BATTERY_FULL') {
    console.log('Background: BATTERY_FULL received from', sender);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'Battery full',
      message: 'Unplug your charger to preserve battery health.',
      priority: 2,
      requireInteraction: true
    }, (id) => {
      if (chrome.runtime.lastError) {
        console.error('Notification error:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
          console.log('Battery full notification created, id=', id);
          // Try to open a visible popup window with alert.html
          try {
            // read threshold from storage and include in alert URL
            chrome.storage.sync.get(['threshold'], (cfg) => {
              const url = `alert.html?level=${encodeURIComponent(msg.level ?? 1)}&threshold=${encodeURIComponent(cfg.threshold ?? 1)}`;
              if (alertWindowId !== null) {
                chrome.windows.update(alertWindowId, { focused: true }, () => {});
                setTimeout(() => chrome.runtime.sendMessage({ type: 'PLAY_SOUND' }), 100);
                // also update alert content
                setTimeout(() => chrome.runtime.sendMessage({ type: 'ALERT_UPDATE', level: msg.level, threshold: cfg.threshold }), 200);
              } else {
                chrome.windows.create({ url, type: 'popup', width: 360, height: 240 }, (w) => {
                  if (w && w.id) alertWindowId = w.id;
                  // tell the alert window to play sound
                  setTimeout(() => chrome.runtime.sendMessage({ type: 'PLAY_SOUND' }), 200);
                });
              }
            });
          } catch (e) {
            console.debug('Could not open alert window', e);
          }
          sendResponse({ success: true, id });
        }
      });
    return true; // async sendResponse
  }
  if (msg?.type === 'BATTERY_UNSUPPORTED') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'Battery info unavailable',
      message: 'Your browser/device did not expose battery info to the extension.'
    });
  }
  if (msg?.type === 'GET_CONFIG') {
    chrome.storage.sync.get(['threshold', 'sound', 'notifyOncePerCharge', 'ignoreCharging'], (config) => {
      console.log('Background: Sending config to offscreen:', config);
      sendResponse({ config });
    });
    return true; // Keep message channel open for async response
  }
  if (msg?.type === 'TEST_NOTIFICATION') {
    console.log('Background: TEST_NOTIFICATION received from', sender);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'Test Notification',
      message: 'This is a test notification from Battery Full Alert.',
      priority: 2,
      requireInteraction: true
    }, (id) => {
      if (chrome.runtime.lastError) {
        console.error('Background: notification error:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        console.log('Background: notification created, id=', id);
        sendResponse({ success: true, id });
      }
    });
    return true; // async response
  }
  if (msg?.type === 'REFRESH_BATTERY') {
    // Forward to offscreen document(s)
  console.log('Background: REFRESH_BATTERY received, forwarding to offscreen', msg.level, msg.charging);
  chrome.runtime.sendMessage({ type: 'REFRESH_BATTERY', level: msg.level, charging: msg.charging, from: sender?.id });
  sendResponse?.({ forwarded: true });
  }
});

// Listen for storage changes and forward to offscreen document
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'sync') return;
  
  const config = {};
  for (const [key, value] of Object.entries(changes)) {
    config[key] = value.newValue;
  }
  
  // Forward config changes to offscreen document
  try {
    const clients = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT']
    });
    
    if (clients.length > 0) {
      chrome.runtime.sendMessage({ type: 'CONFIG_UPDATED', config });
    }
  } catch (e) {
    console.debug('Could not send config update to offscreen document:', e);
  }
});

// Clear alert window id when closed
chrome.windows.onRemoved.addListener((id) => {
  if (id === alertWindowId) alertWindowId = null;
  // stop sound when the alert window is closed
  chrome.runtime.sendMessage({ type: 'STOP_SOUND' });
});