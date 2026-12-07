/* GENERATED from src/lib/topo.js by scripts/sync-marketplace-css.mjs — do not edit by hand. */
(function () {
// UniNest "living map" — animated topographic contour field (raw WebGL2, zero deps).
// Cursor raises a hill whose contours ring orange ("you are here"); one contour runs as the sky river.
// Shared by the Next app (import) and static pages (synced to public/js/uninest-topo.js).

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uMouseStr;
uniform vec3 uInk; uniform vec3 uAccent; uniform vec3 uRiver;
uniform float uInkA; uniform float uFade; uniform float uDensity;
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p; a *= 0.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float t = uTime * 0.025;
  vec2 q = vec2(fbm(p * 1.3 + t), fbm(p * 1.3 + vec2(5.2, 1.3) - t));
  float h = fbm(p * 1.5 + q * 1.25);
  vec2 m = (uMouse - 0.5 * uRes) / uRes.y;
  float d = length(p - m);
  float hill = uMouseStr * exp(-d * d * 7.0);
  h += 0.2 * hill;

  float x = h * uDensity;
  float fw = max(fwidth(x), 1e-4);
  float f = fract(x); float dist = min(f, 1.0 - f);
  float line = 1.0 - smoothstep(fw * 0.5, fw * 1.6, dist);
  float idx = floor(x + 0.5);
  float major = 1.0 - step(0.5, mod(idx, 5.0));
  float a = line * mix(uInkA, uInkA * 2.4, major);

  // river: a single meandering contour
  float rv = abs(h - 0.53) / max(fwidth(h), 1e-4);
  float river = (1.0 - smoothstep(0.6, 2.2, rv)) * 0.85;

  float acc = clamp(hill * 1.4, 0.0, 1.0);
  vec3 col = mix(uInk, uAccent, acc);
  a *= 1.0 + acc * 2.2;

  // readability fade (left side for hero copy) + soft vignette
  float fade = mix(1.0, mix(0.25, 1.0, smoothstep(0.1, 0.7, uv.x)), uFade);
  float vig = smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.85, uv.y);
  a *= fade * vig; river *= fade * vig;

  vec3 c = col * a + uRiver * river * (1.0 - a);
  float alpha = clamp(a + river * (1.0 - a), 0.0, 1.0);
  o = vec4(c, alpha);
}`;

const hex = (h) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

function createTopo(canvas, opts = {}) {
  const o = Object.assign(
    { ink: '#1b2434', accent: '#f5822a', river: '#7fc4e6', inkAlpha: 0.09, fade: 1, density: 16, interactive: true },
    opts
  );
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!gl) { canvas.style.display = 'none'; return () => {}; }

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), time: U('uTime'), mouse: U('uMouse'), str: U('uMouseStr'), ink: U('uInk'), acc: U('uAccent'),
    river: U('uRiver'), inkA: U('uInkA'), fade: U('uFade'), dens: U('uDensity') };
  gl.uniform3fv(u.ink, hex(o.ink));
  gl.uniform3fv(u.acc, hex(o.accent));
  gl.uniform3fv(u.river, hex(o.river));
  gl.uniform1f(u.inkA, o.inkAlpha);
  gl.uniform1f(u.fade, o.fade);
  gl.uniform1f(u.dens, o.density);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let w = 1, h = 1, raf = 0, visible = true, running = false;
  const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, s: 0, ts: 0 };
  const t0 = performance.now() - 20000;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width * dpr)); h = Math.max(1, Math.round(r.height * dpr));
    canvas.width = w; canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.res, w, h);
    if (reduce || !running) draw(performance.now());
  };
  const draw = (now) => {
    mouse.x += (mouse.tx - mouse.x) * 0.08;
    mouse.y += (mouse.ty - mouse.y) * 0.08;
    mouse.s += (mouse.ts - mouse.s) * 0.05;
    gl.uniform1f(u.time, reduce ? 20 : (now - t0) / 1000);
    gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform1f(u.str, mouse.s);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (now) => { draw(now); raf = requestAnimationFrame(loop); };
  const start = () => { if (running || reduce || !visible) return; running = true; raf = requestAnimationFrame(loop); };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    mouse.tx = (e.clientX - r.left) * dpr;
    mouse.ty = (r.bottom - e.clientY) * dpr;
    if (mouse.x < -999) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
    mouse.ts = inside ? 1 : 0;
    if (reduce) draw(performance.now());
  };
  if (o.interactive) window.addEventListener('pointermove', onMove, { passive: true });

  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); });
  io.observe(canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  resize(); start();
  requestAnimationFrame(() => canvas.classList.add('is-ready'));

  return () => {
    stop(); ro.disconnect(); io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pointermove', onMove);
    gl.deleteProgram(prog); gl.deleteBuffer(buf);
    // No loseContext(): React may remount on the same canvas (Strict Mode / HMR) and would get a dead context.
  };
}

window.UniTopo = { createTopo: createTopo };
})();
