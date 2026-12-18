import { prisma } from '@optiworld/db';
import type {
  AuthSessionUser,
  CreateWholesalerStaffRequest,
  UpdateWholesalerStaffRequest,
  WholesalerAccess,
  WholesalerFeature,
  WholesalerStaffMember,
} from '@optiworld/shared';
import { resolveWholesalerFeatures } from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import { hashPassword } from '../lib/password.js';

export async function getWholesalerAccess(auth: AuthSessionUser): Promise<WholesalerAccess> {
  const orgId = requireWholesaler(auth);
  const user = await prisma.user.findFirst({
    where: { id: auth.userId, orgId, isActive: true },
    select: { id: true, name: true, email: true, phone: true, role: true, featureAccess: true },
  });
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'This account could not be found');
  }
  return {
    account: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role === 'ADMIN' ? 'ADMIN' : 'ORDER_HANDLER',
    },
    features: resolveWholesalerFeatures(user.role, user.featureAccess),
  };
}

export async function listWholesalerStaff(auth: AuthSessionUser): Promise<WholesalerStaffMember[]> {
  const orgId = requireWholesaler(auth);
  requireAdmin(auth);
  const users = await prisma.user.findMany({
    where: { orgId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      featureAccess: true,
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });
  return users.map(toStaff);
}

export async function createWholesalerStaff(
  auth: AuthSessionUser,
  input: CreateWholesalerStaffRequest,
): Promise<WholesalerStaffMember> {
  const orgId = requireWholesaler(auth);
  requireAdmin(auth);
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new AppError(422, 'VALIDATION_ERROR', 'That email is already in use');
  }
  const created = await prisma.user.create({
    data: {
      orgId,
      email,
      name: input.name,
      phone: emptyToNull(input.phone),
      passwordHash: await hashPassword(input.password),
      role: input.role,
      isActive: true,
      featureAccess: input.role === 'ORDER_HANDLER' ? input.features : undefined,
    },
    select: staffSelect,
  });
  await prisma.auditLog.create({
    data: {
      orgId,
      userId: auth.userId,
      action: 'WHOLESALER_STAFF_CREATED',
      entityType: 'User',
      entityId: created.id,
      metadata: { role: created.role },
    },
  });
  return toStaff(created);
}

export async function updateWholesalerStaff(
  auth: AuthSessionUser,
  userId: string,
  input: UpdateWholesalerStaffRequest,
): Promise<WholesalerStaffMember> {
  const orgId = requireWholesaler(auth);
  requireAdmin(auth);
  const existing = await prisma.user.findFirst({
    where: { id: userId, orgId },
    select: { id: true, role: true, isActive: true },
  });
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'That account could not be found');
  }
  if (existing.id === auth.userId && !input.isActive) {
    throw new AppError(422, 'VALIDATION_ERROR', 'You cannot deactivate your own account');
  }
  if (
    existing.role === 'ADMIN' &&
    existing.isActive &&
    (input.role !== 'ADMIN' || !input.isActive)
  ) {
    await assertAnotherAdmin(orgId, existing.id);
  }
  const nextPassword = input.password?.trim() ?? '';
  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      name: input.name,
      phone: emptyToNull(input.phone),
      role: input.role,
      isActive: input.isActive,
      featureAccess: input.role === 'ORDER_HANDLER' ? input.features : undefined,
      ...(nextPassword.length > 0 ? { passwordHash: await hashPassword(nextPassword) } : {}),
    },
    select: staffSelect,
  });
  await prisma.auditLog.create({
    data: {
      orgId,
      userId: auth.userId,
      action: 'WHOLESALER_STAFF_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      metadata: { role: updated.role, isActive: updated.isActive },
    },
  });
  return toStaff(updated);
}

export async function deleteWholesalerStaff(
  auth: AuthSessionUser,
  userId: string,
): Promise<{ id: string }> {
  const orgId = requireWholesaler(auth);
  requireAdmin(auth);
  const existing = await prisma.user.findFirst({
    where: { id: userId, orgId },
    select: { id: true, role: true, isActive: true, name: true },
  });
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'That account could not be found');
  }
  if (existing.id === auth.userId) {
    throw new AppError(422, 'VALIDATION_ERROR', 'You cannot delete your own account');
  }
  if (existing.role === 'ADMIN' && existing.isActive) {
    await assertAnotherAdmin(orgId, existing.id);
  }
  const messages = await prisma.chatMessage.count({ where: { senderUserId: existing.id } });
  if (messages > 0) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'This account has sent order messages and cannot be deleted',
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'WHOLESALER_STAFF_DELETED',
        entityType: 'User',
        entityId: existing.id,
        metadata: { name: existing.name },
      },
    });
    await tx.user.delete({ where: { id: existing.id } });
  });
  return { id: existing.id };
}

export async function assertWholesalerFeature(
  auth: AuthSessionUser,
  feature: WholesalerFeature,
): Promise<void> {
  if (auth.orgType !== 'WHOLESALER') {
    return;
  }
  const orgId = requireWholesaler(auth);
  if (auth.role === 'ADMIN') {
    return;
  }
  const user = await prisma.user.findFirst({
    where: { id: auth.userId, orgId, isActive: true },
    select: { role: true, featureAccess: true },
  });
  if (!user) {
    throw new AppError(403, 'FORBIDDEN', 'This account is inactive');
  }
  const features = resolveWholesalerFeatures(user.role, user.featureAccess);
  if (!features.includes(feature)) {
    throw new AppError(403, 'FORBIDDEN', 'This account cannot use that section');
  }
}

export async function assertWholesalerAnyFeature(
  auth: AuthSessionUser,
  allowed: readonly WholesalerFeature[],
): Promise<void> {
  if (auth.orgType !== 'WHOLESALER' || auth.role === 'ADMIN') {
    return;
  }
  const orgId = requireWholesaler(auth);
  const user = await prisma.user.findFirst({
    where: { id: auth.userId, orgId, isActive: true },
    select: { role: true, featureAccess: true },
  });
  if (!user) {
    throw new AppError(403, 'FORBIDDEN', 'This account is inactive');
  }
  const features = resolveWholesalerFeatures(user.role, user.featureAccess);
  if (!allowed.some((feature) => features.includes(feature))) {
    throw new AppError(403, 'FORBIDDEN', 'This account cannot use that section');
  }
}

const staffSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  featureAccess: true,
} as const;

function toStaff(user: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  featureAccess: unknown;
}): WholesalerStaffMember {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role === 'ADMIN' ? 'ADMIN' : 'ORDER_HANDLER',
    isActive: user.isActive,
    features: resolveWholesalerFeatures(user.role, user.featureAccess),
  };
}

async function assertAnotherAdmin(orgId: string, exceptId: string): Promise<void> {
  const others = await prisma.user.count({
    where: { orgId, role: 'ADMIN', isActive: true, id: { not: exceptId } },
  });
  if (others === 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'The wholesaler needs at least one active admin');
  }
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length === 0 ? null : trimmed;
}

function requireWholesaler(auth: AuthSessionUser): string {
  if (auth.orgType !== 'WHOLESALER' || !auth.orgId) {
    throw new AppError(403, 'FORBIDDEN', 'This action is available to wholesalers');
  }
  return auth.orgId;
}

function requireAdmin(auth: AuthSessionUser): void {
  if (auth.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only a wholesaler admin can do this');
  }
}
