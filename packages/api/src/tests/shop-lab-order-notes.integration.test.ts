import './setup-env.js';

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';

import { prisma } from '@optiworld/db';
import request from 'supertest';

import { createApp } from '../app.js';
import { closeRedis } from '../lib/redis.js';

const app = createApp();
const password = 'OptiWorld123!';
const email = 'shop-lab-notes@example.com';
const otherEmail = 'shop-lab-notes-other@example.com';

describe('shop lab order notes', () => {
  after(async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    await closeRedis();
    await prisma.$disconnect();
  });

  it('saves a note on the lab order without changing the bill', async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    const shop = await onboard(email, 'Notes Optics');
    const other = await onboard(otherEmail, 'Other Notes Optics');

    const services = await request(app)
      .get('/api/v1/retailer/shop-lab-services')
      .set('Authorization', `Bearer ${shop.token}`);
    assert.equal(services.status, 200);
    const serviceId = services.body.data[0].id as string;
    const priced = await request(app)
      .patch(`/api/v1/retailer/shop-lab-services/${serviceId}`)
      .set('Authorization', `Bearer ${shop.token}`)
      .send({ name: services.body.data[0].name, price: '150.00', isActive: true });
    assert.equal(priced.status, 200);

    const customer = await prisma.customer.create({
      data: { orgId: shop.orgId, name: 'Sana Ali', phone: '+92 321 5550199' },
    });
    const batch = await prisma.inventoryBatch.create({
      data: {
        orgId: shop.orgId,
        priceCode: 'SV500',
        prefix: 'LN',
        productName: 'Single Vision',
        brand: 'Bright',
        category: 'Lenses',
        salePrice: '500.00',
        stockQty: 4,
        lowStockThreshold: 1,
      },
    });

    const sale = await request(app)
      .post('/api/v1/retailer/invoices')
      .set('Authorization', `Bearer ${shop.token}`)
      .send({
        localId: randomUUID(),
        customerId: customer.id,
        paymentType: 'CASH',
        discount: '0.00',
        sendPrescriptionToLab: true,
        items: [
          {
            inventoryBatchId: batch.id,
            quantity: 1,
            unitPrice: '500.00',
            prescription: {
              right: { sphere: '-1.00', cylinder: '', axis: '' },
              left: { sphere: '-1.25', cylinder: '', axis: '' },
              add: '',
              pd: '62',
              notes: '',
              remember: false,
              labServiceIds: [serviceId],
            },
          },
        ],
      });
    assert.equal(sale.status, 201);
    const invoiceId = sale.body.data.id as string;
    const before = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { items: true, payments: true },
    });

    const listed = await request(app)
      .get('/api/v1/retailer/lab-orders')
      .set('Authorization', `Bearer ${shop.token}`);
    assert.equal(listed.status, 200);
    const orderId = listed.body.data.orders[0].id as string;
    assert.equal(listed.body.data.orders[0].notes, null);

    const saved = await request(app)
      .patch(`/api/v1/retailer/lab-orders/${orderId}/notes`)
      .set('Authorization', `Bearer ${shop.token}`)
      .send({ notes: '  Polish the edges.  ' });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.notes, 'Polish the edges.');

    const detail = await request(app)
      .get(`/api/v1/retailer/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${shop.token}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.notes, 'Polish the edges.');
    assert.equal(detail.body.data.total, before.total.toFixed(2));
    assert.equal(detail.body.data.items[0].quantity, before.items[0]?.quantity);
    assert.equal(detail.body.data.items[0].lineTotal, '500.00');

    const after = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { items: true, payments: true },
    });
    assert.equal(after.total.toFixed(2), before.total.toFixed(2));
    assert.equal(after.status, before.status);
    assert.equal(after.items.length, before.items.length);
    assert.equal(after.items[0]?.quantity, before.items[0]?.quantity);
    assert.equal(after.items[0]?.salePrice.toFixed(2), before.items[0]?.salePrice.toFixed(2));
    assert.equal(after.payments.length, before.payments.length);

    const hidden = await request(app)
      .patch(`/api/v1/retailer/lab-orders/${orderId}/notes`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ notes: 'Should not save' });
    assert.equal(hidden.status, 404);
  });
});

async function onboard(
  address: string,
  businessName: string,
): Promise<{ orgId: string; token: string }> {
  const created = await request(app).post('/api/v1/onboarding/complete').send({
    orgType: 'RETAILER',
    businessName,
    city: 'Lahore',
    phone: '+92 300 5550199',
    fullName: 'Hina Malik',
    email: address,
    password,
  });
  assert.equal(created.status, 201);
  const orgId = created.body.data.user.orgId as string;
  await prisma.organisation.update({
    where: { id: orgId },
    data: { subscriptionStatus: 'ACTIVE' },
  });
  const login = await request(app).post('/api/v1/auth/login').send({ email: address, password });
  assert.equal(login.status, 200);
  return { orgId, token: login.body.data.accessToken as string };
}

async function removeOrg(address: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: address } });
  if (!user) {
    return;
  }
  const orgId = user.orgId;
  await prisma.auditLog.deleteMany({ where: { orgId } });
  await prisma.invoiceItem.deleteMany({ where: { invoice: { orgId } } });
  await prisma.payment.deleteMany({ where: { orgId } });
  await prisma.invoice.deleteMany({ where: { orgId } });
  await prisma.invoiceSequence.deleteMany({ where: { orgId } });
  await prisma.shopLabService.deleteMany({ where: { orgId } });
  await prisma.customer.deleteMany({ where: { orgId } });
  await prisma.inventoryBatch.deleteMany({ where: { orgId } });
  await prisma.alert.deleteMany({ where: { orgId } });
  await prisma.subscription.deleteMany({ where: { orgId } });
  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
  await prisma.user.deleteMany({ where: { orgId } });
  await prisma.organisation.delete({ where: { id: orgId } });
}
