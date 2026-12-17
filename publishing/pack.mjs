import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import pkg from '../package.json' with { type: 'json' };

const dir = 'dist/release';
mkdirSync(dir, { recursive: true });
const checksums = [];
function packageFile(target, sources) {
  const name = `attricat-${target}-${pkg.version}.zip`;
  const archive = `${dir}/${name}`;
  rmSync(archive, { force: true });
  if (target === 'store')
    execFileSync('zip', ['-qr', `../release/${name}`, '.'], { cwd: 'dist/store' });
  else if (sources) execFileSync('zip', ['-qr', archive, ...sources]);
  else cpSync(`dist/attricat-${target}.zip`, archive);
  execFileSync('unzip', ['-tq', archive]);
  const hash = createHash('sha256').update(readFileSync(archive)).digest('hex');
  checksums.push(`${hash}  ${name}`);
  console.log(archive);
}
for (const target of ['chromium', 'firefox']) {
  const manifest = JSON.parse(
    execFileSync('unzip', ['-p', `dist/attricat-${target}.zip`, 'manifest.json']),
  );
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.host_permissions, undefined);
  packageFile(target);
}
for (const locale of ['en', 'pl']) {
  const summary = JSON.parse(readFileSync(`_locales/${locale}/messages.json`)).description.message;
  assert.ok(summary.length <= 132);
  writeFileSync(`dist/store/summary-${locale}.txt`, summary + '\n');
  for (const n of [1, 2, 3]) checkImage(`${locale}-${n}`, 1280, 800);
}
function checkImage(name, w, h) {
  const data = readFileSync(`dist/store/images/${name}.png`);
  assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h]);
}
checkImage('small', 440, 280);
checkImage('marquee', 1400, 560);
for (const n of [32, 64, 128]) cpSync(`icons/${n}.png`, `dist/store/images/icon-${n}.png`);
for (const file of ['en.txt', 'pl.txt', 'privacy.md', 'submission.md'])
  cpSync(`publishing/${file}`, `dist/store/${file}`);
packageFile('source', [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'build.mjs',
  'src',
  'design',
  '_locales',
  'icons',
  'popup.html',
  'README.md',
  'tests',
  'publishing',
]);
packageFile('store');
writeFileSync(`${dir}/SHA256SUMS`, checksums.join('\n') + '\n');
