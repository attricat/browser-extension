import { ext } from './browser.ts';
import { grant, pageUrl, MAX_TEXT, type Rule, type Attachment } from './model.ts';
export type Page = { id: number; windowId: number; url: string; title: string };
export type Result = { text: string; issue?: string };
export async function active(): Promise<Page> {
  const [tab] = await ext.tabs.query({ currentWindow: true, active: true });
  if (tab?.id == null || !tab.url) throw Error('Open a website');
  pageUrl(tab.url);
  return { id: tab.id, windowId: tab.windowId, url: tab.url, title: tab.title ?? '' };
}
async function verify(page: Page) {
  const current = await active();
  if (current.id !== page.id || current.url !== page.url) throw Error('Page changed');
}
// Runs in the main frame's isolated world. Keep this function self-contained.
export function extract(rules: Rule[], limit: number, url: string) {
  if (location.href !== url) throw Error('Page changed');
  const meta = (name: string) =>
    document.querySelector<HTMLMetaElement>(`meta[property="${name}"],meta[name="${name}"]`)
      ?.content ?? '';
  const unsafe =
    'input,textarea,select,script,style,noscript,[contenteditable]:not([contenteditable=false])';
  const image = (src: string) => {
    if (!src) return '';
    const u = new URL(src, document.baseURI);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : '';
  };
  return rules.map(({ source, param, attribute }): Result => {
    try {
      let text = '';
      switch (source) {
        case 'selection': {
          const sel = getSelection();
          if (
            sel?.rangeCount &&
            !sel.anchorNode?.parentElement?.closest(unsafe) &&
            !sel.focusNode?.parentElement?.closest(unsafe) &&
            !sel.getRangeAt(0).cloneContents().querySelector(unsafe)
          )
            text = sel.toString();
          break;
        }
        case 'description':
          text = meta('description');
          break;
        case 'author':
          text = meta('author');
          break;
        case 'ogTitle':
          text = meta('og:title');
          break;
        case 'ogDescription':
          text = meta('og:description');
          break;
        case 'ogImage':
          text = image(meta('og:image'));
          break;
        case 'site':
          text = meta('og:site_name') || location.hostname;
          break;
        case 'canonical':
          text = document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? '';
          break;
        case 'css':
        case 'attribute':
        case 'image': {
          const el = document.querySelector<HTMLElement>(param);
          if (!el || el.closest(unsafe)) break;
          if (source === 'image')
            text = image(
              el instanceof HTMLImageElement
                ? el.currentSrc || el.src
                : (el.getAttribute('src') ?? ''),
            );
          else if (source === 'attribute') {
            if (
              !/^(href|src|alt|title|content|datetime|aria-label|itemprop|data-[\w-]+)$/i.test(
                attribute,
              )
            )
              return { text: '', issue: 'attribute' };
            text = el.getAttribute(attribute) ?? '';
          } else if (!el.querySelector(unsafe)) text = el.innerText ?? '';
          break;
        }
      }
      text = text.trim();
      return {
        text: text.slice(0, limit),
        issue: !text ? 'missing' : text.length > limit ? 'truncated' : undefined,
      };
    } catch {
      return { text: '', issue: 'selector' };
    }
  });
}
export async function readPage(page: Page, rules: Rule[]) {
  await verify(page);
  const dynamic = rules.filter((r) => !['manual', 'fixed', 'url', 'title'].includes(r.source));
  let results: Result[] = [];
  if (dynamic.length)
    try {
      results =
        (
          await ext.scripting.executeScript({
            target: { tabId: page.id },
            func: extract,
            args: [dynamic, MAX_TEXT, page.url],
          })
        )[0].result ?? [];
    } catch {
      /* Restricted sites may still expose tab metadata. */
    }
  return Object.fromEntries(
    rules.map((r) => {
      let result: Result;
      switch (r.source) {
        case 'manual':
          result = { text: '' };
          break;
        case 'fixed':
          result = { text: r.param };
          break;
        case 'title':
          result = {
            text: page.title.slice(0, MAX_TEXT),
            issue: page.title.length > MAX_TEXT ? 'truncated' : undefined,
          };
          break;
        case 'url':
          result = { text: pageUrl(page.url) };
          break;
        default:
          result = results[dynamic.indexOf(r)] ?? { text: '', issue: 'blocked' };
      }
      return [r.field, result];
    }),
  );
}
export async function images(page: Page) {
  await verify(page);
  return (
    (
      await ext.scripting.executeScript({
        target: { tabId: page.id },
        func: () =>
          Array.from(document.images)
            .filter((i) => i.naturalWidth > 0 && /^https?:/.test(i.currentSrc || i.src))
            .slice(0, 100)
            .map((i) => {
              let preview = '';
              try {
                const canvas = document.createElement('canvas'),
                  ratio = Math.min(80 / i.naturalWidth, 80 / i.naturalHeight, 1);
                canvas.width = Math.max(1, i.naturalWidth * ratio);
                canvas.height = Math.max(1, i.naturalHeight * ratio);
                canvas.getContext('2d')!.drawImage(i, 0, 0, canvas.width, canvas.height);
                preview = canvas.toDataURL('image/jpeg', 0.65);
              } catch {
                /* Cross-origin images retain their alt text and dimensions. */
              }
              return {
                url: i.currentSrc || i.src,
                name: i.alt.slice(0, 100),
                width: i.naturalWidth,
                height: i.naturalHeight,
                preview,
              };
            }),
      })
    )[0].result ?? []
  );
}
export const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
export async function download(url: string): Promise<Attachment> {
  const u = new URL(url);
  if (u.username || u.password || u.protocol !== 'https:') throw Error('HTTPS image required');
  const origins = [grant(u.origin)];
  if (!(await ext.permissions.request({ origins }))) throw Error('Permission denied');
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error(String(response.status));
    if (Number(response.headers.get('Content-Length')) > 12_000_000) throw Error('Image too large');
    const blob = await response.blob();
    if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(blob.type)) throw Error('Unsupported image');
    return { name: `image.${blob.type.slice(6)}`, data: await dataUrl(blob) };
  } finally {
    const base = (await ext.storage.local.get('base')).base;
    if (!base || grant(String(base)) !== origins[0]) await ext.permissions.remove({ origins });
  }
}
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function capture(page: Page) {
  await verify(page);
  const data = await ext.tabs.captureVisibleTab(page.windowId, { format: 'png' });
  await verify(page);
  return data;
}
export async function bitmap(data: string) {
  const img = new Image();
  img.src = data;
  await img.decode();
  return img;
}
export async function fitShot(data: string) {
  if (data.length < 2_800_000) return data;
  const img = await bitmap(data);
  const canvas = document.createElement('canvas');
  let scale = 1;
  do {
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    data = canvas.toDataURL('image/jpeg', 0.82);
    scale *= 0.8;
  } while (data.length > 2_800_000);
  return data;
}
export async function screenshot(page: Page, full: boolean) {
  if (!full) return capture(page);
  await verify(page);
  const target = { tabId: page.id };
  const size = (
    await ext.scripting.executeScript({
      target,
      func: () => ({
        x: scrollX,
        y: scrollY,
        height: Math.max(innerHeight, document.documentElement.scrollHeight),
        width: innerWidth,
        step: innerHeight,
      }),
    })
  )[0].result;
  if (!size || size.height > size.step * 24) throw Error('Page too long (24 screens maximum)');
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')!;
  try {
    for (let y = 0; y < size.height; y += size.step) {
      await verify(page);
      const position = (
        await ext.scripting.executeScript({
          target,
          func: (y: number) => {
            scrollTo({ left: 0, top: y, behavior: 'instant' });
            return scrollY;
          },
          args: [y],
        })
      )[0].result;
      if (position == null) throw Error('Scroll failed');
      await delay(y === 0 ? 250 : 560);
      const img = await bitmap(await capture(page)),
        ratio = img.height / size.step;
      if (!y) {
        const scale = Math.min(
          ratio,
          16000 / size.height,
          Math.sqrt(24000000 / (size.height * size.width)),
        );
        canvas.width = Math.floor(size.width * scale);
        canvas.height = Math.floor(size.height * scale);
        ctx.scale(scale, scale);
      }
      ctx.drawImage(img, 0, position, size.width, size.step);
    }
  } finally {
    await ext.scripting
      .executeScript({
        target,
        func: (x: number, y: number, url: string) => {
          if (location.href === url) scrollTo({ left: x, top: y, behavior: 'instant' });
        },
        args: [size.x, size.y, page.url],
      })
      .catch(() => {});
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}
