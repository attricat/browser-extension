import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, LinearProgress, TextField } from '@mui/material';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { call, documentKey, ext, get, set, type Library } from './browser.ts';
import {
  editable,
  MAX_DRAFT,
  mapping,
  prepare,
  quick,
  repair,
  required,
  rule,
  sources,
  template,
  TTL,
  grant,
  pageUrl,
  type Attachment,
  type Definition,
  type Draft,
  type Identity,
  type Job,
  type Rule,
  type Target,
  type Template,
  type Value,
} from './model.ts';
import { active, readPage, type Page, type Result } from './page.ts';
import { errorText, Finder, Icon, Primary, t } from './ui.tsx';
import { Mapping, problem, Relationships, Scalar, sourceName } from './fields.tsx';
import { Files } from './files.tsx';
import { Sharing } from './sharing.tsx';

type Prefs = { captures: Template[]; last?: string; lastBlueprint?: string; shared?: string };
type Form = { d: Definition; draft: Draft; results: Record<string, Result> };
const empty: Prefs = { captures: [] };
function validSource(r: Rule) {
  return (
    sources(r.type).includes(r.source) &&
    (!['css', 'attribute', 'image'].includes(r.source) || !!r.param.trim()) &&
    (r.source !== 'attribute' || !!r.attribute.trim())
  );
}
export function Workspace({
  account,
  disconnect,
  locale,
  switcher,
}: {
  account: Identity;
  disconnect: () => void;
  locale: 'en' | 'pl';
  switcher: ReactNode;
}) {
  const { scope, base, user } = account,
    localKey = 'prefs:' + scope;
  const [page, setPage] = useState<Page>(),
    [prefs, settings] = useState<Prefs>(empty),
    [library, catalog] = useState<Library>({ list: [], lexicon: {} }),
    [form, render] = useState<Form>(),
    [job, status] = useState<Job>(),
    [busy, wait] = useState(true),
    [error, fail] = useState(''),
    [config, configure] = useState(false),
    [editing, edit] = useState(false),
    [errors, invalid] = useState<string[]>([]),
    [mapped, map] = useState('');
  const overrides = useRef<Rule[]>([]),
    key = useRef(''),
    revision = useRef(0);
  const translate = (s: string) =>
    s.replace(/\{\{([^{}]+)\}\}/g, (_, k: string) =>
      Object.hasOwn(library.lexicon, k.trim()) ? library.lexicon[k.trim()] : k.trim(),
    );
  const options = library.list.map((b): [string, string] => [b.code, translate(b.name)]);
  const report = (e: unknown) => {
    fail(errorText(e));
    requestAnimationFrame(() =>
      document.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' }),
    );
  };
  const persist = (p: Prefs) => {
    settings(p);
    void set(localKey, p, ext.storage.local).catch(report);
  };
  const discard = () =>
    !form?.draft.changed.length || confirm(t('Discard your changes?', 'Odrzucić zmiany?'));
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  function save(f: Form) {
    const draft = { ...f.draft, time: Date.now() };
    if (new Blob([JSON.stringify(draft)]).size > MAX_DRAFT) {
      report(
        t(
          'Draft too large. Remove a file or crop the screenshot.',
          'Szkic jest zbyt duży. Usuń plik lub przytnij zrzut.',
        ),
      );
      return false;
    }
    revision.current++;
    render({ ...f, draft });
    void set(key.current, draft).catch(report);
    return true;
  }
  function write(draft: Draft) {
    if (form) save({ ...form, draft });
  }
  function value(field: string, v: Value) {
    if (!form) return;
    const { draft } = form;
    if (job?.state === 'error') void ext.storage.session.remove(key.current + ':job');
    write({
      ...draft,
      values: { ...draft.values, [field]: v },
      changed: [...new Set([...draft.changed, field])],
    });
    invalid(errors.filter((e) => e !== field));
  }
  function update(capture: Template) {
    if (form) write({ ...form.draft, capture });
  }
  function sourceKey(p: Page, blueprint: string, captureId?: string) {
    return 'sources:' + JSON.stringify([scope, new URL(p.url).hostname, blueprint, captureId]);
  }
  function remember(field: string, item?: Rule) {
    if (!page || !d || editing) return;
    if (item && (!mapping.safeParse(item).success || !validSource(item))) return;
    const rules = overrides.current.filter((r) => r.field !== field);
    if (item) rules.push(item);
    overrides.current = rules;
    const k = sourceKey(page, d.blueprint.id, saved?.id);
    void (rules.length ? set(k, rules, ext.storage.local) : ext.storage.local.remove(k)).catch(
      report,
    );
  }
  async function open(code: string, p: Page, capture?: Template, restore?: Draft) {
    const d = await call('definition', { code }, scope);
    if (d.owner)
      throw Error(
        t(
          'Create this record from its parent record in Attricat.',
          'Utwórz ten rekord w rekordzie nadrzędnym w Attricat.',
        ),
      );
    let original = capture ?? quick(d);
    const k = sourceKey(p, d.blueprint.id, capture?.name ? capture.id : undefined);
    const remembered = (await get<Rule[]>(k, ext.storage.local)) ?? [];
    const attrs = editable(d);
    overrides.current = remembered.filter((r) =>
      attrs.some((a) => a.code === r.field && a.value_type === r.type),
    );
    // Drafts already have their own rules and values. Only seed fresh forms.
    if (!restore) {
      const rules = new Map(original.rules.map((r) => [r.field, r]));
      for (const r of overrides.current) rules.set(r.field, r);
      original = { ...original, rules: [...rules.values()] };
    }
    const current = repair(d, original);
    const changed =
      original.version !== current.version ||
      JSON.stringify(original.rules) !== JSON.stringify(current.rules);
    const results = await readPage(
      p,
      restore ? current.rules.filter((r) => r.type === 'file') : current.rules,
    );
    const values = Object.fromEntries(
      current.rules.map((r) => [
        r.field,
        restore?.values[r.field] ??
          (r.type === 'file' || r.type === 'relationship' ? [] : (results[r.field]?.text ?? '')),
      ]),
    );
    const draft = { capture: current, values, changed: restore?.changed ?? [], time: Date.now() };
    if (!save({ d, draft, results })) return;
    invalid([]);
    map('');
    edit(changed);
    if (changed)
      report(
        t(
          'The blueprint changed. Check the field sources and save the capture again.',
          'Schemat się zmienił. Sprawdź źródła pól i zapisz szablon ponownie.',
        ),
      );
  }
  async function start(lib: Library) {
    const pref = (await get<Prefs>(localKey, ext.storage.local)) ?? empty;
    settings(pref);
    let p: Page;
    try {
      p = await active();
    } catch {
      throw Error(
        t(
          'Open the clipper on an HTTP or HTTPS website.',
          'Otwórz rozszerzenie na stronie HTTP lub HTTPS.',
        ),
      );
    }
    setPage(p);
    const k = (key.current = await documentKey(scope, p.id, p.url));
    const previous = await get<Job>(k + ':job');
    if (previous && Date.now() - previous.time < TTL) {
      status(previous);
      if (previous.state !== 'error') return;
    } else await ext.storage.session.remove(k + ':job');
    const draft = await get<Draft>(k);
    if (draft && Date.now() - draft.time < TTL) {
      await open(draft.capture.blueprint, p, draft.capture, draft);
      return;
    }
    if (pref.lastBlueprint && lib.list.some((b) => b.code === pref.lastBlueprint)) {
      await open(pref.lastBlueprint, p);
      return;
    }
    const host = new URL(p.url).hostname;
    const eligible = pref.captures.filter((c) => !c.host || c.host === host);
    const best =
      eligible.find((c) => c.host === host && c.id === pref.last) ??
      eligible.find((c) => c.host === host) ??
      eligible.find((c) => c.id === pref.last) ??
      (eligible.length === 1 ? eligible[0] : undefined);
    if (best) await open(best.blueprint, p, best);
  }
  useEffect(() => {
    let cancelled = false;
    void run(async () => {
      const lib = await call('catalog', { locale }, scope);
      if (cancelled) return;
      catalog(lib);
      if (!page) await start(lib);
    });
    return () => {
      cancelled = true;
    };
  }, [locale]);
  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && key.current && changes[key.current + ':job'])
        status(changes[key.current + ':job'].newValue as Job | undefined);
    };
    ext.storage.onChanged.addListener(listener);
    return () => ext.storage.onChanged.removeListener(listener);
  }, []);
  useEffect(() => {
    if (job?.state !== 'saving') return;
    const timer = setTimeout(
      () => {
        status({ ...job, state: 'unknown' });
      },
      Math.max(0, job.time + 120000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [job]);
  const draft = form?.draft,
    capture = draft?.capture,
    d = form?.d;
  const saved = prefs.captures.find((c) => c.id === capture?.id);
  const attrs = d ? editable(d) : [],
    requiredFields = d ? required(d) : [];
  const available = attrs.filter((a) => !capture?.rules.some((r) => r.field === a.code));
  const blocked =
    d?.attributes.filter(
      (a) => requiredFields.includes(a.code) && a.value_type === 'owned_records',
    ) ?? [];
  function choose(code: string, cap?: Template) {
    if (!page || !discard()) return;
    void run(async () => {
      await ext.storage.session.remove(key.current + ':job');
      await open(code, page, cap);
      persist({ ...prefs, last: cap?.id, lastBlueprint: cap ? undefined : code });
    });
  }
  function remove() {
    if (!saved || !confirm(t('Delete this saved capture?', 'Usunąć zapisany szablon?'))) return;
    persist({
      ...prefs,
      captures: prefs.captures.filter((c) => c.id !== saved.id),
      last: undefined,
    });
    if (capture) update({ ...capture, id: crypto.randomUUID(), name: '' });
  }
  function applyRule(r: Rule, overwrite = true) {
    if (!page || !form) return;
    const rev = revision.current;
    void readPage(page, [r])
      .then((res) => {
        if (rev !== revision.current || !form) return;
        invalid(errors.filter((x) => x !== r.field));
        const entry = res[r.field],
          draft = form.draft;
        const values =
          overwrite && r.type !== 'file'
            ? { ...draft.values, [r.field]: entry.text }
            : draft.values;
        save({ ...form, results: { ...form.results, ...res }, draft: { ...draft, values } });
      })
      .catch(report);
  }
  async function saveCapture() {
    if (!form || !capture || !page) return;
    const parsed = template.safeParse({ ...capture, host: capture.host.trim().toLowerCase() });
    if (!parsed.success)
      throw Error(
        t('Check the capture name and field settings.', 'Sprawdź nazwę szablonu i ustawienia pól.'),
      );
    const cap = parsed.data;
    if (cap.host && !/^[a-z0-9.-]+$/.test(cap.host))
      throw Error(
        t(
          'Enter only the domain, e.g. news.example.com.',
          'Wpisz samą domenę, np. news.example.com.',
        ),
      );
    if (!cap.rules.every(validSource))
      throw Error(t('Check each source and selector.', 'Sprawdź źródła i selektory.'));
    const results = await readPage(page, cap.rules),
      values = { ...form.draft.values };
    for (const r of cap.rules)
      if (
        !form.draft.changed.includes(r.field) &&
        r.source !== 'manual' &&
        !['file', 'relationship'].includes(r.type)
      )
        values[r.field] = results[r.field].text;
    if (!save({ ...form, results, draft: { ...form.draft, capture: cap, values } })) return;
    overrides.current = [];
    await ext.storage.local.remove(sourceKey(page, form.d.blueprint.id, cap.id));
    persist({
      ...prefs,
      captures: [...prefs.captures.filter((c) => c.id !== cap.id), cap],
      last: cap.id,
      lastBlueprint: undefined,
    });
    invalid([]);
    edit(false);
    map('');
  }
  async function reset(again = false) {
    if (!again && !discard()) return;
    await ext.storage.session.remove([key.current, key.current + ':job']);
    status(undefined);
    render(undefined);
    edit(false);
    map('');
    invalid([]);
    fail('');
    if (again && page) {
      const previous = saved ?? capture ?? prefs.captures.find((c) => c.id === prefs.last);
      if (previous) await open(previous.blueprint, page, previous);
      else if (job?.blueprint) await open(job.blueprint, page);
    }
  }
  function submit() {
    if (!form || !page || pending) return;
    const { errors } = prepare(form.d, form.draft);
    invalid(errors);
    if (errors.length) {
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            '.invalid input,.invalid textarea,.invalid select,.invalid button',
          )
          ?.focus(),
      );
      return;
    }
    fail('');
    status({ state: 'saving', time: Date.now() });
    void call('create', { key: key.current, draft: form.draft, tab: page.id }, scope).catch((e) => {
      status({ state: 'unknown', time: Date.now() });
      report(e);
    });
  }
  const pending = job?.state === 'saving';
  const instanceLink = { href: `${base}/`, target: '_blank', rel: 'noopener noreferrer' };
  return (
    <>
      <header className="row">
        <img
          src={user.color_mode === 'dark' ? 'mark-dark.svg' : 'mark.svg'}
          alt="Attricat"
          width="28"
        />
        <div className="grow">
          <h1>{config ? t('Settings', 'Ustawienia') : t('Create record', 'Utwórz rekord')}</h1>
          <small>
            {user.workspace_name} · <a {...instanceLink}>{new URL(base).host}</a>
          </small>
        </div>
        {!pending && (
          <Icon
            title={config ? t('Back', 'Wróć') : t('Settings', 'Ustawienia')}
            action={() => {
              configure(!config);
              fail('');
            }}
          >
            {config ? <ArrowLeft /> : <Settings2 />}
          </Icon>
        )}
      </header>
      {(busy || pending) && <LinearProgress />}
      <main className="stack" aria-busy={busy}>
        {error && (
          <div className="row inset" role="alert">
            <span className="grow">{error}</span>
            <Icon title={t('Dismiss', 'Zamknij')} action={() => fail('')}>
              <X />
            </Icon>
          </div>
        )}
        {config ? (
          <>
            <div className="stack tight inset">
              <strong>{user.display_name || user.email}</strong>
              <small>
                <a {...instanceLink}>{base}</a>
              </small>
              <Button
                onClick={() =>
                  run(async () => {
                    await call('disconnect', {}, scope);
                    await ext.permissions.remove({ origins: [grant(base)] });
                    disconnect();
                  })
                }
              >
                {t('Disconnect or change instance', 'Rozłącz lub zmień instancję')}
              </Button>
              <small>
                {t(
                  'Disconnecting deletes your drafts. You keep your saved captures and stay signed in to Attricat.',
                  'Rozłączenie usuwa szkice. Nie usuwa szablonów ani nie wylogowuje z Attricat.',
                )}
              </small>
            </div>
            {switcher}
            <Sharing
              scope={scope}
              options={options}
              code={prefs.shared ?? ''}
              configure={(shared) => persist({ ...prefs, shared })}
              capture={saved}
              report={report}
              install={(cap) => {
                persist({ ...prefs, captures: [...prefs.captures, cap] });
                configure(false);
              }}
            />
          </>
        ) : pending ? (
          <p role="status">{t('Creating record…', 'Tworzenie rekordu…')}</p>
        ) : job?.state === 'created' ? (
          <>
            <div className="row">
              <CheckCircle2 />
              <h2>{t('Record created', 'Utworzono rekord')}</h2>
            </div>
            <strong>{job.label}</strong>
            <div className="row end">
              <Button onClick={() => run(() => reset(true))}>
                {t('Create another', 'Utwórz kolejny')}
              </Button>
              <Primary
                endIcon={<ExternalLink />}
                onClick={() => ext.tabs.create({ url: `${base}/records/${job.id}`, active: true })}
              >
                {t('Open record', 'Otwórz rekord')}
              </Primary>
            </div>
          </>
        ) : job?.state === 'unknown' ? (
          <>
            <p role="alert">
              {t(
                'The record may already exist. Check Attricat before trying again. The clipper won’t retry automatically.',
                'Rekord mógł już powstać. Sprawdź to w Attricat przed kolejną próbą. Rozszerzenie nie ponowi próby automatycznie.',
              )}
            </p>
            <Button onClick={() => run(() => reset())}>{t('Start over', 'Zacznij od nowa')}</Button>
          </>
        ) : page && !busy ? (
          <>
            {job?.state === 'error' && <div role="alert">{errorText(job.message)}</div>}
            {!form && prefs.captures.length > 0 && (
              <Finder
                label={t('Saved capture', 'Zapisany szablon')}
                options={prefs.captures.map((c) => [c.id, c.name + (c.host ? ' · ' + c.host : '')])}
                value=""
                onChange={(id) => {
                  const c = prefs.captures.find((x) => x.id === id)!;
                  choose(c.blueprint, c);
                }}
              />
            )}
            {!form && (
              <Finder
                label={t('Blueprint', 'Schemat')}
                options={options}
                value=""
                onChange={(code) => choose(code)}
              />
            )}
            {!form && !options.length && (
              <p>
                {t(
                  'No published blueprints. Check permissions.',
                  'Brak opublikowanych schematów. Sprawdź uprawnienia.',
                )}
              </p>
            )}
            {form && d && draft && capture && (
              <>
                <div className="row">
                  <Button startIcon={<ArrowLeft />} onClick={() => run(() => reset())}>
                    {t('Change blueprint', 'Zmień schemat')}
                  </Button>
                  <strong className="grow">{translate(d.blueprint.name)}</strong>
                </div>
                <div className="row">
                  {saved && <span className="grow">{saved.name}</span>}
                  <Button
                    startIcon={<Settings2 />}
                    onClick={() => {
                      edit(!editing);
                      map('');
                    }}
                  >
                    {editing
                      ? t('Back to form', 'Wróć do formularza')
                      : saved
                        ? t('Edit capture', 'Edytuj szablon')
                        : t('Save as capture', 'Zapisz jako szablon')}
                  </Button>
                  {saved && editing && (
                    <>
                      <Icon
                        title={t('Duplicate', 'Duplikuj')}
                        action={() => {
                          update({
                            ...capture,
                            id: crypto.randomUUID(),
                            name: capture.name + t(' copy', ' (kopia)'),
                          });
                          edit(true);
                        }}
                      >
                        <Copy />
                      </Icon>
                      <Icon title={t('Delete capture', 'Usuń szablon')} action={remove}>
                        <Trash2 />
                      </Icon>
                    </>
                  )}
                  {saved && !editing && (
                    <Button onClick={() => choose(capture.blueprint)}>
                      {t('Use blueprint', 'Użyj schematu')}
                    </Button>
                  )}
                </div>
                {editing && (
                  <>
                    <TextField
                      label={t('Capture name', 'Nazwa szablonu')}
                      value={capture.name}
                      onChange={(e) => update({ ...capture, name: e.target.value })}
                    />
                    <TextField
                      label={t(
                        'Suggest on this domain (optional)',
                        'Sugeruj w tej domenie (opcjonalnie)',
                      )}
                      placeholder={new URL(page.url).hostname}
                      value={capture.host}
                      onChange={(e) => update({ ...capture, host: e.target.value })}
                    />
                    <small>
                      {t(
                        'Save field settings, selectors and fixed values without the data you entered in the record.',
                        'Zapisz ustawienia pól, selektory i stałe wartości bez danych wpisanych do rekordu.',
                      )}
                    </small>
                  </>
                )}
                {blocked.map((a) => (
                  <div role="alert" key={a.code}>
                    {a.code}:{' '}
                    {t(
                      'Required owned records are unsupported.',
                      'Wymagane rekordy podrzędne nie są obsługiwane.',
                    )}
                  </div>
                ))}
                {errors.length > 0 && (
                  <div role="alert">
                    {t('Check these fields', 'Sprawdź pola')}: {errors.join(', ')}
                  </div>
                )}
                {capture.rules.map((r, i) => {
                  const field = r.field,
                    a = attrs.find((x) => x.code === field)!;
                  const label = translate(a.name || a.code),
                    v = draft.values[field],
                    isRequired = requiredFields.includes(field),
                    result = form.results[field];
                  const change = (v: Value) => value(field, v);
                  return (
                    <section
                      key={field}
                      className={
                        'stack tight ' +
                        (draft.changed.includes(field) ? 'changed ' : '') +
                        (errors.includes(field) ? 'invalid' : '')
                      }
                    >
                      <div className="row">
                        <strong className="grow">
                          {label}
                          {isRequired ? ' *' : ''}
                        </strong>
                        <small>{sourceName(r.source)}</small>
                        {!editing && (
                          <Icon
                            title={t('Field settings', 'Ustawienia pola') + ' · ' + label}
                            action={() => map(mapped === field ? '' : field)}
                          >
                            <SlidersHorizontal />
                          </Icon>
                        )}
                      </div>
                      {(editing || mapped === field) && (
                        <Mapping
                          item={r}
                          update={(item) => {
                            update({
                              ...capture,
                              rules: capture.rules.map((x) => (x === r ? item : x)),
                            });
                            remember(field, item);
                          }}
                          move={(by) => {
                            const pos = i + by;
                            if (pos < 0 || pos >= capture.rules.length) return;
                            const rules = capture.rules.slice();
                            rules.splice(i, 1);
                            rules.splice(pos, 0, r);
                            update({ ...capture, rules });
                          }}
                          remove={
                            isRequired
                              ? undefined
                              : () => {
                                  remember(field);
                                  const values = { ...draft.values };
                                  delete values[field];
                                  write({
                                    ...draft,
                                    values,
                                    changed: draft.changed.filter((x) => x !== field),
                                    capture: {
                                      ...capture,
                                      rules: capture.rules.filter((x) => x !== r),
                                    },
                                  });
                                }
                          }
                          preview={() => applyRule(r)}
                        />
                      )}
                      {a.value_type === 'file' ? (
                        <Files
                          attr={a}
                          files={(v ?? []) as Attachment[]}
                          change={change}
                          page={page}
                          source={result?.text}
                          report={report}
                        />
                      ) : a.value_type === 'relationship' ? (
                        <Relationships
                          attr={a}
                          linked={
                            a.target_scope && Array.isArray(draft.values[a.target_scope.equals])
                              ? (draft.values[a.target_scope.equals] as Target[])
                                  .map((t) => t.id)
                                  .join(',')
                              : ''
                          }
                          scope={scope}
                          options={options}
                          selected={(v ?? []) as Target[]}
                          change={change}
                          report={report}
                        />
                      ) : (
                        <Scalar
                          scope={scope}
                          translate={translate}
                          report={report}
                          label={label}
                          attr={a}
                          value={String(v ?? '')}
                          change={change}
                        />
                      )}
                      {r.source === 'url' && pageUrl(page.url) !== pageUrl(page.url, true) && (
                        <Button
                          onClick={() => change(pageUrl(page.url, v !== pageUrl(page.url, true)))}
                        >
                          {v === pageUrl(page.url, true)
                            ? t('Remove query and fragment', 'Usuń parametry i fragment')
                            : t('Include query and fragment', 'Dołącz parametry i fragment')}
                        </Button>
                      )}
                      {result?.issue && !draft.changed.includes(field) && (
                        <small>{problem(result.issue)}</small>
                      )}
                      {errors.includes(field) && (
                        <small role="alert">
                          {t('Enter a valid value', 'Podaj poprawną wartość')} · {a.value_type}
                        </small>
                      )}
                    </section>
                  );
                })}
                {available.length > 0 && (
                  <Finder
                    key={available.length}
                    label={t('Add field', 'Dodaj pole')}
                    value=""
                    options={available.map((a) => [a.code, translate(a.name || a.code)])}
                    onChange={(code) => {
                      update({
                        ...capture,
                        rules: [...capture.rules, rule(available.find((a) => a.code === code)!)],
                      });
                      map(code);
                    }}
                  />
                )}
              </>
            )}
          </>
        ) : null}
      </main>
      {page && !config && form && !busy && (!job || job.state === 'error') && (
        <footer className="row">
          <small className="grow">
            {t('Fields edited', 'Zmienione pola')}: {draft!.changed.length}
          </small>
          <Button onClick={() => run(() => reset())}>{t('Cancel', 'Anuluj')}</Button>
          {editing ? (
            <Primary onClick={() => run(saveCapture)}>
              {t('Save capture', 'Zapisz szablon')}
            </Primary>
          ) : (
            <Primary disabled={!!blocked.length} onClick={submit}>
              {t('Create record', 'Utwórz rekord')}
            </Primary>
          )}
        </footer>
      )}
    </>
  );
}
