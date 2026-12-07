'use client';

import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight } from './Icons';

/** Horizontal drag/scroll rail with progress bar + prev/next controls. */
export default function Rail({ children, label, dark = false }: { children: React.ReactNode; label: string; dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const max = el.scrollWidth - el.clientWidth;
      const visible = el.clientWidth / el.scrollWidth;
      const p = max > 0 ? visible + (1 - visible) * (el.scrollLeft / max) : 1;
      barRef.current?.style.setProperty('--p', p.toFixed(3));
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);

    // drag to scroll (mouse only)
    let down = false, startX = 0, startLeft = 0, moved = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = false; startX = e.clientX; startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) { moved = true; el.classList.add('is-dragging'); }
      el.scrollLeft = startLeft - dx;
    };
    const onUp = () => {
      down = false;
      requestAnimationFrame(() => el.classList.remove('is-dragging'));
    };
    const onClick = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('click', onClick, true);
    };
  }, []);

  const step = (dir: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <>
      <div ref={ref} className="rail" role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className="container" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
        <div ref={barRef} suppressHydrationWarning className="rail-progress" style={{ flex: 1, margin: 0 }}>
          <span />
        </div>
        <div className="rail-nav">
          <button type="button" className={`icon-btn ${dark ? 'night' : ''}`} onClick={() => step(-1)} aria-label="Previous">
            <ArrowLeft size={18} />
          </button>
          <button type="button" className={`icon-btn ${dark ? 'night' : ''}`} onClick={() => step(1)} aria-label="Next">
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </>
  );
}
