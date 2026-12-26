import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './FishingHero.css';

/*
 * First screen as a little jigging game, seen through the angler's eyes.
 * The background is a real photo (arms, gloves, reel, the boat, a calm sea). Only the red
 * blank above the grip is drawn, so it can bend, whip on the cast and knock on head shakes.
 *   tap the water → the jig flies there → it sinks (tap to jig it) → a fish hits (phone buzzes)
 *   tap → strike, then reel (hold to reel faster) through head shakes and runs → the fish jumps
 *   out and its card shows up → tap → cast again, a different fish every time.
 */

type Phase = 'idle' | 'cast' | 'sink' | 'bite' | 'fight' | 'landed';

const FISH = [
  { id: 'bar', kg: [2, 7], power: 0.9, names: { fr: 'Bar', en: 'Sea bass', ar: 'القاروص', es: 'Lubina', it: 'Spigola' } },
  { id: 'courbine', kg: [8, 32], power: 1.25, names: { fr: 'Courbine', en: 'Meagre', ar: 'الكوربين', es: 'Corvina', it: 'Ombrina' } },
  { id: 'mahi', kg: [5, 16], power: 1.1, names: { fr: 'Mahi-mahi', en: 'Mahi-mahi', ar: 'الدورادو', es: 'Dorado', it: 'Lampuga' } },
  { id: 'dentex', kg: [3, 10], power: 1, names: { fr: 'Denté', en: 'Dentex', ar: 'الدنتي', es: 'Dentón', it: 'Dentice' } },
  { id: 'chama', kg: [2, 8], power: 0.95, names: { fr: 'Chama', en: 'Red porgy', ar: 'الشامة', es: 'Pargo', it: 'Pagro' } },
  { id: 'saint-pierre', kg: [1, 3], power: 0.8, names: { fr: 'Saint-Pierre', en: 'John Dory', ar: 'سمكة القديس بطرس', es: 'Pez de San Pedro', it: 'Pesce San Pietro' } },
  { id: 'seriole', kg: [10, 38], power: 1.4, names: { fr: 'Sériole', en: 'Amberjack', ar: 'السريولا', es: 'Pez limón', it: 'Ricciola' } },
  { id: 'merou', kg: [6, 28], power: 1.3, names: { fr: 'Mérou', en: 'Grouper', ar: 'الميرو', es: 'Mero', it: 'Cernia' } },
  { id: 'sabre', kg: [1, 4], power: 0.85, names: { fr: 'Poisson sabre', en: 'Hairtail', ar: 'السمطة', es: 'Pez sable', it: 'Pesce coltello' } },
] as const;
type Fish = (typeof FISH)[number];

// sea.webp: the empty sea (1672×941). It moves (WebGL waves) behind everything.
const SEA = { w: 1672, h: 941, horizon: 315 };
// arms.webp: the angler's arms, gloves, reel and grip cut out of the photo (2202×941), sleeves
// extended so they leave the picture through its bottom edge only
const ARMS = {
  w: 2202, h: 941,
  center: 1171,                          // the middle of the original photo
  joint: { x: 1121, y: 338 },            // where the red blank leaves the grip
  dir: { x: 0.603, y: -0.798 },          // the blank's direction there
  len: 560,                              // blank length at rest (arms px)
  blankW: 24,                            // blank thickness at the joint (arms px)
  reel: { x: 1197, y: 552 },             // front of the spool, where the line comes off
  handsTop: 400,                         // casts land above this
};
// blank.png: the real rod's red blank and guides, straightened (941×80, axis on row 28)
const STRIP = { w: 941, h: 80, axis: 28, blankW: 21.5 };

/** Fishing sounds made on the fly with Web Audio: whoosh, line zip, splash, reel clicks, drag. */
class Sfx {
  ctx: AudioContext | null = null;
  out: GainNode | null = null;
  noise: AudioBuffer | null = null;
  drag: { gain: GainNode } | null = null;
  on = true;
  // browsers only allow sound after a tap or click: called from the first one
  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = this.on ? 0.9 : 0; this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate; this.noise = this.ctx.createBuffer(1, len, len);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  setOn(on: boolean) { this.on = on; if (this.out && this.ctx) this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05); }
  private src(t: number) { const n = this.ctx!.createBufferSource(); n.buffer = this.noise; n.loop = true; n.start(t, Math.random() * 0.8); return n; }
  private env(t: number, peak: number, attack: number, decay: number) {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }
  private ok() { return !!(this.ctx && this.out && this.noise && this.on); }
  // the rod swishing through the air
  whoosh() {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const n = this.src(t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.18); bp.frequency.exponentialRampToValueAtTime(500, t + 0.4);
    const g = this.env(t, 0.55, 0.12, 0.3);
    n.connect(bp).connect(g).connect(this.out!); n.stop(t + 0.5);
  }
  // braid zipping off the spool while the jig flies
  zip(dur: number) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const n = this.src(t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
    bp.frequency.setValueAtTime(4200, t); bp.frequency.exponentialRampToValueAtTime(1600, t + dur);
    const g = this.env(t, 0.18, 0.04, dur);
    n.connect(bp).connect(g).connect(this.out!); n.stop(t + dur + 0.1);
  }
  // water: a hiss plus a low "plop"
  splash(power = 1) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const n = this.src(t), lp = c.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(350, t + 0.45 * power);
    const g = this.env(t, 0.5 * Math.min(1.4, power), 0.01, 0.4 * power);
    n.connect(lp).connect(g).connect(this.out!); n.stop(t + 0.6 * power);
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.14);
    const go = this.env(t, 0.35 * Math.min(1.4, power), 0.005, 0.16);
    o.connect(go).connect(this.out!); o.start(t); o.stop(t + 0.2);
  }
  // the fish hits: a dull thump through the rod
  thump() {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    const g = this.env(t, 0.7, 0.005, 0.25);
    o.connect(g).connect(this.out!); o.start(t); o.stop(t + 0.3);
  }
  // one click of the reel's anti-reverse while winding
  click() {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime;
    const n = this.src(t), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
    const g = this.env(t, 0.22 + Math.random() * 0.08, 0.002, 0.025);
    n.connect(hp).connect(g).connect(this.out!); n.stop(t + 0.04);
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1700 + Math.random() * 300;
    const go = this.env(t, 0.05, 0.001, 0.012);
    o.connect(go).connect(this.out!); o.start(t); o.stop(t + 0.02);
  }
  // the drag screaming while the fish takes line
  dragOn(on: boolean) {
    if (!this.ctx || !this.out || !this.noise) return; const c = this.ctx, t = c.currentTime;
    if (!this.drag) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 1150;
      const lfo = c.createOscillator(); lfo.frequency.value = 38; const depth = c.createGain(); depth.gain.value = 0.5;
      const am = c.createGain(); am.gain.value = 0.5; lfo.connect(depth).connect(am.gain);
      const n = this.src(t), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 3;
      const gain = c.createGain(); gain.gain.value = 0;
      o.connect(am); n.connect(bp).connect(am); am.connect(gain).connect(this.out);
      o.start(); lfo.start();
      this.drag = { gain };
    }
    this.drag.gain.gain.setTargetAtTime(on && this.on ? 0.1 : 0, t, on ? 0.03 : 0.08);
  }
}

// phones only allow vibration after a real tap on the page
const buzz = (p: number | number[]) => {
  try { if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch { /* not supported */ }
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface P { x: number; y: number }

const SEA_FRAG = `
precision mediump float;
uniform sampler2D uTex; uniform vec2 uRes; uniform float uTime; uniform vec3 uMap; // scale, offset x, offset y
void main() {
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 ip = (sp - uMap.yz) / uMap.x;                       // pixel on the photo
  float d = clamp((ip.y - 315.0) / 626.0, 0.0, 1.0);       // 0 at the horizon, 1 close to the boat
  float boat = 828.0 + 0.09 * ip.x;                        // top of the white gunwale
  float amp = mix(0.6, 11.0, pow(d, 1.5)) * smoothstep(0.0, 6.0, ip.y - 315.0) * smoothstep(boat + 2.0, boat - 40.0, ip.y);
  float s = 0.35 + d * 1.4;                                 // waves look bigger when close
  float t = uTime;
  vec2 o;
  o.x = amp * (0.55 * sin(ip.x * 0.050 / s + ip.y * 0.020 / s + t * 1.25) + 0.45 * sin(ip.x * 0.021 / s - ip.y * 0.055 / s - t * 0.85));
  o.y = amp * 0.6 * (sin(ip.y * 0.11 / s - t * 1.6 + sin(ip.x * 0.01) * 2.0) + 0.5 * sin((ip.x * 0.03 + ip.y * 0.045) / s + t * 1.05));
  vec2 uv = (ip + o) / vec2(1672.0, 941.0);
  vec3 c = texture2D(uTex, clamp(uv, 0.0, 1.0)).rgb;
  // sun glints dancing on the water
  float glint = pow(max(0.0, sin(ip.x * 0.18 / s + t * 2.3) * sin(ip.y * 0.31 / s - t * 1.7)), 14.0);
  c += glint * 0.22 * d * smoothstep(boat, boat - 40.0, ip.y) * step(315.0, ip.y);
  gl_FragColor = vec4(c, 1.0);
}`;

interface Drop { x: number; y: number; vx: number; vy: number; life: number; r: number }
interface Ring { x: number; y: number; r: number; life: number; max: number }

export default function FishingHero() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? 'fr') as keyof Fish['names'];
  const canvas = useRef<HTMLCanvasElement>(null);
  const seaCanvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [depth, setDepth] = useState(0);
  const [dist, setDist] = useState(42);
  const [caught, setCaught] = useState<{ fish: Fish; kg: number } | null>(null);
  const [count, setCount] = useState(0);
  const sfx = useRef(new Sfx());
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('tantouni-sound') !== 'off'; } catch { return true; } });
  useEffect(() => {
    sfx.current.setOn(sound);
    try { localStorage.setItem('tantouni-sound', sound ? 'on' : 'off'); } catch { /* private mode */ }
  }, [sound]);
  useEffect(() => () => { void sfx.current.ctx?.close(); }, []);

  // everything the animation loop reads lives in one mutable object (no re-render per frame)
  const g = useRef({
    phase: 'idle' as Phase, t0: 0, now: 0,
    bend: { x: 0, y: 0, vx: 0, vy: 0 },
    entry: { x: 0, y: 0 }, entryGoal: { x: 0, y: 0 }, castTo: null as P | null, pickEntry: true,
    progress: 0, holding: false,
    nextShake: 0, shakeUntil: 0, nextRun: 0, runUntil: 0, nextBuzz: 0,
    biteAt: 0, depth: 0, jigUntil: 0, nextJig: 0, clickAcc: 0, zipped: false,
    fish: FISH[0] as Fish, bag: [] as Fish[], jump: 0,
    drops: [] as Drop[], rings: [] as Ring[],
    imgs: {} as Record<string, HTMLImageElement>, jig: null as HTMLImageElement | null,
    arms: null as HTMLImageElement | null, strip: null as HTMLImageElement | null,
  });

  const go = useCallback((p: Phase) => {
    const s = g.current; s.phase = p; s.t0 = s.now; if (p === 'idle') s.pickEntry = true; setPhase(p);
  }, []);
  // the whole view jolts (hit, head shake)
  const jolt = useCallback((power = 1) => {
    stage.current?.animate(
      [{ transform: 'translate(0,0)' }, { transform: `translate(${3 * power}px,${-2 * power}px)` }, { transform: `translate(${-3 * power}px,${2 * power}px)` }, { transform: 'translate(0,0)' }],
      { duration: 180, iterations: 2 },
    );
  }, []);

  // one tap does the next thing
  const act = useCallback((at?: P) => {
    const s = g.current;
    switch (s.phase) {
      case 'idle':
        sfx.current.wake(); sfx.current.whoosh(); s.zipped = false;
        if (!s.bag.length) s.bag = [...FISH].sort(() => Math.random() - 0.5);
        s.fish = s.bag.pop()!; s.castTo = at ?? null; go('cast'); break;
      case 'sink': s.jigUntil = s.now + 0.35; break;              // tap = jig the lure
      case 'bite':                                                // strike!
        s.bend.vy -= 900; buzz([30, 20, 60]); sfx.current.whoosh(); s.progress = 0;
        s.nextShake = s.now + 1; s.nextRun = s.now + rand(2.5, 4); setDist(42); go('fight'); break;
      case 'fight': s.progress = Math.min(1, s.progress + 0.03 / s.fish.power); buzz(12); sfx.current.click(); break;
      case 'landed': if (s.now - s.t0 > 1.4) { setCaught(null); go('idle'); } break;
      default: break;
    }
  }, [go]);

  useEffect(() => {
    const s = g.current;
    for (const f of FISH) { const im = new Image(); im.src = `/img/hero-game/${f.id}.webp`; s.imgs[f.id] = im; }
    const jig = new Image(); jig.src = '/img/hero-game/jig.webp'; s.jig = jig;
    const arms = new Image(); arms.src = '/img/hero-game/arms.webp'; s.arms = arms;
    const strip = new Image(); strip.src = '/img/hero-game/blank.png'; s.strip = strip;

    const cv = canvas.current!, ctx = cv.getContext('2d')!;
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now();
    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);

    // where everything sits on screen
    const view = () => {
      const phone = W < 700;
      // the sea photo covers the screen (same as object-fit: cover in the CSS)
      const sc = Math.max(W / SEA.w, H / SEA.h);
      const ox = (W - SEA.w * sc) / 2, oy = (H - SEA.h * sc) / 2;
      // the arms: smaller than the sea, standing on the bottom edge
      const sa = phone ? W / 1050 : Math.min((H * 0.74) / ARMS.h, (W * 0.36) / ARMS.h);
      const ax = W * (phone ? 0.5 : 0.56) - ARMS.center * sa, ay = H - ARMS.h * sa;
      const arm = (p: P) => ({ x: ax + p.x * sa, y: ay + p.y * sa });
      const horizon = oy + SEA.horizon * sc;
      return { sc, ox, oy, sa, ax, ay, arm, horizon, armsTop: Math.min(ay + ARMS.handsTop * sa, H - 30), k: clamp(sa / 0.62, 0.55, 1.3) };
    };
    type V = ReturnType<typeof view>;
    const far = (v: V, y: number) => clamp((y - v.horizon) / (v.armsTop - v.horizon), 0.25, 1.1);

    const splash = (x: number, y: number, n: number, power: number) => {
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI * 0.95, -Math.PI * 0.05), sp = rand(80, 260) * power;
        s.drops.push({ x, y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, life: 1, r: rand(1.2, 3.4) * power });
      }
      s.rings.push({ x, y, r: 4, life: 1, max: 70 * power }, { x, y, r: 2, life: 1, max: 40 * power });
    };

    const curve = (A: P, C: P, T: P, u: number) => ({
      x: (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * C.x + u * u * T.x,
      y: (1 - u) * (1 - u) * A.y + 2 * (1 - u) * u * C.y + u * u * T.y,
    });

    // the red blank: the real rod's blank (photo strip) drawn slice by slice along the bent curve
    const drawBlank = (v: V, J: P, T: P) => {
      const im = s.strip; if (!im?.complete) return;
      const rest = ARMS.len * v.sa;
      const C = { x: J.x + ARMS.dir.x * rest * 0.5, y: J.y + ARMS.dir.y * rest * 0.5 };
      const n = 56, pts = Array.from({ length: n + 1 }, (_, i) => curve(J, C, T, i / n));
      const thick = (ARMS.blankW * v.sa * 1.35) / STRIP.blankW;          // strip px → screen px across the blank
      const sw = STRIP.w / n;
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[i + 1], len = Math.hypot(q.x - p.x, q.y - p.y);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
        ctx.drawImage(im, i * sw, 0, sw + 0.6, STRIP.h, 0, -STRIP.axis * thick, len + 0.8, STRIP.h * thick);
        ctx.restore();
      }
    };

    // thin white line, like the photo
    const line = (a: P, b: P, sag: number, width: number) => {
      ctx.strokeStyle = 'rgba(245,248,250,0.92)'; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y); ctx.stroke();
    };
    const drawJig = (p: P, h: number, rot: number) => {
      const im = s.jig; if (!im?.complete) return;
      const w = h * (im.width / im.height);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(rot); ctx.drawImage(im, -w / 2, 0, w, h); ctx.restore();
    };

    // ---------- main loop ----------
    const frame = (nowMs: number) => {
      const dt = Math.min(1, (nowMs - last) / 1000); last = nowMs; // real time, even on a slow device
      s.now += dt;
      const now = s.now, el = now - s.t0, v = view(), k = v.k;
      // the arms tremble a little while fighting the fish
      const fightShake = s.phase === 'fight' ? (now < s.shakeUntil ? 2.6 : 0.8) : 0;
      const jx = fightShake ? Math.sin(now * 53) * fightShake : 0, jy = fightShake ? Math.cos(now * 41) * fightShake : 0;
      const J0 = v.arm(ARMS.joint), J = { x: J0.x + jx, y: J0.y + jy };
      const T0 = { x: J.x + ARMS.dir.x * ARMS.len * v.sa, y: J.y + ARMS.dir.y * ARMS.len * v.sa };
      const seaPoint = (x: number, y: number) => ({ x: clamp(x, W * 0.03, W * 0.97), y: clamp(y, v.horizon + 10, v.armsTop - 20) });

      // ---- state machine ----
      let target = { x: 0, y: 0 };
      if (s.phase === 'idle') {
        // a real blank is never straight: a little curve under the jig's weight
        target = { x: 26 * k + Math.sin(now * 0.8) * 2, y: 14 * k + Math.sin(now * 1.1) * 3 };
        if (s.pickEntry) { const p = { x: W * rand(0.6, 0.85), y: lerp(v.horizon, v.armsTop, rand(0.25, 0.6)) }; s.entry = seaPoint(p.x, p.y); s.entryGoal = { ...s.entry }; s.pickEntry = false; }
      } else if (s.phase === 'cast') {
        // the jig lands where you clicked (on the water, never on the boat)
        if (s.castTo) { s.entry = seaPoint(s.castTo.x, s.castTo.y); s.entryGoal = { ...s.entry }; s.castTo = null; }
        if (el < 0.28) target = { x: -110 * k, y: -60 * k };      // load back
        else if (el < 0.5) target = { x: 70 * k, y: 70 * k };     // whip forward
        if (el > 0.32 && !s.zipped) { s.zipped = true; sfx.current.zip(0.75); }
        if (el > 1.05) { sfx.current.splash(0.55 + 0.4 * far(v, s.entry.y)); splash(s.entry.x, s.entry.y, 18, 0.8 * far(v, s.entry.y)); s.depth = 0; s.biteAt = now + rand(2.6, 5); go('sink'); }
      } else if (s.phase === 'sink') {
        s.depth = Math.min(48, s.depth + dt * 14);
        if (now > s.nextJig) { s.jigUntil = now + 0.3; s.nextJig = now + 1.25; }
        target = now < s.jigUntil ? { x: -14 * k, y: -60 * k } : { x: 4 * k, y: 10 * k };
        if (now > s.biteAt) {
          s.bend.vy += 1400; buzz([70, 40, 160]); jolt(1.4); sfx.current.thump(); sfx.current.splash(0.6); splash(s.entry.x, s.entry.y, 14, 0.7 * far(v, s.entry.y));
          s.entryGoal = seaPoint(s.entry.x + rand(-80, 80), s.entry.y + rand(-10, 10));
          go('bite');
        }
      } else if (s.phase === 'bite') {
        target = { x: 40 * k, y: (100 + Math.sin(now * 22) * 22) * k };
        if (Math.random() < dt * 2.2) { s.bend.vy += 700; buzz(40); }
        if (Math.random() < dt * 1.5) s.entryGoal = seaPoint(s.entry.x + rand(-90, 90), s.entry.y);
      } else if (s.phase === 'fight') {
        const f = s.fish, p = s.progress;
        const shaking = now < s.shakeUntil, running = now < s.runUntil;
        const rate = (s.holding ? 0.3 : 0.13) / f.power;
        s.progress = running ? Math.max(0, p - dt * 0.05 * f.power) : Math.min(1, p + dt * rate);
        if (!shaking && now > s.nextShake) {                       // head shakes ("coups de tête")
          s.shakeUntil = now + rand(0.45, 0.8); s.nextShake = s.shakeUntil + rand(1.1, 2.4) / f.power;
          buzz([35, 30, 35, 30, 55]); jolt(0.8);
        }
        // reel clicks while winding (faster when holding), the drag screams while the fish runs
        sfx.current.dragOn(running);
        if (!running) { s.clickAcc += dt * (s.holding ? 15 : 8); if (s.clickAcc >= 1) { s.clickAcc = 0; sfx.current.click(); } }
        if (!running && now > s.nextRun) { s.runUntil = now + rand(0.7, 1.3); s.nextRun = s.runUntil + rand(2.5, 4.5); buzz([120, 60, 80]); }
        if (!running && now > s.nextBuzz) { buzz(s.holding ? 18 : 10); s.nextBuzz = now + (s.holding ? 0.22 : 0.4); }
        const load = (running ? 140 : 90 + 25 * f.power) * k;
        target = { x: 50 * k, y: load + (shaking ? Math.sin(now * 46) * 38 * k : 0) };
        if (Math.random() < dt * 1.6) s.entryGoal.x = clamp(s.entryGoal.x + rand(-120, 120) * (1 - s.progress * 0.7), W * 0.05, W * 0.95);
        // as you win, the fish comes towards the boat (lower on the screen)
        s.entryGoal.y = lerp(lerp(v.horizon, v.armsTop, 0.35), v.armsTop - 24, s.progress * 0.9);
        if (s.progress >= 1) {
          buzz([100, 50, 100, 50, 220]); sfx.current.dragOn(false); sfx.current.splash(1.3); splash(s.entry.x, s.entry.y, 34, 1.3);
          const kg = Math.round(rand(f.kg[0], f.kg[1]) * 10) / 10;
          setCaught({ fish: f, kg }); setCount((c) => c + 1);
          s.jump = 0; go('landed');
        }
      } else if (s.phase === 'landed') {
        target = { x: 0, y: 16 * k };
      }

      // ---- springs (small steps keep the blank stable at any frame rate) ----
      const B = s.bend;
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(1 / 120, left);
        B.vx += ((target.x - B.x) * 120 - B.vx * 14) * h;
        B.vy += ((target.y - B.y) * 120 - B.vy * 14) * h;
        B.x += B.vx * h; B.y += B.vy * h;
      }
      s.entry.x += (s.entryGoal.x - s.entry.x) * Math.min(1, dt * 2.2);
      s.entry.y += (s.entryGoal.y - s.entry.y) * Math.min(1, dt * 2.2);

      // ---- draw ----
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      s.rings = s.rings.filter((q) => (q.life -= dt * 0.9) > 0);
      for (const q of s.rings) {
        q.r += (q.max - q.r) * Math.min(1, dt * 2.4);
        const f = far(v, q.y);
        ctx.strokeStyle = `rgba(235,248,255,${q.life * 0.55})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r * f, q.r * f * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // shadow of the fish coming to the jig
      if (s.phase === 'sink' && s.biteAt - now < 1.8) {
        const u = clamp(1 - (s.biteAt - now) / 1.8, 0, 1), f = far(v, s.entry.y);
        ctx.fillStyle = `rgba(2,16,40,${0.32 * u})`;
        ctx.beginPath(); ctx.ellipse(lerp(s.entry.x + 160 * f, s.entry.x + 6, u), s.entry.y + 8 * f, 48 * f, 9 * f, 0, 0, Math.PI * 2); ctx.fill();
      }
      // white water where the fish fights
      if (s.phase === 'bite' || s.phase === 'fight') {
        const f = far(v, s.entry.y), n = s.phase === 'fight' ? 5 + Math.round(s.progress * 7) : 4;
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = `rgba(240,250,255,${rand(0.2, 0.55)})`;
          ctx.beginPath(); ctx.ellipse(s.entry.x + rand(-34, 34) * f, s.entry.y + rand(-5, 6) * f, rand(4, 13) * f, rand(1.5, 4) * f, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (Math.random() < dt * (s.phase === 'fight' ? 3 + s.progress * 4 : 2)) s.rings.push({ x: s.entry.x, y: s.entry.y, r: 3, life: 0.9, max: 50 });
        if (s.phase === 'fight' && Math.random() < dt * (1 + s.progress * 3)) splash(s.entry.x, s.entry.y, 6, 0.6 * f);
      }

      const T = { x: T0.x + B.x, y: T0.y + B.y };
      // the line runs from the reel up to the tip, then out to the water (or to the hanging jig)
      // the arms, gloves and reel
      if (s.arms?.complete) ctx.drawImage(s.arms, v.ax + jx, v.ay + jy, ARMS.w * v.sa, ARMS.h * v.sa);
      const reel = v.arm(ARMS.reel);
      line({ x: reel.x + jx, y: reel.y + jy }, T, 0, Math.max(1, 1.2 * k));
      if (s.phase === 'idle') {
        const sw = Math.sin(now * 1.7) * 5, jp = { x: T.x + sw, y: T.y + 64 * k };
        line(T, jp, 0, 1.3);
        drawJig(jp, 58 * k, sw * 0.02);
      } else if (s.phase === 'cast') {
        const u = clamp((el - 0.32) / 0.73, 0, 1);
        const p = { x: lerp(T.x, s.entry.x, u), y: lerp(T.y + 64 * k, s.entry.y, u) - Math.sin(Math.PI * u) * H * 0.18 };
        line(T, p, 30, 1.3);
        drawJig(p, 52 * k * lerp(1, far(v, s.entry.y), u), u * 7);
      } else if (s.phase !== 'landed' || el < 0.15) {
        const tight = s.phase === 'fight' || s.phase === 'bite';
        line(T, s.entry, tight ? 4 : 34, tight ? 1.7 : 1.3);
        if (tight) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(s.entry.x, s.entry.y, 7, 2, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      drawBlank(v, J, T);

      // the fish leaps out of the water
      if (s.phase === 'landed') {
        s.jump = Math.min(1, s.jump + dt / 1.15);
        const u = s.jump, im = s.imgs[s.fish.id];
        if (u < 1 && im?.complete) {
          const w = Math.min(W * 0.34, 400) * lerp(0.7, 1, u), h = w * (im.height / im.width);
          const x = lerp(s.entry.x, s.entry.x - W * 0.05, u), y = s.entry.y - Math.sin(Math.PI * u) * H * 0.26;
          ctx.save(); ctx.translate(x, y); ctx.rotate(lerp(-0.6, 0.7, u));
          ctx.globalAlpha = u < 0.85 ? 1 : (1 - u) / 0.15;
          ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); ctx.globalAlpha = 1;
          if (u > 0.92 && u - dt / 1.15 <= 0.92) { splash(x, s.entry.y, 30, 1.2); sfx.current.splash(1.1); }
        }
      }

      s.drops = s.drops.filter((d) => (d.life -= dt * 1.1) > 0);
      ctx.fillStyle = 'rgba(240,250,255,0.85)';
      for (const d of s.drops) {
        d.vy += 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        ctx.globalAlpha = d.life; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (s.phase === 'sink') setDepth(Math.round(s.depth));
      if (s.phase === 'fight') setDist(Math.max(1, Math.round((1 - s.progress) * 42)));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // ---------- moving sea (WebGL); if it is not available the still photo stays ----------
    const sea = seaCanvas.current!;
    const gl = sea.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    let seaRaf = 0;
    if (gl) {
      const sh = (type: number, src: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o); return o; };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, SEA_FRAG));
      gl.linkProgram(prog); gl.useProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.warn('[sea] shader failed:', gl.getProgramInfoLog(prog));
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uRes = gl.getUniformLocation(prog, 'uRes'), uTime = gl.getUniformLocation(prog, 'uTime'), uMap = gl.getUniformLocation(prog, 'uMap');
      const tex = gl.createTexture();
      const photo = new Image(); photo.src = '/img/hero-game/sea.webp';
      let ready = false;
      photo.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
        ready = gl.getProgramParameter(prog, gl.LINK_STATUS); if (ready) sea.classList.add('is-on');
      };
      const t0 = performance.now();
      const drawSea = () => {
        const r = sea.getBoundingClientRect(), d = Math.min(1.5, window.devicePixelRatio || 1);
        const w = Math.round(r.width * d), h = Math.round(r.height * d);
        if (sea.width !== w || sea.height !== h) { sea.width = w; sea.height = h; }
        if (ready) {
          const sc = Math.max(w / SEA.w, h / SEA.h);
          gl.viewport(0, 0, w, h);
          gl.uniform2f(uRes, w, h); gl.uniform1f(uTime, (performance.now() - t0) / 1000);
          gl.uniform3f(uMap, sc, (w - SEA.w * sc) / 2, (h - SEA.h * sc) / 2);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        seaRaf = requestAnimationFrame(drawSea);
      };
      seaRaf = requestAnimationFrame(drawSea);
    }
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(seaRaf); ro.disconnect(); };
  }, [go, jolt]);

  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const msg = (() => {
    switch (phase) {
      case 'idle': return t(touch ? 'game.castTouch' : 'game.cast');
      case 'cast': return t('game.casting');
      case 'sink': return t('game.sinking', { d: depth });
      case 'bite': return t(touch ? 'game.biteTouch' : 'game.bite');
      case 'fight': return t('game.fight', { d: dist });
      case 'landed': return caught ? t('game.landed', { name: caught.fish.names[lang] ?? caught.fish.names.fr, kg: caught.kg.toLocaleString(i18n.resolvedLanguage) }) : '';
      default: return '';
    }
  })();

  const release = () => { g.current.holding = false; };
  return (
    <section
      className={`hero fg is-${phase}`}
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); act({ x: e.clientX - r.left, y: e.clientY - r.top }); }}
      onPointerDown={() => { g.current.holding = true; }}
      onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); act(); } }}
      tabIndex={0}
      aria-label={t('game.aria')}
    >
      <div className="fg__stage" ref={stage}>
        <img className="fg__bg" src="/img/hero-game/sea.webp" alt="" />
        <canvas ref={seaCanvas} className="fg__sea" aria-hidden />
        <div className="fg__sky">
          <img src="/img/omar-peche-vlog.webp" alt="Omar Pêche Vlog" width="718" height="190" />
          <p className="fg__tag">{t('game.tag')}</p>
        </div>
        <canvas ref={canvas} className="fg__canvas" aria-hidden />
      </div>

      <button
        type="button" className="fg__sound" aria-pressed={sound}
        aria-label={t(sound ? 'game.soundOff' : 'game.soundOn')} title={t(sound ? 'game.soundOff' : 'game.soundOn')}
        onClick={(e) => { e.stopPropagation(); sfx.current.wake(); setSound((v) => !v); }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {sound ? (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="m16 9 6 6M22 9l-6 6" /></svg>
        )}
      </button>

      <div className="fg__hud" aria-live="polite">
        <span className={`fg__msg is-${phase}`}>{msg}</span>
        {count > 0 && <span className="fg__count">🎣 {t('game.count', { n: count })}</span>}
      </div>

      {caught && phase === 'landed' && (
        <div className="fg__card" key={count}>
          <span className="fg__card-kicker">{t('game.new')}</span>
          <img src={`/img/hero-game/${caught.fish.id}.webp`} alt="" />
          <strong className="display">{caught.fish.names[lang] ?? caught.fish.names.fr}</strong>
          <span className="fg__card-kg">{caught.kg.toLocaleString(i18n.resolvedLanguage)} kg</span>
          <span className="fg__card-again">{t(touch ? 'game.againTouch' : 'game.again')}</span>
        </div>
      )}
    </section>
  );
}
