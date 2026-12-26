import { colors } from './colors';

export const glass = {
  cream: '#F6EFE4',
  paleBlue: '#D5E6F4',
  lavender: '#DDD4EE',
  wash: '#F3EEE8',
  card: 'rgba(255, 255, 255, 0.42)',
  cardStrong: 'rgba(255, 255, 255, 0.58)',
  chip: 'rgba(255, 255, 255, 0.38)',
  chipOn: 'rgba(0, 49, 83, 0.82)',
  edge: 'rgba(255, 255, 255, 0.88)',
  edgeSoft: 'rgba(255, 255, 255, 0.62)',
  sheen: 'rgba(255, 255, 255, 0.34)',
  header: 'rgba(255, 255, 255, 0.28)',
  rowOdd: 'rgba(255, 255, 255, 0.72)',
  rowEven: 'rgba(213, 230, 244, 0.62)',
  tileAmber: 'rgba(254, 243, 226, 0.82)',
  tileWork: 'rgba(227, 242, 232, 0.82)',
  tileNavy: 'rgba(217, 228, 236, 0.86)',
  summaryTeal: 'rgba(231, 243, 244, 0.84)',
  summaryBlue: 'rgba(229, 242, 247, 0.84)',
  summaryNavy: 'rgba(217, 228, 236, 0.88)',
  summaryAmber: 'rgba(254, 243, 226, 0.86)',
  ink: colors.ink,
  muted: colors.ink2,
  radius: 22,
  radiusInner: 16,
} as const;

export const LIST_TILE_GLASS = [glass.tileAmber, glass.tileWork, glass.tileNavy] as const;

/** Bill-field outline matching the web `--ow-line` input border. */
export const billFieldBorder = {
  borderColor: colors.line,
  borderWidth: 1,
} as const;
