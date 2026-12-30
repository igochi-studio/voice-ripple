// The sound of the glass: short, dry, on the frame the surface moves. It stands in for the haptics a browser does not have.
// For your own, pass `sound: { press: "/tap.wav", … }`: any of the names in sounds.js, each a web address.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export class Sound {
  constructor(own = {}) { this.own = own; this.clips = {}; this.live = new Set(); this.muted = false; }
  load() { // before the first touch, so the first press is heard
    return (this.loading ||= (async () => {
      const quiet = new OfflineAudioContext(1, 1, 48000);
      const { default: ours } = await import("./sounds.js"), bytes = async (n) => {
        if (!this.own[n]) return Uint8Array.from(atob(ours[n]), (c) => c.charCodeAt(0)).buffer;
        const r = await fetch(this.own[n]); if (!r.ok) throw new Error(`voice ripple: no sound at ${this.own[n]}`); return r.arrayBuffer();
      };
      await Promise.all(Object.keys(ours).map(async (n) => { this.clips[n] = await quiet.decodeAudioData(await bytes(n)); }));
    })().catch((e) => { this.loading = null; console.warn(e); }));
  }
  start(ctx) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0.9;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -3; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
    this.out.connect(limit).connect(ctx.destination);
  }
  play(name, gain = 1, pan = 0, after = 0, wave = false) {
    const { ctx } = this; if (!ctx || ctx.state !== "running" || this.muted || !this.clips[name]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = this.clips[name];
    g.gain.value = clamp(gain); p.pan.value = clamp(pan * 0.5, -0.4, 0.4); s.connect(g).connect(p).connect(this.out); s.start(ctx.currentTime + after);
    const v = { g, wave }; this.live.add(v); s.onended = () => { this.live.delete(v); p.disconnect(); };
  }
  hush() { for (const v of this.live) if (v.wave) v.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
  // One for every ring the engine sends. pan: -1 left, 1 right
  event({ kind, a }, pan) {
    if (kind === "press") { this.hush(); this.play("press", a, pan); }
    else if (kind === "echo") this.play("listening", a / 0.5, pan, 0, true);
    else if (kind === "voice") this.play("wave-" + (1 + Math.round(clamp((a - 0.31) / 0.42) * 4)), 1, pan, 0, true); // louder voice, brighter note
    else if (kind === "idle") this.play("pulse", a / 0.2, pan, 0, true);
    else if (kind === "release") { this.hush(); this.play("release", a / 0.62, pan); this.play("send", a / 0.62, pan, 0.1); }
  }
}
