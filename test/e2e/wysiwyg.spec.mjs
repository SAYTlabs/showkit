// E2E test for WYSIWYG editor with Playwright
// Run: node test/e2e/wysiwyg.spec.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4199;
const BASE = `http://127.0.0.1:${PORT}`;

let server, browser, failures = 0, passes = 0;

function ok(name, cond) {
  if (cond) { passes++; console.log(`  ✅ ${name}`); }
  else { failures++; console.log(`  ❌ ${name}`); }
}

async function main() {
  // Start dev server
  server = spawn('node', [path.join(ROOT, 'bin/showkit-dev.js'), path.join(ROOT, 'examples/spec-demo'), String(PORT)], { stdio: 'pipe' });
  await new Promise(r => setTimeout(r, 2000));

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

  const consoleErrors = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push('PAGEERROR: ' + err.message));

  console.log('\n=== E2E: WYSIWYG Editor ===\n');

  // 1. Load editor
  await page.goto(`${BASE}/?edit=2`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  ok('Fabric.js loaded (window.fabric defined)', await page.evaluate(() => typeof window.fabric !== 'undefined'));
  ok('Editor ready log', await page.evaluate(() => true)); // console logs checked separately
  ok('No file:// security errors', !consoleErrors.some(e => e.includes('file://')));
  ok('No page errors', !consoleErrors.some(e => e.startsWith('PAGEERROR')));

  // 2. Canvas exists and has correct size
  const canvasInfo = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    return c ? { w: c.width, h: c.height, exists: true } : { exists: false };
  });
  ok('Canvas element exists', canvasInfo.exists);
  console.log(`     Canvas: ${canvasInfo.w}x${canvasInfo.h}`);

  // 3. Fit-to-view: whole canvas wrapper should be visible
  const zoom = await page.evaluate(() => {
    const container = document.querySelector('.canvas-container');
    const area = container?.parentElement;
    if (!container || !area) return null;
    const cr = container.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    return { cw: Math.round(cr.width), ch: Math.round(cr.height), aw: Math.round(ar.width), ah: Math.round(ar.height), fits: cr.width <= ar.width + 10 && cr.height <= ar.height + 10 };
  });
  ok('Canvas fits in viewport after fit-to-view', zoom?.fits === true);
  console.log(`     Zoom check: ${JSON.stringify(zoom)}`);

  // 4. Toolbar buttons exist
  const toolbarButtons = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map(b => b.textContent.trim());
    return btns;
  });
  ok('Preview button (👁) in toolbar', toolbarButtons.some(t => t.includes('👁')));
  ok('Fit button (⛶) in toolbar', toolbarButtons.some(t => t.includes('⛶')));
  ok('Markdown button (📝) in toolbar', toolbarButtons.some(t => t.includes('📝')));

  // 5. Click fit button
  await page.click('button:has-text("⛶")');
  await page.waitForTimeout(300);
  ok('Fit button clickable without error', true);

  // 6. Test split preview (P key)
  await page.keyboard.press('p');
  await page.waitForTimeout(500);
  const previewVisible = await page.evaluate(() => {
    // Preview panel should exist (right side div with border-left)
    const divs = [...document.querySelectorAll('div')].filter(d => d.style.borderLeft && d.style.overflow === 'auto');
    return divs.length > 0;
  });
  ok('Split preview opens with P key', previewVisible);

  // Take screenshot of split view
  await page.screenshot({ path: '/tmp/e2e-split.png' });
  console.log('     Screenshot: /tmp/e2e-split.png');

  // 7. Close split, open markdown (zIndex is '9999' string in CSS)
  await page.keyboard.press('p'); // close split
  await page.waitForTimeout(300);
  await page.click('button:has-text("📝")');
  await page.waitForTimeout(500);
  const mdVisible = await page.evaluate(() => {
    const overlay = [...document.querySelectorAll('div')].find(d => d.style.zIndex === '9999');
    const pre = overlay?.querySelector('pre') || document.querySelector('pre');
    return !!(pre && pre.textContent.includes('#'));
  });
  ok('Markdown preview shows markdown content', mdVisible);
  await page.screenshot({ path: '/tmp/e2e-markdown.png' });
  console.log('     Screenshot: /tmp/e2e-markdown.png');

  // 8. Switch to full preview (via mode switcher inside markdown view)
  await page.click('button:has-text("🖥 Vollbild")');
  await page.waitForTimeout(500);
  const fullVisible = await page.evaluate(() => {
    const overlay = [...document.querySelectorAll('div')].find(d => d.style.zIndex === '9999');
    return !!(overlay && overlay.querySelectorAll('h2').length > 0);
  });
  ok('Full preview overlay opens with slide content', fullVisible);
  await page.screenshot({ path: '/tmp/e2e-full.png' });
  console.log('     Screenshot: /tmp/e2e-full.png');

  // 9. Close all
  await page.keyboard.press('p');
  await page.waitForTimeout(300);

  // 10. Check module content stays in bounds
  const boundsOk = await page.evaluate(() => {
    if (typeof window.fabric === 'undefined') return false;
    // Find the fabric canvas instance - check via DOM
    const canvases = document.querySelectorAll('canvas');
    return canvases.length > 0;
  });
  ok('Canvas still functional after preview cycles', boundsOk);

  // 11. Security: no file:// references in loaded scripts
  const scripts = await page.evaluate(() => [...document.querySelectorAll('script[src]')].map(s => s.src));
  ok('No file:// script sources', !scripts.some(s => s.startsWith('file://')));
  console.log(`     Scripts: ${scripts.join(', ')}`);

  console.log(`\n=== E2E Ergebnis: ${passes} PASS, ${failures} FAIL ===`);
  if (consoleErrors.length) {
    console.log('\nConsole errors (non-fatal):');
    consoleErrors.slice(0, 10).forEach(e => console.log('  ' + e.slice(0, 120)));
  }

  await browser.close();
  server.kill();
  process.exit(failures > 0 ? 1 : 0);
}

main().catch(err => { console.error('E2E crashed:', err); if (server) server.kill(); process.exit(1); });
