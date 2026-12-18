'use client';

import { Crop, ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { LogoCropDialog } from './LogoCropDialog';
import { MAX_LOGO_BYTES, logoOutputMime, type LogoMime } from './logo-crop';
import { ShopMark } from './ShopMark';

const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp']);

type PendingLogo = {
  src: string;
  mime: LogoMime;
};

export function ShopLogoField({
  shopName,
  logoUrl,
  disabled,
  busy,
  onUpload,
  onRemove,
}: {
  shopName: string;
  logoUrl: string | null;
  disabled: boolean;
  busy: boolean;
  onUpload: (image: string, useForBillPad: boolean) => Promise<void>;
  onRemove: () => Promise<void>;
}): React.ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingLogo | null>(null);
  const [opening, setOpening] = useState(false);
  const [useForBillPad, setUseForBillPad] = useState(false);

  function stage(next: PendingLogo): void {
    setUseForBillPad(false);
    setError(null);
    setPending(next);
  }

  async function openSavedLogo(): Promise<void> {
    if (!logoUrl || disabled || busy || opening) {
      return;
    }
    setOpening(true);
    setError(null);
    try {
      const response = await fetch(logoUrl);
      if (!response.ok) {
        throw new Error('The logo could not be read.');
      }
      const blob = await response.blob();
      const src = await readBlob(blob);
      stage({ src, mime: logoOutputMime(mimeFromLogo(blob.type, logoUrl)) });
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be read.');
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="grid gap-3">
      <ShopMark name={shopName} logoUrl={logoUrl} />
      <p className="text-sm text-ink2">
        PNG, JPG, or WebP, under 1 MB. It appears beside the shop name.
      </p>
      {disabled ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Shop profile logo"
            disabled={busy}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) {
                return;
              }
              if (!ACCEPTED.has(file.type) || file.size > MAX_LOGO_BYTES) {
                setError(
                  file.size > MAX_LOGO_BYTES
                    ? 'The logo must be under 1 MB.'
                    : 'Use a PNG, JPG, or WebP logo.',
                );
                return;
              }
              const reader = new FileReader();
              reader.onload = () => {
                const image = reader.result;
                if (typeof image !== 'string') {
                  setError('The logo could not be read.');
                  return;
                }
                stage({ src: image, mime: logoOutputMime(file.type) });
              };
              reader.onerror = () => setError('The logo could not be read.');
              reader.readAsDataURL(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm text-ink2 disabled:bg-canvas"
          >
            <ImagePlus size={16} className="text-action" aria-hidden="true" />
            {busy ? 'Saving logo…' : logoUrl ? 'Replace logo' : 'Upload logo'}
          </button>
          {logoUrl ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                void onRemove().catch((caught: unknown) => {
                  setError(
                    caught instanceof Error ? caught.message : 'The logo could not be removed',
                  );
                });
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-danger disabled:opacity-50"
            >
              <Trash2 size={16} aria-hidden="true" />
              Remove logo
            </button>
          ) : null}
          {logoUrl ? (
            <button
              type="button"
              disabled={busy || opening}
              onClick={() => {
                void openSavedLogo();
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-action bg-white px-4 text-sm text-action disabled:opacity-50"
            >
              <Crop size={16} aria-hidden="true" />
              {opening ? 'Opening logo…' : 'Adjust logo'}
            </button>
          ) : null}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {pending ? (
        <LogoCropDialog
          src={pending.src}
          mime={pending.mime}
          extra={
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={useForBillPad}
                disabled={busy}
                onChange={(event) => setUseForBillPad(event.target.checked)}
                className="h-4 w-4 accent-action"
              />
              Use this Logo for Bill Pad
            </label>
          }
          onCancel={() => {
            if (!busy) {
              setPending(null);
            }
          }}
          onConfirm={async (image) => {
            await onUpload(image, useForBillPad);
            setPending(null);
            setUseForBillPad(false);
          }}
        />
      ) : null}
    </div>
  );
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('The logo could not be read.'));
    };
    reader.onerror = () => reject(new Error('The logo could not be read.'));
    reader.readAsDataURL(blob);
  });
}

function mimeFromLogo(blobType: string, url: string): string {
  if (blobType === 'image/png' || blobType === 'image/jpeg' || blobType === 'image/webp') {
    return blobType;
  }
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (path.endsWith('.webp')) {
    return 'image/webp';
  }
  return 'image/png';
}
