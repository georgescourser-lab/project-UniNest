export interface TopoOptions {
  ink?: string;
  accent?: string;
  river?: string;
  inkAlpha?: number;
  fade?: number;
  density?: number;
  interactive?: boolean;
}
export function createTopo(canvas: HTMLCanvasElement, opts?: TopoOptions): () => void;
