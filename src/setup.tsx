import { useState } from 'react';
import { Button, TextField } from '@mui/material';
import { ArrowRight } from 'lucide-react';
import { call, ext } from './browser.ts';
import { grant, instance, type Identity } from './model.ts';
import { errorText, Primary, t } from './ui.tsx';

export function Connect({
  initial,
  initialError,
  connected,
}: {
  initial: string;
  initialError: string;
  connected: (i: Identity) => void;
}) {
  const [url, setUrl] = useState(initial),
    [error, fail] = useState(initialError),
    [busy, wait] = useState(false);
  const signIn = error.startsWith('401');
  async function proceed() {
    fail('');
    wait(true);
    try {
      let base: string;
      try {
        base = instance(url);
      } catch {
        throw Error(
          t(
            'Use your Attricat HTTPS address, without credentials or a query.',
            'Podaj adres HTTPS Attricat bez danych logowania i zapytania.',
          ),
        );
      }
      if (!(await ext.permissions.request({ origins: [grant(base)] })))
        throw Error(
          t(
            'Allow access to your Attricat site to continue.',
            'Zezwól na dostęp do witryny Attricat.',
          ),
        );
      connected(await call('connect', { base }));
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void proceed();
      }}
    >
      <div>
        <h1>{t('Where is your Attricat?', 'Gdzie jest Twój Attricat?')}</h1>
        <p>
          {t(
            'Enter your instance address, including any port or installation path. The clipper uses your existing sign-in on this site.',
            'Wpisz adres swojej instancji, w tym port lub ścieżkę instalacji. Rozszerzenie używa bieżącej sesji w tej witrynie.',
          )}
        </p>
      </div>
      <TextField
        autoFocus
        required
        disabled={busy}
        type="url"
        label={t('Attricat URL', 'Adres Attricat')}
        placeholder="https://catalog.example.org"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          fail('');
        }}
      />
      {error && <div role="alert">{errorText(error)}</div>}
      <div className="row end">
        {signIn && (
          <Button onClick={() => ext.tabs.create({ url: instance(url) + '/' })}>
            {t('Sign in to Attricat', 'Zaloguj się do Attricat')}
          </Button>
        )}
        <Primary type="submit" disabled={busy} endIcon={<ArrowRight />}>
          {signIn ? t('Retry', 'Ponów') : t('Connect', 'Połącz')}
        </Primary>
      </div>
    </form>
  );
}
