'use client';

import { Glasses } from 'lucide-react';
import { useEffect, useState } from 'react';

import { resolveBillLogoUrl } from './ShopMark';

export function SidebarShopMark({ logoUrl }: { logoUrl: string | null }): React.ReactElement {
  const [failed, setFailed] = useState(false);
  const src = resolveBillLogoUrl(logoUrl);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (src && !failed) {
    return (
      <span className="grid h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-white/20 bg-white">
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }
  return (
    <span
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-action text-white"
      aria-hidden="true"
    >
      <Glasses size={18} />
    </span>
  );
}
