import {
  dataUrlBytes,
  MAX_LOGO_BYTES,
  MAX_LOGO_DATA_URL_CHARS,
  type LogoMime,
  type LogoPlacement,
} from '@optiworld/shared';

export {
  dataUrlBytes,
  fittedPlacement,
  clampPlacement,
  logoFit,
  logoOutputMime,
  LOGO_FRAME,
  MAX_LOGO_BYTES,
  MAX_LOGO_DATA_URL_CHARS,
  placementAtScale,
  scaleFromZoom,
  zoomFromScale,
} from '@optiworld/shared';
export type { LogoFit, LogoMime, LogoPlacement } from '@optiworld/shared';

const OUTPUT_SIDES = [512, 384, 320, 256, 192, 128, 96] as const;
const JPEG_QUALITIES = [0.92, 0.8, 0.68, 0.55, 0.42] as const;

export function croppedLogoDataUrl(
  image: HTMLImageElement,
  placement: LogoPlacement,
  frame: number,
  mime: LogoMime,
): string {
  const qualities = mime === 'image/jpeg' ? JPEG_QUALITIES : [0.92];
  for (const side of OUTPUT_SIDES) {
    for (const quality of qualities) {
      const url = paintLogo(image, placement, frame, side, mime, quality);
      if (url.length <= MAX_LOGO_DATA_URL_CHARS && dataUrlBytes(url) <= MAX_LOGO_BYTES) {
        return url;
      }
    }
  }
  throw new Error('The logo must be under 1 MB.');
}

function paintLogo(
  image: HTMLImageElement,
  placement: LogoPlacement,
  frame: number,
  side: number,
  mime: LogoMime,
  quality: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('The logo could not be prepared.');
  }
  if (mime === 'image/jpeg') {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, side, side);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  const ratio = side / frame;
  context.drawImage(
    image,
    placement.x * ratio,
    placement.y * ratio,
    image.naturalWidth * placement.scale * ratio,
    image.naturalHeight * placement.scale * ratio,
  );
  const url = canvas.toDataURL(mime, quality);
  if (!url.startsWith(`data:${mime};base64,`)) {
    throw new Error('The logo could not be prepared.');
  }
  return url;
}
