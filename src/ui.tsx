import {
  createTheme,
  Autocomplete,
  Button,
  IconButton,
  TextField,
  Tooltip,
  type ButtonProps,
} from '@mui/material';
import type { ReactNode } from 'react';
import { plPL } from '@mui/material/locale';
import colors from '../design/tokens/colors.json';
import radius from '../design/tokens/radius.json';
import { ext } from './browser.ts';
let polish = ext.i18n.getUILanguage().startsWith('pl');
export function language(locale?: string | null) {
  polish = /^pl([-_]|$)/i.test(locale || ext.i18n.getUILanguage());
  const lang = polish ? 'pl' : 'en';
  document.documentElement.lang = lang;
  return lang;
}
export const t = (en: string, pl: string) => (polish ? pl : en);
const polishErrors = new Map([
  [
    'Account or workspace changed. Reopen the clipper.',
    'Konto lub przestrzeń robocza zmieniły się. Otwórz rozszerzenie ponownie.',
  ],
  ['Blueprint changed. Reopen the popup.', 'Schemat zmienił się. Otwórz rozszerzenie ponownie.'],
  ['Invalid Attricat response', 'Nieprawidłowa odpowiedź Attricat'],
  ['Extension unavailable', 'Rozszerzenie niedostępne'],
  ['Invalid attachment', 'Nieprawidłowy załącznik'],
  ['Invalid draft', 'Nieprawidłowy szkic'],
  ['Saving', 'Trwa zapisywanie'],
  ['Page changed', 'Strona się zmieniła'],
  ['Open a website', 'Otwórz stronę internetową'],
  ['HTTPS image required', 'Obraz musi być dostępny przez HTTPS'],
  ['Permission denied', 'Brak uprawnień'],
  ['Image too large', 'Obraz jest za duży'],
  ['Unsupported image', 'Nieobsługiwany format obrazu'],
  ['Page too long (24 screens maximum)', 'Strona jest za długa (maksymalnie 24 ekrany)'],
  ['Scroll failed', 'Nie udało się przewinąć strony'],
  ['Expected name + configuration (string)', 'Wymagane pola tekstowe: name i configuration'],
  ['Wrong blueprint', 'Nieprawidłowy schemat'],
]);
export const errorText = (e: unknown) => {
  const s = e instanceof Error ? e.message : String(e);
  if (s.startsWith('401'))
    return t(
      'Sign in to Attricat in this browser, then reopen the clipper.',
      'Zaloguj się do Attricat w tej przeglądarce i otwórz rozszerzenie ponownie.',
    );
  if (s.startsWith('403'))
    return t(
      'Permission denied. Check your workspace role.',
      'Brak uprawnień. Sprawdź rolę w przestrzeni.',
    );
  if (/Failed to fetch|NetworkError/.test(s))
    return t(
      'Can’t reach Attricat. Check the URL, site permissions and network connection.',
      'Nie można połączyć się z Attricat. Sprawdź adres, uprawnienia do witryny i połączenie z siecią.',
    );
  return (polish ? (polishErrors.get(s) ?? s) : s).slice(0, 400);
};
export function theme(mode: 'light' | 'dark', locale: 'en' | 'pl') {
  const c = colors[mode];
  return createTheme(
    {
      spacing: 4,
      shape: { borderRadius: radius.control },
      palette: {
        mode,
        background: { default: c.background.surface, paper: c.background.elevated },
        text: c.text,
        divider: c.border.default,
        primary: { main: c.brand.primary, contrastText: c.brand.onPrimary },
        error: { main: c.semantic.error.main },
        action: {
          hover: c.action.hover,
          selected: c.action.selected,
          disabledBackground: c.action.disabled,
        },
      },
      typography: {
        fontFamily: 'Inter,system-ui,sans-serif',
        fontSize: 14,
        body1: { fontSize: 14, lineHeight: 1.55 },
        body2: { fontSize: 13 },
        button: { textTransform: 'none', fontSize: 13, fontWeight: 600 },
      },
      components: {
        MuiButton: {
          defaultProps: { disableElevation: true },
          styleOverrides: { root: { minHeight: 36, paddingInline: 12 } },
        },
        MuiIconButton: {
          styleOverrides: { root: { borderRadius: radius.control, color: c.text.secondary } },
        },
        MuiOutlinedInput: {
          styleOverrides: {
            notchedOutline: { borderColor: c.border.default },
            root: { '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: c.border.strong } },
          },
        },
        MuiInputLabel: { styleOverrides: { shrink: { fontSize: 17 } } },
        MuiCssBaseline: {
          styleOverrides: {
            ':root': {
              '--muted': c.text.secondary,
              '--line': c.border.default,
              '--brand': c.brand.primary,
              '--inset': c.background.inset,
              '--changed': c.action.changed,
              '--surface': c.background.surface,
              '--error': c.semantic.error.main,
            },
            'button:focus-visible, a:focus-visible': {
              outline: `2px solid ${c.action.focus}`,
              outlineOffset: 1,
            },
          },
        },
      },
    },
    locale === 'pl' ? plPL : {},
  );
}
export function Icon({
  title,
  action,
  children,
}: {
  title: string;
  action: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip title={title}>
      <IconButton aria-label={title} onClick={action}>
        {children}
      </IconButton>
    </Tooltip>
  );
}
export function Primary(props: ButtonProps) {
  return <Button variant="contained" {...props} />;
}
export function Pick({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <TextField
      fullWidth
      select
      label={label}
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        inputLabel: { shrink: true },
        select: { native: true },
        htmlInput: { 'aria-label': label },
      }}
    >
      {options.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </TextField>
  );
}
export function Finder({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Autocomplete
      fullWidth
      disablePortal
      options={options}
      value={options.find((o) => o[0] === value) ?? null}
      getOptionLabel={(o) => o[1]}
      getOptionKey={(o) => o[0]}
      isOptionEqualToValue={(a, b) => a[0] === b[0]}
      onChange={(_, o) => {
        if (o) onChange(o[0]);
      }}
      disableClearable={!!value}
      noOptionsText={t('No results', 'Brak wyników')}
      renderInput={(params) => <TextField {...params} label={label} />}
    />
  );
}
export type Report = (error: unknown) => void;
