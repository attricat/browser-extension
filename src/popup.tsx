import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, LinearProgress, ThemeProvider, useMediaQuery } from '@mui/material';
import { call, get, set, ext } from './browser.ts';
import type { Identity } from './model.ts';
import { language, Pick, t, theme } from './ui.tsx';
import { Connect } from './setup.tsx';
import { Workspace } from './workspace.tsx';
import './popup.css';

// CSS viewport units refer to the popup itself, not the page behind it.
async function sizePopup() {
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) return;
  const width = await ext.scripting
    .executeScript({ target: { tabId: tab.id }, func: () => window.innerWidth })
    .then(([frame]) => frame?.result)
    .catch(async () => tab.width || (await ext.windows.getCurrent()).width);
  if (width) document.documentElement.style.setProperty('--popup-width', `${width / 2}px`);
}

function Popup() {
  const [account, setAccount] = useState<Identity | null>(),
    [base, address] = useState(''),
    [preference, selectLanguage] = useState('auto'),
    [error, fail] = useState('');
  useEffect(() => {
    void sizePopup().catch(() => undefined);
    void Promise.all([
      get<string>('base', ext.storage.local),
      get<string>('language', ext.storage.local),
    ])
      .then(async ([saved, preferred]) => {
        address(saved ?? '');
        if (preferred === 'en' || preferred === 'pl') selectLanguage(preferred);
        setAccount((await call('identity')) ?? null);
      })
      .catch((e) => {
        fail(e.message);
        setAccount(null);
      });
  }, []);
  const locale = language(preference === 'auto' ? account?.user.language : preference);
  const switcher = (
    <Pick
      label={t('Language', 'Język')}
      value={preference}
      options={[
        ['auto', t('Automatic', 'Automatycznie')],
        ['en', 'English'],
        ['pl', 'Polski'],
      ]}
      onChange={(value) => {
        selectLanguage(value);
        void set('language', value, ext.storage.local);
      }}
    />
  );
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  const mode = account?.user.color_mode ?? (dark ? 'dark' : 'light');
  const design = useMemo(() => theme(mode, locale), [mode, locale]);
  return (
    <ThemeProvider theme={design}>
      <CssBaseline enableColorScheme />
      {account === undefined ? (
        <LinearProgress />
      ) : account ? (
        <Workspace
          account={account}
          locale={locale}
          switcher={switcher}
          disconnect={() => {
            fail('');
            address('');
            setAccount(null);
          }}
        />
      ) : (
        <>
          <header className="row">
            <img src={mode === 'dark' ? 'mark-dark.svg' : 'mark.svg'} alt="" width="28" />
            <strong>Attricat Web Clipper</strong>
          </header>
          <main className="stack">
            <Connect initial={base} initialError={error} connected={setAccount} />
            {switcher}
          </main>
        </>
      )}
    </ThemeProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Popup />);
