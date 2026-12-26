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
const email = 'khaata-retailer@example.com';
const otherEmail = 'khaata-other@example.com';

describe('shop khaata', () => {
  after(async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    await closeRedis();
    await prisma.$disconnect();
  });

  it('opens a zero-balance book, records dues and payments, and posts credit sales', async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    const owner = await openShop(email, 'Khaata Optics');
    const other = await openShop(otherEmail, 'Other Optics');

    const opened = await request(app)
      .post('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Paper Book Customer',
        phone: '+92 321 5550101',
        gender: 'FEMALE',
        referredBy: '  City Optical  ',
        openingBalance: '0.00',
      });
    assert.equal(opened.status, 201);
    assert.equal(opened.body.data.balance, '0.00');
    assert.equal(opened.body.data.lines.length, 0);
    const customerId = opened.body.data.customerId as string;
    const openedCustomer = await prisma.customer.findFirst({
      where: { id: customerId, orgId: owner.orgId },
      select: { gender: true, referredBy: true },
    });
    assert.equal(openedCustomer?.gender, 'FEMALE');
    assert.equal(openedCustomer?.referredBy, 'City Optical');

    const unopenedCustomer = await prisma.customer.create({
      data: {
        orgId: owner.orgId,
        name: 'Unopened Record',
        phone: '+92 321 5550199',
        gender: 'MALE',
        referredBy: 'Mall counter',
        creditLimit: '0.00',
      },
      select: { id: true },
    });
    const unopened = await request(app)
      .get('/api/v1/retailer/khaata/unopened')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(unopened.status, 200);
    assert.equal(
      (
        unopened.body.data as Array<{
          id: string;
          gender: string | null;
          referredBy: string | null;
        }>
      ).some(
        (row) =>
          row.id === unopenedCustomer.id &&
          row.gender === 'MALE' &&
          row.referredBy === 'Mall counter',
      ),
      true,
    );

    const listed = await request(app)
      .get('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(listed.status, 200);
    assert.equal(
      (listed.body.data.rows as Array<{ customerId: string; balance: string }>).some(
        (row) => row.customerId === customerId && row.balance === '0.00',
      ),
      true,
    );

    const due = await request(app)
      .post(`/api/v1/retailer/khaata/${customerId}/dues`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '250.00', note: 'Cash udhaar from the paper book' });
    assert.equal(due.status, 201);
    assert.equal(due.body.data.balance, '250.00');
    assert.equal(due.body.data.lines[0].kind, 'MANUAL_DUE');
    const invoicesAfterDue = await prisma.invoice.count({ where: { customerId } });
    assert.equal(invoicesAfterDue, 0);

    const partial = await request(app)
      .post(`/api/v1/retailer/khaata/${customerId}/payments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '100.00', method: 'CASH' });
    assert.equal(partial.status, 201);
    assert.equal(partial.body.data.balance, '150.00');

    const tooMuch = await request(app)
      .post(`/api/v1/retailer/khaata/${customerId}/payments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '150.01', method: 'CASH' });
    assert.equal(tooMuch.status, 422);

    const batch = await prisma.inventoryBatch.create({
      data: {
        orgId: owner.orgId,
        priceCode: 'KH100',
        prefix: 'KH',
        productName: 'Khaata Lens',
        category: 'Lenses',
        salePrice: '80.00',
        stockQty: 5,
        lowStockThreshold: 1,
      },
    });
    const saleCustomer = await request(app)
      .post('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Credit Sale Customer',
        phone: '+92 321 5550102',
        gender: 'MALE',
      });
    assert.equal(saleCustomer.status, 201);
    const saleCustomerId = saleCustomer.body.data.customerId as string;
    const sale = await request(app)
      .post('/api/v1/retailer/invoices')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        localId: randomUUID(),
        customerId: saleCustomerId,
        paymentType: 'CREDIT',
        discount: '0.00',
        items: [
          {
            inventoryBatchId: batch.id,
            quantity: 1,
            unitPrice: '80.00',
            prescription: {
              right: { sphere: '-1.00', cylinder: '', axis: '' },
              left: { sphere: '-1.00', cylinder: '', axis: '' },
              add: '',
              pd: '62',
              notes: '',
              remember: false,
            },
          },
        ],
      });
    assert.equal(sale.status, 201);
    const statement = await request(app)
      .get(`/api/v1/retailer/khaata/${saleCustomerId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(statement.status, 200);
    assert.equal(statement.body.data.balance, '80.00');
    assert.equal(
      (statement.body.data.lines as Array<{ kind: string; given: string }>).some(
        (line) => line.kind === 'CREDIT_SALE' && line.given === '80.00',
      ),
      true,
    );

    const staff = await request(app).post('/api/v1/auth/login').send({
      email: 'staff@brightview.example',
      password,
    });
    const hidden = await request(app)
      .get('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${staff.body.data.accessToken}`);
    assert.equal(hidden.status, 403);

    const foreign = await request(app)
      .get(`/api/v1/retailer/khaata/${customerId}`)
      .set('Authorization', `Bearer ${other.token}`);
    assert.equal(foreign.status, 404);
  });

  it('requires an opening-balance choice and keeps credit, dues, and payments on the same khaata', async () => {
    await removeOrg(email);
    await removeOrg(otherEmail);
    const owner = await openShop(email, 'Khaata Choice Optics');

    const missingChoice = await request(app)
      .post('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Opening Choice Customer',
        phone: '+92 321 5550201',
        gender: 'MALE',
        openingBalance: '500.00',
      });
    assert.equal(missingChoice.status, 422);

    const udhaar = await request(app)
      .post('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Opening Udhaar Customer',
        phone: '+92 321 5550202',
        gender: 'FEMALE',
        openingBalance: '400.00',
        openingBalanceKind: 'UDHAAR',
      });
    assert.equal(udhaar.status, 201);
    assert.equal(udhaar.body.data.balance, '400.00');
    assert.equal(udhaar.body.data.status, 'DUE');
    assert.equal(udhaar.body.data.lines[0].kind, 'OPENING');
    assert.equal(udhaar.body.data.lines[0].given, '400.00');
    assert.equal(udhaar.body.data.lines[0].received, '0.00');
    const udhaarId = udhaar.body.data.customerId as string;

    const due = await request(app)
      .post(`/api/v1/retailer/khaata/${udhaarId}/dues`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '50.00', note: 'Update udhaar on the same khaata' });
    assert.equal(due.status, 201);
    assert.equal(due.body.data.balance, '450.00');

    const payment = await request(app)
      .post(`/api/v1/retailer/khaata/${udhaarId}/payments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '150.00', method: 'CASH' });
    assert.equal(payment.status, 201);
    assert.equal(payment.body.data.balance, '300.00');

    const received = await request(app)
      .post('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Opening Received Customer',
        phone: '+92 321 5550203',
        gender: 'OTHER',
        openingBalance: '500.00',
        openingBalanceKind: 'PAYMENT_RECEIVED',
      });
    assert.equal(received.status, 201);
    assert.equal(received.body.data.balance, '-500.00');
    assert.equal(received.body.data.status, 'SETTLED');
    assert.equal(received.body.data.lines[0].kind, 'OPENING');
    assert.equal(received.body.data.lines[0].given, '0.00');
    assert.equal(received.body.data.lines[0].received, '500.00');
    assert.equal(received.body.data.lines[0].detail, 'Opening payment received');
    const receivedId = received.body.data.customerId as string;

    const listed = await request(app)
      .get('/api/v1/retailer/khaata')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(listed.status, 200);
    const creditRow = (
      listed.body.data.rows as Array<{ customerId: string; balance: string; status: string }>
    ).find((row) => row.customerId === receivedId);
    assert.equal(creditRow?.balance, '-500.00');
    assert.equal(creditRow?.status, 'SETTLED');
    assert.equal(listed.body.data.totalOutstanding, '300.00');

    const overpay = await request(app)
      .post(`/api/v1/retailer/khaata/${receivedId}/payments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '1.00', method: 'CASH' });
    assert.equal(overpay.status, 422);

    const laterDue = await request(app)
      .post(`/api/v1/retailer/khaata/${receivedId}/dues`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: '200.00', note: 'Udhaar after opening payment' });
    assert.equal(laterDue.status, 201);
    assert.equal(laterDue.body.data.balance, '-300.00');

    const batch = await prisma.inventoryBatch.create({
      data: {
        orgId: owner.orgId,
        priceCode: 'KH200',
        prefix: 'KH',
        productName: 'Credit After Opening Lens',
        category: 'Lenses',
        salePrice: '80.00',
        stockQty: 3,
        lowStockThreshold: 1,
      },
    });
    const sale = await request(app)
      .post('/api/v1/retailer/invoices')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        localId: randomUUID(),
        customerId: receivedId,
        paymentType: 'CREDIT',
        discount: '0.00',
        items: [
          {
            inventoryBatchId: batch.id,
            quantity: 1,
            unitPrice: '80.00',
            prescription: {
              right: { sphere: '-1.00', cylinder: '', axis: '' },
              left: { sphere: '-1.00', cylinder: '', axis: '' },
              add: '',
              pd: '62',
              notes: '',
              remember: false,
            },
          },
        ],
      });
    assert.equal(sale.status, 201);
    const afterSale = await request(app)
      .get(`/api/v1/retailer/khaata/${receivedId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(afterSale.status, 200);
    assert.equal(afterSale.body.data.balance, '-220.00');
    assert.equal(
      (afterSale.body.data.lines as Array<{ kind: string }>).some(
        (line) => line.kind === 'CREDIT_SALE',
      ),
      true,
    );
    const books = await prisma.khaataAccount.count({
      where: { orgId: owner.orgId, customerId: receivedId },
    });
    assert.equal(books, 1);
  });
});

async function openShop(
  address: string,
  businessName: string,
): Promise<{ token: string; orgId: string }> {
  const created = await request(app).post('/api/v1/onboarding/complete').send({
    orgType: 'RETAILER',
    businessName,
    city: 'Lahore',
    phone: '+92 300 5550100',
    fullName: 'Khaata Owner',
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
  return { token: login.body.data.accessToken as string, orgId };
}

async function removeOrg(address: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: address } });
  if (!user) {
    return;
  }
  const orgId = user.orgId;
  await prisma.khaataEntry.deleteMany({ where: { orgId } });
  await prisma.khaataAccount.deleteMany({ where: { orgId } });
  await prisma.auditLog.deleteMany({ where: { orgId } });
  await prisma.stockMovement.deleteMany({ where: { orgId } });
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
