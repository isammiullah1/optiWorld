import { prisma } from '@optiworld/db';
import type { AuthSessionUser, ShopLogoResult } from '@optiworld/shared';

import {
  billLogoPath,
  decodeBillLogo,
  deleteBillLogo,
  writeBillLogo,
} from '../lib/bill-logo-store.js';
import { AppError } from '../lib/errors.js';
import { isShopOwner, requiredShopOrgId } from '../lib/shop-org.js';

export async function saveShopLogo(
  auth: AuthSessionUser,
  image: string,
  useForBillPad: boolean,
): Promise<ShopLogoResult> {
  const orgId = requiredShopOrgId(auth);
  requireShopEditor(auth);
  const current = await prisma.organisation.findFirst({
    where: { id: orgId, deletedAt: null },
    select: { shopLogoKey: true, billLogoKey: true },
  });
  if (!current) {
    throw new AppError(404, 'NOT_FOUND', 'This shop was not found');
  }
  const decoded = decodeBillLogo(image);
  const shopKey = await writeBillLogo(decoded);
  let billKey: string | null = null;
  try {
    if (useForBillPad) {
      billKey = await writeBillLogo(decoded);
    }
    await prisma.organisation.update({
      where: { id: orgId },
      data: {
        shopLogoKey: shopKey,
        ...(billKey ? { billLogoKey: billKey } : {}),
      },
    });
  } catch (error) {
    await deleteBillLogo(shopKey);
    if (billKey) {
      await deleteBillLogo(billKey);
    }
    throw error;
  }
  await retireLogoKeys(current, shopKey, billKey);
  return { logoUrl: billLogoPath(shopKey) };
}

export async function clearShopLogo(auth: AuthSessionUser): Promise<ShopLogoResult> {
  const orgId = requiredShopOrgId(auth);
  requireShopEditor(auth);
  const current = await prisma.organisation.findFirst({
    where: { id: orgId, deletedAt: null },
    select: { shopLogoKey: true, billLogoKey: true },
  });
  if (!current) {
    throw new AppError(404, 'NOT_FOUND', 'This shop was not found');
  }
  await prisma.organisation.update({
    where: { id: orgId },
    data: { shopLogoKey: null },
  });
  if (current.shopLogoKey && current.shopLogoKey !== current.billLogoKey) {
    await deleteBillLogo(current.shopLogoKey);
  }
  return { logoUrl: null };
}

async function retireLogoKeys(
  current: { shopLogoKey: string | null; billLogoKey: string | null },
  shopKey: string,
  billKey: string | null,
): Promise<void> {
  const live = new Set<string>([shopKey]);
  const nextBill = billKey ?? current.billLogoKey;
  if (nextBill) {
    live.add(nextBill);
  }
  const stale = new Set<string>();
  if (current.shopLogoKey) {
    stale.add(current.shopLogoKey);
  }
  if (billKey && current.billLogoKey) {
    stale.add(current.billLogoKey);
  }
  for (const key of stale) {
    if (!live.has(key)) {
      await deleteBillLogo(key);
    }
  }
}

function requireShopEditor(auth: AuthSessionUser): void {
  if (!isShopOwner(auth)) {
    throw new AppError(403, 'FORBIDDEN', 'Only a shop owner can change the logo');
  }
}
