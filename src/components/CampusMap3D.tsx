'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 3D campus map (Three.js, lazy-loaded when near the viewport).
 * Glossy UniNest pins (extruded from the logo silhouette) drop onto a dark topographic plane at
 * approximate real-world campus positions; an orange "traveller" flows along the sky-blue river
 * that links them. Hover lifts a pin, click searches that campus.
 */

type Campus = { code: string; name: string; lat: number; lon: number };
const CAMPUSES: Campus[] = [
  { code: 'Moi', name: 'Moi University', lat: 0.29, lon: 35.29 },
  { code: 'Egerton', name: 'Egerton University', lat: -0.37, lon: 35.93 },
  { code: 'UoN', name: 'University of Nairobi', lat: -1.28, lon: 36.82 },
  { code: 'Strathmore', name: 'Strathmore', lat: -1.31, lon: 36.81 },
  { code: 'Daystar', name: 'Daystar', lat: -1.45, lon: 36.98 },
  { code: 'USIU', name: 'USIU Africa', lat: -1.22, lon: 36.88 },
  { code: 'KU', name: 'Kenyatta University', lat: -1.18, lon: 36.93 },
  { code: 'JKUAT', name: 'JKUAT', lat: -1.09, lon: 37.01 },
  { code: 'MKU', name: 'Mount Kenya University', lat: -1.05, lon: 37.08 },
];

/** Geo → plane coords with sqrt radial compression (keeps the Nairobi cluster legible) + relaxation. */
function layout() {
  const c = { lat: -1.2, lon: 36.85 };
  const pts = CAMPUSES.map((k) => {
    const dx = k.lon - c.lon, dy = k.lat - c.lat;
    const r = Math.hypot(dx, dy) || 0.001;
    const R = 6.4 * Math.sqrt(r / 2.16);
    return { x: (dx / r) * R, z: -(dy / r) * R };
  });
  for (let it = 0; it < 80; it++) {
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz) || 0.001;
        const min = 1.75;
        if (d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.z -= (dz / d) * push;
          b.x += (dx / d) * push; b.z += (dz / d) * push;
        }
      }
  }
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return pts.map((p) => ({ x: p.x - cx, z: p.z - cz }));
}

const GROUND_FRAG = `
uniform float uTime; varying vec2 vUv;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
void main(){
  vec2 p = (vUv - .5) * vec2(4.0, 2.6);
  float h = fbm(p * 1.2 + vec2(uTime*.01, -uTime*.008));
  float x = h * 18.; float fw = fwidth(x);
  float f = fract(x); float d = min(f, 1.-f);
  float line = 1. - smoothstep(fw*.5, fw*1.5, d);
  float major = 1. - step(.5, mod(floor(x+.5), 5.));
  float edge = smoothstep(.5, .12, length(vUv - .5));
  float a = line * mix(.10, .24, major) * edge;
  // faint grid
  vec2 g = abs(fract(vUv * vec2(40., 26.)) - .5) / fwidth(vUv * vec2(40., 26.));
  float grid = (1. - min(min(g.x, g.y), 1.)) * .05 * edge;
  vec3 col = mix(vec3(.55,.66,.82), vec3(.5,.77,.9), major);
  gl_FragColor = vec4(col, a + grid);
}`;

export default function CampusMap3D() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    const wrap = wrapRef.current, canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;

    const boot = async () => {
      const THREE = await import('three');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      if (cancelled) return;

      let renderer: import('three').WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch {
        setFailed(true);
        return;
      }
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
      const camBase = new THREE.Vector3(0, 13, 14);
      const look = new THREE.Vector3(0, 0, 0.6);

      scene.add(new THREE.HemisphereLight(0x9fc9ea, 0x0b1220, 0.7));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(6, 12, 8);
      scene.add(sun);

      // Ground
      const groundMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: GROUND_FRAG,
      });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), groundMat);
      ground.rotation.x = -Math.PI / 2;
      const world = new THREE.Group();
      scene.add(world);
      let pinScale = 0.5;
      world.add(ground);

      // Pin geometry from the logo silhouette (teardrop with ring hole)
      const s = new THREE.Shape();
      s.moveTo(0, -1.55);
      s.bezierCurveTo(-0.35, -0.9, -1, -0.35, -1, 0.35);
      s.absarc(0, 0.35, 1, Math.PI, 0, true);
      s.bezierCurveTo(1, -0.35, 0.35, -0.9, 0, -1.55);
      const hole = new THREE.Path();
      hole.absarc(0, 0.35, 0.4, 0, Math.PI * 2, false);
      s.holes.push(hole);
      const pinGeo = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 4, curveSegments: 40 });
      pinGeo.translate(0, 0, -0.21);
      const coreGeo = new THREE.SphereGeometry(0.27, 32, 32);

      const BLUE = new THREE.Color('#2563eb');
      const ORANGE = new THREE.Color('#f5822a');

      // Soft blob shadow texture
      const sc = document.createElement('canvas'); sc.width = sc.height = 128;
      const sctx = sc.getContext('2d')!;
      const grd = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = grd; sctx.fillRect(0, 0, 128, 128);
      const shadowTex = new THREE.CanvasTexture(sc);

      const pos = layout();
      type Pin = { group: import('three').Group; body: import('three').Mesh; mat: import('three').MeshPhysicalMaterial;
        shadow: import('three').Mesh; ring: import('three').Mesh; ringMat: import('three').MeshBasicMaterial;
        x: number; z: number; delay: number; lift: number; scale: number; dropped: boolean; t0: number };
      const pins: Pin[] = pos.map((p, i) => {
        const group = new THREE.Group();
        const mat = new THREE.MeshPhysicalMaterial({ color: BLUE.clone(), roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15 });
        const body = new THREE.Mesh(pinGeo, mat);
        body.userData.index = i;
        const core = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({ color: ORANGE, emissive: ORANGE, emissiveIntensity: 0.35, roughness: 0.4 }));
        core.position.set(0, 0.35, 0);
        core.userData.index = i;
        group.add(body, core);
        group.scale.setScalar(0.5);
        group.position.set(p.x, 0.78, p.z);
        world.add(group);

        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; shadow.position.set(p.x, 0.01, p.z);
        world.add(shadow);

        const ringMat = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 48), ringMat);
        ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.02, p.z);
        world.add(ring);

        return { group, body, mat, shadow, ring, ringMat, x: p.x, z: p.z, delay: i * 0.12, lift: 0, scale: 1, dropped: reduce, t0: 0 };
      });

      // River through the campuses
      const curve = new THREE.CatmullRomCurve3(pos.map((p) => new THREE.Vector3(p.x, 0.04, p.z)), false, 'catmullrom', 0.4);
      const tubeGeo = new THREE.TubeGeometry(curve, 600, 0.045, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fc4e6'), transparent: true, opacity: 0.9 });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      const totalIdx = tubeGeo.index ? tubeGeo.index.count : 0;
      tubeGeo.setDrawRange(0, reduce ? totalIdx : 0);
      world.add(tube);

      // Traveller: glowing orange bead + light
      const glowC = document.createElement('canvas'); glowC.width = glowC.height = 128;
      const gctx = glowC.getContext('2d')!;
      const gg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gg.addColorStop(0, 'rgba(255,170,90,1)'); gg.addColorStop(0.25, 'rgba(245,130,42,0.6)'); gg.addColorStop(1, 'rgba(245,130,42,0)');
      gctx.fillStyle = gg; gctx.fillRect(0, 0, 128, 128);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowC), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.scale.setScalar(1.3);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffd1a8 }));
      const travelLight = new THREE.PointLight(ORANGE, 8, 4.5, 1.6);
      const traveller = new THREE.Group();
      traveller.add(glow, bead, travelLight);
      traveller.visible = false;
      world.add(traveller);

      // Interaction
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2(9, 9);
      const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      let hover = -1;
      const hitTargets = pins.flatMap((p) => p.group.children);
      const onMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        mouse.tx = ndc.x; mouse.ty = ndc.y;
        if (reduce) render(performance.now());
      };
      const onLeave = () => { ndc.set(9, 9); mouse.tx = 0; mouse.ty = 0; };
      const onClick = () => {
        if (hover >= 0) routerRef.current.push(`/search?location=${encodeURIComponent(CAMPUSES[hover].code)}`);
      };
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerleave', onLeave);
      canvas.addEventListener('click', onClick);

      // Size (cached to avoid getBoundingClientRect() layout thrashing inside rAF)
      let viewW = 1, viewH = 1;
      const resize = () => {
        const r = wrap.getBoundingClientRect();
        viewW = Math.max(1, r.width);
        viewH = Math.max(1, r.height);
        renderer.setSize(viewW, viewH, false);
        camera.aspect = viewW / viewH;
        // Portrait screens: turn the map so its long axis runs down the screen, and enlarge the pins.
        const portrait = camera.aspect < 0.9;
        world.rotation.y = portrait ? Math.PI / 2 : 0;
        pinScale = portrait ? 0.72 : 0.5;
        const k = portrait ? Math.min(2.2, Math.max(1.15, 1.08 / camera.aspect)) : Math.min(2.3, Math.max(1, 1.55 / camera.aspect));
        camBase.set(0, (portrait ? 15.5 : 13) * k, (portrait ? 9 : 14) * k);
        camera.updateProjectionMatrix();
        if (reduce || !running) render(performance.now());
      };

      // Loop
      let started = 0, running = false, raf = 0, visible = false;
      const tmp = new THREE.Vector3();
      const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

      const render = (now: number) => {
        const t = (now - started) / 1000;
        groundMat.uniforms.uTime.value = reduce ? 10 : now / 1000;

        // camera parallax
        mouse.x += (mouse.tx - mouse.x) * 0.05;
        mouse.y += (mouse.ty - mouse.y) * 0.05;
        const sway = reduce ? 0 : Math.sin(now / 5000) * 0.6;
        camera.position.set(camBase.x + mouse.x * 1.6 + sway, camBase.y + mouse.y * 0.8, camBase.z);
        camera.lookAt(look);

        // hover
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(hitTargets, false)[0];
        const h = hit ? (hit.object.userData.index as number) : -1;
        if (h !== hover) { hover = h; setHovered(h >= 0 ? h : null); canvas.style.cursor = h >= 0 ? 'pointer' : ''; }

        pins.forEach((p, i) => {
          // drop-in
          let drop = 1;
          if (!reduce) {
            const lt = Math.min(1, Math.max(0, (t - p.delay) / 0.9));
            drop = lt;
            p.group.visible = lt > 0;
          }
          const yDrop = (1 - Math.min(1, drop * 1.0)) * 6;
          const sc = reduce ? 1 : Math.max(0.001, easeOutBack(Math.min(1, drop)));
          const target = i === hover ? 1 : 0;
          p.lift += (target - p.lift) * 0.12;
          const bob = reduce ? 0 : Math.sin(now / 900 + i) * 0.04;
          p.group.position.y = 0.78 + yDrop + p.lift * 0.45 + bob;
          p.group.scale.setScalar(pinScale * sc * (1 + p.lift * 0.22));
          p.group.rotation.y = -world.rotation.y + (reduce ? 0 : Math.sin(now / 2400 + i * 0.7) * 0.35) + p.lift * Math.PI * 0.15;
          p.mat.color.copy(BLUE).lerp(ORANGE, p.lift);
          const sS = (1 - Math.min(1, yDrop / 6)) * (1 - p.lift * 0.3);
          p.shadow.scale.setScalar(Math.max(0.01, sS));
          // pulse ring after landing
          if (!reduce && drop >= 1) {
            const k = ((now / 1000 + i * 0.37) % 2.4) / 2.4;
            p.ring.scale.setScalar(1 + k * 3.2);
            p.ringMat.opacity = (1 - k) * 0.45 * (0.5 + p.lift);
          }
          // label position
          const el = labelsRef.current[i];
          if (el) {
            p.group.getWorldPosition(tmp); tmp.y += 1.5 * pinScale; tmp.project(camera);
            el.style.transform = `translate(-50%, -100%) translate(${((tmp.x + 1) / 2) * viewW}px, ${((1 - tmp.y) / 2) * viewH}px)`;
            el.style.opacity = drop >= 0.6 ? '1' : '0';
          }
        });

        // river draw + traveller
        if (!reduce) {
          const riverT = Math.min(1, Math.max(0, (t - 1.2) / 2.2));
          tubeGeo.setDrawRange(0, Math.floor(totalIdx * riverT / 3) * 3);
          if (riverT >= 1) {
            traveller.visible = true;
            const u = ((now / 1000) * 0.06) % 1;
            curve.getPointAt(u, tmp);
            traveller.position.set(tmp.x, 0.18, tmp.z);
          }
        } else {
          traveller.visible = true;
          curve.getPointAt(0.5, tmp);
          traveller.position.set(tmp.x, 0.18, tmp.z);
        }

        renderer.render(scene, camera);
      };

      const loop = (now: number) => { render(now); raf = requestAnimationFrame(loop); };
      const start = () => {
        if (running || reduce) return;
        if (!started) started = performance.now();
        running = true; raf = requestAnimationFrame(loop);
      };
      const stop = () => { running = false; cancelAnimationFrame(raf); };

      const ro = new ResizeObserver(resize); ro.observe(wrap);
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }, { threshold: 0.15 });
      io.observe(wrap);
      const onVis = () => (document.hidden ? stop() : visible && start());
      document.addEventListener('visibilitychange', onVis);
      resize();
      if (reduce) render(performance.now());
      wrap.classList.add('is-ready');

      cleanup = () => {
        stop(); ro.disconnect(); io.disconnect();
        document.removeEventListener('visibilitychange', onVis);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerleave', onLeave);
        canvas.removeEventListener('click', onClick);
        scene.traverse((obj: any) => {
          obj.geometry?.dispose?.();
          const m = obj.material;
          (Array.isArray(m) ? m : m ? [m] : []).forEach((mm: any) => { mm.map?.dispose?.(); mm.dispose?.(); });
        });
        envTex.dispose(); pmrem.dispose(); shadowTex.dispose();
        renderer.dispose();
      };
    };

    // Lazy boot when near viewport
    const pre = new IntersectionObserver(([en]) => {
      if (en.isIntersecting) { pre.disconnect(); boot().catch(() => setFailed(true)); }
    }, { rootMargin: '400px 0px' });
    pre.observe(wrap);

    return () => { cancelled = true; pre.disconnect(); cleanup?.(); };
  }, []);

  return (
    <div ref={wrapRef} className="campus-map">
      {!failed ? <canvas ref={canvasRef} aria-label="Interactive 3D map of campuses UniNest covers" role="img" /> : null}
      <div className="campus-labels">
        {CAMPUSES.map((c, i) => (
          <button
            key={c.code}
            ref={(el) => { labelsRef.current[i] = el; }}
            type="button"
            className={`campus-label ${hovered === i ? 'is-hover' : ''} ${failed ? 'is-static' : ''}`}
            onClick={() => router.push(`/search?location=${encodeURIComponent(c.code)}`)}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="code">{c.code}</span>
            <span className="name">{c.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
