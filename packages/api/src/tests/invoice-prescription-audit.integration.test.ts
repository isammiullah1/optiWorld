import './setup-env.js';

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, it } from 'node:test';

import { prisma } from '@optiworld/db';
import bcrypt from 'bcrypt';
import request from 'supertest';

import { createApp } from '../app.js';
import { closeRedis } from '../lib/redis.js';

const app = createApp();
const password = 'OptiWorld123!';
const email = 'prescription-audit-retailer@example.com';
const staffEmail = 'prescription-audit-staff@example.com';
const otherEmail = 'prescription-audit-other@example.com';
const originalReading = {
  right: { sphere: '-1.25', cylinder: '-0.50', axis: '90' },
  left: { sphere: '-1.00', cylinder: '', axis: '' },
  add: '1.50',
  pd: '62',
  notes: 'Plastic frame',
  remember: false,
};
const editedReading = {
  title: '',
  right: { sphere: '-1.50', cylinder: '-0.50', axis: '90' },
  left: { sphere: '-1.00', cylinder: '', axis: '' },
  add: '1.50',
  pd: '62',
  notes: 'Plastic frame',
};

describe('invoice prescription audit', () => {
  after(async () => {
    await removeOrg(email);
    await removeOrg(staffEmail);
    await removeOrg(otherEmail);
    await closeRedis();
    await prisma.$disconnect();
  });

  it('records who and when a later prescription edit was made, and keeps shops apart', async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    const created = await request(app).post('/api/v1/onboarding/complete').send({
      orgType: 'RETAILER',
      businessName: 'Audit Optics',
      city: 'Lahore',
      phone: '+92 300 5550199',
      fullName: 'Hina Malik',
      email,
      password,
    });
    assert.equal(created.status, 201);
    const orgId = created.body.data.user.orgId as string;
    await prisma.organisation.update({
      where: { id: orgId },
      data: { subscriptionStatus: 'ACTIVE' },
    });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    const token = login.body.data.accessToken as string;

    const customer = await prisma.customer.create({
      data: { orgId, name: 'Sana Ali', phone: '+92 321 5550199', creditLimit: '5000.00' },
    });
    const batch = await prisma.inventoryBatch.create({
      data: {
        orgId,
        priceCode: 'SV510',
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
      .set('Authorization', `Bearer ${token}`)
      .send({
        localId: randomUUID(),
        customerId: customer.id,
        paymentType: 'CASH',
        discount: '0.00',
        items: [
          {
            inventoryBatchId: batch.id,
            quantity: 1,
            unitPrice: '500.00',
            prescription: originalReading,
          },
        ],
      });
    assert.equal(sale.status, 201);
    const invoiceId = sale.body.data.id as string;
    assert.notEqual(invoiceId, 'b1e87c9e-845d-44a0-bbfe-3aa20cd16463');

    const originalReceipt = await request(app)
      .get(`/api/v1/retailer/invoices/${invoiceId}/receipt`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(originalReceipt.status, 200);
    const originalActivity = originalReceipt.body.data.activity as Array<{
      kind: string;
      details?: Array<{ text: string }>;
    }>;
    assert.equal(
      originalActivity.some((row) =>
        (row.details ?? []).some((detail) => detail.text.includes('Updated the prescription')),
      ),
      false,
    );

    const itemId = originalReceipt.body.data.items[0]?.id as string;
    const updated = await request(app)
      .post(`/api/v1/retailer/invoices/${invoiceId}/prescription`)
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [{ itemId, prescription: editedReading }] });
    assert.equal(updated.status, 200);

    const stored = await prisma.auditLog.findFirst({
      where: {
        orgId,
        entityType: 'Invoice',
        entityId: invoiceId,
        action: 'INVOICE_PRESCRIPTION_UPDATED',
      },
      include: { user: { select: { name: true, orgId: true } } },
    });
    assert.ok(stored);
    assert.equal(stored.user?.name, 'Hina Malik');
    assert.equal(stored.user?.orgId, orgId);
    assert.ok(stored.createdAt instanceof Date);

    const receipt = await request(app)
      .get(`/api/v1/retailer/invoices/${invoiceId}/receipt`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(receipt.status, 200);
    const activity = receipt.body.data.activity as Array<{
      kind: string;
      at: string;
      userName: string | null;
      details?: Array<{ text: string }>;
    }>;
    const edit = activity.find((row) =>
      (row.details ?? []).some((detail) => detail.text.includes('Updated the prescription')),
    );
    assert.ok(edit);
    assert.equal(edit.kind, 'UPDATED');
    assert.equal(edit.userName, 'Hina Malik');
    assert.equal(Number.isNaN(Date.parse(edit.at)), false);
    assert.match(edit.details?.[0]?.text ?? '', /Single Vision/);

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.create({
      data: {
        orgId,
        email: staffEmail,
        passwordHash,
        role: 'STAFF',
        name: 'Ali Staff',
        isActive: true,
      },
    });
    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: staffEmail, password });
    const staffToken = staffLogin.body.data.accessToken as string;
    const staffView = await request(app)
      .get(`/api/v1/retailer/invoices/${invoiceId}/receipt`)
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(staffView.status, 200);
    const staffEdit = await request(app)
      .post(`/api/v1/retailer/invoices/${invoiceId}/prescription`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ items: [{ itemId, prescription: editedReading }] });
    assert.equal(staffEdit.status, 403);

    const other = await request(app).post('/api/v1/onboarding/complete').send({
      orgType: 'RETAILER',
      businessName: 'Other Optics',
      city: 'Karachi',
      phone: '+92 300 5550200',
      fullName: 'Omar Khan',
      email: otherEmail,
      password,
    });
    assert.equal(other.status, 201);
    await prisma.organisation.update({
      where: { id: other.body.data.user.orgId as string },
      data: { subscriptionStatus: 'ACTIVE' },
    });
    const otherLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: otherEmail, password });
    const leaked = await request(app)
      .get(`/api/v1/retailer/invoices/${invoiceId}/receipt`)
      .set('Authorization', `Bearer ${otherLogin.body.data.accessToken as string}`);
    assert.equal(leaked.status, 404);
    const leakedEdit = await request(app)
      .post(`/api/v1/retailer/invoices/${invoiceId}/prescription`)
      .set('Authorization', `Bearer ${otherLogin.body.data.accessToken as string}`)
      .send({ items: [{ itemId, prescription: editedReading }] });
    assert.equal(leakedEdit.status, 404);
  });
});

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
  await prisma.customer.deleteMany({ where: { orgId } });
  await prisma.inventoryBatch.deleteMany({ where: { orgId } });
  await prisma.alert.deleteMany({ where: { orgId } });
  await prisma.subscription.deleteMany({ where: { orgId } });
  await prisma.user.deleteMany({ where: { orgId } });
  await prisma.organisation.delete({ where: { id: orgId } });
}
