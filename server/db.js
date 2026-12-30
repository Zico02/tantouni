// The whole site state is one JSON document (bookings, fish, trophies, shop...).
// Locally it lives in server/data/db.json. On Vercel (DATABASE_URL set) it lives in
// one Postgres row, written with a version check so two servers never overwrite each other.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedAchievements, seedFish } from './seed.js';
import { SEAS_BY_SLUG } from './sharks.js';
import { seedProducts } from './shop.js';
import { RANGES } from './ranges.js';
import { SHARK_PHOTOS } from './sharkPhotos.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function initial() {
  return {
    reservations: [],
    blockedDays: [], // [{ date: 'YYYY-MM-DD', reason }]
    fish: seedFish(),
    achievements: seedAchievements(),
    products: seedProducts(),
    shopVersion: 4,
    boardVersion: 15,
    orders: [],
  };
}

// Brings a database created by an older version up to date. Returns true if anything changed.
function migrate(state) {
  let dirty = false;
  if (!state.achievements) {
    state.achievements = seedAchievements();
    dirty = true;
  }
  if (!state.products) { state.products = seedProducts(); dirty = true; }
  if (!state.orders) { state.orders = []; dirty = true; }
  // one time: real photos for the sharks that still use the drawing
  if (!state.sharkPhotos) {
    for (const f of state.fish) {
      const p = SHARK_PHOTOS[f.slug];
      if (p && !f.image) { f.image = p.image; f.credit = p.credit; }
    }
    state.sharkPhotos = 1;
    dirty = true;
  }
  // shop v2 (one time): new order (hoodies, balaclavas, bob, cap), new prices, cap photo without the label
  if ((state.shopVersion ?? 1) < 2) {
    const ORDER = ['hoodie-bleu-ciel', 'hoodie-gris-perle', 'hoodie-noir', 'hoodie-mahi-mahi', 'cagoule-noire', 'cagoule-camo-nuit', 'cagoule-python', 'cagoule-camo-urbain', 'bob-cache-cou', 'casquette-trucker'];
    for (const p of state.products) {
      const i = ORDER.indexOf(p.slug);
      if (i >= 0) p.order = i;
      if (p.slug === 'hoodie-bleu-ciel') p.price = 350;
      if (p.slug === 'casquette-trucker') p.price = 75;
      p.images = (p.images ?? []).map((u) => (u === '/uploads/shop/casquette-trucker.webp' ? '/uploads/shop/casquette-trucker-v2.webp' : u));
    }
    state.shopVersion = 2;
    dirty = true;
  }
  // shop v3 (one time): no "Édition Mahi" badge on the Mahi-Mahi hoodie
  if (state.shopVersion < 3) {
    const mahi = state.products.find((p) => p.slug === 'hoodie-mahi-mahi');
    if (mahi?.badge?.fr === 'Édition Mahi') mahi.badge = {};
    state.shopVersion = 3;
    dirty = true;
  }
  // shop v4 (one time): bob 250 DH, cap 150 DH (only if still at the previous price)
  if (state.shopVersion < 4) {
    for (const p of state.products) {
      if (p.slug === 'bob-cache-cou' && p.price === 199) p.price = 250;
      if (p.slug === 'casquette-trucker' && p.price === 75) p.price = 150;
    }
    state.shopVersion = 4;
    dirty = true;
  }
  // board v2 (one time): add the Atlantic bluefin card as 3rd tuna, then Courbine, Germon, Dogtooth
  if ((state.boardVersion ?? 1) < 2) {
    if (!state.fish.some((f) => f.slug === 'thon-rouge-atlantique')) {
      const nf = seedFish().find((f) => f.slug === 'thon-rouge-atlantique');
      if (nf) state.fish.push(nf);
    }
    const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const FRONT = ['thon-albacore', 'thon-rouge', 'thon-rouge-atlantique', 'courbine', 'germon', 'thon-dents-de-chien'];
    const front = FRONT.map((s) => list.find((f) => f.slug === s)).filter(Boolean);
    const rest = list.filter((f) => !FRONT.includes(f.slug));
    [...front, ...rest].forEach((f, i) => { f.order = i; });
    state.boardVersion = 2;
    dirty = true;
  }
  // board v3 (one time): 7 new fish, each placed right after a related one; Cubera renamed
  if (state.boardVersion < 3) {
    const NEW = [
      ['almaco-jack', 'liche'], ['broomtail-grouper', 'badekhou'], ['gorgeous-swallowtail', 'broomtail-grouper'],
      ['colorado-snapper', 'vivaneau-cubera'], ['rock-snapper', 'colorado-snapper'],
      ['jack-crevalle', 'carangue-gt'], ['roosterfish', 'cordonnier-bossu'],
    ];
    const seed = seedFish();
    const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const [slug, after] of NEW) {
      if (list.some((f) => f.slug === slug)) continue;
      const nf = seed.find((f) => f.slug === slug);
      if (!nf) continue;
      const i = list.findIndex((f) => f.slug === after);
      list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
    }
    list.forEach((f, i) => { f.order = i; });
    state.fish = list;
    const cubera = state.fish.find((f) => f.slug === 'vivaneau-cubera');
    if (cubera?.names?.fr === 'Vivaneau cubera') cubera.names = { ...cubera.names, fr: 'Cubera Snapper', en: 'Cubera Snapper' };
    state.boardVersion = 3;
    dirty = true;
  }
  // board v4 (one time): two new live baits (calamari, choco) right after the mackerel
  if (state.boardVersion < 4) {
    const seed = seedFish();
    const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const [slug, after] of [['calamar', 'maquereau'], ['choco', 'calamar']]) {
      if (list.some((f) => f.slug === slug)) continue;
      const nf = seed.find((f) => f.slug === slug);
      if (!nf) continue;
      const i = list.findIndex((f) => f.slug === after);
      list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
    }
    list.forEach((f, i) => { f.order = i; });
    state.fish = list;
    state.boardVersion = 4;
    dirty = true;
  }
  // board v5 (one time): 4 new fish, each right after a related one
  if (state.boardVersion < 5) {
    const NEW = [
      ['pacific-red-snapper', 'rock-snapper'], ['golden-snapper', 'pacific-red-snapper'],
      ['pacific-black-snook', 'loup-mouchete'], ['congre', 'murene'],
    ];
    const seed = seedFish();
    const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const [slug, after] of NEW) {
      if (list.some((f) => f.slug === slug)) continue;
      const nf = seed.find((f) => f.slug === slug);
      if (!nf) continue;
      const i = list.findIndex((f) => f.slug === after);
      list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
    }
    list.forEach((f, i) => { f.order = i; });
    state.fish = list;
    state.boardVersion = 5;
    dirty = true;
  }
  // board v6 (one time): the payara, right after the barracuda
  if (state.boardVersion < 6) {
    if (!state.fish.some((f) => f.slug === 'payara')) {
      const nf = seedFish().find((f) => f.slug === 'payara');
      const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const i = list.findIndex((f) => f.slug === 'barracuda');
      if (nf) list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
      list.forEach((f, k) => { f.order = k; });
      state.fish = list;
    }
    state.boardVersion = 6;
    dirty = true;
  }
  // board v7 (one time): new photos for the bluefin trevally and the pagre (Chama)
  if (state.boardVersion < 7) {
    const swap = { '/uploads/bluefin-trevally.png': '/uploads/bluefin-trevally-v2.webp', '/uploads/chama.png': '/uploads/pagre-v2.webp' };
    for (const f of state.fish) if (swap[f.image]) f.image = swap[f.image];
    state.boardVersion = 7;
    dirty = true;
  }
  // board v8 (one time): 9 reef fish, three rows of three, just above the rascasse
  if (state.boardVersion < 8) {
    const NEW = ["napoleon","black-saddled-coral-grouper","red-emperor","green-jobfish","maori-snapper","tiger-coral-trout","barramundi","emperor-red-snapper","golden-tilefish"];
    const seed = seedFish();
    const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const add = NEW.filter((slug) => !list.some((f) => f.slug === slug)).map((slug) => seed.find((f) => f.slug === slug)).filter(Boolean);
    const i = list.findIndex((f) => f.slug === 'rascasse');
    list.splice(i >= 0 ? i : list.length, 0, ...add);
    list.forEach((f, k) => { f.order = k; });
    state.fish = list;
    state.boardVersion = 8;
    dirty = true;
  }
  // board v9 (one time): new photos for 5 sharks (Omar's own pictures, so no credit line)
  if (state.boardVersion < 9) {
    for (const f of state.fish) {
      if (["requin-bleu","grand-requin-blanc","requin-renard","requin-taupe","requin-bouledogue"].includes(f.slug)) { f.image = `/uploads/sharks/${f.slug}-v2.webp`; delete f.credit; }
    }
    state.boardVersion = 9;
    dirty = true;
  }
  // board v10 (one time): angel shark photo, and the two trevallies swap places
  if (state.boardVersion < 10) {
    const ange = state.fish.find((f) => f.slug === 'ange-de-mer');
    if (ange) { ange.image = '/uploads/sharks/ange-de-mer-v2.webp'; delete ange.credit; }
    const a = state.fish.find((f) => f.slug === 'carangue-ferdau');
    const b = state.fish.find((f) => f.slug === 'carangue-points-bleus');
    if (a && b) [a.order, b.order] = [b.order, a.order];
    state.boardVersion = 10;
    dirty = true;
  }
  // board v11 (one time): the GT is called Giant Trevally in French too
  if (state.boardVersion < 11) {
    const gt = state.fish.find((f) => f.slug === 'carangue-gt');
    if (gt?.names) { gt.names.fr = 'Giant Trevally'; gt.names.en = 'Giant Trevally'; }
    state.boardVersion = 11;
    dirty = true;
  }
  // board v12 (one time): new photos for 11 sharks, and the gulper shark at the very end
  if (state.boardVersion < 12) {
    const SL = ["requin-chama","renard-gros-yeux","requin-cuivre","requin-baleine","requin-pelerin","requin-citron","requin-griset","requin-pointes-noires","requin-ha","emissole-lisse","aiguillat-commun"];
    for (const f of state.fish) if (SL.includes(f.slug)) { f.image = `/uploads/sharks/${f.slug}-v2.webp`; delete f.credit; }
    if (!state.fish.some((f) => f.slug === 'requin-chagrin')) {
      const nf = seedFish().find((f) => f.slug === 'requin-chagrin');
      if (nf) { nf.order = Math.max(0, ...state.fish.map((f) => f.order ?? 0)) + 1; state.fish.push(nf); }
    }
    state.boardVersion = 12;
    dirty = true;
  }
  // board v13 (one time): the goblin shark at the very end
  if (state.boardVersion < 13) {
    if (!state.fish.some((f) => f.slug === 'requin-lutin')) {
      const nf = seedFish().find((f) => f.slug === 'requin-lutin');
      if (nf) { nf.order = Math.max(0, ...state.fish.map((f) => f.order ?? 0)) + 1; state.fish.push(nf); }
    }
    state.boardVersion = 13;
    dirty = true;
  }
  // board v14 (one time): the hairtail, right after the conger
  if (state.boardVersion < 14) {
    if (!state.fish.some((f) => f.slug === 'poisson-sabre')) {
      const nf = seedFish().find((f) => f.slug === 'poisson-sabre');
      const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const i = list.findIndex((f) => f.slug === 'congre');
      if (nf) list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
      list.forEach((f, k) => { f.order = k; });
      state.fish = list;
    }
    state.boardVersion = 14;
    dirty = true;
  }
  // board v15 (one time): the Dib (grey triggerfish), right after the sar
  if (state.boardVersion < 15) {
    if (!state.fish.some((f) => f.slug === 'dib')) {
      const nf = seedFish().find((f) => f.slug === 'dib');
      const list = [...state.fish].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const i = list.findIndex((f) => f.slug === 'sar');
      if (nf) list.splice(i >= 0 ? i + 1 : list.length, 0, nf);
      list.forEach((f, k) => { f.order = k; });
      state.fish = list;
    }
    state.boardVersion = 15;
    dirty = true;
  }
  // seas filter: give existing fish their seas, and add sharks that aren't on the board yet
  const seeded = seedFish();
  for (const f of state.fish) {
    if (!f.seas) { f.seas = SEAS_BY_SLUG[f.slug] ?? []; dirty = true; }
    // "Où le trouver": fill it once for fish that don't have one yet
    if (!f.range) { f.range = RANGES[f.slug] ?? {}; dirty = true; }
  }
  let order = Math.max(-1, ...state.fish.map((f) => f.order ?? 0));
  for (const f of seeded) {
    if (f.group === 'shark' && !state.fish.some((x) => x.slug === f.slug)) {
      state.fish.push({ ...f, order: ++order });
      dirty = true;
    }
  }
  return dirty;
}

const PG_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let state;
let version = 0;

// ---------- Postgres (Vercel / Neon) ----------
let sqlFn;
async function sql() {
  if (!sqlFn) {
    const { neon } = await import('@neondatabase/serverless');
    sqlFn = neon(PG_URL);
    await sqlFn`CREATE TABLE IF NOT EXISTS site_state (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL)`;
  }
  return sqlFn;
}

async function pgLoad() {
  const q = await sql();
  const rows = await q`SELECT version, data FROM site_state WHERE id = 1`;
  if (!rows.length) {
    const fresh = initial();
    await q`INSERT INTO site_state (id, version, data) VALUES (1, 1, ${JSON.stringify(fresh)}::jsonb) ON CONFLICT (id) DO NOTHING`;
    return pgLoad();
  }
  if (rows[0].version === version && state) return;
  state = rows[0].data;
  version = rows[0].version;
  if (migrate(state)) await pgSave();
}

export class BusyError extends Error {}
async function pgSave() {
  const q = await sql();
  const rows = await q`UPDATE site_state SET data = ${JSON.stringify(state)}::jsonb, version = version + 1 WHERE id = 1 AND version = ${version} RETURNING version`;
  if (!rows.length) { state = null; throw new BusyError('busy'); } // someone else wrote first: reload next time
  version = rows[0].version;
}

// ---------- JSON file (local) ----------
function fileLoad() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    state = initial();
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2));
  } else {
    state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (migrate(state)) fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2));
  }
}

/** Load (or refresh) the state before handling a request. */
export async function ready() {
  if (PG_URL) await pgLoad();
  else if (!state) fileLoad();
}

export function db() {
  if (!state) throw new Error('db not loaded');
  return state;
}

let writing = Promise.resolve();
export function save() {
  if (PG_URL) return pgSave();
  // Serialise writes so two requests never interleave a half-written file.
  const snapshot = JSON.stringify(state, null, 2);
  writing = writing.then(async () => {
    const tmp = DB_FILE + '.tmp';
    await fs.promises.writeFile(tmp, snapshot);
    await fs.promises.rename(tmp, DB_FILE);
  });
  return writing;
}

// One request at a time changes the state (per server), so a reload never lands mid-change.
let lock = Promise.resolve();
export function withLock(fn) {
  const run = lock.then(fn, fn);
  lock = run.catch(() => {});
  return run;
}
