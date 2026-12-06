export type Lang = 'fr' | 'en' | 'ar' | 'es' | 'it';

export type FishShape =
  | 'tuna' | 'marlin' | 'sword' | 'sailfish' | 'shark' | 'grouper' | 'bream'
  | 'bass' | 'barracuda' | 'mahi' | 'jack' | 'corvina' | 'wahoo';

export interface FishArt {
  shape: FishShape;
  back: string;
  belly: string;
  fin: string;
  accent: string;
  stripe?: boolean;
  backStripes?: boolean;
  bars?: boolean;
  spots?: boolean;
  blotches?: boolean;
  goldBand?: boolean;
  band?: boolean;
  wavyLine?: boolean;
  longPec?: boolean;
  deep?: boolean;
}

export type Habitat = 'pelagic' | 'reef' | 'coastal' | 'surf';
export type Technique = 'jigging' | 'trolling' | 'livebait' | 'popping' | 'spinning' | 'bottom';
export type Rarity = 'common' | 'prized' | 'legend';
export type Sea = 'atlantique' | 'mediterranee' | 'mer-rouge' | 'mer-oman' | 'golfe' | 'indonesie';
export const SEAS: Sea[] = ['atlantique', 'mediterranee', 'mer-rouge', 'mer-oman', 'golfe', 'indonesie'];

export interface Fish {
  id: string;
  slug: string;
  order: number;
  names: Record<Lang, string>;
  nickname?: string;
  scientific: string;
  maxLength: number | null;
  maxWeight: number | null;
  depth: string;
  habitat: Habitat[];
  techniques: Technique[];
  season: number[];
  description: Partial<Record<Lang, string>>;
  /** Where it lives, one short line ("Où le trouver"). */
  range?: Partial<Record<Lang, string>>;
  /** Photo author + licence, required for CC BY / BY-SA photos. */
  credit?: { author: string; license: string; url?: string };
  caught: boolean;
  catch: { date: string; weight: string; length: string; location: string; notes: string };
  youtube: string;
  image: string;
  art: FishArt;
  rarity: Rarity;
  zone: 'maroc' | 'monde';
  seas?: Sea[];
  group?: 'shark';
  /** Used by Omar as live bait for the big predators. */
  bait?: boolean;
  /** Hidden from the public site, kept in the admin (can be restored). */
  archived?: boolean;
}

export interface DayAvailability {
  blocked: boolean;
  weather?: boolean;
  familyOk?: boolean;
  boatsLeft: number[];
  left: number;
}

export interface Reservation {
  id: string;
  ref: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  date: string;
  people: number;
  lang: Lang;
  allocation: { boat: number; seats: number }[];
  total: number;
  status: 'pending' | 'confirmed' | 'paid' | 'cancelled';
  createdAt: string;
  source?: 'site' | 'admin';
  formula?: 'standard' | 'family';
  adminNotes?: string;
}

export interface BlockedDay {
  date: string;
  reason: string;
  type?: 'blocked' | 'weather';
}

export interface Achievement {
  id: string;
  date: string;
  place: number | null;
  award: Partial<Record<Lang, string>>;
  title: Partial<Record<Lang, string>>;
  location: string;
  organizer: string;
  description: Partial<Record<Lang, string>>;
  photos: string[];
  video?: string;
  /** The physical trophies won at this competition. */
  trophies?: Trophy[];
  /** Cut-out photo of Omar with his trophies, shown as a champion banner. */
  champion?: string;
}

export interface Trophy {
  image: string;
  label: Partial<Record<Lang, string>>;
}

export type ProductCategory = 'hoodie' | 'hat' | 'cap' | 'balaclava';

export interface Product {
  id: string;
  slug: string;
  order: number;
  category: ProductCategory;
  name: Partial<Record<Lang, string>>;
  description: Partial<Record<Lang, string>>;
  /** DH */
  price: number;
  oldPrice: number | null;
  images: string[];
  /** 'TU' = one size */
  sizes: string[];
  badge: Partial<Record<Lang, string>>;
  soldOut: boolean;
  /** 'cover' for photos, 'contain' for cut-outs on the studio background */
  fit: 'cover' | 'contain';
  /** object-position for cover photos, e.g. '50% 30%' */
  focus?: string;
}

export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export interface Order {
  id: string;
  ref: string;
  name: string;
  phone: string;
  email?: string;
  city: string;
  address: string;
  note: string;
  lang: string;
  items: { productId: string; name: string; size: string; qty: number; price: number; image: string }[];
  total: number;
  status: OrderStatus;
  adminNotes?: string;
  createdAt: string;
}

export interface SeaDay {
  date: string;
  /** max wave height (m), max wave period (s), dominant wave direction (°), max swell (m) */
  wave: number; period: number; waveDir: number; swell: number;
  /** max wind and gusts (km/h), dominant wind direction (°), WMO weather code, max temp (°C), rain (mm) */
  wind: number | null; gust: number | null; windDir: number | null; code: number | null; temp: number | null; rain: number | null;
  /** average water temperature of the day (°C) */
  water?: number | null;
}
