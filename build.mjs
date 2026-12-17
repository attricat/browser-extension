import { build } from 'esbuild';
import { cpSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };
const icons = Object.fromEntries([16, 32, 48, 64, 128].map((s) => [s, `icons/${s}.png`]));
for (const target of ['chromium', 'firefox']) {
  const ff = target === 'firefox',
    outdir = `dist/${target}`;
  rmSync(outdir, { recursive: true, force: true });
  await build({
    entryPoints: ['src/popup.tsx', 'src/background.ts'],
    bundle: true,
    outdir,
    minify: true,
    legalComments: 'eof',
    target: ['chrome120', 'firefox140'],
    loader: { '.woff2': 'file' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  cpSync('icons', `${outdir}/icons`, { recursive: true });
  cpSync('node_modules/lucide-react/LICENSE', `${outdir}/Lucide-LICENSE.txt`);
  cpSync('node_modules/@fontsource-variable/inter/LICENSE', `${outdir}/Inter-LICENSE.txt`);
  for (const logo of ['mark', 'mark-dark'])
    cpSync(`design/assets/logos/${logo}.svg`, `${outdir}/${logo}.svg`);
  cpSync('popup.html', `${outdir}/popup.html`);
  cpSync('_locales', `${outdir}/_locales`, { recursive: true });
  const manifest = {
    manifest_version: 3,
    name: 'Attricat Web Clipper',
    version: pkg.version,
    default_locale: 'en',
    description: '__MSG_description__',
    icons,
    action: { default_popup: 'popup.html', default_icon: icons },
    permissions: ['activeTab', 'scripting', 'storage', 'alarms', 'cookies'],
    optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
    background: ff ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
    ...(ff
      ? {
          browser_specific_settings: {
            gecko: {
              id: '{c319281d-ea4c-42d4-8bf6-46f41f46abc4}',
              strict_min_version: '142.0',
              data_collection_permissions: {
                required: ['websiteContent', 'websiteActivity', 'authenticationInfo'],
              },
            },
          },
        }
      : { minimum_chrome_version: '120' }),
  };
  writeFileSync(`${outdir}/manifest.json`, JSON.stringify(manifest, null, 2));
  const archive = `attricat-${target}.zip`;
  rmSync(`dist/${archive}`, { force: true });
  execFileSync('zip', ['-qr', `../${archive}`, '.'], { cwd: outdir });
}
