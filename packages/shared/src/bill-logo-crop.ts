/** Decoded logo bytes must stay under the bill-logo store limit. */
export const MAX_LOGO_BYTES = 1_048_576;

/** Matches UploadBillLogoSchema's image string length. */
export const MAX_LOGO_DATA_URL_CHARS = 1_500_000;

/** Square crop frame. The bill mark shows this region inside a circle. */
export const LOGO_FRAME = 240;

export type LogoMime = 'image/png' | 'image/jpeg';

export type LogoPlacement = {
  scale: number;
  x: number;
  y: number;
};

export type LogoFit = {
  naturalWidth: number;
  naturalHeight: number;
  minScale: number;
  maxScale: number;
};

export function logoOutputMime(fileType: string): LogoMime {
  return fileType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
}

export function logoFit(naturalWidth: number, naturalHeight: number, frame: number): LogoFit {
  const contain = Math.min(frame / naturalWidth, frame / naturalHeight);
  const cover = Math.max(frame / naturalWidth, frame / naturalHeight);
  return {
    naturalWidth,
    naturalHeight,
    minScale: contain,
    maxScale: Math.max(cover * 4, contain * 4),
  };
}

export function fittedPlacement(fit: LogoFit, frame: number): LogoPlacement {
  return {
    scale: fit.minScale,
    x: (frame - fit.naturalWidth * fit.minScale) / 2,
    y: (frame - fit.naturalHeight * fit.minScale) / 2,
  };
}

export function clampPlacement(
  placement: LogoPlacement,
  fit: LogoFit,
  frame: number,
): LogoPlacement {
  const scale = clampScale(placement.scale, fit);
  return {
    scale,
    x: clampOffset(placement.x, fit.naturalWidth * scale, frame),
    y: clampOffset(placement.y, fit.naturalHeight * scale, frame),
  };
}

export function placementAtScale(
  current: LogoPlacement,
  nextScale: number,
  anchorX: number,
  anchorY: number,
  fit: LogoFit,
  frame: number,
): LogoPlacement {
  if (!(current.scale > 0)) {
    return fittedPlacement(fit, frame);
  }
  const scale = clampScale(nextScale, fit);
  const sourceX = (anchorX - current.x) / current.scale;
  const sourceY = (anchorY - current.y) / current.scale;
  return clampPlacement(
    {
      scale,
      x: anchorX - sourceX * scale,
      y: anchorY - sourceY * scale,
    },
    fit,
    frame,
  );
}

export function scaleFromZoom(t: number, fit: LogoFit): number {
  const clamped = Math.min(1, Math.max(0, t));
  if (!(fit.maxScale > fit.minScale)) {
    return fit.minScale;
  }
  return fit.minScale * (fit.maxScale / fit.minScale) ** clamped;
}

export function zoomFromScale(scale: number, fit: LogoFit): number {
  if (!(fit.maxScale > fit.minScale) || !(scale > 0) || !(fit.minScale > 0)) {
    return 0;
  }
  const t = Math.log(scale / fit.minScale) / Math.log(fit.maxScale / fit.minScale);
  if (!Number.isFinite(t)) {
    return 0;
  }
  return Math.min(1, Math.max(0, t));
}

export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) {
    return dataUrl.length;
  }
  const body = dataUrl.slice(comma + 1).replace(/\s/g, '');
  const pad = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((body.length * 3) / 4) - pad);
}

function clampScale(scale: number, fit: LogoFit): number {
  if (!Number.isFinite(scale)) {
    return fit.minScale;
  }
  return Math.min(fit.maxScale, Math.max(fit.minScale, scale));
}

function clampOffset(offset: number, display: number, frame: number): number {
  if (!Number.isFinite(offset) || !Number.isFinite(display)) {
    return 0;
  }
  if (display >= frame) {
    return Math.min(0, Math.max(frame - display, offset));
  }
  return Math.min(Math.max(offset, 0), frame - display);
}
