// How loud the voice is, 0..1, and the note it leaves. Nothing is stored or sent: the note is handed to you.
export class Mic {
  get on() { return !!this.stream; }
  async start(ctx) {
    if (this.stream) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.stream = stream; this.meter = ctx.createAnalyser(); this.meter.fftSize = 1024; this.meter.smoothingTimeConstant = 0;
    this.node = ctx.createMediaStreamSource(stream); this.node.connect(this.meter); // and to no speaker
    this.data = new Float32Array(1024); this.floor = 0.004;
    stream.getTracks()[0].addEventListener("ended", () => this.stop());
  }
  stop() { this.end(false); this.stream?.getTracks().forEach((t) => t.stop()); this.node?.disconnect(); this.stream = null; }
  level() {
    this.meter.getFloatTimeDomainData(this.data);
    let e = 0; for (const v of this.data) e += v * v;
    const rms = Math.sqrt(e / this.data.length);
    this.floor += (Math.min(rms, 0.02) - this.floor) * (rms < this.floor ? 0.2 : 0.002); // the room's own hush
    return Math.min(1, Math.max(0, 1 + (20 * Math.log10(Math.max(1e-6, rms - this.floor * 1.2) / 0.13)) / 34)); // 1: a voice close to the microphone
  }
  begin() { // as the finger lands, before the hold is known to be one, so the first word is whole
    if (!this.stream || !window.MediaRecorder || this.tape) return;
    const rec = new MediaRecorder(this.stream), bits = []; rec.ondataavailable = (e) => e.data.size && bits.push(e.data); rec.start(); this.tape = { rec, bits };
  }
  end(keep) { // → the recording as a Blob, or null
    const t = this.tape; this.tape = null; if (!t) return Promise.resolve(null);
    return new Promise((done) => { t.rec.onstop = () => done(keep ? new Blob(t.bits, { type: t.rec.mimeType }) : null); if (t.rec.state === "inactive") t.rec.onstop(); else t.rec.stop(); });
  }
}
