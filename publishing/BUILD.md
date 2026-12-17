# Build Attricat Web Clipper 0.1.0

The source archive includes the extension source, design assets, locale files and dependency lockfile. Build on Linux with Node.js 26.13.1, pnpm 12.5.1 and Info-ZIP `zip` 3.0 on PATH. The install step requires access to the npm registry.

From the extracted directory:

```sh
pnpm install --frozen-lockfile
pnpm build
```

Compare the extracted submission with `dist/firefox/` or `dist/chromium/`. Compare file contents, not ZIP timestamps. The build runs TypeScript checks and uses esbuild to bundle and minify local code and dependencies. It generates each manifest in build.mjs. No signing keys, account, running server or browser are needed to build.

Optional: `pnpm test` runs model tests. `CHROMIUM=/usr/bin/chromium pnpm smoke` runs an isolated Chromium test against a loopback fixture. The store artwork generator is not part of the extension build.
