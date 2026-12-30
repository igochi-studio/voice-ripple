// voice ripple, the engine. One pure function of time: no clock, no DOM, no dependencies.
// Units: points and seconds. Origin: top left, y down. MIT, igochi studio.
//
// The surface is a height field h(r, t) around the touch. Everything you see comes from it:
//   bend    the screen is sampled through the slope, as through a lens of jelly
//   light   the curvature gathers and spreads light (bright crests, soft troughs), on any background
//   pearl   the liquid folds like silk round the finger; the folds catch one light as a quiet mother-of-pearl sheen
//
// The model never reads a clock. Feed it events (down, voice level, up), then ask for uniforms at any t.

export const MAX_RINGS = 14;

export const PARAMS = {
  speed: 430, // pt/s, how fast a ring travels
  wave: 132, // pt, crest to crest at birth
  spread: 26, // pt/s, the wave lengthens as it ages
  front: 0.42, // envelope ahead of the ring, in wavelengths: a clean leading edge
  back: 1.15, // behind it: the wobble that makes it jelly, not water
  fade: 0.7, // 1/s
  bend: 34, // pt, the most a crest at amplitude 1 moves the picture
  dimple: 0.62, // depth of the press, relative to a ring of amplitude 1
  dimpleR: 46, // pt
  light: 0.3, // how much the curvature lights and shades
  cell: 3.2, // pt, the spacing of the mica glints: big enough to survive 3D, scaling and video
  glowR: 150, // pt, the sheen's reach at rest
  glowVoice: 100, // pt, how much further a loud voice throws it
};

// The four shades the sheen turns through as a fold tips in the light, sRGB 0..1. Close together on purpose: pearl, not rainbow.
export const PALETTES = {
  pearl: [[0.955, 0.915, 0.86], [0.865, 0.86, 0.935], [0.925, 0.865, 0.89], [0.835, 0.905, 0.915]], // champagne, silver lilac, a trace of blush, sea silver. Never pinker: round folds in pink read as skin
  rose: [[0.95, 0.86, 0.82], [0.92, 0.76, 0.79], [0.9, 0.81, 0.87], [0.96, 0.89, 0.86]],
  ink: [[0.8, 0.78, 0.76], [0.71, 0.7, 0.75], [0.64, 0.68, 0.74], [0.76, 0.77, 0.77]],
};

// A damped spring from a to b, exact at any t (no stepping, so any frame can be asked for on its own).
export function spring(t, stiffness, zeta) {
  if (t <= 0) return 0;
  const w = Math.sqrt(stiffness);
  if (zeta >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w * t) * (Math.cos(d * t) + ((zeta * w) / d) * Math.sin(d * t));
}

export class Ripple {
  constructor(opts = {}) {
    this.p = { ...PARAMS, ...(opts.params || {}) };
    this.palette = opts.palette || "pearl";
    this.reset();
  }
  reset() {
    this.origin = [0, 0];
    this._syllable = null;
    this.touched = null; // time the finger met the glass, before it counts as a hold
    this.lifted = null; // it left again before that
    this.down = null; // time the hold was recognised
    this.up = null;
    this.rings = []; // {t, a}
    this.levels = []; // {t, v}, smoothed voice, for the glow
    this.events = []; // {t, kind, a}, what sound and haptics listen to
    this._lastVoice = -9;
    this._armed = true;
  }
  _ring(t, a, kind) {
    this.rings.push({ t, a });
    this.events.push({ t, kind, a });
  }
  // The finger meets the glass. The surface gives a little at once, so it answers within a tenth of a second,
  // but nothing travels and nothing sounds until press(). Optional: without it, press() starts from flat.
  touch(t, x, y) {
    this.reset();
    this.origin = [x, y];
    this.touched = t;
  }
  // It was only a tap, a scroll or a swipe: the surface lets go.
  lift(t) {
    if (this.touched !== null && this.down === null && this.lifted === null) this.lifted = t;
  }
  // The long press was recognised: x, y in points.
  press(t, x, y) {
    const touched = this.lifted === null ? this.touched : null;
    this.reset();
    this.touched = touched;
    this.origin = [x, y];
    this.down = t;
    this._ring(t, 1, "press");
    this._ring(t + 0.17, 0.5, "echo");
    this._lastVoice = t + 0.35;
  }
  // The voice, 0..1, called every frame. A rise in the voice sends a ring; a held note keeps them coming.
  voice(t, level) {
    if (this.down === null || this.up !== null) return;
    const prev = this.levels.length ? this.levels[this.levels.length - 1] : { t: this.down, v: 0 };
    const dt = Math.max(0, t - prev.t);
    const k = 1 - Math.exp(-dt / (level > prev.v ? 0.045 : 0.24)); // quick up, slow down
    const v = prev.v + (level - prev.v) * k;
    this.levels.push({ t, v });
    if (this.levels.length > 4000) this.levels.splice(0, 2000);
    if (level < v * 0.8) this._armed = true;
    const since = t - this._lastVoice;
    // a syllable is heard for 50 ms before its ring leaves, so a loud one makes a larger ring than a soft one
    const y = this._syllable;
    if (y) {
      y.peak = Math.max(y.peak, level);
      if (t - y.t < 0.05) return;
      this._syllable = null;
      this._ring(t, 0.2 + 0.6 * Math.min(1, y.peak), "voice");
      return;
    }
    if (level > 0.16 && ((this._armed && level > prev.v + 0.05 && since > 0.19) || since > 0.42)) {
      this._armed = false;
      this._lastVoice = t;
      this._syllable = { t, peak: level };
    } else if (since > 1.35) {
      this._lastVoice = t; // the surface is never dead while it listens
      this._ring(t, 0.2, "idle");
    }
  }
  // The finger lifts: the dimple springs back and lets go of one last ring.
  release(t) {
    if (this.down === null || this.up !== null) return;
    this.up = t;
    this._ring(t, 0.62, "release");
  }
  level(t) {
    const L = this.levels;
    let i = L.length - 1;
    while (i > 0 && L[i].t > t) i--;
    const v = i >= 0 && L[i].t <= t ? L[i].v : 0;
    return this.up !== null && t > this.up ? v * Math.exp(-(t - this.up) / 0.16) : v;
  }
  // 0..1, how pressed the surface is. In: a quick give with a little overshoot. Out: a jelly wobble.
  pressed(t) {
    let pre = this.touched === null ? 0 : 0.24 * spring(t - this.touched, 900, 0.9);
    if (this.lifted !== null && t > this.lifted) pre *= Math.exp(-(t - this.lifted) / 0.06);
    if (this.down === null || t < this.down) return pre;
    const inn = pre + (1 - pre) * spring(t - this.down, 420, 0.55);
    return this.up === null || t < this.up ? inn : inn * (1 - spring(t - this.up, 330, 0.3));
  }
  // The gradient blooms more slowly than the dimple, and drains without a bounce.
  glow(t) {
    if (this.down === null) return 0;
    const inn = spring(t - this.down, 60, 1);
    return this.up === null || t < this.up ? inn : inn * Math.exp(-(t - this.up) / 0.28);
  }
  done(t) {
    return this.up !== null && t - this.up > 2.6;
  }
  // Everything the shader needs at time t. Rings later than t are left out, so any frame can be drawn alone.
  uniforms(t) {
    const live = this.rings.filter((r) => r.t <= t && t - r.t < 4.2).slice(-MAX_RINGS);
    const rings = new Float32Array(MAX_RINGS * 2);
    live.forEach((r, i) => {
      rings[i * 2] = t - r.t;
      rings[i * 2 + 1] = r.a;
    });
    return { rings, count: live.length, origin: this.origin, press: this.pressed(t), glow: this.glow(t), level: this.level(t), time: t };
  }
}

// GLSL ES 3.00. Needs: `uniform sampler2D <tex>` through the RIPPLE_TEX macro (uv, y down, 0..1).
export const RIPPLE_GLSL = /* glsl */ `
#define RIPPLE_MAX ${MAX_RINGS}
uniform vec2 rp_size;          // the screen, pt
uniform vec2 rp_origin;        // the touch, pt from the top left
uniform vec2 rp_rings[RIPPLE_MAX]; // age (s), amplitude
uniform int rp_count;
uniform float rp_press, rp_glow, rp_level, rp_time;
uniform vec3 rp_ramp[4];
uniform float rp_speed, rp_wave, rp_spread, rp_front, rp_back, rp_fade, rp_bend, rp_dimple, rp_dimpleR, rp_light, rp_cell, rp_glowR, rp_glowVoice;

// height, slope (dh/dr), curvature, and the rings' height without the dimple; all scaled so a ring of amplitude 1 peaks near 1
vec4 rippleField(float r) {
  float h = 0.0, s = 0.0, c = 0.0;
  for (int i = 0; i < RIPPLE_MAX; i++) {
    if (i >= rp_count) break;
    float age = rp_rings[i].x;
    float wl = rp_wave + rp_spread * age;
    float k = 6.2831853 / wl;
    float R = rp_speed * age;
    float x = r - R;
    float sg = (x > 0.0 ? rp_front : rp_back) * wl;
    float A = rp_rings[i].y * exp(-age * rp_fade) / sqrt(1.0 + R / 260.0) * smoothstep(0.0, 0.07, age);
    float e = A * exp(-x * x / (2.0 * sg * sg));
    float cs = cos(k * x), sn = sin(k * x);
    float g = -x / (sg * sg * k);      // the envelope's own slope, in units of k
    h += e * cs;
    s += e * (g * cs - sn);
    c += e * (-cs - 2.0 * g * sn);
  }
  float calm = smoothstep(0.0, rp_wave * 0.42, r); // no crease at the centre
  s *= calm; c *= mix(0.35, 1.0, calm);
  float rings = h;
  // the finger's dimple: the screen sinks under it, breathing with the voice
  float D = rp_dimple * rp_press * (1.0 + 0.35 * rp_level);
  float q = r / rp_dimpleR;
  float d = D * exp(-0.5 * q * q);
  h -= d;
  s += d * q * 0.95;
  c += d * (1.0 - q * q) * 0.26;
  return vec4(h, s, c, rings);
}

// after Dave Hoskins, "Hash without Sine" (MIT, see HASH-LICENSE.txt)
float rippleHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float rippleNoise(vec2 p) {            // smooth, -1..1
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = rippleHash(i), b = rippleHash(i + vec2(1.0, 0.0)), c = rippleHash(i + vec2(0.0, 1.0)), d = rippleHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 2.0 - 1.0;
}
// the liquid's own folds: fine strands that flow round the finger, like cream turned slowly in pearl paint
float rippleSilk(vec2 d, float swell) {
  float r = length(d), t = rp_time * 0.17;
  vec2 q = d / 118.0 + vec2(4.7, 2.3);
  vec2 w = vec2(rippleNoise(q * 0.9 + vec2(3.1, t)), rippleNoise(q * 0.9 + vec2(-t, 9.7)));
  vec2 p = q + 0.75 * w;
  float body = rippleNoise(p * vec2(1.1, 1.7) + vec2(t, 0.0));
  float run = dot(q, vec2(3.3, 4.6)) + r / 74.0 + 3.0 * w.x + 2.4 * body + 0.9 * swell - rp_time * 0.8; // they sweep past the finger, never circle it
  float come = smoothstep(-0.55, 0.65, rippleNoise(q * 1.5 + vec2(t, 21.0)));      // and come and go along their length
  float strands = sin(run) + 0.36 * sin(run * 2.3 + 1.9 * w.y) + 0.16 * sin(run * 4.7 + 3.0 * body);
  return 0.5 * body + 0.33 * strands * mix(0.25, 1.0, come) * smoothstep(4.0, 60.0, r);
}
vec3 rippleRamp(float t) {             // round and round the four shades, no seam
  t = fract(t) * 4.0;
  vec3 a = mix(rp_ramp[0], rp_ramp[1], smoothstep(0.0, 1.0, t));
  a = mix(a, rp_ramp[2], smoothstep(1.0, 2.0, t));
  a = mix(a, rp_ramp[3], smoothstep(2.0, 3.0, t));
  return mix(a, rp_ramp[0], smoothstep(3.0, 4.0, t));
}

// px: pt from the top left. Returns the finished colour in the texture's own space.
vec3 ripple(vec2 px) {
  vec2 d = px - rp_origin;
  float r = length(d);
  vec2 dir = r > 0.01 ? d / r : vec2(0.0);
  vec4 f = rippleField(r);

  // how much liquid is here: a pool round the finger, and a little on every passing crest
  float reach = rp_glowR + rp_glowVoice * rp_level;
  float crest = clamp(f.w, -1.0, 1.0);
  float pool = rp_glow * exp(-pow(r / reach, 1.9)) * (0.82 + 0.3 * rp_level);
  float wet = clamp(pool * (1.0 + 0.35 * crest * smoothstep(12.0, 105.0, r)) + smoothstep(0.04, 0.8, f.w) * 0.55 * exp(-r / 520.0), 0.0, 1.0);

  // its folds, as height and slope
  float silk = 0.0; vec2 fold = vec2(0.0);
  if (wet > 0.004) {
    float pull = f.w;
    float e = 1.5;
    silk = rippleSilk(d, pull);
    fold = vec2(rippleSilk(d + vec2(e, 0.0), pull) - silk, rippleSilk(d + vec2(0.0, e), pull) - silk) / e * 22.0;
    fold /= 1.0 + 0.55 * length(fold);                      // no fold is ever a crease
  }

  // the bend
  vec2 off = -dir * f.y * rp_bend - fold * wet * 1.1 * smoothstep(0.0, 70.0, r);  // barely, so words stay whole
  vec2 uv = (px + off) / rp_size;
  // mirrored at the edges, so the picture never smears or tears there
  uv = abs(uv); uv = 1.0 - abs(1.0 - uv);
  // a trace of dispersion, only where it is steep
  vec2 ca = dir * f.y * 0.28 / rp_size;
  vec3 c = vec3(RIPPLE_TEX(clamp(uv + ca, 0.0, 1.0)).r, RIPPLE_TEX(uv).g, RIPPLE_TEX(clamp(uv - ca, 0.0, 1.0)).b);

  // the light: crests gather it, troughs let it go; one light, from the top left
  float side = dot(dir, normalize(vec2(-0.55, -0.83)));
  float L = -f.z * rp_light * 0.62 - f.y * side * rp_light * 0.5;
  float spec = pow(clamp(-f.y * side, 0.0, 1.0), 3.0) * rp_light * 0.9;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  // near white there is no room to brighten, so a crest must not wash out pale things such as message bubbles
  // (away from the finger only: close to it, the wet shine is the point)
  float room = 1.0 - 0.82 * smoothstep(0.78, 0.95, lum) * smoothstep(110.0, 210.0, r);
  c += L > 0.0 ? vec3(L * mix(0.55, 1.0, lum) * room) : L * mix(0.35, 0.85, lum) * vec3(0.97, 1.02, 0.9);
  c += spec * room;

  // the pearl: every fold is a small mirror. It finds a wide soft window, a narrow hot edge and a faint second light,
  // and its shade turns a little as it tips
  if (wet > 0.004) {
    vec2 g = fold + dir * f.y * 0.6 * smoothstep(50.0, 170.0, r); // the folds ride on the waves, but the finger's own dent stays out of it
    float tip = dot(g, vec2(0.55, 0.83));                   // towards the light is positive
    float a = (tip - 0.42) / 0.30, b = (tip - 0.86) / 0.16, e = (tip + 0.72) / 0.22;
    float window = exp(-a * a), hot = exp(-b * b), rim = exp(-e * e);
    float shade = smoothstep(0.05, 0.75, -tip);
    vec3 tint = rippleRamp(0.12 + 0.34 * silk + 0.3 * tip + 0.1 * f.w + r / 1300.0);
    // mica: a few flecks, each at its own angle, that light only where a fold already shines
    vec2 id = floor(px / rp_cell);
    vec2 at = (id + 0.3 + 0.4 * vec2(rippleHash(id + 7.0), rippleHash(id + 19.0))) * rp_cell;
    float fleck = smoothstep(1.2, 0.3, length(px - at)) * step(0.8, rippleHash(id + 41.0));
    float mica = fleck * pow(0.5 + 0.5 * cos(6.2831853 * (rippleHash(id) + 1.1 * tip + 0.2 * rp_time)), 5.0) * (window + hot) * wet;

    // on light ground the pool sits a shade below white, so its highlights have somewhere to go
    vec3 onLight = c * mix(vec3(1.0), tint, wet * 0.95) * (1.0 - wet * (0.05 + 0.20 * shade));
    onLight = mix(onLight, vec3(1.0), wet * clamp(0.42 * window + 0.95 * hot + 0.22 * rim, 0.0, 0.96));
    vec3 deep = tint * tint;
    vec3 onDark = c + deep * wet * (0.12 + 0.36 * window + 0.62 * hot + 0.2 * rim) * (1.0 - 0.72 * c) * (1.0 - 0.45 * shade);
    onDark *= 1.0 - 0.16 * wet * shade;
    c = mix(onDark, onLight, smoothstep(0.35, 0.85, lum));
    c += mica * 0.42 * (1.0 - 0.6 * c);
  }
  return clamp(c, 0.0, 1.0);
}
`;

// Uniform values for the constants above, for any host.
export function constants(sim) {
  const p = sim.p;
  return {
    rp_speed: p.speed, rp_wave: p.wave, rp_spread: p.spread, rp_front: p.front, rp_back: p.back, rp_fade: p.fade, rp_bend: p.bend,
    rp_dimple: p.dimple, rp_dimpleR: p.dimpleR, rp_light: p.light, rp_cell: p.cell, rp_glowR: p.glowR, rp_glowVoice: p.glowVoice,
  };
}
