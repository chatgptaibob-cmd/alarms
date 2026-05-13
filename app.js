let alarms = JSON.parse(localStorage.getItem('alarms') || '[]');
let presentations = JSON.parse(localStorage.getItem('presentations') || '[]');
let audioCtx = null;
let noiseNodes = [];
let firingAlarmId = null;

// ── Audio ──────────────────────────────────────────────────────────────────

function startAnnoyingSound() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function beepLayer(freq, type, gainVal) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    // Rapid pitch wobble
    osc.frequency.setValueCurveAtTime(
      new Float32Array([freq, freq * 1.5, freq * 0.8, freq * 1.3, freq]),
      audioCtx.currentTime, 0.4
    );
    gain.gain.value = gainVal;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    noiseNodes.push(osc, gain);
    return osc;
  }

  // Three overlapping harsh tones
  beepLayer(880, 'square', 0.4);
  beepLayer(1320, 'sawtooth', 0.3);
  beepLayer(440, 'square', 0.3);

  // Repeat the wobble every 0.5s
  noiseNodes._interval = setInterval(() => {
    noiseNodes.forEach(n => {
      if (n instanceof OscillatorNode) {
        const f = n.frequency.value;
        n.frequency.setValueCurveAtTime(
          new Float32Array([f, f * 1.6, f * 0.7, f * 1.4, f]),
          audioCtx.currentTime, 0.4
        );
      }
    });
  }, 500);
}

function stopAnnoyingSound() {
  clearInterval(noiseNodes._interval);
  noiseNodes.forEach(n => { try { n.stop && n.stop(); n.disconnect && n.disconnect(); } catch(e){} });
  noiseNodes = [];
  if (audioCtx) { audioCtx.close(); audioCtx = null; }
}

// ── Alarm firing ───────────────────────────────────────────────────────────

function fireAlarm(id, label) {
  firingAlarmId = id;
  document.getElementById('alarm-overlay-label').textContent = label;
  document.getElementById('alarm-overlay').classList.remove('hidden');
  startAnnoyingSound();
}

function dismissAlarm() {
  stopAnnoyingSound();
  document.getElementById('alarm-overlay').classList.add('hidden');
  // Remove fired alarm
  alarms = alarms.filter(a => a.id !== firingAlarmId);
  save();
  renderAlarms();
  firingAlarmId = null;
}

// ── Time check ────────────────────────────────────────────────────────────

setInterval(() => {
  if (firingAlarmId) return; // already firing
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const nowStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

  for (const a of alarms) {
    if (!a.fired && a.datetime === nowStr) {
      a.fired = true;
      save();
      fireAlarm(a.id, a.label);
      break;
    }
  }
}, 5000); // check every 5 seconds

// ── Alarms CRUD ───────────────────────────────────────────────────────────

function addAlarm() {
  const label = document.getElementById('alarm-label').value.trim() || 'Alarm';
  const date  = document.getElementById('alarm-date').value;
  const time  = document.getElementById('alarm-time').value;
  if (!date || !time) return alert('Please pick a date and time.');
  alarms.push({ id: Date.now(), label, datetime: `${date}T${time}`, fired: false });
  save();
  renderAlarms();
  document.getElementById('alarm-label').value = '';
  document.getElementById('alarm-date').value  = '';
  document.getElementById('alarm-time').value  = '';
}

function deleteAlarm(id) {
  alarms = alarms.filter(a => a.id !== id);
  save();
  renderAlarms();
}

function renderAlarms() {
  const ul = document.getElementById('alarm-list');
  ul.innerHTML = '';
  if (!alarms.length) { ul.innerHTML = '<li style="color:#aaa;background:none;padding:0">No alarms set.</li>'; return; }
  alarms.forEach(a => {
    const dt = new Date(a.datetime);
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="info">
        <strong>${a.label}</strong>
        <span>${dt.toLocaleString()}</span>
      </div>
      <button onclick="deleteAlarm(${a.id})">Delete</button>`;
    ul.appendChild(li);
  });
}

// ── Presentations CRUD ────────────────────────────────────────────────────

function addPresentation() {
  const title = document.getElementById('pres-title').value.trim();
  const notes = document.getElementById('pres-notes').value.trim();
  const date  = document.getElementById('pres-date').value;
  const time  = document.getElementById('pres-time').value;
  if (!title) return alert('Please enter a title.');
  if (!date || !time) return alert('Please set a presentation date & time — this will be your alarm.');

  const id = Date.now();
  presentations.push({ id, title, notes, datetime: `${date}T${time}` });
  // Auto-create alarm for this presentation
  alarms.push({ id: id + 1, label: `📊 Present: ${title}`, datetime: `${date}T${time}`, fired: false });
  save();
  renderPresentations();
  renderAlarms();
  document.getElementById('pres-title').value = '';
  document.getElementById('pres-notes').value = '';
  document.getElementById('pres-date').value  = '';
  document.getElementById('pres-time').value  = '';
}

function deletePresentation(id) {
  presentations = presentations.filter(p => p.id !== id);
  // Remove linked alarm
  alarms = alarms.filter(a => a.id !== id + 1);
  save();
  renderPresentations();
  renderAlarms();
}

function renderPresentations() {
  const ul = document.getElementById('pres-list');
  ul.innerHTML = '';
  if (!presentations.length) { ul.innerHTML = '<li style="color:#aaa;background:none;padding:0">No presentations yet.</li>'; return; }
  presentations.forEach(p => {
    const dt = new Date(p.datetime);
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="info">
        <strong>${p.title}</strong>
        <span>🔔 Alarm: ${dt.toLocaleString()}</span>
        ${p.notes ? `<span style="margin-top:4px;display:block;color:#ccc">${p.notes}</span>` : ''}
      </div>
      <button onclick="deletePresentation(${p.id})">Delete</button>`;
    ul.appendChild(li);
  });
}

// ── Tabs ──────────────────────────────────────────────────────────────────

function switchTab(name) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById(name).classList.add('active');
  event.target.classList.add('active');
}

// ── Persistence ───────────────────────────────────────────────────────────

function save() {
  localStorage.setItem('alarms', JSON.stringify(alarms));
  localStorage.setItem('presentations', JSON.stringify(presentations));
}

// ── Init ──────────────────────────────────────────────────────────────────

renderAlarms();
renderPresentations();
