// Audio layer: fetches and decodes every clip up front with the Web Audio API,
// so a flip plays instantly. Browsers (iPhone above all) keep audio locked until
// the first tap; unlock() is called from inside the tap handler to open it.

const Ctx = window.AudioContext || window.webkitAudioContext;

export class AudioBank {
  constructor() {
    this.ctx = new Ctx();
    this.buffers = new Map();
    this.current = null;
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

  // Plays one letter's clip; returns its length in ms (0 if missing).
  play(id, onEnd) {
    this.unlock();
    const buffer = this.buffers.get(id);
    if (!buffer) return 0;
    if (this.current) {
      try { this.current.stop(); } catch (_) { /* already stopped */ }
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.ctx.destination);
    src.onended = () => {
      if (this.current === src) this.current = null;
      if (onEnd) onEnd();
    };
    src.start();
    this.current = src;
    return buffer.duration * 1000;
  }
}
