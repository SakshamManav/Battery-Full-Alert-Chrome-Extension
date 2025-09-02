document.addEventListener('DOMContentLoaded', () => {
  const levelEl = document.getElementById('level');
  const ding = document.getElementById('ding');
  // Try to read level from query string
  const params = new URLSearchParams(location.search);
  const level = params.get('level');
  const thresh = params.get('threshold');
  if (level) levelEl.textContent = Math.round(parseFloat(level) * 100) + '%';
  if (thresh) {
    const tEl = document.getElementById('threshold');
    if (tEl) tEl.textContent = 'You have set your battery limit to : ' + (Number(thresh) > 1 ? Math.round(Number(thresh)) + '%' : Math.round(Number(thresh) * 100) + '%');
  }
  // Play sound (user gesture not required for this window but may still be blocked)
  // Do not autoplay sound here — audio is played by the offscreen monitor to avoid duplicates.
  // If you want a manual test, use the popup's Test Notification which plays audio via user gesture.

  const dismissBtn = document.getElementById('dismiss');
  dismissBtn.addEventListener('click', () => window.close());

  // Ensure sound stops when window is closed or unloaded
  window.addEventListener('unload', () => {
    try { ding.loop = false; ding.pause(); ding.currentTime = 0; } catch (e) {}
  });

  // Listen for messages to play/stop sound and update UI
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'PLAY_SOUND') {
      if (ding) {
        ding.loop = true;
        ding.play().catch(() => {});
      }
    } else if (msg.type === 'STOP_SOUND') {
      try { ding.loop = false; ding.pause(); ding.currentTime = 0; } catch (e) {}
    } else if (msg.type === 'ALERT_UPDATE') {
      const fmt = (v) => {
        if (v == null || Number.isNaN(Number(v))) return '--%';
        const n = Number(v);
        return (n > 1 ? Math.round(n) : Math.round(n * 100)) + '%';
      };
      if (typeof msg.threshold !== 'undefined') {
        const tEl = document.getElementById('threshold');
        if (tEl) tEl.textContent = 'Threshold: ' + fmt(msg.threshold);
      }
      if (typeof msg.level !== 'undefined') {
        const lEl = document.getElementById('level');
        if (lEl) lEl.textContent = fmt(msg.level);
      }
    }
  });
});
