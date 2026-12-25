// npm run check: abre la página en Chrome invisible, guarda una captura
// y lista los errores de consola. Sale con código 1 si hay errores.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';

const URL = 'http://localhost:5173/';
const SHOT = 'captures/check.png';

async function serverUp() {
  try { return (await fetch(URL)).ok; } catch { return false; }
}

let tempServer = null;
if (!(await serverUp())) {
  console.log('Servidor apagado: levanto uno temporal…');
  tempServer = spawn('npx', ['vite', '--port', '5173', '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 250));
}

const problems = [];
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`consola: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`excepción: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`petición fallida: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });

  await page.goto(URL, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 15000 });
  } catch {
    problems.push('la escena no marcó window.__sceneReady en 15 s');
  }
  await page.waitForTimeout(800);
  await mkdir('captures', { recursive: true });
  await page.screenshot({ path: SHOT });
  console.log(`Captura: ${SHOT}`);
} finally {
  await browser.close();
  tempServer?.kill();
}

if (problems.length) {
  console.log(`\n✗ ${problems.length} problema(s):`);
  for (const p of problems) console.log('  - ' + p);
  process.exit(1);
}
console.log('✓ Sin errores de consola');
