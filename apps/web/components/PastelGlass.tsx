import type { ReactNode } from 'react';

export function PastelWash({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}): React.ReactElement {
  return <div className={`ow-pastel-wash ${className}`.trim()}>{children}</div>;
}

export function isDashboardPath(pathname: string): boolean {
  return (
    pathname === '/retailer/dashboard' ||
    pathname === '/wholesaler/dashboard' ||
    pathname === '/laboratory/dashboard'
  );
}

export function isAppGlassPath(_pathname: string): boolean {
  return true;
}
