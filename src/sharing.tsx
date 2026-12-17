import { useState } from 'react';
import { Button, TextField } from '@mui/material';
import { call } from './browser.ts';
import { template, type Target, type Template } from './model.ts';
import { Finder, Primary, t, type Report } from './ui.tsx';
export function Sharing({
  scope,
  options,
  code,
  configure,
  capture,
  install,
  report,
}: {
  scope: string;
  options: [string, string][];
  code: string;
  configure: (s: string) => void;
  capture?: Template;
  install: (s: Template) => void;
  report: Report;
}) {
  const [query, search] = useState(''),
    [results, list] = useState<Target[]>([]),
    [busy, wait] = useState(false),
    [review, show] = useState<Template>(),
    [message, notify] = useState('');
  async function run(fn: () => Promise<void>) {
    wait(true);
    notify('');
    try {
      await fn();
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack">
      <h2>{t('Workspace captures', 'Szablony przestrzeni')}</h2>
      <small>
        {t(
          'Choose a separate blueprint with two text fields: name and configuration. Your team gets a copy of the capture, including fixed values and selectors. Your draft stays private.',
          'Wybierz osobny schemat z dwoma polami tekstowymi: name i configuration. Zespół otrzyma kopię szablonu ze stałymi wartościami i selektorami. Szkic pozostanie prywatny.',
        )}
      </small>
      <Finder
        options={options}
        label={t('Sharing blueprint', 'Schemat udostępniania')}
        value={code}
        onChange={(v) => {
          configure(v);
          list([]);
          show(undefined);
        }}
      />
      {code && (
        <>
          {capture && (
            <Button
              disabled={busy}
              variant="outlined"
              onClick={() =>
                run(async () => {
                  await call('share', { code, capture }, scope);
                  notify(t('Shared with workspace', 'Udostępniono'));
                })
              }
            >
              {t('Share', 'Udostępnij')} · {capture.name}
            </Button>
          )}
          <div className="row">
            <TextField
              fullWidth
              label={t('Find captures', 'Znajdź szablony')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <Button
              disabled={busy}
              onClick={() => run(async () => list(await call('search', { query, code }, scope)))}
            >
              {t('Search', 'Szukaj')}
            </Button>
          </div>
          {message && <small role="status">{message}</small>}
          {results.map((r) => (
            <Button
              disabled={busy}
              key={r.id}
              onClick={() =>
                run(async () => show(template.parse(await call('load', { id: r.id, code }, scope))))
              }
            >
              {r.label}
            </Button>
          ))}
          {review && (
            <>
              <strong>
                {review.name} · {review.blueprint} · {review.host}
              </strong>
              <pre>{JSON.stringify(review.rules, null, 2)}</pre>
              <Primary
                onClick={() => {
                  install({ ...review, id: crypto.randomUUID() });
                  show(undefined);
                }}
              >
                {t('Save local copy', 'Zapisz lokalną kopię')}
              </Primary>
            </>
          )}
        </>
      )}
    </div>
  );
}
