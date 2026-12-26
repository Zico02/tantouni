import { useEffect, type RefObject } from 'react';
import { gsap } from './motion';

const REST = 2.6;   // seconds to read the cards between two moves
const MOVE = 1.7;   // seconds to glide to the next place
const SHRINK = 0.32; // the cards get smaller on the way, so they never overlap

/**
 * The four cards of a 2 x 2 grid turn together, anticlockwise: every few seconds each one
 * glides along a circle to the next corner. Waits while the visitor points at or tabs into
 * the cards, and while the grid is off screen. Does nothing when the grid is not 2 x 2 (phones).
 */
export function useCarousel(grid: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = grid.current;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = Array.from(root.children) as HTMLElement[];
    const wide = window.matchMedia('(min-width: 961px)');
    const state = { turn: 0 };  // 1 = every card moved by one corner
    let visible = false, hovered = false;
    let tween: gsap.core.Tween | null = null;
    let wait: gsap.core.Tween | null = null;

    const place = () => {
      if (!wide.matches) { cards.forEach((c) => { c.style.transform = ''; c.style.zIndex = ''; }); return; }
      // offsetLeft/Top ignore transforms: these are the corners of the grid
      const at = cards.map((c) => ({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 }));
      const cx = at.reduce((s, p) => s + p.x, 0) / at.length;
      const cy = at.reduce((s, p) => s + p.y, 0) / at.length;
      // y points down on screen, so a decreasing angle is anticlockwise
      const angle = at.map((p) => Math.atan2(p.y - cy, p.x - cx));
      const order = cards.map((_, i) => i).sort((a, b) => angle[b] - angle[a]);
      const step = Math.floor(state.turn), f = state.turn - step, n = order.length;
      order.forEach((card, k) => {
        const from = order[(k + step) % n], to = order[(k + step + 1) % n];
        let d = angle[to] - angle[from];
        if (d > 0) d -= Math.PI * 2;
        const a = angle[from] + d * f;
        const r = Math.hypot(at[from].x - cx, at[from].y - cy) * (1 - f) + Math.hypot(at[to].x - cx, at[to].y - cy) * f;
        const x = cx + Math.cos(a) * r - at[card].x, y = cy + Math.sin(a) * r - at[card].y;
        cards[card].style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 - SHRINK * Math.sin(Math.PI * f)).toFixed(4)})`;
      });
    };

    const next = () => {
      wait?.kill();
      wait = null;
      if (tween || !visible || hovered || !wide.matches) return;
      wait = gsap.delayedCall(REST, () => {
        wait = null;
        tween = gsap.to(state, {
          turn: Math.round(state.turn) + 1, duration: MOVE, ease: 'power2.inOut', onUpdate: place,
          onComplete: () => { tween = null; state.turn = Math.round(state.turn) % cards.length; place(); next(); },
        });
      });
    };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; next(); }, { threshold: 0.35 });
    io.observe(root);
    const ro = new ResizeObserver(() => { place(); next(); });
    ro.observe(root);
    const hold = () => { hovered = true; next(); };
    const free = () => { hovered = root.matches(':hover') || !!root.querySelector(':focus-visible'); next(); };
    const blur = () => setTimeout(free);
    root.addEventListener('pointerenter', hold);
    root.addEventListener('pointerleave', free);
    root.addEventListener('focusin', free);
    root.addEventListener('focusout', blur);
    return () => {
      io.disconnect(); ro.disconnect(); tween?.kill(); wait?.kill();
      root.removeEventListener('pointerenter', hold);
      root.removeEventListener('pointerleave', free);
      root.removeEventListener('focusin', free);
      root.removeEventListener('focusout', blur);
    };
  }, [grid]);
}
