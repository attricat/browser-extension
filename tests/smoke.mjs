import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { cpSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const root = mkdtempSync(tmpdir() + '/attricat-'),
  extension = root + '/extension';
cpSync('dist/chromium', extension, { recursive: true });
// Headless Chromium cannot accept an OS permission prompt. Pre-grant loopback hosts.
const manifest = JSON.parse(readFileSync(extension + '/manifest.json'));
manifest.host_permissions = ['http://127.0.0.1/*', 'http://localhost/*'];
writeFileSync(extension + '/manifest.json', JSON.stringify(manifest));
const blueprint = {
  id: randomUUID(),
  name: 'Article',
  code: 'article',
  version: 1,
  record_schema: { required: ['subject'] },
  views: {
    quick_create: { fields: ['subject', 'link', 'notes'] },
    dropdown_option: { fields: ['subject'] },
  },
};
const attributes = [
  { code: 'subject', name: 'Subject', value_type: 'string' },
  { code: 'link', name: 'Link', value_type: 'string', value_schema: { format: 'uri' } },
  { code: 'notes', name: 'Notes', value_type: 'string' },
  {
    code: 'photo',
    name: 'Photo',
    value_type: 'file',
    file_policy: { cardinality: 'many', image_only: true, allowed_extensions: [] },
  },
];
const sharing = { ...blueprint, id: randomUUID(), code: 'captures', name: 'Shared captures' };
const recordId = randomUUID(),
  sharedId = randomUUID(),
  target = randomUUID();
attributes.push({
  code: 'parent',
  name: 'Parent',
  value_type: 'relationship',
  target_blueprint_code: 'article',
});
const writes = [],
  uploads = [],
  requests = [];
const userId = randomUUID(),
  workspaceId = randomUUID();
let workspace = workspaceId;
const server = createServer(async (req, res) => {
  if (req.url.startsWith('/article')) {
    res.setHeader('content-type', 'text/html');
    return res.end('<title>Page title</title><h1>Example article</h1><p>Example paragraph</p>');
  }
  if (req.url === '/catalog/') return res.end('Sign in');
  if (req.url === `/catalog/records/${recordId}`) return res.end('Article');
  if (req.url === '/favicon.ico') return res.end();
  requests.push(req.url);
  assert.equal(req.headers.authorization, undefined);
  if (!req.headers.cookie?.includes('attricat_session=fixture')) {
    res.statusCode = 401;
    return res.end('{}');
  }
  if (req.method === 'POST') assert.equal(req.headers['x-attricat-csrf'], 'fixture-csrf');
  const send = (x) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(x));
  };
  switch (req.url) {
    case '/catalog/api/auth/session':
      return send({
        user_id: userId,
        workspace_id: workspace,
        workspace_name: 'Test',
        email: 'test@example.com',
        language: 'pl-PL',
      });
    case '/catalog/api/blueprints':
      return send([blueprint, sharing]);
    case '/catalog/api/blueprints/by-code/captures':
      return send({
        blueprint: sharing,
        attributes: ['name', 'configuration'].map((code) => ({ code, value_type: 'string' })),
      });
    case '/catalog/api/v1/records/search': {
      let data = '';
      for await (const chunk of req) data += chunk;
      return send({
        items:
          JSON.parse(data).blueprint.code === 'captures'
            ? [{ id: sharedId, display: { default: 'Shared article capture' } }]
            : [{ id: target, display: { default: 'Existing article' } }],
      });
    }
    case '/catalog/api/v1/records/' + sharedId:
      return send({ blueprint: { blueprint: sharing }, values: writes.at(-1).values });
    case '/catalog/api/blueprints/by-code/article':
      return send({ blueprint, attributes });
    case '/catalog/api/v1/records': {
      let data = '';
      for await (const chunk of req) data += chunk;
      writes.push(JSON.parse(data));
      return send({ id: recordId });
    }
    default:
      if (req.url.endsWith('staged-uploads')) {
        for await (const chunk of req) uploads.push(chunk);
        return send({ files: [{ id: randomUUID() }] });
      }
      return send([]);
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const host = `http://127.0.0.1:${server.address().port}`;
let ctx, popup;
try {
  ctx = await chromium.launchPersistentContext(root + '/profile', {
    executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
    headless: true,
    args: [
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  ctx.setDefaultTimeout(5000);
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  const source = ctx.pages()[0];
  await source.goto(host + '/article?secret=test');
  async function open() {
    popup = await ctx.newPage();
    popup.on('pageerror', (e) => console.error(e.message.slice(0, 200)));
    await popup.emulateMedia({ colorScheme: 'dark' });
    await popup.setViewportSize({ width: 800, height: 580 });
    await source.bringToFront();
    await popup.goto(`chrome-extension://${id}/popup.html`);
  }
  await open();
  const button = (name) => popup.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const field = (name) => popup.getByLabel(name, { exact: name !== 'Attricat URL' });
  const switchLanguage = (lang) => popup.locator('select').first().selectOption(lang);
  await popup.waitForFunction(
    (width) => document.body.offsetWidth === width / 2,
    await source.evaluate(() => window.innerWidth),
  );
  await switchLanguage('pl');
  await button('Otwórz Attricat').waitFor();
  await switchLanguage('en');
  await field('Attricat URL').fill(host + '/catalog');
  assert.equal(requests.length, 0);
  const opened = ctx.waitForEvent('page');
  await click('Open Attricat');
  const instanceTab = await opened;
  await instanceTab.waitForURL(host + '/catalog/');
  await popup.close();
  assert.equal(requests.length, 0);
  assert.equal(source.url(), host + '/article?secret=test');
  await open();
  await button('Sign in to Attricat').waitFor();
  await popup.close();
  await ctx.addCookies([
    { name: 'attricat_session', value: 'fixture', url: host, httpOnly: true, sameSite: 'Lax' },
    { name: 'attricat_csrf', value: 'fixture-csrf', url: host, sameSite: 'Lax' },
  ]);
  await open();
  await field('Blueprint').click();
  await popup.getByRole('option', { name: 'Article' }).click();
  await field('Subject').waitFor();
  await click('Field settings · Notes');
  await popup.locator('select').first().selectOption('css');
  await field('CSS selector').fill('p');
  await click('Apply to this field');
  await popup.waitForFunction(
    () => document.querySelector('[aria-label="Notes"]')?.value === 'Example paragraph',
  );
  await field('Link').fill('https://example.org/only-here');
  await popup.close();
  await source.goto(host.replace('127.0.0.1', 'localhost') + '/article/other');
  await open();
  await field('Notes').waitFor();
  assert.equal(await field('Notes').inputValue(), '');
  await popup.close();
  await source.goto(host + '/article/next');
  await open();
  await field('Subject').waitFor();
  assert.equal(await field('Link').inputValue(), host + '/article/next');
  assert.equal(await field('Notes').inputValue(), 'Example paragraph');
  assert.equal(await field('Blueprint').count(), 0);
  const linked = ctx.waitForEvent('page');
  await popup.getByRole('link', { name: new URL(host).host }).click();
  const linkedTab = await linked;
  await linkedTab.waitForURL(host + '/catalog/');
  await linkedTab.close();
  await click('Change blueprint');
  await field('Blueprint').waitFor();
  await popup.close();
  await source.goto(host + '/article?secret=test');
  await open();
  await field('Subject').waitFor();
  assert.equal(await field('Link').inputValue(), 'https://example.org/only-here');
  await click('Create record');
  assert.equal(writes.length, 0);
  await click('Save as capture');
  await field('Capture name').fill('Articles');
  const selects = popup.locator('select');
  await selects.nth(0).selectOption('title');
  await selects.nth(2).selectOption('css');
  await field('CSS selector').fill('p');
  await click('Save capture');
  await popup.waitForFunction(
    () => document.querySelector('[aria-label="Subject"]')?.value === 'Page title',
  );
  assert.equal(await field('Notes').inputValue(), 'Example paragraph');
  if (process.env.PREVIEW) await popup.screenshot({ path: process.env.PREVIEW });
  await field('Subject').fill('Edited title');
  await popup.close();
  await open();
  await field('Subject').waitFor();
  assert.equal(await field('Subject').inputValue(), 'Edited title');
  await field('Add field').click();
  await popup.getByRole('option', { name: 'Photo' }).click();
  await popup.locator('input[type=file]').setInputFiles('icons/48.png');
  await popup.getByText('48.png').waitFor();
  await field('Add field').click();
  await popup.getByRole('option', { name: 'Parent' }).click();
  await click('Existing article');
  await click('Create record');
  await popup.getByText('Record created', { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].values[0].value, 'Edited title');
  assert.equal(writes[0].files.length, 1);
  assert.equal(writes[0].values.at(-1).target_record_id, target);
  assert.ok(uploads.length);
  const recordOpened = ctx.waitForEvent('page');
  await click('Open record');
  const recordTab = await recordOpened;
  await recordTab.waitForURL(`${host}/catalog/records/${recordId}`);
  assert.equal(source.url(), host + '/article?secret=test');
  await recordTab.close();
  await source.bringToFront();
  await click('Create another');
  await field('Subject').waitFor();
  assert.equal(await field('Subject').inputValue(), 'Page title');
  await click('Settings');
  await switchLanguage('auto');
  await button('Rozłącz lub zmień instancję').waitFor();
  assert.equal(await popup.locator('html').getAttribute('lang'), 'pl');
  await switchLanguage('en');
  await field('Sharing blueprint').click();
  await popup.getByRole('option', { name: 'Shared captures' }).click();
  await click('Share · Articles');
  await popup.getByText('Shared with workspace').waitFor();
  assert.equal(writes.length, 2);
  assert.ok(!JSON.stringify(writes[1]).includes('Edited title'));
  await click('Search');
  await click('Shared article capture');
  await click('Save local copy');
  await field('Subject').waitFor();
  workspace = randomUUID();
  await click('Create record');
  await popup.getByText('Account or workspace changed. Reopen the clipper.').waitFor();
  assert.equal(writes.length, 2);
  console.log(
    'PASS: URL-only setup, locale detection and switching, domain source defaults, session sign-in, CSRF, workspace switch, required validation, saved mapping, extraction, URL redaction, draft, file upload, relationships, create and shared captures',
  );
} catch (e) {
  console.error(
    await popup
      ?.locator('body')
      .innerText({ timeout: 500 })
      .catch(() => ''),
  );
  throw e;
} finally {
  await ctx?.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
