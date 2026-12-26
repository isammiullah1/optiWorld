import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  formatReceiptPrescriptionLine,
  labJobNamesForIds,
  receiptLabJobSuffix,
  receiptPrescriptionLines,
  titledReceiptPrescriptionText,
  withReceiptPrescriptionTitle,
} from '@optiworld/shared';

describe('receipt lab jobs', () => {
  it('adds chosen lab jobs in round brackets and leaves empty jobs off the line', () => {
    assert.equal(receiptLabJobSuffix(['Fitting']), ' (Fitting)');
    assert.equal(receiptLabJobSuffix(['Cutting', 'Fitting']), ' (Cutting, Fitting)');
    assert.equal(receiptLabJobSuffix([]), '');
    assert.equal(
      formatReceiptPrescriptionLine(
        'R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1',
        ['Fitting'],
        0,
        true,
      ),
      'Prescription 1: R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1 (Fitting)',
    );
    assert.equal(
      formatReceiptPrescriptionLine('R -1.00 / — × — · L -1.00 / — × —', [], 0, false),
      'R -1.00 / — × — · L -1.00 / — × —',
    );
    const names = labJobNamesForIds(
      ['a', 'b'],
      new Map([
        ['a', 'Fitting'],
        ['b', 'Cutting'],
      ]),
    );
    assert.deepEqual(names, ['Fitting', 'Cutting']);
  });

  it('prints one identical prescription once and labels only distinct prescriptions', () => {
    const reading = 'R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1';
    assert.deepEqual(
      receiptPrescriptionLines(
        [reading, reading, reading],
        [['Fitting'], ['Fitting'], ['Fitting']],
      ),
      ['R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1 (Fitting)'],
    );
    assert.deepEqual(
      receiptPrescriptionLines(
        [
          'R -0.75 / -0.50 × 90 · L -0.75 / -0.25 × 80',
          'R +1.50 / -2.25 × 107 · L +1.50 / -1.50 × 107',
        ],
        [[], []],
      ),
      [
        'Prescription 1: R -0.75 / -0.50 × 90 · L -0.75 / -0.25 × 80',
        'Prescription 2: R +1.50 / -2.25 × 107 · L +1.50 / -1.50 × 107',
      ],
    );
    assert.deepEqual(receiptPrescriptionLines([reading, reading], [['Fitting'], ['Cutting']]), [
      'Prescription 1: R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1 (Fitting)',
      'Prescription 2: R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1 (Cutting)',
    ]);
    assert.deepEqual(
      receiptPrescriptionLines(
        [reading, reading, 'R -1.00 / — × — · L -1.00 / — × —'],
        [['Fitting'], ['Fitting'], ['Cutting', 'Fitting']],
      ),
      [
        'Prescription 1: R -19.75 / -5.75 × 1 · L -19.75 / -5.75 × 1 (Fitting)',
        'Prescription 2: R -1.00 / — × — · L -1.00 / — × — (Cutting, Fitting)',
      ],
    );
    assert.deepEqual(receiptPrescriptionLines([], [], reading), [reading]);
  });

  it('prefixes a stored prescription title in round brackets and leaves untitled text unchanged', () => {
    const reading = 'R -1.75 / -0.50 × 90 · L -1.75 / -0.25 × 80';
    assert.equal(withReceiptPrescriptionTitle('Son', reading), `(Son) ${reading}`);
    assert.equal(withReceiptPrescriptionTitle('Atiq', reading), `(Atiq) ${reading}`);
    assert.equal(withReceiptPrescriptionTitle('  ', reading), reading);
    assert.equal(withReceiptPrescriptionTitle(null, reading), reading);
    assert.equal(withReceiptPrescriptionTitle('Son', `(Son) ${reading}`), `(Son) ${reading}`);
    assert.equal(
      titledReceiptPrescriptionText({
        prescriptionSummary: reading,
        prescriptionSummaries: [reading],
        prescription: { title: 'Son' },
      }),
      `(Son) ${reading}`,
    );
    assert.equal(
      titledReceiptPrescriptionText({
        prescriptionSummary: reading,
        prescriptionSummaries: [reading],
        prescription: { title: '' },
      }),
      reading,
    );
  });
});
