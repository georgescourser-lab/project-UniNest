'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Global motion layer:
 *  - Lenis smooth scroll (skipped for reduced motion / touch)
 *  - [data-reveal] IntersectionObserver reveals (re-scanned on route change + DOM mutation)
 *  - nav scrolled / hide-on-scroll-down state, scroll progress bar
 *  - custom cursor with "View" state over [data-cursor="view"]
 *  - magnetic [data-magnetic] elements
 *  - --scroll var on [data-parallax] for hero parallax
 */
export default function Motion() {
  const pathname = usePathname();
  const cursorRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<any>(null);

  // Smooth scroll — once
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (reduce || coarse) return;
    let raf = 0;
    let destroyed = false;
    import('lenis').then(({ default: Lenis }) => {
      if (destroyed) return;
      const lenis = new Lenis({ duration: 1.1, easing: (t: number) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
      lenisRef.current = lenis;
      const loop = (time: number) => {
        lenis.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Scroll-linked state
  useEffect(() => {
    const nav = document.querySelector('.navbar');
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progressRef.current?.style.setProperty('--sp', String(max > 0 ? y / max : 0));
      if (nav) {
        nav.classList.toggle('is-scrolled', y > 24);
        const menuOpen = document.querySelector('.nav-menu.mobile-menu-open');
        nav.classList.toggle('is-hidden', !menuOpen && y > 400 && y > lastY + 2);
        if (y < lastY - 2) nav.classList.remove('is-hidden');
      }
      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / (r.height || 1)));
        el.style.setProperty('--scroll', p.toFixed(3));
      });
      document.querySelectorAll<HTMLElement>('[data-path]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
        el.style.setProperty('--p', p.toFixed(3));
      });
      document.querySelectorAll<HTMLElement>('[data-words]').forEach((el) => {
        const words = el.querySelectorAll('.w');
        const r = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height + vh * 0.2)));
        const count = Math.round(p * words.length);
        words.forEach((w, i) => w.classList.toggle('on', i < count));
      });
      lastY = y;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathname]);

  // Reveals — rescan on route + DOM changes (client components hydrate late)
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    const scan = () => document.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });
    lenisRef.current?.scrollTo(0, { immediate: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  // Cursor + magnetic
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduce) return;
    const cursor = cursorRef.current;
    if (!cursor) return;
    let x = -100, y = -100, cx = -100, cy = -100, raf = 0;
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      cursor.classList.add('is-visible');
      const t = e.target as HTMLElement;
      const view = t.closest?.('[data-cursor="view"]');
      const link = t.closest?.('a, button, summary, select, label, [role="button"]');
      cursor.classList.toggle('is-view', !!view);
      cursor.classList.toggle('is-link', !view && !!link);
      cursor.textContent = view ? (view.getAttribute('data-cursor-label') || 'View') : '';

      const mag = t.closest?.('[data-magnetic]') as HTMLElement | null;
      document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((m) => {
        if (m !== mag) m.style.transform = '';
      });
      if (mag) {
        const r = mag.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.25;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.35;
        mag.style.transform = `translate(${dx}px, ${dy}px)`;
      }
    };
    const leave = () => cursor.classList.remove('is-visible');
    const loop = () => {
      cx += (x - cx) * 0.22;
      cy += (y - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);

  return (
    <>
      <div ref={progressRef} className="scroll-progress" aria-hidden />
      <div ref={cursorRef} className="cursor" aria-hidden />
    </>
  );
}
