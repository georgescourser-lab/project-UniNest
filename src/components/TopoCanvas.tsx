'use client';

import { useEffect, useRef } from 'react';
import { createTopo } from '@/lib/topo';

type Props = {
  variant?: 'paper' | 'night';
  fade?: boolean;
  className?: string;
  density?: number;
};

/** Living topographic map background (WebGL2). Positioned absolutely by .topo-canvas. */
export default function TopoCanvas({ variant = 'paper', fade = true, className = '', density }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const night = variant === 'night';
    return createTopo(ref.current, {
      ink: night ? '#c9d3e6' : '#1b2434',
      accent: '#f5822a',
      river: night ? '#7fc4e6' : '#5fb0dc',
      inkAlpha: night ? 0.07 : 0.085,
      fade: fade ? 1 : 0,
      density: density ?? (night ? 14 : 16),
    });
  }, [variant, fade, density]);
  return <canvas ref={ref} className={`topo-canvas ${className}`} aria-hidden />;
}
