import test from 'node:test';
import assert from 'node:assert/strict';
import {
  instance,
  grant,
  pageUrl,
  definition,
  quick,
  repair,
  prepare,
  rule,
  scalar,
  template,
  type Attr,
  type Draft,
} from '../src/model.ts';
const id = crypto.randomUUID();
const d = definition.parse({
  blueprint: {
    id,
    name: 'Example',
    code: 'example',
    version: 2,
    record_schema: { required: ['url', 'serial', 'title'] },
    views: { quick_create: { fields: ['url', 'balance', 'serial'] } },
  },
  attributes: [
    { code: 'title', value_type: 'string', readonly: true },
    { code: 'serial', value_type: 'string', generated: {} },
    { code: 'balance', value_type: 'number', balance: {} },
    { code: 'url', value_type: 'string', value_schema: { format: 'uri' } },
    { code: 'quantity', value_type: 'integer' },
    { code: 'owner', value_type: 'relationship' },
    { code: 'photo', value_type: 'file' },
  ],
});
const attr = (code: string) => d.attributes.find((a) => a.code === code)!;
test('self-hosting preserves paths and ports; host grants omit ports', () => {
  assert.equal(
    instance(' https://CATALOG.example.org:8443/path/ '),
    'https://catalog.example.org:8443/path',
  );
  assert.equal(grant('https://catalog.example.org:8443/path'), 'https://catalog.example.org/*');
  assert.equal(instance('http://127.0.0.1:3000/'), 'http://127.0.0.1:3000');
  for (const input of [
    'http://example.org',
    'https://user:pass@example.org',
    'https://example.org/?token=test',
    'javascript:void(0)',
    'not a URL',
  ])
    assert.throws(() => instance(input));
});
test('page credentials never survive, query and fragment require opt-in', () => {
  const source = 'https://a:b@example.org/article?key=x#part';
  assert.equal(pageUrl(source), 'https://example.org/article');
  assert.equal(pageUrl(source, true), 'https://example.org/article?key=x#part');
  assert.throws(() => pageUrl('file:///etc/hosts'));
});
test('Core quick-create order, automatic URL and required readonly inputs', () => {
  const c = quick(d);
  assert.deepEqual(
    c.rules.map((x) => x.field),
    ['url', 'title'],
  );
  assert.equal(c.rules[0].source, 'url');
  assert.equal(c.rules[1].source, 'manual');
});
test('stale mappings are repaired instead of silently changing types', () => {
  const c = quick(d);
  c.version = 1;
  c.rules = [{ ...rule(attr('quantity')), type: 'string', source: 'title' }, rule(attr('owner'))];
  const current = repair(d, c);
  assert.equal(current.version, 2);
  assert.deepEqual(
    current.rules.map((x) => x.field),
    ['owner', 'title', 'url'],
  );
  assert.equal(
    template.safeParse({ ...current, name: 'Save', rules: [...current.rules, ...current.rules] })
      .success,
    false,
  );
});
test('typed create, relationship targets and staged file inputs are separate', () => {
  const capture = quick(d);
  capture.rules.push(...['quantity', 'owner', 'photo'].map((x) => rule(attr(x))));
  const draft: Draft = {
    capture,
    time: 0,
    changed: [],
    values: {
      title: 'Title',
      url: 'https://example.org',
      serial: 'never',
      quantity: '0',
      owner: [{ id, label: 'Example' }],
      photo: [{ data: 'data:image/png;base64,QQ==', name: 'example.png' }],
    },
  };
  const result = prepare(d, draft);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.values, [
    { kind: 'scalar', attribute_code: 'title', value: 'Title' },
    { kind: 'scalar', attribute_code: 'url', value: 'https://example.org' },
    { kind: 'scalar', attribute_code: 'quantity', value: 0 },
    { kind: 'relationship', attribute_code: 'owner', target_record_id: id },
  ]);
  assert.equal(result.uploads.length, 1);
  draft.values.quantity = '1.5';
  draft.values.title = ' ';
  draft.values.url = 'invalid';
  assert.deepEqual(prepare(d, draft).errors, ['title', 'url', 'quantity']);
});
test('boolean false, JSON lists, statuses and principal references', () => {
  const a = (value_type: string, value_schema?: Attr['value_schema']): Attr => ({
    code: 'a',
    value_type,
    value_schema,
  });
  assert.equal(scalar(a('boolean'), 'false'), false);
  assert.deepEqual(scalar(a('json'), '["a","b"]'), ['a', 'b']);
  assert.throws(() =>
    scalar(
      a('string', { 'x-attricat-status': { options: [{ label: 'Draft', code: 'draft' }] } }),
      'deleted',
    ),
  );
  assert.equal(
    scalar(a('string', { 'x-attricat-principal': { kinds: ['user'] } }), 'user:' + id),
    'user:' + id,
  );
});
