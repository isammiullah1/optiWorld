'use client';

import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  LOGO_FRAME,
  clampPlacement,
  croppedLogoDataUrl,
  fittedPlacement,
  logoFit,
  placementAtScale,
  scaleFromZoom,
  zoomFromScale,
  type LogoFit,
  type LogoMime,
  type LogoPlacement,
} from './logo-crop';

const ZOOM_STEP = 1.15;

export function LogoCropDialog({
  src,
  mime,
  extra = null,
  onConfirm,
  onCancel,
}: {
  src: string;
  mime: LogoMime;
  extra?: React.ReactNode;
  onConfirm: (image: string) => Promise<void>;
  onCancel: () => void;
}): React.ReactElement | null {
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  const preparingRef = useRef(false);
  const fitRef = useRef<LogoFit | null>(null);
  const dragRef = useRef<{ px: number; py: number; x: number; y: number; scale: number } | null>(
    null,
  );
  const savingRef = useRef(false);
  const [fit, setFit] = useState<LogoFit | null>(null);
  const [placement, setPlacement] = useState<LogoPlacement | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  cancelRef.current = onCancel;
  preparingRef.current = preparing;
  fitRef.current = fit;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return;
    }
    const onWheel = (event: WheelEvent): void => {
      const currentFit = fitRef.current;
      if (!currentFit || preparingRef.current) {
        return;
      }
      event.preventDefault();
      const rect = frame.getBoundingClientRect();
      const factor = Math.min(1.25, Math.max(0.8, Math.exp(-event.deltaY * 0.0015)));
      setPlacement((current) => {
        if (!current) {
          return current;
        }
        return placementAtScale(
          current,
          current.scale * factor,
          event.clientX - rect.left,
          event.clientY - rect.top,
          currentFit,
          LOGO_FRAME,
        );
      });
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!preparingRef.current) {
          cancelRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const node = dialogRef.current;
      if (!node) {
        return;
      }
      const items = [
        ...node.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [role="application"]',
        ),
      ];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous instanceof HTMLElement) {
        previous.focus();
      }
    };
  }, []);

  function applyFit(image: HTMLImageElement): void {
    if (image.naturalWidth < 1 || image.naturalHeight < 1) {
      setError('The logo could not be read.');
      setFit(null);
      setPlacement(null);
      return;
    }
    const next = logoFit(image.naturalWidth, image.naturalHeight, LOGO_FRAME);
    setFit(next);
    setPlacement(fittedPlacement(next, LOGO_FRAME));
    setError(null);
  }

  function nudge(direction: 1 | -1): void {
    if (!fit || preparing) {
      return;
    }
    setPlacement((current) => {
      if (!current) {
        return current;
      }
      const factor = direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
      return placementAtScale(
        current,
        current.scale * factor,
        LOGO_FRAME / 2,
        LOGO_FRAME / 2,
        fit,
        LOGO_FRAME,
      );
    });
  }

  function panBy(dx: number, dy: number): void {
    if (!fit || !placement || preparing) {
      return;
    }
    setPlacement(
      clampPlacement({ ...placement, x: placement.x + dx, y: placement.y + dy }, fit, LOGO_FRAME),
    );
  }

  async function confirm(): Promise<void> {
    const image = imageRef.current;
    if (savingRef.current || !image || !placement || image.naturalWidth < 1) {
      return;
    }
    savingRef.current = true;
    setPreparing(true);
    setError(null);
    try {
      const cropped = croppedLogoDataUrl(image, placement, LOGO_FRAME, mime);
      await onConfirm(cropped);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be saved');
      setPreparing(false);
    } finally {
      savingRef.current = false;
    }
  }

  if (typeof document === 'undefined') {
    return null;
  }

  const percent = fit && placement ? Math.round((placement.scale / fit.minScale) * 100) : 100;
  const atMin = fit && placement ? placement.scale <= fit.minScale * 1.001 : true;
  const atMax = fit && placement ? placement.scale >= fit.maxScale * 0.999 : true;
  const zoomValue = fit && placement ? Math.round(zoomFromScale(placement.scale, fit) * 1000) : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !preparing) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logo-crop-title"
        aria-describedby="logo-crop-help"
        aria-busy={preparing}
        tabIndex={-1}
        className="grid max-h-[calc(100vh-2rem)] w-full max-w-md gap-3 overflow-y-auto rounded-xl border border-line bg-white p-4 outline-none"
      >
        <div>
          <h2 id="logo-crop-title" className="text-md font-semibold text-ink">
            Adjust logo
          </h2>
          <p id="logo-crop-help" className="text-sm text-ink2">
            Drag to choose the part that stays in the circle. Zoom in or out, then save. Cancel
            keeps the current logo.
          </p>
        </div>
        <div className="grid place-items-center rounded-xl bg-action-soft p-4">
          <div
            ref={frameRef}
            role="application"
            aria-label="Logo preview. Drag to move. Arrow keys nudge. Scroll to zoom."
            tabIndex={0}
            className="relative cursor-grab touch-none select-none overflow-hidden rounded-full border-2 border-navy bg-white active:cursor-grabbing"
            style={{ width: LOGO_FRAME, height: LOGO_FRAME }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault();
                panBy(16, 0);
              } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                panBy(-16, 0);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                panBy(0, 16);
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                panBy(0, -16);
              }
            }}
            onPointerDown={(event) => {
              if (!placement || preparing) {
                return;
              }
              dragRef.current = {
                px: event.clientX,
                py: event.clientY,
                x: placement.x,
                y: placement.y,
                scale: placement.scale,
              };
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                // Drag still follows pointermove on the frame when capture is unavailable.
              }
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              const currentFit = fitRef.current;
              if (!drag || !currentFit) {
                return;
              }
              setPlacement(
                clampPlacement(
                  {
                    scale: drag.scale,
                    x: drag.x + (event.clientX - drag.px),
                    y: drag.y + (event.clientY - drag.py),
                  },
                  currentFit,
                  LOGO_FRAME,
                ),
              );
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
          >
            <img
              ref={imageRef}
              src={src}
              alt="Logo preview"
              draggable={false}
              onLoad={(event) => applyFit(event.currentTarget)}
              onError={() => setError('The logo could not be read.')}
              className="absolute select-none"
              style={
                placement && fit
                  ? {
                      left: placement.x,
                      top: placement.y,
                      width: fit.naturalWidth * placement.scale,
                      height: fit.naturalHeight * placement.scale,
                      maxWidth: 'none',
                    }
                  : {
                      left: 0,
                      top: 0,
                      width: LOGO_FRAME,
                      height: LOGO_FRAME,
                      maxWidth: 'none',
                      opacity: 0,
                    }
              }
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={preparing || atMin}
            onClick={() => nudge(-1)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink2 disabled:opacity-40"
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <label className="grid min-h-11 min-w-0 flex-1 content-center gap-1 text-sm text-ink2">
            <span>
              Zoom <span className="font-medium text-ink">{percent}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1000}
              step={1}
              value={zoomValue}
              disabled={!fit || preparing}
              aria-label="Zoom"
              aria-valuetext={`${percent}%`}
              className="w-full accent-action disabled:opacity-40"
              onChange={(event) => {
                if (!fit) {
                  return;
                }
                const next = scaleFromZoom(Number(event.target.value) / 1000, fit);
                setPlacement((current) => {
                  if (!current) {
                    return current;
                  }
                  return placementAtScale(
                    current,
                    next,
                    LOGO_FRAME / 2,
                    LOGO_FRAME / 2,
                    fit,
                    LOGO_FRAME,
                  );
                });
              }}
            />
          </label>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={preparing || atMax}
            onClick={() => nudge(1)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink2 disabled:opacity-40"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        {extra}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={preparing}
            onClick={onCancel}
            className="h-11 flex-1 rounded-lg border border-line bg-white text-sm font-medium text-ink2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={preparing || !placement}
            onClick={() => {
              void confirm();
            }}
            className="h-11 flex-1 rounded-lg bg-action text-sm font-medium text-white disabled:opacity-50"
          >
            {preparing ? 'Saving logo…' : 'Use this logo'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
