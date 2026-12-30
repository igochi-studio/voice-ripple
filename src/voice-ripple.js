// voice ripple by igochi studio. Press and hold your app, talk, and it turns to liquid pearl.
//
//   const ripple = voiceRipple(document.querySelector("#chat"), { onnote });   any element: a chat, a note, a whole page
//   ripple.listen();                                                          asks for the microphone
//   ripple.press(); ripple.release();                                         or drive it from your own record button
//
// An element is drawn once as the finger lands and the picture of it is what bends, on a canvas laid over it. The element
// itself is never changed. A <canvas> with a `picture` works too.
import { Ripple, RIPPLE_GLSL, PALETTES, PARAMS, constants } from "./ripple.js";
import { Sound } from "./sound.js";
import { Mic } from "./mic.js";
export { Ripple, RIPPLE_GLSL, PALETTES, PARAMS };

const HOLD = 0.28; // s of stillness before a touch is a hold
const SLOP = 10; // pt of travel that makes it something else

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main() { v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
// `fit` crops the picture so it covers the canvas and keeps its shape
const FRAG = `#version 300 es
precision highp float; precision highp int; uniform sampler2D tex; uniform vec2 fit; in vec2 v; out vec4 o;
#define RIPPLE_TEX(uv) texture(tex, (uv - .5) * fit + .5)
${RIPPLE_GLSL}
void main() { o = vec4(ripple(v * rp_size), 1.); }`;

// A made-up voice, for demos: voiceRipple(el, { voice: demoVoice })
export const demoVoice = (s) => Math.max(0, Math.sin(s * 7.3) * Math.sin(s * 2.1 + 0.6)) * (0.6 + 0.4 * Math.sin(s * 19));

const BUSY = "a, button, input, textarea, select, label, audio, video, [contenteditable], [data-no-ripple]"; // these keep their own press

export function voiceRipple(target, { picture = null, palette = "pearl", params = {}, sound = true, hold = true, voice = null, snapshot = draw1, zIndex = 2147483000, onstart, onnote } = {}) {
  const live = !(target instanceof HTMLCanvasElement), canvas = live ? document.createElement("canvas") : target;
  if (live) { canvas.setAttribute("aria-hidden", "true"); canvas.style.cssText = `position:fixed;pointer-events:none;opacity:0;z-index:${zIndex}`; }
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false }); if (!gl) return null; // no WebGL 2: the app carries on without it
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), noise = new Sound(typeof sound === "object" ? sound : {}), mic = new Mic(); noise.muted = !sound;
  let U, W = 1, H = 1, frame = 0, ctx = null, finger = null, heard = 0, gone = false, shown = false, shot = 0, stale = false, drawing = null;
  let look = { palette, params }, sim = fresh();
  const now = () => performance.now() / 1000;

  function fresh() {
    const p = { ...look.params }; if (calm.matches) p.bend = (p.bend ?? PARAMS.bend) * 0.25; // the light stays, the picture holds still
    return new Ripple({ palette: PALETTES[look.palette] ? look.palette : "pearl", params: p });
  }
  function build() {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("voice ripple: " + gl.getProgramInfoLog(prog));
    gl.useProgram(prog); const at = {}; U = (n) => (at[n] ??= gl.getUniformLocation(prog, n));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl[v]);
    upload();
  }
  const video = () => picture instanceof HTMLVideoElement;
  function upload() {
    if (!picture || (video() && picture.readyState < 2)) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  }
  function draw(t) {
    if (video()) upload();
    const s = sim.uniforms(t), w = picture?.videoWidth || picture?.naturalWidth || picture?.width || 1, h = picture?.videoHeight || picture?.naturalHeight || picture?.height || 1, r = W / H / (w / h);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U("fit"), Math.min(1, r), Math.min(1, 1 / r)); gl.uniform2f(U("rp_size"), W, H);
    gl.uniform2f(U("rp_origin"), ...s.origin); gl.uniform2fv(U("rp_rings"), s.rings); gl.uniform1i(U("rp_count"), s.count); gl.uniform3fv(U("rp_ramp"), PALETTES[sim.palette].flat());
    for (const k of ["press", "glow", "level", "time"]) gl.uniform1f(U("rp_" + k), s[k]);
    for (const [k, v] of Object.entries(constants(sim))) gl.uniform1f(U(k), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick() {
    frame = 0; if (gone) return; const t = now();
    if (finger && !finger.held && t - finger.t >= finger.wait && (!live || picture)) { finger.held = true; sim.press(t, finger.x, finger.y); heard = 0; onstart?.(); }
    if (finger?.held) sim.voice(t, mic.on ? mic.level() : voice ? voice(t - sim.down) : 0);
    for (; heard < sim.events.length && sim.events[heard].t <= t; heard++) noise.event(sim.events[heard], (sim.origin[0] / W) * 2 - 1);
    const moving = !!finger || (sim.down !== null && !sim.done(t)) || (sim.lifted !== null && t - sim.lifted < 0.5);
    if (live) { if (moving && picture) show(); else if (!moving) hide(); if (shown) lay(); }
    if (!live || picture) draw(t); if (moving || (!live && video())) wake();
  }
  // ---- an element: its picture, and the canvas over it
  async function take() { // one at a time; what changes meanwhile is taken next
    if (drawing) { stale = true; return; } const mine = shot;
    drawing = (async () => {
      try { const c = await snapshot(target); if (mine === shot && !gone && (finger || shown)) { picture = c; upload(); wake(); } }
      catch (e) { console.warn("voice ripple: this element could not be drawn", e); }
    })(); await drawing; drawing = null; if (stale) { stale = false; if (finger || shown) take(); }
  }
  let watch = null;
  function lay() { const b = target.getBoundingClientRect(); Object.assign(canvas.style, { left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px" }); if (b.width !== W || b.height !== H) fit(b.width, b.height); }
  function show() {
    if (shown) return; shown = true; const c = getComputedStyle(target); canvas.style.borderRadius = c.borderRadius; canvas.style.transition = "none"; if (!canvas.isConnected) document.body.append(canvas); lay(); canvas.style.opacity = 1;
    watch = new MutationObserver(take); watch.observe(target, { childList: true, subtree: true, characterData: true, attributes: true }); // a sent note arrives while the wave is still going
    target.addEventListener("scroll", take, { capture: true, passive: true });
  }
  function hide() {
    if (!shown) { if (!finger) { picture = null; shot++; } return; }
    shown = false; watch.disconnect(); target.removeEventListener("scroll", take, { capture: true }); canvas.style.transition = "opacity .16s"; canvas.style.opacity = 0; picture = null; shot++;
  }
  const wake = () => { if (!frame && !gone) frame = requestAnimationFrame(tick); }; // asleep whenever nothing moves

  function down(x, y, wait = HOLD) {
    if (finger) return; audio(); sim = fresh(); heard = 0; finger = { t: now(), x, y, held: false, wait }; sim.touch(finger.t, x, y); mic.begin(); wake();
    if (live) { const b = target.getBoundingClientRect(); if (b.width !== W || b.height !== H) fit(b.width, b.height); take(); }
  }
  async function up() {
    const f = finger; if (!f) return; finger = null; const t = now(); wake();
    if (!f.held) { sim.lift(t); mic.end(false); return; }
    sim.release(t); const seconds = t - f.t; onnote?.({ blob: await mic.end(true), seconds });
  }
  function audio() { if (!ctx) { ctx = new AudioContext({ latencyHint: "interactive" }); noise.start(ctx); } if (ctx.state === "suspended") ctx.resume(); return ctx; }

  const place = (e) => { const b = target.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * (live ? b.width : W), ((e.clientY - b.top) / b.height) * (live ? b.height : H)]; };
  const stop = new AbortController(), on = (el, k, f, o) => el.addEventListener(k, f, { signal: stop.signal, ...o });
  if (hold) {
    on(target, "pointerdown", (e) => { if (e.button || finger || !e.isPrimary || (live && e.target.closest?.(BUSY))) return; down(...place(e)); finger.id = e.pointerId; if (!live) canvas.setPointerCapture(e.pointerId); });
    on(window, "pointermove", (e) => {
      if (!finger || finger.id !== e.pointerId) return; const [x, y] = place(e);
      if (finger.held) sim.origin = [x, y]; else if (Math.hypot(x - finger.x, y - finger.y) > SLOP) up(); // a scroll, a swipe, or words being selected
    });
    for (const k of ["pointerup", "pointercancel"]) on(window, k, (e) => finger && finger.id === e.pointerId && up());
    on(target, "touchmove", (e) => finger?.held && e.preventDefault(), { passive: false }); // once it is a hold the page stays put
    for (const k of ["contextmenu", "selectstart", "dragstart"]) on(target, k, (e) => finger && (finger.held || k !== "selectstart") && e.preventDefault());
    target.style.webkitTouchCallout = "none"; if (matchMedia("(pointer: coarse)").matches) target.style.userSelect = target.style.webkitUserSelect = "none"; // or a phone selects the words instead
  }
  if (!live) {
    on(canvas, "keydown", (e) => { if (e.code !== "Space") return; e.preventDefault(); if (!e.repeat) down(W / 2, H / 2); });
    on(canvas, "keyup", (e) => { if (e.code === "Space") up(); }); on(canvas, "blur", up);
    if (canvas.tabIndex < 0) canvas.tabIndex = 0; canvas.style.touchAction = "none";
  }
  on(window, "blur", up);
  on(canvas, "webglcontextlost", (e) => e.preventDefault()); on(canvas, "webglcontextrestored", () => { build(); wake(); });

  function fit(w, h) { W = w || 1; H = h || 1; const d = Math.min(3, devicePixelRatio || 1); canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  const size = new ResizeObserver(() => { fit(canvas.clientWidth, canvas.clientHeight); draw(now()); }); // at once, so a resize never flashes
  build(); if (!live) size.observe(canvas); if (sound) noise.load(); if (live && snapshot === draw1) import("@zumer/snapdom").catch(() => {}); // here before the first press

  return {
    press(x, y) { const b = target.getBoundingClientRect(); down(x ?? b.width / 2, y ?? b.height / 2, 0); }, // from your own button; in points from the element's top left
    release: up,
    async listen() { await mic.start(audio()); }, // rejects if the visitor says no
    unlisten() { mic.stop(); },
    get listening() { return mic.on; },
    set({ picture: p, palette: c, params: q, sound: s } = {}) { // the look changes from the next press
      if (p !== undefined && !live) { picture = p; upload(); wake(); } if (c) look.palette = c; if (q) look.params = { ...look.params, ...q };
      if (s !== undefined) { noise.muted = !s; if (s) noise.load(); }
    },
    destroy() { gone = true; cancelAnimationFrame(frame); stop.abort(); size.disconnect(); mic.stop(); ctx?.close(); watch?.disconnect(); if (live) canvas.remove(); },
  };
}

// The element as a picture, at the screen's own sharpness, on the nearest ground behind it.
async function draw1(el) {
  const { snapdom } = await import("@zumer/snapdom"); let g = el, ground = "#fff";
  for (; g; g = g.parentElement) { const c = getComputedStyle(g).backgroundColor; if (c && c !== "transparent" && !/, 0\)$/.test(c)) { ground = c; break; } }
  return snapdom.toCanvas(el, { dpr: Math.min(3, devicePixelRatio || 1), scale: 1, backgroundColor: ground });
}
