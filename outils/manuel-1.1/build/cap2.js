const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('file:///mnt/project-files/nexus/nexus-v1.1.html'); await page.waitForFunction(() => X.persist !== null);
  await page.click('#modes button[data-mode=tools]');
  await page.selectOption('#tTool', 'convert_units');
  await page.fill('#tArgs', '{"value": "5", "from": "km", "to": "mi"}'); await page.click('#tCall'); await page.waitForTimeout(1200);
  await page.screenshot({ path: '/root/work/cap/shots/32-outil-invalide.png' });
  await page.fill('#tArgs', '{"value": 5, "from": "km", "to": "mi"}'); await page.click('#tCall'); await page.waitForTimeout(1200);
  await page.screenshot({ path: '/root/work/cap/shots/33-outil-corrige.png' });
  await browser.close();
})();
