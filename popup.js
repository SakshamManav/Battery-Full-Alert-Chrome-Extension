(async function () {
const levelEl = document.getElementById('level');
const statusEl = document.getElementById('status');
const fillEl = document.getElementById('fill');
const threshText = document.getElementById('threshText');
const btn = document.getElementById('openOptions');
btn.addEventListener('click', () => chrome.runtime.openOptionsPage());


chrome.storage.sync.get(['threshold'], ({ threshold = 100 }) => {
threshText.textContent = Math.round(threshold) + '%';
});


if (!('getBattery' in navigator)) {
levelEl.textContent = '—';
statusEl.textContent = 'Battery API not available';
return;
}


let b;
let _listenersAttached = false;

function render() {
	const pct = Math.round(((b && b.level) || 0) * 100);
	levelEl.textContent = pct + '%';
	statusEl.textContent = b && b.charging ? 'Charging' : 'On battery';
	fillEl.style.width = pct + '%';
}

async function fetchAndRender() {
	try {
		b = await navigator.getBattery();
		console.log('Popup: fetch battery - level:', Math.round(b.level * 100) + '%', 'charging:', b.charging);
		render();
		if (!_listenersAttached) {
			b.addEventListener('levelchange', () => {
				console.log('Popup: event levelchange fired');
				render();
			});
			b.addEventListener('chargingchange', () => {
				console.log('Popup: event chargingchange fired');
				render();
			});
			_listenersAttached = true;
		}
	} catch (e) {
		console.error('Popup: Error fetching battery:', e);
		levelEl.textContent = '—';
		statusEl.textContent = 'Error';
	}
}

// Initial fetch and poll every 5s to avoid stale readings
await fetchAndRender();
setInterval(fetchAndRender, 5000);

// Refresh: re-query battery and forward authoritative reading to background
const refreshBtn = document.getElementById('refreshBattery');
if (refreshBtn) {
	refreshBtn.addEventListener('click', async () => {
		try {
			b = await navigator.getBattery();
			render();
			chrome.runtime.sendMessage({ type: 'REFRESH_BATTERY', level: b.level, charging: b.charging }, (resp) => {
				if (chrome.runtime.lastError) console.error('Popup: REFRESH_BATTERY send error', chrome.runtime.lastError);
			});
		} catch (e) {
			console.error('Popup: Error re-fetching battery:', e);
		}
	});
}
})();