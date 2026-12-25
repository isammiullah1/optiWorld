import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type PageHeadingProps = {
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  as?: 'h1' | 'h2';
};

export function PageHeading({
  icon: Icon,
  title,
  subtitle,
  as: Heading = 'h1',
}: PageHeadingProps): React.ReactElement {
  return (
    <div>
      <div className="flex min-w-0 items-center gap-2">
        <Icon size={22} className="shrink-0 text-navy" aria-hidden="true" />
        <Heading className="min-w-0 text-xl font-semibold text-ink">{title}</Heading>
      </div>
      {subtitle ? (
        typeof subtitle === 'string' ? (
          <p className="mt-0.5 text-sm text-ink2">{subtitle}</p>
        ) : (
          <div className="mt-0.5 text-sm text-ink2">{subtitle}</div>
        )
      ) : null}
    </div>
  );
}
