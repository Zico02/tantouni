import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SwimmingFish from '../components/SwimmingFish';
import BoatSeats from '../components/BoatSeats';
import CaughtStamp from '../components/CaughtStamp';
import { Arrow, Check } from '../components/icons';
import { SocialIcon } from '../components/Footer';
import { gsap, useGSAP, useReveal } from '../lib/motion';
import { useCarousel } from '../lib/useCarousel';
import JigJourney from '../components/JigJourney';
import FishingHero from '../components/FishingHero';
import { fishVisual } from '../lib/fishArt';
import { fishName, useFish } from '../lib/useFish';
import { SITE } from '../lib/site';
import { usePrices } from '../lib/usePrices';
import { currentLang } from '../i18n';
import './Home.css';

/*
 * First screen, third version: the title over the real sea at dusk, with the drawn rod.
 * "À vous de pêcher" → day breaks, the title flies up into the sky, the drawn rod leaves and
 * the angler comes up with the real one: the jigging game starts.
 */
function Hero() {
  const { t } = useTranslation();
  const price = usePrices();
  const ref = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const intro = useRef<gsap.core.Timeline | null>(null);
  const stop = useCallback(() => setPlaying(false), []);
  // "Thon & Marlin - la saison des géants." -> keep the glowing second half under the brush logo
  const [, ...rest] = t('hero.tagline').split(/\s+[-–—]\s+/);
  const tail = rest.join(' - ');
  // first sentence on its own line
  const [subA, subB] = t('hero.sub').split(/(?<=[.!?۔])\s+/, 2);

  useGSAP(
    () => {
      const tl = gsap.timeline({ defaults: { ease: 'power4.out' }, delay: 0.15 });
      intro.current = tl;
      tl.from('.hero__kicker', { y: 16, opacity: 0, duration: 0.8 })
        .from('.hero__line > span', { y: 40, opacity: 0, filter: 'blur(14px)', duration: 1.3, stagger: 0.16, clearProps: 'filter' }, '-=0.5')
        .from('.hero__wave path', { strokeDashoffset: 600, duration: 1.4, ease: 'power2.inOut' }, '-=0.7')
        .from('.hero__sub, .hero__ctas, .hero__facts', { y: 20, opacity: 0, duration: 0.9, stagger: 0.1 }, '-=1.1');
    },
    { scope: ref },
  );

  // the big title and the slogan fly to their small place in the sky (and back)
  useLayoutEffect(() => {
    const root = ref.current!;
    const pairs = [['.hero__line--brand', 'img', '.fg__sky img'], ['.hero__line--glow', 'span', '.fg__tag']] as const;
    const place = () => pairs.forEach(([line, inner, goal]) => {
      const el = root.querySelector<HTMLElement>(line), to = root.querySelector(goal)?.getBoundingClientRect();
      if (!el || !to) return;
      if (!playing) { el.style.transform = ''; return; }
      const old = el.style.transform;
      el.style.transition = 'none'; el.style.transform = 'none';
      const L = el.getBoundingClientRect(), R = el.querySelector(inner)!.getBoundingClientRect(), k = to.width / R.width;
      el.style.transform = old; void el.offsetWidth; el.style.transition = '';
      el.style.transform = `translate(${to.left - L.left - (R.left - L.left) * k}px, ${to.top + to.height / 2 - L.top - (R.top + R.height / 2 - L.top) * k}px) scale(${k})`;
    });
    if (playing) { root.dataset.played = ''; intro.current?.progress(1); if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' }); }
    place();
    if (!playing) return;
    const ro = new ResizeObserver(place); ro.observe(root);
    // scrolling away ends the game: the title and the drawn rod are back when you return
    const io = new IntersectionObserver(([e]) => { if (e.intersectionRatio < 0.35) setPlaying(false); }, { threshold: [0, 0.35] });
    io.observe(root);
    return () => { ro.disconnect(); io.disconnect(); };
  }, [playing]);
  useEffect(() => { if (playing) ref.current?.focus({ preventScroll: true }); }, [playing]);

  return (
    <>
    <FishingHero playing={playing} onStop={stop} section={ref}>
      {/* fish-finder sonar pulsing behind the title */}
      <div className="hero__sonar" aria-hidden><i /><i /><i /></div>
      <div className="container hero__inner">
        <div className="hero__content">
          <p className="hero__kicker">{t('hero.kicker')}</p>
          <h1 className="hero__title">
            <span className="hero__line hero__line--brand">
              <span><img src="/img/omar-peche-vlog.webp" alt="Omar Pêche Vlog" width="718" height="190" /></span>
            </span>
            {tail && <span className="hero__line hero__line--glow"><span>{tail}</span></span>}
          </h1>
          <svg className="hero__wave" viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden>
            <path d="M2 9 C 27 1, 52 1, 77 9 S 127 17, 152 9 S 202 1, 227 9 S 277 17, 298 9" />
          </svg>
          <p className="hero__sub">{subA}{subB && <><br />{subB}</>}</p>
          <div className="hero__ctas" inert={playing}>
            <Link to="/reservation" className="btn">{t('hero.ctaBook')} <Arrow /></Link>
            <Link to="/tableau-de-chasse" className="btn ghost">{t('hero.ctaCollection')}</Link>
            <button type="button" className="btn ghost hero__play" onClick={(e) => { e.stopPropagation(); setPlaying(true); }}>
              <img src="/img/hero-game/jig.webp" alt="" /> {t('game.play')}
            </button>
          </div>
          <ul className="hero__facts">
            <li><b>100K</b> {t('captain.followers')}</li>
            <li><b>{t('captain.igfaValue')}</b> {t('captain.igfa')}</li>
            <li><b>{price.person} {SITE.currency}</b> {t('offer.perPerson')}</li>
          </ul>
        </div>
      </div>
    </FishingHero>
    <RodMount away={playing} />
    </>
  );
}

/**
 * The rod: its cork handle starts in the top-right corner of the hero (just under the menu)
 * and it runs diagonally down to its tip, which sits on the line between the hero and the
 * next section, right above the page centre, where the jig's line hangs from it.
 * Length and angle follow the screen size. The reel under the seat keeps reeling.
 */
function RodMount({ away }: { away: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [rod, setRod] = useState<{ L: number; deg: number } | null>(null);
  useLayoutEffect(() => {
    const mount = ref.current!;
    const hero = mount.previousElementSibling as HTMLElement | null;
    const calc = () => {
      if (!hero) return;
      const line = hero.getBoundingClientRect().bottom;
      const centre = document.documentElement.clientWidth / 2;
      // the reel sits level with the hero facts (100K · 2e · 1000 DH), just right of the last one
      const facts = hero.querySelector('.hero__facts li:last-child')?.getBoundingClientRect();
      let tx = facts ? facts.right + 170 : centre + 460;
      const ty = (facts ? facts.top + facts.height / 2 : line - 220) - 40 + 10;   // reel just below the facts line (it hangs ~40px under the rod), clear of the bubbles
      // keep the whole rod (handle included, 214px past the reel) inside the page
      const W = document.documentElement.clientWidth;
      const cos0 = (tx - centre) / Math.hypot(tx - centre, line - ty);
      tx = Math.min(tx, W - 24 - 214 * cos0);
      const dx = tx - centre;
      let ang = Math.atan2(line - ty, dx);
      // never touch the "1000 DH" bubble: the rod passes at least 22px under its bottom-right corner
      if (facts) {
        const px = facts.right - centre, py = line - facts.bottom;
        const maxAng = Math.atan2(py, px) - Math.asin(Math.min(1, 22 / Math.hypot(px, py)));
        ang = Math.min(ang, maxAng);
      }
      const toReel = dx / Math.cos(ang);
      // the reel hangs 214px before the end of the rod (see the drawing below)
      setRod({ L: Math.round(toReel + 214), deg: (ang * 180) / Math.PI });
    };
    calc();
    const ro = new ResizeObserver(calc);
    if (hero) ro.observe(hero);
    window.addEventListener('resize', calc);
    return () => { ro.disconnect(); window.removeEventListener('resize', calc); };
  }, []);

  const L = rod?.L ?? 900;
  const seat = L - 250;                             // reel seat starts here; cork handle after it
  const guides = [0.14, 0.3, 0.5, 0.72].map((f) => Math.round(seat * f));
  const s = 0.17;                                   // the reel drawing (from the old icon), scaled
  const reelX = seat + 36 - 714 * s, reelY = 39 - 224 * s;
  const spool = { x: reelX + 470 * s, y: reelY + 444 * s };
  return (
    <div className={`rod-mount${away ? ' is-away' : ''}`} ref={ref}>
      {rod && (
        <svg className="rod" aria-hidden width={L} height={150} viewBox={`0 0 ${L} 150`}
          style={{ rotate: `-${rod.deg}deg` }} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* the line: reel → guides → tip */}
          <path d={`M${spool.x} ${spool.y} ${guides.slice().reverse().map((x) => `L${x} 48`).join(' ')} L2 34`} stroke="#8fa0b8" strokeWidth="1.4" />
          <g stroke="#8fa0b8" strokeWidth="3">
            {/* blank, tapering to the tip */}
            <path d={`M4 29L${seat} 24`} />
            <path d={`M4 33L${seat} 38`} />
            {/* guides */}
            {guides.map((x, i) => <path key={i} d={`M${x} ${34 + i * 0.6}v8c0 3-1.5 5-4 6`} />)}
            {/* reel seat with its two collars */}
            <rect x={seat} y={20} width={84} height={22} rx={6} />
            <rect x={seat + 6} y={17} width={14} height={28} rx={4} />
            <rect x={seat + 64} y={17} width={14} height={28} rx={4} />
          </g>
          {/* gold tip */}
          <path d="M10 28H3v13" stroke="#f2c230" strokeWidth="3.4" />
          {/* gold cork handle */}
          <g stroke="#f2c230" strokeWidth="3.4">
            <rect x={seat + 92} y={17} width={L - seat - 112} height={28} rx={14} />
            {Array.from({ length: Math.floor((L - seat - 130) / 16) }, (_, i) => (
              <path key={i} d={`M${seat + 110 + i * 16} 24v14`} />
            ))}
            <rect x={L - 16} y={18} width={12} height={26} rx={6} />
          </g>
          {/* the reel hanging under the seat, handle turning */}
          <g transform={`translate(${reelX} ${reelY}) scale(${s})`}>
            <g stroke="#8fa0b8" strokeWidth="17">
              <path d="M700 224c0 60-14 96-4 150M728 224c4 70 30 118 80 160 34 30 40 70 18 96-16 18-46 24-78 24h-60" />
              <path d="M560 300c-30-12-56-10-62 6-6 16 18 28 18 28v232s-18 14-6 30c10 14 40 8 70-6" />
              <path d="M520 334h96c46 0 78 30 78 86v40c0 58-32 90-80 90h-96" />
              <rect x="552" y="368" width="96" height="152" rx="14" />
              <path d="M552 392h-78v104h78" />
              <path d="M474 384c-28 2-42 34-42 60 0 28 14 58 42 60" />
              <path d="M488 376v136" />
            </g>
            <rect className="reel__lay" x="576" y="392" width="30" height="12" rx="6" fill="#f2c230" />
            <g className="reel__handle" stroke="#f2c230" strokeWidth="17">
              <circle cx="760" cy="436" r="26" />
              <path d="M746 458L694 600" />
              <rect x="644" y="598" width="96" height="36" rx="18" />
            </g>
          </g>
        </svg>
      )}
    </div>
  );
}

// Words between *stars* in a translation are shown in gold.
const gold = (text: string) =>
  text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <em key={i} className="gold">{part}</em> : part));

function Captain() {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
        const end = Number(el.dataset.count);
        const obj = { v: 0 };
        gsap.to(obj, {
          v: end, duration: 2, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
          onUpdate: () => { el.textContent = Math.round(obj.v) + (el.dataset.suffix || ''); },
        });
      });

      // the water gets darker as you go down this section (the jig itself lives in <JigJourney>)
      const section = ref.current!;
      const q = gsap.utils.selector(section);
      gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: section, start: 'top 75%', end: 'bottom 20%', scrub: 0.8 },
      })
        .fromTo(q('.captain__light'), { opacity: 1 }, { opacity: 0.1, duration: 1 }, 0)
        .fromTo(q('.captain__deep'), { opacity: 0 }, { opacity: 1, duration: 1 }, 0);
    },
    { scope: ref },
  );
  return (
    <section className="section captain" ref={ref}>
      <div className="captain__light" aria-hidden />
      <div className="captain__deep" aria-hidden />
      <div className="container captain__grid">
        <div className="captain__text">
          <span className="kicker" data-reveal>{t('captain.kicker')}</span>
          <h2 className="h2" data-reveal>{gold(t('captain.title'))}</h2>
          <p className="lead" data-reveal>{t('captain.text')}</p>
          <div className="captain__social" data-reveal>
            <Link to="/palmares" className="btn sm">🏆 {t('palmares.see')}</Link>
            {(Object.keys(SITE.socials) as (keyof typeof SITE.socials)[]).map((k) => (
              <a key={k} href={SITE.socials[k]} target="_blank" rel="noreferrer" className="btn ghost sm">
                <SocialIcon name={k} /> {{ youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }[k]}
              </a>
            ))}
          </div>
        </div>
        <div className="captain__stats">
          <div className="stat glass" data-reveal>
            <b className="display"><span data-count="100">0</span>K</b>
            <span>{t('captain.followers')}</span>
          </div>
          <div className="stat stat--gold glass" data-reveal data-reveal-delay="0.1">
            <b className="display">{t('captain.igfaValue')}</b>
            <span>{t('captain.igfa')}</span>
          </div>
          <div className="stat glass" data-reveal data-reveal-delay="0.2">
            <b className="display" data-count={SITE.boats}>0</b>
            <span>{t('captain.boats')}</span>
          </div>
          <div className="stat glass" data-reveal data-reveal-delay="0.3">
            <b className="display" data-count={SITE.boats * SITE.seatsPerBoat}>0</b>
            <span>{t('captain.seats')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Season() {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(min-width: 701px)', () => {
        gsap.fromTo('.season__img', { yPercent: -4 }, {
          yPercent: 4, ease: 'none',
          scrollTrigger: { trigger: ref.current, start: 'top bottom', end: 'bottom top', scrub: true },
        });
      });
      // phone: the photo is far wider than the screen, so it slides sideways as you scroll,
      // from the tuna in the left lens to the marlin in the right one
      mm.add('(max-width: 700px)', () => {
        gsap.fromTo('.season__img', { objectPosition: '30% 40%' }, {
          objectPosition: '70% 40%', ease: 'none',
          scrollTrigger: { trigger: ref.current, start: 'top 80%', end: 'bottom 25%', scrub: true },
        });
      });
    },
    { scope: ref },
  );
  return (
    <section className="season" ref={ref}>
      <div className="season__media">
        <img className="season__img" src="/img/season-of-giants.webp" alt="Chasseur de géants" />
        <div className="season__shade" />
      </div>
    </section>
  );
}

// "La saison des géants": the three headline species, each card opens its fish on the board
const GIANTS = [
  { k: 'tuna', slug: 'thon-rouge-atlantique' },
  { k: 'amberjack', slug: 'seriole' },
  { k: 'marlin', slug: 'marlin-blanc' },
] as const;

function Giants() {
  const { t } = useTranslation();
  return (
    <section className="section giants">
      <div className="giants__sea" aria-hidden>
        <img src="/img/giants/deep.webp" alt="" loading="lazy" />
      </div>
      <div className="container giants__inner">
        <span className="kicker giants__kicker" data-reveal>{t('season.kicker')}</span>
        <h2 className="h2 giants__title" data-reveal>
          {t('season.title1')} <em>{t('season.hl')}</em>
        </h2>
        {/* the species on one line, the sentence on the next */}
        <p className="lead giants__lead" data-reveal>
          {t('season.text').split(/(?<=…)\s+/).map((part, i) => <span key={i} className="giants__lead-line">{part}</span>)}
        </p>
        <div className="experience__grid giants__grid">
          {GIANTS.map(({ k, slug }, i) => (
            <div key={k} data-reveal data-reveal-delay={i * 0.12}>
              <article className={`tech giant giant--${k}`}>
                {k === 'amberjack' ? (
                  // three layers that line up exactly: the water, and the two fish that attack the jig
                  <>
                    <img className="tech__photo" src="/img/giants/amberjack-bg.webp" alt="" loading="lazy" />
                    <img className="tech__photo giant__fish giant__fish--courbine" src="/img/giants/courbine-fish.png" alt="" loading="lazy" />
                    <img className="tech__photo giant__fish giant__fish--amberjack" src="/img/giants/amberjack-fish.png" alt="" loading="lazy" />
                  </>
                ) : (
                  <img className="tech__photo" src={`/img/giants/${k}.webp`} alt="" loading="lazy" />
                )}
                <h3>{t(`season.${k}.t`)}</h3>
                <p>{t(`season.${k}.d`)}</p>
                <Link to={`/tableau-de-chasse/${slug}`} className="tech__more">{t('season.more')} <Arrow /></Link>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// "Meet La Team": the captain shows up first in the middle, then his name,
// then the three others all at once; the group photo closes the section.
const CREW = [
  { id: 'bassam', name: 'Bassam', nick: 'team.bassam', w: 416, h: 1000 },
  { id: 'omar', name: 'Omar', nick: 'team.omar', w: 441, h: 1100 },
  { id: 'yasser', name: 'Yasser', nick: 'team.yasser', w: 361, h: 1000 },
  { id: 'othmane', name: 'Othmane', nick: 'team.othmane', w: 440, h: 1000 },
] as const;

function Team() {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  // one by one (the captain first, then left to right), like a video edit: a gold scan line draws each one up from the floor,
  // a white flash, a little glitch shake, then the name slides in
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const tl = gsap.timeline({ scrollTrigger: { trigger: '.team__row', start: 'top 75%', once: true } });
      const all = gsap.utils.toArray<HTMLElement>('.team__member');
      [all.find((m) => m.classList.contains('team__captain')), ...all.filter((m) => !m.classList.contains('team__captain'))].forEach((m, i) => {
        if (!m) return;
        const img = m.querySelector('img'), scan = m.querySelector('.team__scan'), flash = m.querySelector('.team__flash');
        const name = m.querySelector('.team__tag strong'), nick = m.querySelector('.team__tag span');
        const at = i * 0.85;
        tl.fromTo(img, { clipPath: 'inset(100% 0 0 0)', filter: 'brightness(2.4) contrast(1.3) blur(3px)' },
          { clipPath: 'inset(0% 0 0 0)', filter: 'brightness(1) contrast(1) blur(0px)', duration: 0.7, ease: 'power3.inOut' }, at)
          .fromTo(scan, { top: '100%', opacity: 1 }, { top: '0%', duration: 0.7, ease: 'power3.inOut' }, at)
          .to(scan, { opacity: 0, duration: 0.2 }, at + 0.7)
          .fromTo(flash, { opacity: 0 }, { keyframes: [{ opacity: 0.85, duration: 0.06 }, { opacity: 0, duration: 0.35 }] }, at + 0.62)
          .fromTo(img, { x: 0, skewX: 0 }, { keyframes: [{ x: -10, skewX: 6, duration: 0.05 }, { x: 8, skewX: -4, duration: 0.05 }, { x: -4, skewX: 2, duration: 0.05 }, { x: 0, skewX: 0, duration: 0.06 }] }, at + 0.66)
          .from(name, { y: 30, opacity: 0, letterSpacing: '0.4em', duration: 0.55, ease: 'power3.out' }, at + 0.75)
          .from(nick, { y: 14, opacity: 0, duration: 0.4, ease: 'power2.out' }, at + 0.9);
      });
      // the photo is pinned to the wall: it drops in turning, the tape sticks, then the words come in
      gsap.timeline({ scrollTrigger: { trigger: '.memory', start: 'top 78%', once: true } })
        .from('.memory__photo', { y: -70, rotation: -12, opacity: 0, scale: 1.08, duration: 1.1, ease: 'back.out(1.4)' })
        .from('.memory__tape', { scaleX: 0, opacity: 0, duration: 0.35, stagger: 0.12, ease: 'power2.out' }, '-=0.35')
        .from('.memory__note', { opacity: 0, x: -14, duration: 0.6, ease: 'power2.out' }, '-=0.1')
        .from('.memory__text > *', { y: 26, opacity: 0, duration: 0.7, stagger: 0.12, ease: 'power3.out' }, '-=0.6');
    },
    { scope: ref },
  );
  return (
    <section className="section team" ref={ref}>
      <div className="container team__inner">
        <span className="kicker team__kicker" data-reveal>{t('team.kicker')}</span>
        <h2 className="h2 team__title" data-reveal>{gold(t('team.title'))}</h2>
        <span className="team__rule" data-reveal />
        <div className="team__row">
          {CREW.map((m) => (
            <figure className={`team__member ${m.id === 'omar' ? 'team__captain' : ''}`} key={m.id}>
              <div className="team__shot">
                <img src={`/img/team/${m.id}.webp`} alt={m.name} width={m.w} height={m.h} loading="lazy" />
                <span className="team__scan" aria-hidden />
                <span className="team__flash" aria-hidden />
              </div>
              <figcaption className="team__tag">
                <strong className="display">{m.name}</strong>
                <span>{t(m.nick)}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        {/* a warm memory: the polaroid of the day, pinned with tape, and a few words about the crew */}
        <div className="memory">
          <figure className="memory__photo">
            <span className="memory__tape memory__tape--l" aria-hidden />
            <span className="memory__tape memory__tape--r" aria-hidden />
            <img src="/img/team/memory.webp" alt={t('team.group')} width={1200} height={896} loading="lazy" />
            <figcaption className="memory__note">{t('team.note')}</figcaption>
          </figure>
          <div className="memory__text">
            <span className="memory__quote" aria-hidden>“</span>
            <h3 className="display">{gold(t('team.memTitle'))}</h3>
            <p>{t('team.memText')}</p>
            <span className="memory__sign">- La Team TANTOUNI</span>
          </div>
        </div>
      </div>
    </section>
  );
}

// "Venez les mains vides": everything is on board, six cards
const GEAR = ['rods', 'reels', 'lures', 'spots', 'boats', 'livebait'] as const;
const GEAR_IMG: Record<(typeof GEAR)[number], string> = {
  rods: 'rods', reels: 'reels', lures: 'lures', spots: 'sonar', boats: 'boats', livebait: 'livebait',
};

function Gear() {
  const { t } = useTranslation();
  return (
    <section className="section gear">
      <div className="container">
        <div className="gear__head">
          <span className="kicker gear__kicker" data-reveal>{t('gear.kicker')}</span>
          <h2 className="h2" data-reveal>{gold(t('gear.title'))}</h2>
          <p className="lead" data-reveal>{t('gear.text')}</p>
        </div>
        <div className="gear__grid">
          {GEAR.map((k, i) => (
            <article key={k} className={`gear__item gear__item--${k}`} data-reveal data-reveal-delay={(i % 3) * 0.1}>
              <div className="gear__img">
                <img src={`/img/gear/${GEAR_IMG[k]}.webp`} alt="" loading="lazy" />
              </div>
              <h3>{t(`gear.${k}.t`)}</h3>
              <p>{t(`gear.${k}.d`)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Experience() {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  useCarousel(cards);
  // the tuna swims towards us from the deep, then stops in its place (once, when the section shows up)
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const flip = document.documentElement.dir === 'rtl' ? -1 : 1;
      gsap.timeline({ scrollTrigger: { trigger: ref.current, start: 'top 75%', once: true } })
        .fromTo('.experience__tuna',
          { scaleX: 0.22 * flip, scaleY: 0.22, opacity: 0, filter: 'blur(6px) brightness(0.45)' },
          { scaleX: flip, scaleY: 1, opacity: 1, filter: 'blur(0px) brightness(1)', duration: 2.6, ease: 'power3.out' }, 0)
        // the body sways while it swims, settling as it stops
        .fromTo('.experience__tuna', { rotation: -4 }, { keyframes: [{ rotation: 3 }, { rotation: -2 }, { rotation: 1 }, { rotation: 0 }], duration: 2.6, ease: 'sine.inOut' }, 0);
    },
    { scope: ref },
  );
  return (
    <section className="section experience" ref={ref}>
      {/* underwater backdrop: sunlit surface, and the tuna as its own layer so it can swim in */}
      <div className="experience__sea" aria-hidden>
        <img src="/img/experience/sea.webp" alt="" loading="lazy" />
        <img className="experience__tuna" src="/img/experience/tuna.png" alt="" loading="lazy" />
      </div>
      <div className="container experience__inner">
        <span className="kicker experience__kicker" data-reveal>{t('experience.kicker')}</span>
        <h2 className="h2 experience__title" data-reveal>
          {/* 'Quatre' in white, 'techniques.' in gold */}
          {(([n, ...rest]) => <>{n} <em>{rest.join(' ')}</em></>)(t('experience.title1').split(' '))}<br />
          {t('experience.title2')} <em>{t('experience.hl')}</em>
        </h2>
        <span className="experience__rule" data-reveal />
        <div className="experience__grid" ref={cards}>
          {(['jigging', 'livebait', 'trolling', 'popping'] as const).map((k, i) => (
            <div key={k} data-reveal data-reveal-delay={i * 0.12}>
              <article className={`tech tech--${k}`}>
                <img className="tech__photo" src={`/img/experience/${k}.webp`} alt="" loading="lazy" />
                <span className="tech__icon">
                  <img src={`/img/experience/icon-${k}.png`} alt="" />
                </span>
                <h3>{t(`experience.${k}.t`)}</h3>
                <p>{t(`experience.${k}.d`)}</p>
                {/* the link also covers the whole card (see .tech__more::after) */}
                <Link to="/reservation" className="tech__more">{t('experience.more')} <Arrow /></Link>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Offer() {
  const { t } = useTranslation();
  const price = usePrices();
  const includes = t('offer.includes', { returnObjects: true }) as string[];
  return (
    <section className="section offer">
      <div className="container offer__grid">
        <div className="offer__card glass" data-reveal>
          <span className="kicker">{t('offer.kicker')}</span>
          <h2 className="h2">{gold(t('offer.title'))}</h2>
          <div className="offer__price">
            <b className="display">{price.person}</b>
            <span><em className="display">{SITE.currency}</em>{t('offer.perPerson')}</span>
          </div>
          <ul className="offer__list">
            <li><Check />{t('offer.boats')} · {t('offer.seatsPerBoat')}</li>
            <li><Check />{t('offer.departure')}</li>
            {includes.map((x) => <li key={x}><Check />{x}</li>)}
          </ul>
          <Link to="/reservation" className="btn">{t('offer.cta')} <Arrow /></Link>
        </div>
        <div className="offer__boats" data-reveal data-reveal-delay="0.15">
          <BoatSeats boatsLeft={[SITE.seatsPerBoat, SITE.seatsPerBoat]} seatsPerBoat={SITE.seatsPerBoat} mine={[2, 0]} />
        </div>
      </div>
    </section>
  );
}

// Splits a text after each sentence (. ? ! and the Arabic ؟) and puts each one on its own line.
// "…" does not split: "Venez voir… ou venez l'aider." stays together.
const lines = (text: string) =>
  text.split(/(?<=[.?!؟])\s+/).map((part, i) => <span key={i} style={{ display: 'block' }}>{part}</span>);

// Same as lines(), and in each sentence the 2nd word and the last word are gold:
// "Chaque *capture*, une *aventure*." (works the same in every language).
const goldLines = (text: string) =>
  text.split(/(?<=[.?!؟])\s+/).map((part, i) => {
    const w = part.split(' ');
    return (
      <span key={i} style={{ display: 'block' }}>
        {w.map((word, k) => (
          <span key={k}>{k > 0 && ' '}{k === 1 || (k === w.length - 1 && k > 1) ? <em>{word}</em> : word}</span>
        ))}
      </span>
    );
  });

function Teaser() {
  const { t } = useTranslation();
  const fish = useFish().fish?.filter((f) => !f.bait); // baits aren't on the board
  const lang = currentLang();
  const caught = fish?.filter((f) => f.caught) ?? [];
  const shown = (caught.length >= 3 ? caught : fish ?? []).slice(0, 3);
  return (
    <section className="section teaser">
      <div className="teaser__rays" />
      <div className="container teaser__grid">
        <div>
          <span className="kicker" data-reveal>{t('teaser.kicker')}</span>
          {/* one sentence per line */}
          <h2 className="h2" data-reveal>{goldLines(t('teaser.title'))}</h2>
          <p className="lead" data-reveal>{lines(t('teaser.text'))}</p>
          {fish && (
            <p className="teaser__count display" data-reveal>
              <b>{caught.length}</b><span>/{fish.length}</span>
              <small>{t('collection.caught')}</small>
            </p>
          )}
          <Link to="/tableau-de-chasse" className="btn blue" data-reveal>{t('teaser.cta')} <Arrow /></Link>
        </div>
        <div className="teaser__school">
          {shown.map((f, i) => {
            const v = fishVisual(f);
            // on this teaser the meagre goes by its Moroccan name, "Courbine"
            const name = f.slug === 'courbine' && lang === 'fr' ? 'Courbine' : fishName(f, lang);
            return (
              <Link to={`/tableau-de-chasse/${f.slug}`} key={f.id} className={`teaser__fish teaser__fish--${i}`} data-reveal data-reveal-delay={i * 0.15}>
                <SwimmingFish src={v.src} aspect={v.aspect} period={3 + i * 0.6} alt={name} />
                {f.caught && <CaughtStamp />}
                <span className="teaser__name">{name}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Videos() {
  const { t } = useTranslation();
  return (
    <section className="section videos">
      <div className="container">
        <span className="kicker" data-reveal>{t('videos.kicker')}</span>
        <h2 className="h2" data-reveal>{gold(t('videos.title'))}</h2>
        <div className="videos__grid">
          {SITE.videos.map((v, i) => (
            <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="video" data-reveal data-reveal-delay={(i % 3) * 0.1}>
              <div className="video__thumb">
                <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" />
                <span className="video__play"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span>
              </div>
              <p>{v.title}</p>
            </a>
          ))}
        </div>
        <div className="videos__more" data-reveal>
          <a className="btn ghost" href={SITE.socials.youtube} target="_blank" rel="noreferrer"><SocialIcon name="youtube" /> {t('videos.watch')}</a>
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  const { t } = useTranslation();
  return (
    <section className="section final">
      <div className="container final__inner">
        <h2 className="final__title" data-reveal>{gold(t('cta.title'))}</h2>
        <p className="lead" data-reveal>{t('cta.text')}</p>
        <Link to="/reservation" className="btn" data-reveal>{t('cta.button')} <Arrow /></Link>
      </div>
    </section>
  );
}

export default function Home() {
  const ref = useRef<HTMLDivElement>(null);
  const { i18n } = useTranslation();
  useReveal(ref, [i18n.resolvedLanguage]);
  return (
    <div ref={ref} className="home">
      <Hero />
      {/* one jig follows you down through these three sections and stops on the glasses */}
      <JigJourney>
        <Captain />
        <Giants />
        <Season />
      </JigJourney>
      <Team />
      <Experience />
      <Gear />
      <Offer />
      <Teaser />
      <Videos />
      <FinalCta />
    </div>
  );
}
