// Audio layer: fetches and decodes every clip up front with the Web Audio API,
// so a flip plays instantly. Browsers (iPhone above all) keep audio locked until
// the first tap; unlock() is called from inside the tap handler to open it.
// Sounds never cut each other off: a new one waits for the one playing to end.

const Ctx = window.AudioContext || window.webkitAudioContext;

export class AudioBank {
  constructor() {
    this.ctx = new Ctx();
    this.buffers = new Map();
    this.endsAt = 0; // audio-clock time when the queue is empty
    // Safari 17+: play even when the phone's silent switch is on.
    if (navigator.audioSession) {
      try { navigator.audioSession.type = 'playback'; } catch (_) { /* ignore */ }
    }
  }

  async load(letters) {
    const results = await Promise.allSettled(letters.map(async (l) => {
      const res = await fetch(l.audio);
      if (!res.ok) throw new Error(`${l.audio}: HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      const buffer = await new Promise((resolve, reject) =>
        this.ctx.decodeAudioData(data, resolve, reject));
      this.buffers.set(l.id, buffer);
    }));
    const failed = results.filter((r) => r.status === 'rejected');
    failed.forEach((r) => console.warn('Audio failed to load:', r.reason));
    return failed.length;
  }

  unlock() {
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  // Next free slot in the queue, in audio-clock seconds.
  slot(gap = 0) {
    const now = this.ctx.currentTime;
    return this.endsAt > now ? this.endsAt + gap : now;
  }

  // Milliseconds until everything queued has played.
  remainingMs() {
    return Math.max(0, (this.endsAt - this.ctx.currentTime) * 1000);
  }

  // Queues one letter's name. Calls onStart/onEnd around it.
  play(id, { onStart, onEnd } = {}) {
    this.unlock();
    const buffer = this.buffers.get(id);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.ctx.destination);
    const at = this.slot(0.05);
    src.start(at);
    this.endsAt = at + buffer.duration;
    if (onStart) setTimeout(onStart, Math.max(0, (at - this.ctx.currentTime) * 1000));
    if (onEnd) src.onended = onEnd;
  }

  // Short synthesized effects, queued after any name that is playing.
  tones(notes, type = 'sine', volume = 0.18) {
    this.unlock();
    let t = this.slot(0.08);
    for (const [freq, dur] of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur * 0.8;
    }
    this.endsAt = t + 0.05;
  }

  success() { this.tones([[523, 0.14], [659, 0.14], [784, 0.24]], 'triangle'); }
  miss() { this.tones([[330, 0.16], [262, 0.24]], 'sine', 0.12); }
  fanfare() {
    this.tones([[523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.4]], 'triangle', 0.2);
  }
}
