import './setup-env.js';

import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { prisma } from '@optiworld/db';
import request from 'supertest';

import { createApp } from '../app.js';
import { closeRedis } from '../lib/redis.js';

const app = createApp();
const password = 'OptiWorld123!';
const ownerEmail = 'sales-handover-owner@example.com';

describe('sales list includes pending handover bills', () => {
  after(async () => {
    await removeOrg(ownerEmail);
    await closeRedis();
    await prisma.$disconnect();
  });

  it('keeps an older pending sale findable without changing period totals', async () => {
    await removeOrg(ownerEmail);
    const owner = await onboard('Handover Sales Optics', ownerEmail, 'Sara Handover');
    const token = await activate(owner.orgId, ownerEmail);
    const today = new Date().toISOString().slice(0, 10);
    const issuedAt = new Date(Date.now() - 50 * 86_400_000);

    const customer = await prisma.customer.create({
      data: { orgId: owner.orgId, name: 'Abid Sale', phone: '+92 300 5550165' },
    });
    const invoice = await prisma.invoice.create({
      data: {
        orgId: owner.orgId,
        customerId: customer.id,
        invoiceNumber: 65,
        status: 'CREDIT',
        total: '800.00',
        paymentType: 'CREDIT',
        issuedAt,
        handoverPending: true,
        items: {
          create: {
            productName: 'toyota',
            priceCode: 'HS-1',
            quantity: 1,
            unitPrice: '800.00',
            salePrice: '800.00',
          },
        },
        payments: {
          create: {
            orgId: owner.orgId,
            customerId: customer.id,
            amount: '320.00',
            method: 'CASH',
            notes: 'Partial payment',
          },
        },
      },
    });

    const period = await request(app)
      .get(`/api/v1/retailer/reports/sales?from=${today}&to=${today}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(period.status, 200);
    assert.equal(period.body.data.invoiceCount, 0);
    assert.equal(period.body.data.revenue, '0.00');
    assert.equal(
      period.body.data.invoices.some((row: { id: string }) => row.id === invoice.id),
      false,
    );

    const listed = await request(app)
      .get(`/api/v1/retailer/reports/sales?from=${today}&to=${today}&includeOpenHandover=true`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.invoiceCount, 0);
    assert.equal(listed.body.data.revenue, '0.00');
    const pendingRow = listed.body.data.invoices.find(
      (row: { invoiceNumber: number }) => row.invoiceNumber === 65,
    );
    assert.ok(pendingRow);
    assert.equal(pendingRow.handoverPending, true);
    assert.equal(pendingRow.outstanding, '480.00');

    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { handoverPending: false, handedOverAt: new Date() },
    });

    const afterHandover = await request(app)
      .get(`/api/v1/retailer/reports/sales?from=${today}&to=${today}&includeOpenHandover=true`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(
      afterHandover.body.data.invoices.some(
        (row: { invoiceNumber: number }) => row.invoiceNumber === 65,
      ),
      false,
    );

    const searched = await request(app)
      .get(`/api/v1/retailer/reports/sales?from=${today}&to=${today}&q=65`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(searched.status, 200);
    assert.equal(searched.body.data.invoiceCount, 0);
    assert.equal(searched.body.data.revenue, '0.00');
    const found = searched.body.data.invoices.find(
      (row: { invoiceNumber: number }) => row.invoiceNumber === 65,
    );
    assert.ok(found);
    assert.equal(found.handoverPending, false);
    assert.equal(found.outstanding, '480.00');
  });
});

async function onboard(
  businessName: string,
  email: string,
  fullName: string,
): Promise<{ orgId: string }> {
  const created = await request(app).post('/api/v1/onboarding/complete').send({
    orgType: 'RETAILER',
    businessName,
    city: 'Lahore',
    phone: '+92 300 5550193',
    fullName,
    email,
    password,
  });
  assert.equal(created.status, 201);
  return { orgId: created.body.data.user.orgId as string };
}

async function activate(orgId: string, email: string): Promise<string> {
  await prisma.organisation.update({
    where: { id: orgId },
    data: { subscriptionStatus: 'ACTIVE' },
  });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password });
  assert.equal(login.status, 200);
  return login.body.data.accessToken as string;
}

async function removeOrg(address: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: address } });
  if (!user?.orgId) {
    return;
  }
  const orgId = user.orgId;
  await prisma.alert.deleteMany({ where: { orgId } });
  await prisma.stockMovement.deleteMany({ where: { orgId } });
  await prisma.payment.deleteMany({ where: { orgId } });
  const invoices = await prisma.invoice.findMany({ where: { orgId }, select: { id: true } });
  await prisma.invoiceItem.deleteMany({
    where: { invoiceId: { in: invoices.map((row) => row.id) } },
  });
  await prisma.invoice.deleteMany({ where: { orgId } });
  await prisma.invoiceSequence.deleteMany({ where: { orgId } });
  await prisma.inventoryBatch.deleteMany({ where: { orgId } });
  await prisma.customer.deleteMany({ where: { orgId } });
  await prisma.auditLog.deleteMany({ where: { orgId } });
  await prisma.subscription.deleteMany({ where: { orgId } });
  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
  await prisma.user.deleteMany({ where: { orgId } });
  await prisma.organisation.delete({ where: { id: orgId } });
}
