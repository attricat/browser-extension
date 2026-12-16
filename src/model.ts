import { z } from 'zod';
export const MAX_TEXT = 16000,
  MAX_DRAFT = 3_000_000,
  TTL = 30 * 60_000;
export const code = z
  .string()
  .min(1)
  .max(256)
  .refine(
    (v) => !['.', '..', '__proto__', 'constructor', 'prototype'].includes(v) && !/[/?#\\]/.test(v),
  );
export const listing = z.object({
  id: z.uuid(),
  name: z.string(),
  code,
  version: z.number().int().positive(),
});
export type Listing = z.infer<typeof listing>;
const fields = z.object({ fields: z.array(z.string()).optional() }).nullish();
const schema = z.object({
  'x-attricat-enum-labels': z.record(z.string(), z.string()).optional(),
  'x-attricat-status': z
    .object({ options: z.array(z.object({ code: z.string(), label: z.string() })) })
    .optional(),
  'x-attricat-principal': z.object({ kinds: z.array(z.enum(['user', 'team'])) }).optional(),
  enum: z
    .array(z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .catch(undefined),
  format: z.string().optional(),
  minLength: z.number().optional(),
  maxLength: z.number().optional(),
  minimum: z.number().optional(),
  maximum: z.number().optional(),
  items: z
    .object({ enum: z.array(z.string()).optional() })
    .optional()
    .catch(undefined),
});
export const definition = z.object({
  blueprint: listing.extend({
    views: z.object({ quick_create: fields, dropdown_option: fields }).optional(),
    record_schema: z.object({ required: z.array(z.string()).optional() }).nullish(),
  }),
  owner: z.unknown().optional(),
  attributes: z.array(
    z.object({
      code,
      name: z.string().nullish(),
      value_type: z.string(),
      readonly: z.boolean().optional(),
      generated: z.unknown().optional(),
      balance: z.unknown().optional(),
      value_schema: schema.nullish(),
      cardinality: z.string().nullish(),
      target_blueprint_code: z.string().nullish(),
      target_blueprint_codes: z.array(z.string()).optional(),
      picker_filter: z.array(z.unknown()).nullish(),
      target_scope: z.object({ equals: code, attribute: code }).nullish(),
      file_policy: z
        .object({
          cardinality: z.string(),
          max_bytes: z.number().nullish(),
          image_only: z.boolean(),
          allowed_extensions: z.array(z.string()),
        })
        .nullish(),
    }),
  ),
});
export type Definition = z.infer<typeof definition>;
export type Attr = Definition['attributes'][number];
export const session = z.object({
  user_id: z.uuid(),
  workspace_id: z.uuid(),
  workspace_name: z.string(),
  display_name: z.string().nullish(),
  email: z.string(),
  language: z.string().nullish(),
  color_mode: z.enum(['light', 'dark']).nullish(),
  capabilities: z.object({ records_write: z.boolean() }).optional(),
});
export type Connection = {
  base: string;
  scope: string;
  user: z.infer<typeof session>;
};
export type Identity = Connection;
export const mapping = z.object({
  field: code,
  type: z.string(),
  source: z.enum([
    'manual',
    'fixed',
    'title',
    'url',
    'selection',
    'description',
    'ogTitle',
    'ogDescription',
    'ogImage',
    'canonical',
    'site',
    'author',
    'css',
    'attribute',
    'image',
  ]),
  param: z.string().max(2048).default(''),
  attribute: z.string().max(80).default(''),
});
export type Rule = z.infer<typeof mapping>;
export const template = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(100),
    blueprint: code,
    version: z.number().int(),
    host: z.string().max(255),
    rules: z.array(mapping).max(200),
  })
  .refine((x) => new Set(x.rules.map((r) => r.field)).size === x.rules.length);
export type Template = z.infer<typeof template>;
export type Attachment = { name: string; data: string };
export type Target = { id: string; label: string };
export type Value = string | Target[] | Attachment[];
export type Draft = {
  capture: Template;
  values: Record<string, Value>;
  changed: string[];
  time: number;
};
export type Job = {
  state: 'saving' | 'created' | 'unknown' | 'error';
  time: number;
  id?: string;
  message?: string;
  label?: string;
  blueprint?: string;
};
export function instance(raw: string) {
  const url = new URL(raw.trim());
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error('Use an HTTPS instance URL without credentials, query or fragment.');
  return url.href.replace(/\/+$/, '');
}
export function grant(base: string) {
  const u = new URL(instance(base));
  return `${u.protocol}//${u.hostname}/*`;
}
export function pageUrl(raw: string, full = false) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('Open an HTTP or HTTPS website.');
  url.username = url.password = '';
  if (!full) url.search = url.hash = '';
  return url.href;
}
export function required(d: Definition) {
  return d.blueprint.record_schema?.required ?? [];
}
export function editable(d: Definition) {
  return d.attributes.filter(
    (a) =>
      !a.generated &&
      !a.balance &&
      (!a.readonly || required(d).includes(a.code)) &&
      a.value_type !== 'owned_records',
  );
}
export function rule(a: Attr): Rule {
  return { field: a.code, type: a.value_type, source: 'manual', param: '', attribute: '' };
}
export function quick(d: Definition): Template {
  const list = editable(d),
    views = d.blueprint.views;
  let codes = [...new Set([...(views?.quick_create?.fields ?? []), ...required(d)])];
  if (!codes.some((c) => list.some((a) => a.code === c)))
    codes = views?.dropdown_option?.fields ?? [];
  let attrs = codes.map((c) => list.find((a) => a.code === c)).filter((a): a is Attr => !!a);
  if (!attrs.length) attrs = list;
  const urls = attrs.filter(
    (a) => a.value_type === 'string' && ['uri', 'url'].includes(a.value_schema?.format ?? ''),
  );
  return {
    id: crypto.randomUUID(),
    name: '',
    blueprint: d.blueprint.code,
    version: d.blueprint.version,
    host: '',
    rules: attrs.map((a) =>
      urls.length === 1 && urls[0] === a ? { ...rule(a), source: 'url' } : rule(a),
    ),
  };
}
export function repair(d: Definition, t: Template) {
  const attrs = editable(d);
  const rules = t.rules.filter(
    (r) =>
      sources(r.type).includes(r.source) &&
      attrs.some((a) => a.code === r.field && a.value_type === r.type),
  );
  for (const a of attrs)
    if (required(d).includes(a.code) && !rules.some((r) => r.field === a.code)) rules.push(rule(a));
  return { ...t, version: d.blueprint.version, rules };
}
export function sources(type: string): Rule['source'][] {
  if (type === 'relationship') return ['manual'];
  if (type === 'file') return ['manual', 'ogImage', 'image'];
  if (type === 'string')
    return [
      'manual',
      'fixed',
      'title',
      'url',
      'selection',
      'description',
      'ogTitle',
      'ogDescription',
      'canonical',
      'site',
      'author',
      'ogImage',
      'css',
      'attribute',
    ];
  return ['manual', 'fixed', 'selection', 'css', 'attribute'];
}
export function scalar(a: Attr, input: string) {
  const s = input.trim();
  let value: unknown = s;
  switch (a.value_type) {
    case 'number':
    case 'integer':
      value =
        a.value_type === 'number'
          ? z.coerce.number().finite().parse(s)
          : z.coerce.number().int().safe().parse(s);
      break;
    case 'boolean':
      value = z.enum(['true', 'false']).parse(s) === 'true';
      break;
    case 'json':
      value = JSON.parse(s);
      break;
    case 'date':
      value = z.iso.date().parse(s);
      break;
    case 'datetime':
      value = new Date(s).toISOString();
      break;
    case 'time':
      value = {
        time: z.iso.time().parse(s),
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      break;
    case 'string':
      break;
    default:
      throw Error('Unsupported type');
  }
  const spec = a.value_schema;
  if (spec) {
    if (spec['x-attricat-status'] && !spec['x-attricat-status'].options.some((o) => o.code === s))
      throw Error('Status');
    if (spec['x-attricat-principal']) {
      const [kind, id] = s.split(':');
      if (!spec['x-attricat-principal'].kinds.some((k) => k === kind)) throw Error('Principal');
      z.uuid().parse(id);
    }
    if (spec.enum && !spec.enum.some((x) => x === value)) throw Error('Choice');
    if (
      typeof value === 'number' &&
      (value < (spec.minimum ?? -Infinity) || value > (spec.maximum ?? Infinity))
    )
      throw Error('Range');
    if (typeof value === 'string') {
      if (value.length < (spec.minLength ?? 0) || value.length > (spec.maxLength ?? Infinity))
        throw Error('Length');
      if (['url', 'uri'].includes(spec.format ?? '')) z.url().parse(value);
      if (spec.format === 'email') z.email().parse(value);
    }
  }
  return value;
}
export type Input =
  | { kind: 'scalar'; attribute_code: string; value: unknown }
  | { kind: 'relationship'; attribute_code: string; target_record_id: string };
export function prepare(d: Definition, draft: Draft) {
  const errors: string[] = [],
    values: Input[] = [],
    uploads: { field: string; files: Attachment[] }[] = [];
  for (const a of editable(d)) {
    const v = draft.values[a.code];
    if (
      !draft.capture.rules.some((r) => r.field === a.code && r.type === a.value_type) ||
      !v ||
      !(typeof v === 'string' ? v.trim() : v.length)
    ) {
      if (required(d).includes(a.code)) errors.push(a.code);
      continue;
    }
    try {
      if (a.value_type === 'file') uploads.push({ field: a.code, files: v as Attachment[] });
      else if (a.value_type === 'relationship')
        for (const target of v as Target[])
          values.push({
            kind: 'relationship',
            attribute_code: a.code,
            target_record_id: z.uuid().parse(target.id),
          });
      else values.push({ kind: 'scalar', attribute_code: a.code, value: scalar(a, v as string) });
    } catch {
      errors.push(a.code);
    }
  }
  return { values, uploads, errors };
}
