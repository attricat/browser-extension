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
  const opening = !initial || url.trim().replace(/\/+$/, '') !== initial;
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
            'Enter an HTTPS address without a username, password, query (?) or fragment (#).',
            'Podaj adres HTTPS bez loginu, hasła, parametrów (?) ani fragmentu (#).',
          ),
        );
      }
      if (opening) {
        await call('openInstance', { base });
        return;
      }
      if (!(await ext.permissions.request({ origins: [grant(base)] })))
        throw Error(
          t(
            'Allow access to your Attricat site to continue.',
            'Zezwól na dostęp do witryny Attricat.',
          ),
        );
      const account = await call('identity');
      if (!account) throw Error(t('Reopen the clipper.', 'Otwórz rozszerzenie ponownie.'));
      connected(account);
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
        <h1>{t('Connect to Attricat', 'Połącz z Attricat')}</h1>
        <p>
          {opening
            ? t(
                'Enter your Attricat URL. When the new tab opens, sign in and reopen the clipper.',
                'Wpisz adres Attricat. Zaloguj się w nowej karcie i ponownie otwórz rozszerzenie.',
              )
            : t(
                'After signing in, allow the clipper to access your Attricat site.',
                'Po zalogowaniu zezwól rozszerzeniu na dostęp do witryny Attricat.',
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
          {opening
            ? t('Open Attricat', 'Otwórz Attricat')
            : signIn
              ? t('Retry', 'Ponów')
              : t('Connect', 'Połącz')}
        </Primary>
      </div>
    </form>
  );
}
