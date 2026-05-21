let audioCtx = null;

function initAudio() {
  if (audioCtx) return;
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
}

function _envelope(gain, t0, attackTime, peak, releaseTime) {
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + attackTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attackTime + releaseTime);
}

function sfxFire() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(220, t0);
  osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.12);
  const gain = audioCtx.createGain();
  _envelope(gain, t0, 0.005, 0.25, 0.12);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.14);
}

function sfxExplosion() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.3, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
  const noise = audioCtx.createBufferSource();
  noise.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2000, t0);
  filter.frequency.exponentialRampToValueAtTime(200, t0 + 0.25);
  const gain = audioCtx.createGain();
  _envelope(gain, t0, 0.005, 0.35, 0.25);
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(t0);
  noise.stop(t0 + 0.3);
}

function sfxCastle() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.50];
  notes.forEach((freq, idx) => {
    const t = t0 + idx * 0.08;
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const gain = audioCtx.createGain();
    _envelope(gain, t, 0.01, 0.25, 0.18);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}

function suspendAudio() { if (audioCtx && audioCtx.state === 'running') audioCtx.suspend(); }
function resumeAudio()  { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
