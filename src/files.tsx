import { useRef, useState } from 'react';
import { Button, LinearProgress } from '@mui/material';
import { Camera, Crop, ImagePlus, Trash2, Upload } from 'lucide-react';
import { bitmap, dataUrl, download, fitShot, images, screenshot, type Page } from './page.ts';
import { Icon, Primary, t, type Report } from './ui.tsx';
import { MAX_DRAFT, type Attachment, type Attr } from './model.ts';

type Rect = { x: number; y: number; w: number; h: number };
function Cropper({ data, done }: { data: string; done: (data?: string) => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [rect, select] = useState<Rect>();
  async function cut() {
    if (!rect) return;
    const img = await bitmap(data);
    const canvas = document.createElement('canvas');
    canvas.width = img.width * rect.w;
    canvas.height = img.height * rect.h;
    canvas.getContext('2d')!.drawImage(img, -rect.x * img.width, -rect.y * img.height);
    done(canvas.toDataURL());
  }
  return (
    <>
      <small>
        {t('Drag over the preview to select an area.', 'Zaznacz obszar na podglądzie.')}
      </small>
      <div
        className="crop"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          start.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        }}
        onPointerMove={(e) => {
          const a = start.current;
          if (!a) return;
          const r = e.currentTarget.getBoundingClientRect(),
            x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
            y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
          select({
            x: Math.min(x, a.x),
            y: Math.min(y, a.y),
            w: Math.abs(x - a.x),
            h: Math.abs(y - a.y),
          });
        }}
        onPointerUp={() => (start.current = null)}
      >
        <img src={data} draggable={false} alt={t('Screenshot', 'Zrzut ekranu')} />
        {rect && (
          <div
            style={{
              left: `${100 * rect.x}%`,
              top: `${100 * rect.y}%`,
              width: `${100 * rect.w}%`,
              height: `${100 * rect.h}%`,
            }}
          />
        )}
      </div>
      <div className="row">
        <Button onClick={() => done()}>{t('Cancel', 'Anuluj')}</Button>
        <Primary disabled={!rect || rect.w < 0.01 || rect.h < 0.01} onClick={cut}>
          {t('Crop', 'Przytnij')}
        </Primary>
      </div>
    </>
  );
}
export function Files({
  page,
  attr,
  files,
  change,
  source,
  report,
}: {
  page: Page;
  attr: Attr;
  files: Attachment[];
  change: (v: Attachment[]) => void;
  source?: string;
  report: Report;
}) {
  const [gallery, show] = useState<Awaited<ReturnType<typeof images>>>(),
    [pending, wait] = useState(false),
    [crop, setCrop] = useState('');
  const many = attr.file_policy?.cardinality === 'many';
  function add(items: Attachment[]) {
    if (
      items.some(
        (i) =>
          i.data.length > MAX_DRAFT ||
          (attr.file_policy?.max_bytes &&
            i.data.split(',')[1].length * 0.75 > attr.file_policy.max_bytes),
      )
    )
      return report(
        t('Attachment too large for this field or draft.', 'Za duży plik dla pola lub szkicu.'),
      );
    show(undefined);
    change(many ? [...files, ...items] : items.slice(0, 1));
  }
  async function work(fn: () => Promise<void>) {
    wait(true);
    try {
      await fn();
    } catch (e) {
      report(e);
    } finally {
      wait(false);
    }
  }
  function remote(url: string) {
    void work(async () => add([await download(url)]));
  }
  function shot(full: boolean, area = false) {
    void work(async () => {
      const data = await fitShot(await screenshot(page, full));
      if (area) setCrop(data);
      else
        add([
          {
            name:
              (full ? 'page' : 'screen') + (data.startsWith('data:image/jpeg') ? '.jpg' : '.png'),
            data,
          },
        ]);
    });
  }
  return (
    <div className="stack tight">
      {files.map((f, i) => (
        <div className="row" key={i}>
          {/^data:image\/(png|jpeg|gif|webp|avif);/.test(f.data) && (
            <img className="thumb" src={f.data} alt="" />
          )}
          <span className="grow">{f.name}</span>
          <Icon
            title={t('Remove file', 'Usuń plik')}
            action={() => change(files.filter((_, k) => k !== i))}
          >
            <Trash2 />
          </Icon>
        </div>
      ))}
      {pending ? (
        <LinearProgress />
      ) : crop ? (
        <Cropper
          data={crop}
          done={(data) => {
            setCrop('');
            if (data) add([{ name: 'crop.png', data }]);
          }}
        />
      ) : (
        <>
          {source && (
            <Button variant="outlined" onClick={() => remote(source)}>
              {t('Add suggested image', 'Dodaj sugerowany obraz')} · {new URL(source).hostname}
            </Button>
          )}
          <div className="row wrap">
            <Button component="label" startIcon={<Upload />}>
              {t('Upload', 'Plik')}
              <input
                hidden
                type="file"
                multiple={many}
                accept={attr.file_policy?.image_only ? 'image/*' : undefined}
                onChange={(e) => {
                  const input = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (input.reduce((sum, f) => sum + f.size, 0) > MAX_DRAFT)
                    return report(t('Files too large for this draft.', 'Za duże pliki.'));
                  if (input.length)
                    void work(async () =>
                      add(
                        await Promise.all(
                          input.map(async (f) => ({ name: f.name, data: await dataUrl(f) })),
                        ),
                      ),
                    );
                }}
              />
            </Button>
            <Button
              startIcon={<ImagePlus />}
              onClick={() =>
                gallery ? show(undefined) : work(async () => show(await images(page)))
              }
            >
              {t('Page images', 'Obrazy strony')}
            </Button>
            <Button startIcon={<Camera />} onClick={() => shot(false)}>
              {t('Screen', 'Ekran')}
            </Button>
            <Button startIcon={<Crop />} onClick={() => shot(false, true)}>
              {t('Area', 'Obszar')}
            </Button>
            <Button onClick={() => shot(true)}>{t('Full page', 'Cała strona')}</Button>
          </div>
          {gallery && (
            <div className="gallery">
              {!gallery.length && t('No images available', 'Brak obrazów')}
              {gallery.map((item, i) => (
                <Button key={i} onClick={() => remote(item.url)}>
                  {item.preview && <img alt="" className="thumb" src={item.preview} />}
                  {item.name || new URL(item.url).pathname.split('/').pop() || 'Image'} ·{' '}
                  {item.width}×{item.height} · {new URL(item.url).hostname}
                </Button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
