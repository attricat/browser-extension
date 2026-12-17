import { z } from 'zod';
import { ext, get, set, type Commands } from './browser.ts';
import {
  code,
  instance,
  grant,
  definition,
  listing,
  session,
  template,
  prepare,
  TTL,
  type Connection,
  type Draft,
  type Job,
} from './model.ts';
const CONNECTION = 'connection';
const inFlight = new Set<string>();
class Rejected extends Error {}
async function api(
  { base, scope }: { base: string; scope?: string },
  path: string,
  body?: unknown,
): Promise<any> {
  const multipart = body instanceof FormData;
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) {
    // Bind writes to the user and workspace that opened this form. Only the
    // synchronizer cookie is read; the HttpOnly session stays in the browser.
    const csrf = await ext.cookies.get({ url: `${base}/api/${path}`, name: 'attricat_csrf' });
    if (!csrf?.value) throw new Rejected('401 · Sign in to Attricat');
    const current = await identify(base);
    if (current.scope !== scope || (await get<Connection>(CONNECTION))?.scope !== scope)
      throw new Rejected('Account or workspace changed. Reopen the clipper.');
    headers.set('X-Attricat-Csrf', csrf.value);
    if (!multipart) headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${base}/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(24000),
    body: multipart ? body : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = `${response.status} · ${data?.error?.code ?? response.statusText}${data?.error?.message ? ': ' + data.error.message : ''}`;
    if (response.status < 500 && response.status !== 408) throw new Rejected(error);
    throw Error(error);
  }
  return data;
}
async function identify(base: string): Promise<Connection> {
  const user = session.parse(await api({ base }, 'auth/session'));
  if (user.capabilities?.records_write === false) throw new Rejected('403 · records.write');
  return { base, user, scope: JSON.stringify([base, user.workspace_id, user.user_id]) };
}
const segment = (value: string) => encodeURIComponent(code.parse(value));
async function describe(c: Connection, slug: string) {
  return definition.parse(await api(c, `blueprints/by-code/${segment(slug)}`));
}
const created = z.object({ id: z.uuid() });
async function create(c: Connection, key: string, draft: Draft) {
  const jobKey = key + ':job';
  if (inFlight.has(key)) throw Error('Saving');
  inFlight.add(key);
  let writing = false;
  const store = async (job: Omit<Job, 'time'>) => {
    if ((await get<Connection>(CONNECTION))?.scope === c.scope)
      await set(jobKey, { ...job, time: Date.now() });
  };
  try {
    const prior = await get<Job>(jobKey);
    if (prior && prior.state !== 'error') {
      await set(jobKey, { ...prior, time: Date.now() });
      return;
    }
    await store({ state: 'saving' });
    const d = await describe(c, draft.capture.blueprint);
    if (d.blueprint.version !== draft.capture.version || d.owner)
      throw Error('Blueprint changed. Reopen the popup.');
    const { values, uploads, errors } = prepare(d, draft);
    if (errors.length) throw Error(errors.join(', '));
    const files = [];
    for (const upload of uploads) {
      const data = new FormData();
      for (const f of upload.files) {
        if (!/^data:[^,]*;base64,/.test(f.data)) throw Error('Invalid attachment');
        const blob = await (await fetch(f.data)).blob();
        data.append(upload.files.length === 1 ? 'file' : 'files', blob, f.name);
      }
      const result = z
        .object({ files: z.array(created) })
        .parse(
          await api(
            c,
            `blueprints/${d.blueprint.id}/file-attributes/${segment(upload.field)}/staged-uploads`,
            data,
          ),
        );
      files.push({ attribute_code: upload.field, file_ids: result.files.map((f) => f.id) });
    }
    writing = true;
    const record = created.parse(
      await api(c, 'v1/records', {
        blueprint: { code: d.blueprint.code, version: d.blueprint.version },
        values,
        files,
      }),
    );
    const labels = d.blueprint.views?.dropdown_option?.fields ?? [];
    const label =
      labels
        .map((k) => draft.values[k])
        .filter((x) => typeof x === 'string')
        .join(' ') || d.blueprint.name;
    await store({ state: 'created', id: record.id, label, blueprint: d.blueprint.code });
    await ext.storage.session.remove(key);
  } catch (e) {
    await store({
      state: writing && !(e instanceof Rejected) ? 'unknown' : 'error',
      message: String(e instanceof Error ? e.message : e),
    });
  } finally {
    inFlight.delete(key);
  }
}
async function run<K extends keyof Commands>(cmd: K, raw: Commands[K][0], scope?: string) {
  const c = await get<Connection>(CONNECTION);
  if (cmd === 'openInstance') {
    const base = instance((raw as Commands['openInstance'][0]).base);
    const previous = await get<string>('base', ext.storage.local);
    if (previous && grant(previous) !== grant(base))
      await ext.permissions.remove({ origins: [grant(previous)] });
    // Focusing the new tab closes the popup. Resume setup on the next open.
    await set('base', base, ext.storage.local);
    await ext.tabs.create({ url: `${base}/`, active: true });
    return;
  }
  if (cmd === 'identity') {
    const address = await get<string>('base', ext.storage.local);
    if (!address) return null;
    const base = instance(address);
    if (!(await ext.permissions.contains({ origins: [grant(base)] }))) return null;
    const next = await identify(base);
    if (c && c.scope !== next.scope) await ext.storage.session.clear();
    await set(CONNECTION, next);
    return next;
  }
  if (!c || scope !== c.scope) throw Error('401 · Connect again');
  if (cmd === 'disconnect') {
    if (inFlight.size) throw Error('Saving');
    await ext.storage.session.clear();
    await ext.storage.local.remove('base');
    return;
  }
  if (cmd === 'catalog') {
    const list = z.array(listing).parse(await api(c, 'blueprints'));
    const lexicon: Record<string, string> = {};
    if (list.length) {
      const { locale } = raw as Commands['catalog'][0];
      for (const lang of locale === 'pl' ? ['en', 'pl'] : ['en']) {
        const entries = await api(c, `lexicon/entries?language=${encodeURIComponent(lang)}`).catch(
          () => [],
        );
        if (Array.isArray(entries))
          for (const e of entries)
            if (typeof e.text === 'string' && !e.context) lexicon[e.key] = e.text;
      }
    }
    return { list, lexicon };
  }
  if (cmd === 'create') {
    const { key, draft, tab } = raw as Commands['create'][0];
    if (!key.startsWith(`clip:${tab}:`)) throw Error('Invalid draft');
    return create(c, key, draft);
  }
  if (cmd === 'directory') {
    const directory = z
      .object({
        users: z.array(
          created.extend({
            active: z.boolean(),
            email: z.string(),
            display_name: z.string().nullish(),
          }),
        ),
        teams: z.array(created.extend({ name: z.string(), deleted: z.boolean() })),
      })
      .parse(await api(c, 'directory'));
    return [
      ...directory.users
        .filter((u) => u.active)
        .map((u) => ['user:' + u.id, u.display_name || u.email]),
      ...directory.teams.filter((t) => !t.deleted).map((t) => ['team:' + t.id, t.name]),
    ];
  }
  const slug = code.parse((raw as { code: string }).code);
  if (cmd === 'definition') return describe(c, slug);
  if (cmd === 'search') {
    const { query, filters, relationships } = raw as Commands['search'][0];
    const data = await api(c, 'v1/records/search', {
      blueprint: { code: slug },
      query,
      filters: filters ?? [],
      relationship_filters: relationships,
      page: { size: 30, cursor: null },
    });
    const items = z
      .array(created.extend({ display: z.record(z.string(), z.string()) }))
      .parse(data.items);
    return items.map((x) => ({
      id: x.id,
      label: x.display.default || Object.values(x.display).find(Boolean) || x.id,
    }));
  }
  if (cmd === 'share') {
    const capture = template.parse((raw as Commands['share'][0]).capture);
    const d = await describe(c, slug);
    if (
      !['name', 'configuration'].every((field) =>
        d.attributes.some((a) => a.code === field && a.value_type === 'string'),
      )
    )
      throw Error('Expected name + configuration (string)');
    return created.parse(
      await api(c, 'v1/records', {
        blueprint: { code: slug },
        values: [
          { kind: 'scalar', attribute_code: 'name', value: capture.name },
          { kind: 'scalar', attribute_code: 'configuration', value: JSON.stringify(capture) },
        ],
      }),
    ).id;
  }
  if (cmd === 'load') {
    const id = z.uuid().parse((raw as Commands['load'][0]).id);
    const result = await api(c, `v1/records/${id}`);
    if (result.blueprint.blueprint.code !== slug) throw Error('Wrong blueprint');
    const field = result.values.find(
      (v: { attribute_code: string }) => v.attribute_code === 'configuration',
    );
    return template.parse(JSON.parse(field.value));
  }
  throw Error('Unknown command');
}
ext.runtime.onMessage.addListener((message, sender, send) => {
  if (sender.id !== ext.runtime.id || sender.url !== ext.runtime.getURL('popup.html')) return false;
  run(message.cmd, message.args, message.scope)
    .then((value) => send({ ok: true, value }))
    .catch((e) =>
      send({
        ok: false,
        error: e instanceof z.ZodError ? 'Invalid Attricat response' : String(e.message),
      }),
    );
  return true;
});
async function cleanup(tab?: number) {
  const all = await ext.storage.session.get(null);
  const keys = Object.keys(all).filter(
    (k) =>
      k.startsWith('clip:') &&
      (tab !== undefined
        ? k.startsWith(`clip:${tab}:`)
        : Date.now() - (all[k] as Draft).time > TTL),
  );
  if (keys.length) await ext.storage.session.remove(keys);
}
ext.tabs.onRemoved.addListener((id) => void cleanup(id));
ext.alarms.onAlarm.addListener(() => void cleanup());
void ext.alarms.create('expire', { periodInMinutes: 5 });
