import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, LinearProgress, ThemeProvider, useMediaQuery } from '@mui/material';
import { call, get, ext } from './browser.ts';
import type { Identity } from './model.ts';
import { language, theme } from './ui.tsx';
import { Connect } from './setup.tsx';
import { Workspace } from './workspace.tsx';
import './popup.css';
function Popup() {
  const [account, setAccount] = useState<Identity | null>(),
    [base, address] = useState(''),
    [error, fail] = useState('');
  useEffect(() => {
    void get<string>('base', ext.storage.local)
      .then(async (saved) => {
        address(saved ?? '');
        setAccount((await call('identity')) ?? null);
      })
      .catch((e) => {
        fail(e.message);
        setAccount(null);
      });
  }, []);
  language(account?.user.language);
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  const mode = account?.user.color_mode ?? (dark ? 'dark' : 'light');
  const design = useMemo(() => theme(mode), [mode]);
  return (
    <ThemeProvider theme={design}>
      <CssBaseline enableColorScheme />
      {account === undefined ? (
        <LinearProgress />
      ) : account ? (
        <Workspace
          account={account}
          disconnect={() => {
            fail('');
            address(account.base);
            setAccount(null);
          }}
        />
      ) : (
        <>
          <header className="row">
            <img src={mode === 'dark' ? 'mark-dark.svg' : 'mark.svg'} alt="" width="28" />
            <strong>Attricat Web Clipper</strong>
          </header>
          <main>
            <Connect initial={base} initialError={error} connected={setAccount} />
          </main>
        </>
      )}
    </ThemeProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Popup />);
