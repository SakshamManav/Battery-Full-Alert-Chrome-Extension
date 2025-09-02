(function () {
const slider = document.getElementById('threshold');
const tval = document.getElementById('tval');
const sound = document.getElementById('sound');
const once = document.getElementById('once');
const save = document.getElementById('save');
const saved = document.getElementById('saved');
function setText() { tval.textContent = slider.value + '%'; }
slider.addEventListener('input', setText);


// Load existing
chrome.storage.sync.get(['threshold', 'sound', 'notifyOncePerCharge'], (cfg) => {
	const thr = Math.round(cfg.threshold ?? 100);
	slider.value = thr;
	setText();
	sound.checked = (typeof cfg.sound === 'undefined') ? true : !!cfg.sound;
	once.checked = (typeof cfg.notifyOncePerCharge === 'undefined') ? true : !!cfg.notifyOncePerCharge;
});


// Save
save.addEventListener('click', () => {
	const threshold = Math.max(30, Math.min(100, parseInt(slider.value, 10)));
	chrome.storage.sync.set({
		threshold,
		sound: !!sound.checked,
		notifyOncePerCharge: !!once.checked
	}, () => {
		saved.textContent = 'Saved';
		setTimeout(() => (saved.textContent = ''), 1400);
	});
});
})();