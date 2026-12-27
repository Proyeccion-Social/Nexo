import { openWeek, REAL_WEEK, test } from './support.mjs';
for (let k = 0; k < 8; k++) test(`cuadro ${k}`, async ({ playwright, channel, baseURL, request }) => {
  const browser = await playwright.chromium.launch({ channel, args: ['--blink-settings=minimumFontSize=14'] });
  const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    window.log = []; let last = '';
    const look = () => {
      const c = document.querySelector('[data-calendar]');
      if (c) {
        const out = [];
        for (const label of c.querySelectorAll('button[data-motion=class], button[data-motion=class] *')) {
          const b = label.getBoundingClientRect(); let scrolls = false;
          for (let h = label.parentElement; h && h !== document.documentElement; h = h.parentElement) {
            const o = getComputedStyle(h).overflowY; if (o === 'auto' || o === 'scroll') scrolls = true;
            const f = h.getBoundingClientRect();
            if (!scrolls && ['hidden', 'clip'].includes(o) && b.bottom > f.bottom + 2) { out.push(`${h.tagName}.${h.className.slice(0, 30)} ${Math.round(f.top)}-${Math.round(f.bottom)}`); }
          }
        }
        const s = `${c.clientHeight}/${c.scrollHeight} ${getComputedStyle(c).overflowY} n=${out.length} ${out[0] ?? ''}`;
        if (s !== last) { window.log.push(`${Math.round(performance.now())}: ${s}`); last = s; }
      }
      requestAnimationFrame(look);
    }; look();
  });
  await openWeek(page, request, REAL_WEEK);
  await page.waitForTimeout(900);
  console.log(k, JSON.stringify(await page.evaluate(() => window.log)));
  await browser.close();
});
