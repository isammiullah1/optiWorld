import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { receiptSendDigits } from '@optiworld/shared';

describe('receipt WhatsApp number', () => {
  it('uses the saved WhatsApp number when phone is empty', () => {
    assert.equal(receiptSendDigits(null, '+92 3215584594'), '923215584594');
  });

  it('uses the saved phone when WhatsApp is empty', () => {
    assert.equal(receiptSendDigits('+92 300 5550188', null), '923005550188');
  });

  it('prefers WhatsApp when both numbers are on file', () => {
    assert.equal(receiptSendDigits('+92 300 5550188', '+92 3215584594'), '923215584594');
  });

  it('returns empty only when neither number has digits', () => {
    assert.equal(receiptSendDigits(null, null), '');
    assert.equal(receiptSendDigits('  ', ''), '');
  });
});
