export function BrandMark({ size = 40 }: { size?: number }): React.ReactElement {
  const glyph = Math.round(size * 0.55);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-navy"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={glyph} height={glyph} viewBox="0 0 22 22" fill="none">
        <circle cx="11" cy="11" r="7" stroke="white" strokeWidth="2" />
        <circle cx="11" cy="11" r="2.5" fill="white" />
      </svg>
    </span>
  );
}
