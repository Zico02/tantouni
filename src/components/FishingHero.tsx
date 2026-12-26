import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './FishingHero.css';

/*
 * First screen as a little jigging game, seen through the angler's eyes.
 * The sea and the angler are real photos. The angler is cut into pieces, so the right hand really
 * turns the handle and the bail spins; the red blank bends, whips on the cast and knocks.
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
// the ones that jump on the title screen, in turn (size: compared with the mahi-mahi)
const LEAPERS = [{ id: 'mahi', size: 1 }, { id: 'thon-rouge', size: 1.2 }, { id: 'dentex', size: 0.85 }, { id: 'seriole', size: 1.1 }, { id: 'thon-jaune', size: 1.15 }] as const;

// sea.webp: the empty sea (1672×941). It moves (WebGL waves) behind everything.
const SEA = { w: 1672, h: 941, horizon: 315 };
// The angler, cut out of one photo (1672×941) into pieces that move. All positions are photo pixels.
const ARMS = {
  h: 941,
  center: 836,                           // the middle of the photo
  joint: { x: 769, y: 344 },             // where the red blank leaves the grip
  dir: { x: 0.603, y: -0.798 },          // the blank's direction there
  len: 560,                              // blank length at rest
  blankW: 24,                            // blank thickness at the joint
  handsTop: 400,                         // casts land above this
};
const PIECES = {
  body: { x: -640, y: 330 },             // left arm, rod grip, reel body and spool
  frame: { x: 700, y: 500 },             // bail wire and its two arms: they spin around the spool
  crank: { x: 790, y: 680 },             // the reel's handle arm
  hand: { x: 868, y: 615 },              // right arm, holding the knob
};
// the handle turns around its shaft: seen from here the knob draws a tilted ellipse
const CRANK = {
  hub: { x: 812, y: 701 }, end: { x: 883, y: 748 },   // the handle arm in the photo
  shaft: { x: 0.98, y: 0.2 }, turn: { x: -0.2, y: 0.98 },
  out: 47, along: 34, across: 75, rest: 1.17,         // rest: its angle in the photo
  elbow: { x: 2050, y: 1240 },                        // far below the screen: the forearm swings from there
};
const SPOOL = { c: { x: 797, y: 602 }, across: { x: 0.95, y: 0.31 }, axis: { x: 0.31, y: -0.95 }, tilt: 0.34, gear: 5.2 };
const ROLLER = { u: 74, w: 20 };         // where the line enters the reel, on the bail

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

interface Props {
  /** false: the title screen, the angler waits below; true: he comes up and the game starts */
  playing: boolean;
  onStop: () => void;
  /** the title screen, drawn over the sea */
  children?: ReactNode;
  section?: RefObject<HTMLElement | null>;
}

export default function FishingHero({ playing, onStop, children, section }: Props) {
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
    biteAt: 0, depth: 0, pump: 0, heave: 0, jigUntil: 0, nextJig: 0, zipped: false,
    fish: FISH[0] as Fish, bag: [] as Fish[], jump: 0,
    playing: false, up: 0, visible: true,                       // up: 0 = below the screen, 1 = in place
    leaps: 0, leap: null as null | { fish: (typeof LEAPERS)[number]; x: number; y: number; t: number; dir: 1 | -1 }, nextLeap: 2.5,
    drops: [] as Drop[], rings: [] as Ring[],
    imgs: {} as Record<string, HTMLImageElement>, jig: null as HTMLImageElement | null,
    pieces: {} as Record<keyof typeof PIECES, HTMLImageElement>, crank: CRANK.rest, crankV: 0, clicked: 0, strip: null as HTMLImageElement | null,
  });

  const go = useCallback((p: Phase) => {
    const s = g.current; s.phase = p; s.t0 = s.now; if (p === 'idle') s.pickEntry = true; setPhase(p);
  }, []);
  // leaving the game puts everything back for the next time
  useEffect(() => {
    const s = g.current; s.playing = playing; s.holding = false;
    if (playing) { sfx.current.wake(); return; }
    sfx.current.dragOn(false); s.crankV = 0; s.runUntil = 0; s.shakeUntil = 0; s.nextLeap = s.now + 3; setCaught(null); go('idle');
  }, [playing, go]);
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
    if (!s.playing || s.up < 0.9) return;
    switch (s.phase) {
      case 'idle':
        sfx.current.wake(); sfx.current.whoosh(); s.zipped = false;
        if (!s.bag.length) s.bag = [...FISH].sort(() => Math.random() - 0.5);
        s.fish = s.bag.pop()!; s.castTo = at ?? null; go('cast'); break;
      case 'sink': s.jigUntil = s.now + 0.35; break;              // tap = jig the lure
      case 'bite':                                                // strike!
        s.bend.vy -= 900; buzz([30, 20, 60]); sfx.current.whoosh(); s.progress = 0;
        s.nextShake = s.now + 1; s.nextRun = s.now + rand(2.5, 4); setDist(42); go('fight'); break;
      case 'fight': s.progress = Math.min(1, s.progress + 0.03 / s.fish.power); s.crankV += 4; buzz(12); break;
      case 'landed': if (s.now - s.t0 > 1.4) { setCaught(null); go('idle'); } break;
      default: break;
    }
  }, [go]);

  useEffect(() => {
    const s = g.current;
    for (const f of [...FISH, ...LEAPERS]) { if (s.imgs[f.id]) continue; const im = new Image(); im.src = `/img/hero-game/${f.id}.webp`; s.imgs[f.id] = im; }
    const jig = new Image(); jig.src = '/img/hero-game/jig.webp'; s.jig = jig;
    for (const k of Object.keys(PIECES) as (keyof typeof PIECES)[]) { const im = new Image(); im.src = `/img/hero-game/${k}.webp`; s.pieces[k] = im; }
    const strip = new Image(); strip.src = '/img/hero-game/blank.png'; s.strip = strip;

    const cv = canvas.current!, ctx = cv.getContext('2d')!;
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now();
    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    };

    // where everything sits on screen
    const view = (up = 1) => {
      const phone = W < 700;
      // the sea photo covers the screen (same as object-fit: cover in the CSS)
      const sc = Math.max(W / SEA.w, H / SEA.h);
      const ox = (W - SEA.w * sc) / 2, oy = (H - SEA.h * sc) / 2;
      // the arms: smaller than the sea, standing on the bottom edge
      const sa = phone ? W / 1050 : Math.min((H * 0.74) / ARMS.h, (W * 0.36) / ARMS.h);
      const ax = W * (phone ? 0.5 : 0.56) - ARMS.center * sa, base = H - ARMS.h * sa, ay = base + (1 - up) * 1120 * sa;
      const arm = (p: P) => ({ x: ax + p.x * sa, y: ay + p.y * sa });
      const horizon = oy + SEA.horizon * sc;
      return { sc, ox, oy, sa, ax, ay, arm, horizon, armsTop: Math.min(base + ARMS.handsTop * sa, H - 30), k: clamp(sa / 0.62, 0.55, 1.3) };
    };
    type V = ReturnType<typeof view>;
    // the message sits in the gap under the reel, between the rod and the right hand
    const fit = () => {
      size();
      const v = view(), p = v.arm({ x: 748, y: 806 }), hero = cv.closest<HTMLElement>('.fg')!, box = hero.style;
      p.y = Math.min(p.y, H - 56); // room for two lines and the counter
      // dark words when they fall on the white boat (its edge, measured on the photo)
      const deck = v.oy + (800 + 0.09 * ((p.x - v.ox) / v.sc)) * v.sc;
      hero.toggleAttribute('data-deck', p.y + 8 > deck);
      hero.toggleAttribute('data-deck-low', p.y + 44 > deck); // only the counter
      box.setProperty('--hud-x', `${p.x}px`); box.setProperty('--hud-y', `${p.y}px`);
      box.setProperty('--horizon', `${v.horizon}px`); box.setProperty('--hud-w', `${Math.max(170, 330 * v.sa)}px`);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(cv);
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

    // the angler: reel body, then the spinning bail, the handle and the hand that turns it
    const drawAngler = (v: V, jx: number, jy: number): P => {
      const at = (p: P): P => { const q = v.arm(p); return { x: q.x + jx, y: q.y + jy }; };
      ctx.save(); ctx.translate(v.ax + jx, v.ay + jy); ctx.scale(v.sa, v.sa); // photo pixels from here
      const put = (k: keyof typeof PIECES) => { const im = s.pieces[k]; if (im?.complete && im.width) ctx.drawImage(im, PIECES[k].x, PIECES[k].y); };

      // the bail turns around the spool: a flat frame seen at angle a (0 = as in the photo)
      const { c, across: e, axis: n, tilt, gear } = SPOOL;
      const spin = (CRANK.rest - s.crank) * gear, fast = clamp(s.crankV / 5, 0, 1);
      const frameHalf = (a: number, side: 1 | -1, alpha: number) => {
        const cos = Math.cos(a), sin = Math.sin(a) * -tilt;
        // photo point = c + u·e + w·n  →  c + u·(cos·e + sin·n) + w·n
        const ux = cos * e.x + sin * n.x, uy = cos * e.y + sin * n.y, det = e.x * n.y - e.y * n.x;
        const m11 = (ux * n.y - n.x * e.y) / det, m12 = (uy * n.y - n.y * e.y) / det;
        const m21 = (n.x * e.x - ux * n.x) / det, m22 = (n.y * e.x - uy * n.x) / det;
        ctx.save(); ctx.globalAlpha = alpha; ctx.translate(c.x, c.y); ctx.transform(m11, m12, m21, m22, 0, 0);
        // keep one side of the spool's axis
        ctx.beginPath(); const L = 260, sx = e.x * L * side, sy = e.y * L * side;
        ctx.moveTo(n.x * L, n.y * L); ctx.lineTo(n.x * L + sx, n.y * L + sy); ctx.lineTo(-n.x * L + sx, -n.y * L + sy); ctx.lineTo(-n.x * L, -n.y * L); ctx.closePath(); ctx.clip();
        ctx.translate(-c.x, -c.y); put('frame'); ctx.restore();
      };
      // at speed the eye sees a blur: a few fainter copies along the turn
      const ghosts = fast > 0.15 ? 5 : 1, smear = 1.5 * fast;
      const bail = (front: boolean) => {
        for (let i = 0; i < ghosts; i++) {
          const a = spin - (ghosts > 1 ? (i / (ghosts - 1)) * smear : 0);
          for (const side of [1, -1] as const) if ((Math.sin(a) * side > 0.02) === front) frameHalf(a, side, ghosts > 1 ? lerp(0.62, 0.2, i / (ghosts - 1)) : 1);
        }
      };
      bail(false); put('body'); bail(true);
      // the left hand's fingers stay in front of the bail
      if (Math.abs(Math.sin(spin)) > 0.02 && s.pieces.body?.complete) {
        ctx.save(); ctx.beginPath();
        [[742, 440], [760, 455], [756, 520], [735, 524], [740, 548], [731, 563], [719, 571], [718, 591], [711, 607], [691, 616], [691, 641], [600, 692], [560, 600]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.clip(); put('body'); ctx.restore();
      }

      // the handle: its arm turns around the shaft, stretched the way the ellipse shows it
      const { hub, end, shaft, turn, out, along, across, rest, elbow } = CRANK;
      const tip = (a: number): P => {
        const o = out + along * Math.sin(a), t = across * Math.cos(a);
        return { x: hub.x + shaft.x * o + turn.x * t, y: hub.y + shaft.y * o + turn.y * t };
      };
      // the ellipse passes a pixel or two from the photo's handle: that offset is removed so nothing jumps
      const r0 = tip(rest), q = tip(s.crank), K = { x: q.x + end.x - r0.x, y: q.y + end.y - r0.y };
      const from = { x: end.x - hub.x, y: end.y - hub.y }, to = { x: K.x - hub.x, y: K.y - hub.y };
      ctx.save(); ctx.translate(hub.x, hub.y); ctx.rotate(Math.atan2(to.y, to.x));
      ctx.scale(Math.hypot(to.x, to.y) / Math.hypot(from.x, from.y), 1);
      ctx.rotate(-Math.atan2(from.y, from.x)); ctx.translate(-hub.x, -hub.y); put('crank'); ctx.restore();
      // the right arm: the knob follows the handle, the forearm swings from the elbow
      const A = { x: end.x - elbow.x, y: end.y - elbow.y }, Z = { x: K.x - elbow.x, y: K.y - elbow.y }, z = Math.hypot(Z.x, Z.y) / Math.hypot(A.x, A.y);
      ctx.save(); ctx.translate(elbow.x, elbow.y); ctx.rotate(Math.atan2(Z.y, Z.x) - Math.atan2(A.y, A.x)); ctx.scale(z, z); ctx.translate(-elbow.x, -elbow.y); put('hand'); ctx.restore();
      ctx.restore();

      const u = ROLLER.u * Math.cos(spin), w = ROLLER.w - ROLLER.u * Math.sin(spin) * tilt * (1 - fast * 0.4);
      return at({ x: c.x + e.x * u + n.x * w, y: c.y + e.y * u + n.y * w });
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
      if (!s.visible) { raf = requestAnimationFrame(frame); return; }
      s.now += dt;
      s.up = clamp(s.up + (s.playing ? dt / 1.5 : -dt / 0.8), 0, 1);
      const rise = 1 - (1 - s.up) ** 3;                            // the angler comes up, slowing down
      const now = s.now, el = now - s.t0, v = view(rise), k = v.k;
      // the arms tremble a little while fighting the fish
      const fightShake = s.phase === 'fight' ? (now < s.shakeUntil ? 2.6 : 0.8) : 0;
      // and pump the rod: lift, then lower it while winding (never above the photo's bottom edge)
      s.pump = s.phase === 'fight' ? Math.sin(el * 1.9) : 0;
      const heave = s.phase === 'fight' ? 13 + s.pump * 9 : s.phase === 'bite' ? 12 : s.phase === 'cast' && el < 0.28 ? 14 : 4;
      s.heave += (heave - s.heave) * Math.min(1, dt * 9);
      const breath = Math.sin(now * 1.3) * 1.2;
      const jx = fightShake ? Math.sin(now * 53) * fightShake : 0, jy = (fightShake ? Math.cos(now * 41) * fightShake : 0) + s.heave * v.sa * 1.4 + breath;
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
        // the drag screams while the fish runs (the reel clicks follow the handle, see below)
        sfx.current.dragOn(running);
        if (!running && now > s.nextRun) { s.runUntil = now + rand(0.7, 1.3); s.nextRun = s.runUntil + rand(2.5, 4.5); buzz([120, 60, 80]); }
        if (!running && now > s.nextBuzz) { buzz(s.holding ? 18 : 10); s.nextBuzz = now + (s.holding ? 0.22 : 0.4); }
        const load = (running ? 140 : 90 + 25 * f.power) * k;
        target = { x: 50 * k, y: load + s.pump * 26 * k + (shaking ? Math.sin(now * 46) * 38 * k : 0) };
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

      // ---- the reel: how fast the hand turns the handle (radians per second) ----
      const winding = s.phase === 'fight' ? (now < s.runUntil ? 0 : (s.holding ? 9.5 : 5) * (1 - s.pump * 0.25))
        : s.phase === 'sink' && el < 0.55 ? 7      // half a turn closes the bail after the cast
        : s.phase === 'landed' && el < 0.7 ? 5 : 0;
      s.crankV += (winding - s.crankV) * Math.min(1, dt * 7);
      if (s.crankV < 0.05 && !winding) s.crankV = 0;
      s.crank -= s.crankV * dt;
      // the anti-reverse clicks as the handle turns, so sound and hand always match
      const notch = Math.floor(s.crank / 0.62);
      if (notch !== s.clicked) { s.clicked = notch; if (s.crankV > 0.5) sfx.current.click(); }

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
      // on the title screen, a fish leaps now and then, away from the words
      if (!s.playing && !s.leap && now > s.nextLeap && W > 900) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        s.leap = { fish: LEAPERS[s.leaps++ % LEAPERS.length], x: W * (dir > 0 ? rand(0.06, 0.13) : rand(0.87, 0.94)), y: lerp(v.horizon, H, rand(0.22, 0.42)), t: 0, dir };
        splash(s.leap.x, s.leap.y, 14, 0.6);
      }
      if (s.leap) {
        const q = s.leap, before = q.t, im = s.imgs[q.fish.id]; q.t += dt / 1.25;
        if (q.t < 1 && im?.complete && im.width) {
          const w = Math.min(190, W * 0.11) * q.fish.size, h = w * (im.height / im.width), x = q.x + q.dir * q.t * w * 0.75, y = q.y - Math.sin(Math.PI * q.t) * H * 0.17;
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, q.y + 4); ctx.clip();                 // nothing shows under the water
          ctx.translate(x, y); ctx.scale(-q.dir, 1); ctx.rotate(lerp(0.75, -0.75, q.t)); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
        }
        if (before < 0.93 && q.t >= 0.93) splash(q.x + q.dir * 0.7 * Math.min(190, W * 0.11) * q.fish.size, q.y, 18, 0.7);
        if (q.t >= 1) { s.leap = null; s.nextLeap = now + rand(4, 8); }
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
      // the angler, piece by piece; the line runs from the bail up to the tip, then out to the water
      const roller = drawAngler(v, jx, jy);
      line(roller, T, 0, Math.max(1, 1.2 * k));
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
        if (ready && s.visible) {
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
    // nothing is drawn while the first screen is out of sight
    const seen = new IntersectionObserver(([e]) => { s.visible = e.isIntersecting; });
    seen.observe(cv);
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(seaRaf); ro.disconnect(); seen.disconnect(); };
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
      ref={section}
      className={`hero fg ${playing ? 'is-playing' : 'is-title'}`}
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); act({ x: e.clientX - r.left, y: e.clientY - r.top }); }}
      onPointerDown={() => { g.current.holding = true; }}
      onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onKeyDown={(e) => { if (!playing) return; if (e.key === 'Escape') onStop(); if (e.target === e.currentTarget && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); act(); } }}
      tabIndex={playing ? 0 : -1}
      aria-label={playing ? t('game.aria') : undefined}
    >
      <div className="fg__stage" ref={stage}>
        <img className="fg__bg" src="/img/hero-game/sea.webp" alt="" />
        <canvas ref={seaCanvas} className="fg__sea" aria-hidden />
        {/* invisible: marks the place in the sky where the big title flies to */}
        <div className="fg__sky" aria-hidden>
          <img src="/img/omar-peche-vlog.webp" alt="" width="718" height="190" />
          <p className="fg__tag">{t('game.tag')}</p>
        </div>
        <canvas ref={canvas} className="fg__canvas" aria-hidden />
        <div className="fg__dusk" aria-hidden />
      </div>
      {children}

      {playing && <><button type="button" className="fg__sound fg__back" aria-label={t('game.back')} title={t('game.back')} onClick={(e) => { e.stopPropagation(); onStop(); }} onPointerDown={(e) => e.stopPropagation()}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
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
      </button></>}

      <div className="fg__hud" aria-live="polite">
        <span className={`fg__msg is-${phase}`}>{msg}</span>
        {count > 0 && <span className="fg__count">{t('game.count', { n: count })}</span>}
      </div>

      {caught && phase === 'landed' && (
        <div className="fg__card" key={count}>
          <span className="fg__card-kicker">{t('game.new')}</span>
          <img src={`/img/hero-game/${caught.fish.id}.webp`} alt="" />
          <strong className="display">{caught.fish.names[lang] ?? caught.fish.names.fr}</strong>
          <span className="fg__card-kg">{caught.kg.toLocaleString(i18n.resolvedLanguage)} kg</span>
          <Link to="/reservation" className="btn fg__card-book" onClick={(e) => e.stopPropagation()}>{t('game.real')}</Link>
          <span className="fg__card-again">{t(touch ? 'game.againTouch' : 'game.again')}</span>
        </div>
      )}
    </section>
  );
}
