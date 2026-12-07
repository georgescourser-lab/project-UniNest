// Copies the Next.js design system (src/app/globals.css) into the static
// marketplace page's stylesheet so both surfaces share one source of truth.
// Run: npm run sync:css   (also runs automatically before dev/build)
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const out =
  '/* GENERATED from src/app/globals.css by scripts/sync-marketplace-css.mjs — do not edit by hand. */\n' +
  src.replace(/^@import\s+["']tailwindcss["'];?\s*$/m, '');
writeFileSync(new URL('../public/css/uninest-2026.css', import.meta.url), out);
console.log('✓ public/css/uninest-2026.css synced');

// Same for the WebGL topographic engine: src/lib/topo.js → public/js/uninest-topo.js (classic script).
const topo = readFileSync(new URL('../src/lib/topo.js', import.meta.url), 'utf8');
const topoOut =
  '/* GENERATED from src/lib/topo.js by scripts/sync-marketplace-css.mjs — do not edit by hand. */\n(function () {\n' +
  topo.replace(/^export\s+(default\s+)?/gm, '') +
  '\nwindow.UniTopo = { createTopo: createTopo };\n})();\n';
writeFileSync(new URL('../public/js/uninest-topo.js', import.meta.url), topoOut);
console.log('✓ public/js/uninest-topo.js synced');
