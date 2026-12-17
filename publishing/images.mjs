// Render the built popup against a fictional supplier and an isolated Attricat fixture.
import { chromium } from 'playwright-core';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { supplierPage, promotion } from './artwork.mjs';

const root = mkdtempSync(tmpdir() + '/attricat-store-');
const extension = `${root}/extension`;
const output = 'dist/store/images';
rmSync('dist/store', { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync('dist/chromium', extension, { recursive: true });
const base = 'https://catalog.example';
const supplier = 'axial.example';
const number = '6205-2RS';
// Only the disposable browser profile gets these pre-granted permissions.
const manifest = JSON.parse(readFileSync(`${extension}/manifest.json`));
manifest.host_permissions = [`${base}/*`, `https://${supplier}/*`];
writeFileSync(`${extension}/manifest.json`, JSON.stringify(manifest));
const png = (data) => `data:image/png;base64,${data.toString('base64')}`;
const mark = `data:image/svg+xml;base64,${readFileSync('design/assets/logos/mark.svg').toString('base64')}`;
const browser = await chromium.launchPersistentContext(`${root}/profile`, {
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  headless: true,
  args: [
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
try {
  browser.setDefaultTimeout(8000);
  const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent('serviceworker'));
  const source = browser.pages()[0];
  const board = await browser.newPage();
  const popup = await browser.newPage();
  await popup.setViewportSize({ width: 800, height: 580 });
  const size = { width: 1280, height: 800 };
  await board.setViewportSize(size);
  await source.setViewportSize(size);
  const user = { user_id: randomUUID(), workspace_id: randomUUID(), email: 'editor@example.org' };
  const scope = JSON.stringify([base, user.workspace_id, user.user_id]);
  const id = randomUUID();
  let api, html;
  await browser.route(/^https:\/\//, (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === supplier)
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (url.origin === base) return route.fulfill({ json: api[url.pathname] ?? [] });
    return route.abort();
  });
  for (const language of ['en', 'pl']) {
    const t = (en, pl) => (language === 'en' ? en : pl);
    const title = t('Deep groove ball bearing', 'Łożysko kulkowe zwykłe');
    const labels = {
      title: t('Part name', 'Nazwa części'),
      sku: t('Part number', 'Numer części'),
      link: t('Supplier page', 'Strona dostawcy'),
      drawing: t('Technical drawing', 'Rysunek techniczny'),
    };
    const blueprint = {
      id,
      code: 'part',
      name: t('Spare part', 'Część zamienna'),
      version: 1,
      record_schema: { required: ['title'] },
    };
    const type = (field) => (field === 'drawing' ? 'file' : 'string');
    api = {
      '/api/auth/session': {
        ...user,
        workspace_name: t('Maintenance', 'Utrzymanie ruchu'),
        language,
      },
      '/api/blueprints': [blueprint],
      '/api/blueprints/by-code/part': {
        blueprint,
        attributes: Object.entries(labels).map(([code, name]) => ({
          name,
          code,
          value_type: type(code),
        })),
      },
    };
    html = supplierPage(t, title, number);
    await source.bringToFront();
    await source.goto(`https://${supplier}/${t('bearings', 'lozyska')}/${number}`);
    const backdrop = png(await source.screenshot());
    const drawing = await source.locator('figure').screenshot();
    for (const [index, fields] of [
      ['1', ['title', 'sku', 'link']],
      ['2', ['sku', 'title']],
      ['3', ['title', 'drawing']],
    ]) {
      const cap = {
        id: randomUUID(),
        name: t('Axial catalog', 'Katalog Axial'),
        host: supplier,
        blueprint: blueprint.code,
        version: 1,
        rules: fields.map((field) => ({
          field,
          type: type(field),
          source: { title: 'title', sku: 'css', link: 'url', drawing: 'manual' }[field],
          param: field === 'sku' ? '#sku' : '',
          attribute: '',
        })),
      };
      await popup.goto('about:blank');
      await worker.evaluate(
        async (data) => {
          await chrome.storage.session.clear();
          await chrome.storage.local.set(data);
        },
        { base, language, ['prefs:' + scope]: { captures: [cap], last: cap.id } },
      );
      await popup.emulateMedia({ colorScheme: index === '2' ? 'dark' : 'light' });
      await source.bringToFront();
      await popup.goto(new URL('/popup.html', worker.url()).href);
      await popup
        .getByRole('button', { name: t('Create record', 'Utwórz rekord'), exact: true })
        .waitFor();
      assert.equal(await popup.getByLabel(labels.title, { exact: true }).inputValue(), title);
      if (fields.includes('sku'))
        assert.equal(await popup.getByLabel(labels.sku, { exact: true }).inputValue(), number);
      if (index === '2')
        await popup
          .getByRole('button', {
            name: t('Field settings · Part number', 'Ustawienia pola · Numer części'),
          })
          .click();
      if (index === '3') {
        await popup
          .locator('input[type=file]')
          .setInputFiles({ name: `${number}.png`, mimeType: 'image/png', buffer: drawing });
        await popup.locator('.thumb').waitFor();
      }
      await popup.mouse.move(790, 575);
      await popup.evaluate(() => document.fonts.ready);
      const shot = png(await popup.locator('#root').screenshot({ animations: 'disabled' }));
      await board.setContent(
        `<style>body{margin:0;background:url(${backdrop})}img{position:absolute;top:106px;right:36px;border-radius:12px;box-shadow:0 12px 50px #00244344,0 0 0 1px #132f4326}</style><img src="${shot}">`,
      );
      await board.screenshot({ path: `${output}/${language}-${index}.png` });
    }
  }
  for (const [name, width, height] of [
    ['small', 440, 280],
    ['marquee', 1400, 560],
  ]) {
    await board.setViewportSize({ width, height });
    await board.setContent(promotion(mark));
    await board.screenshot({ path: `${output}/${name}.png` });
  }
} finally {
  await browser.close();
  rmSync(root, { recursive: true, force: true });
}
