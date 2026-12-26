import { useEffect, type RefObject } from 'react';
import { gsap } from './motion';

const LAP = 16;      // seconds for a full turn
const SHRINK = 0.32; // the cards get smaller between two corners, so they never overlap

/**
 * The four cards of a 2 x 2 grid circle together, anticlockwise and without stopping
 * (also under the mouse). Only waits while the grid is off screen, or while someone
 * goes through the cards with the keyboard. Off when the grid is not 2 x 2 (phones).
 */
export function useCarousel(grid: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = grid.current;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = Array.from(root.children) as HTMLElement[];
    const n = cards.length;
    const wide = window.matchMedia('(min-width: 961px)');
    let turn = 0; // 1 = every card moved by one corner
    let running = false;
    let corners: { x: number; y: number; a: number; r: number }[] = [];
    let order: number[] = [];
    let cx = 0, cy = 0;

    // offsetLeft/Top ignore transforms: these are the real corners of the grid
    const measure = () => {
      const at = cards.map((c) => ({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 }));
      cx = at.reduce((s, p) => s + p.x, 0) / n;
      cy = at.reduce((s, p) => s + p.y, 0) / n;
      corners = at.map((p) => ({ ...p, a: Math.atan2(p.y - cy, p.x - cx), r: Math.hypot(p.x - cx, p.y - cy) }));
      // y points down on screen, so a decreasing angle is anticlockwise
      order = cards.map((_, i) => i).sort((i, j) => corners[j].a - corners[i].a);
    };

    const place = () => {
      const step = Math.floor(turn), f = turn - step;
      const scale = 1 - SHRINK * Math.sin(Math.PI * f) ** 2;
      order.forEach((card, k) => {
        const from = corners[order[(k + step) % n]], to = corners[order[(k + step + 1) % n]];
        let d = to.a - from.a;
        if (d > 0) d -= Math.PI * 2;
        const a = from.a + d * f, r = from.r + (to.r - from.r) * f;
        const x = cx + Math.cos(a) * r - corners[card].x, y = cy + Math.sin(a) * r - corners[card].y;
        cards[card].style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      });
    };

    const tick = (_: number, ms: number) => {
      if (!running || !wide.matches || root.querySelector(':focus-visible')) return;
      turn = (turn + (Math.min(ms, 100) / 1000 / LAP) * n) % n; // no jump after a slow frame
      place();
    };

    const io = new IntersectionObserver(([e]) => { running = e.isIntersecting; });
    io.observe(root);
    const ro = new ResizeObserver(() => {
      if (!wide.matches) { cards.forEach((c) => { c.style.transform = ''; }); return; }
      measure();
      place();
    });
    ro.observe(root);
    gsap.ticker.add(tick);
    return () => { io.disconnect(); ro.disconnect(); gsap.ticker.remove(tick); };
  }, [grid]);
}
