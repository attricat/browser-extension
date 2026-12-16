import { useEffect, useState } from 'react';
import { Button, Chip, TextField } from '@mui/material';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { call } from './browser.ts';
import { type Attr, type Rule, type Target, sources } from './model.ts';
import { Finder, Icon, Pick, t, type Report } from './ui.tsx';

export const sourceName = (source: Rule['source']) =>
  ({
    manual: t('Manual', 'Ręcznie'),
    fixed: t('Fixed value', 'Stała wartość'),
    title: t('Page title', 'Tytuł strony'),
    url: t('Page URL', 'Adres strony'),
    selection: t('Selected text', 'Zaznaczony tekst'),
    description: t('Meta description', 'Opis strony'),
    ogTitle: 'Open Graph · ' + t('Title', 'Tytuł'),
    ogDescription: 'Open Graph · ' + t('Description', 'Opis'),
    ogImage: 'Open Graph · ' + t('Image', 'Obraz'),
    canonical: t('Canonical URL', 'Adres kanoniczny'),
    site: t('Site name', 'Nazwa witryny'),
    author: t('Author', 'Autor'),
    css: t('CSS · text', 'CSS · tekst'),
    attribute: t('CSS · attribute', 'CSS · atrybut'),
    image: t('CSS · image', 'CSS · obraz'),
  })[source];
export const problem = (issue?: string) =>
  issue
    ? ({
        missing: t('No matching value. Enter manually.', 'Brak wartości. Wpisz ręcznie.'),
        selector: t('Check the CSS selector.', 'Sprawdź selektor CSS.'),
        blocked: t(
          'Page access blocked. Enter manually.',
          'Brak dostępu do strony. Wpisz ręcznie.',
        ),
        truncated: t(
          'Text shortened. Review before saving.',
          'Tekst skrócony. Sprawdź przed zapisaniem.',
        ),
        attribute: t(
          'Use href, src, alt, title, content, datetime, aria-label, itemprop or data-*.',
          'Użyj href, src, alt, title, content, datetime, aria-label, itemprop lub data-*.',
        ),
      }[issue] ?? issue)
    : '';
export function Mapping({
  item,
  update,
  move,
  remove,
  preview,
}: {
  item: Rule;
  update: (r: Rule) => void;
  move?: (by: number) => void;
  remove?: () => void;
  preview: () => void;
}) {
  const custom = ['css', 'attribute', 'image'].includes(item.source);
  return (
    <div className="stack tight inset">
      <div className="row">
        <Pick
          label={t('Source', 'Źródło')}
          value={item.source}
          options={sources(item.type).map((s) => [s, sourceName(s)])}
          onChange={(s) =>
            update({ ...item, source: s as Rule['source'], param: '', attribute: '' })
          }
        />
        {move && (
          <>
            <Icon title={t('Move up', 'W górę')} action={() => move(-1)}>
              <ArrowUp />
            </Icon>
            <Icon title={t('Move down', 'W dół')} action={() => move(1)}>
              <ArrowDown />
            </Icon>
          </>
        )}
        {remove && (
          <Icon title={t('Remove field', 'Usuń pole')} action={remove}>
            <Trash2 />
          </Icon>
        )}
      </div>
      {(custom || item.source === 'fixed') && (
        <TextField
          label={custom ? t('CSS selector', 'Selektor CSS') : t('Fixed value', 'Stała wartość')}
          value={item.param}
          onChange={(e) => update({ ...item, param: e.target.value })}
        />
      )}
      {item.source === 'attribute' && (
        <TextField
          label={t('Attribute, e.g. href', 'Atrybut, np. href')}
          value={item.attribute}
          onChange={(e) => update({ ...item, attribute: e.target.value })}
        />
      )}
      {item.source !== 'manual' && (
        <Button onClick={preview}>{t('Apply to this field', 'Zastosuj w tym polu')}</Button>
      )}
    </div>
  );
}
export function Scalar({
  attr,
  value,
  change,
  label,
  translate,
  scope,
  report,
}: {
  attr: Attr;
  value: string;
  change: (v: string) => void;
  label: string;
  translate: (s: string) => string;
  scope: string;
  report: Report;
}) {
  const spec = attr.value_schema,
    type = attr.value_type;
  const principal = spec?.['x-attricat-principal'],
    status = spec?.['x-attricat-status'];
  const [directory, people] = useState<[string, string][]>([]);
  useEffect(() => {
    if (principal)
      call('directory', {}, scope)
        .then((rows) =>
          people(rows.filter(([id]) => principal.kinds.some((k) => id.startsWith(k + ':')))),
        )
        .catch(report);
  }, [scope, principal]);
  if (principal)
    return (
      <div className="row">
        <Finder label={label} options={directory} value={value} onChange={change} />
        {value && <Button onClick={() => change('')}>{t('Clear', 'Wyczyść')}</Button>}
      </div>
    );
  const choices =
    type === 'boolean'
      ? ['true', 'false']
      : (status?.options.map((o) => o.code) ?? spec?.enum?.map(String));
  if (choices)
    return (
      <Pick
        label={label}
        options={[
          ['', '—'],
          ...choices.map((x): [string, string] => [
            x,
            type === 'boolean'
              ? x === 'true'
                ? t('Yes', 'Tak')
                : t('No', 'Nie')
              : translate(
                  status?.options.find((o) => o.code === x)?.label ??
                    spec?.['x-attricat-enum-labels']?.[x] ??
                    x,
                ),
          ]),
        ]}
        value={value}
        onChange={change}
      />
    );
  if (type === 'json' && spec?.items?.enum) {
    let selected: string[] = [];
    try {
      selected = JSON.parse(value);
      if (!Array.isArray(selected)) selected = [];
    } catch {
      /* No choices yet. */
    }
    return (
      <div className="row wrap">
        {spec.items.enum.map((s) => (
          <Chip
            key={s}
            color={selected.includes(s) ? 'primary' : 'default'}
            label={s}
            onClick={() =>
              change(
                JSON.stringify(
                  selected.includes(s) ? selected.filter((v) => v !== s) : [...selected, s],
                ),
              )
            }
          />
        ))}
      </div>
    );
  }
  const inputType =
    (
      {
        number: 'number',
        integer: 'number',
        datetime: 'datetime-local',
        date: 'date',
        time: 'time',
      } as Record<string, string>
    )[type] ?? 'text';
  return (
    <TextField
      fullWidth
      type={inputType}
      multiline={['json', 'string'].includes(type)}
      maxRows={6}
      value={value}
      onChange={(e) => change(e.target.value)}
      slotProps={{ htmlInput: { 'aria-label': label, step: type === 'integer' ? 1 : 'any' } }}
    />
  );
}
export function Relationships({
  scope,
  attr,
  options,
  selected,
  change,
  report,
  linked,
}: {
  linked: string;
  scope: string;
  attr: Attr;
  options: [string, string][];
  selected: Target[];
  change: (v: Target[]) => void;
  report: Report;
}) {
  const allowed = attr.target_blueprint_codes?.length
    ? attr.target_blueprint_codes
    : attr.target_blueprint_code
      ? [attr.target_blueprint_code]
      : [];
  const [bp, choose] = useState(allowed[0] ?? ''),
    [query, search] = useState(''),
    [results, show] = useState<Target[]>([]);
  useEffect(() => {
    let stale = false;
    show([]);
    const timer = setTimeout(() => {
      if (bp)
        call(
          'search',
          {
            code: bp,
            query,
            filters: attr.picker_filter ?? [],
            relationships:
              linked && attr.target_scope
                ? [{ field: attr.target_scope.attribute, selected_target_ids: linked.split(',') }]
                : undefined,
          },
          scope,
        )
          .then((r) => {
            if (!stale) show(r);
          })
          .catch((e) => {
            if (!stale) report(e);
          });
    }, 280);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [scope, bp, query, attr, linked]);
  return (
    <div className="stack tight">
      {selected.map((x) => (
        <Chip
          key={x.id}
          label={x.label}
          onDelete={() => change(selected.filter((s) => s.id !== x.id))}
        />
      ))}
      {allowed.length !== 1 && (
        <Finder
          label={t('Target blueprint', 'Schemat docelowy')}
          options={options.filter(([c]) => !allowed.length || allowed.includes(c))}
          value={bp}
          onChange={choose}
        />
      )}
      {bp && (
        <>
          <TextField
            label={t('Search records', 'Szukaj rekordów')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="gallery">
            {results
              .filter((x) => !selected.some((s) => s.id === x.id))
              .map((x) => (
                <Button
                  key={x.id}
                  onClick={() => {
                    change(attr.cardinality === 'many' ? [...selected, x] : [x]);
                    search('');
                  }}
                >
                  {x.label}
                </Button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
