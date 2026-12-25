import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  billPrescriptionSlotCount,
  labQuantityIssue,
  readingsForLabQuantity,
  REPEAT_PRESCRIPTION_AND_LAB_LABEL,
} from '@optiworld/shared';

const reading = {
  labOrgId: '10000000-0000-4000-8000-000000000004',
  labServiceIds: ['10000000-0000-4000-8000-000000000099'],
};

describe('lab quantity prescriptions', () => {
  it('keeps the repeat checkbox label exact', () => {
    assert.equal(REPEAT_PRESCRIPTION_AND_LAB_LABEL, 'Use same Prescription and lab jobs for all');
  });

  it('asks for one prescription per unit unless the line repeats', () => {
    assert.equal(billPrescriptionSlotCount(3, false), 3);
    assert.equal(billPrescriptionSlotCount(3, true), 1);
    assert.equal(
      labQuantityIssue(
        { quantity: 3, prescriptions: [reading, null, null] },
        'Lens',
        true,
        { assignAllToLab: true },
        { requireJobs: true },
      ),
      'Add a prescription for each quantity of Lens.',
    );
    assert.equal(
      labQuantityIssue(
        {
          quantity: 3,
          prescriptions: [reading],
          repeatPrescriptionAndLab: true,
        },
        'Lens',
        true,
        { assignAllToLab: true },
        { requireJobs: true },
      ),
      null,
    );
  });

  it('copies the repeated prescription onto every unit', () => {
    const slots = readingsForLabQuantity({
      quantity: 3,
      prescriptions: [reading],
      repeatPrescriptionAndLab: true,
    });
    assert.equal(slots.length, 3);
    assert.deepEqual(slots[0], reading);
    assert.deepEqual(slots[2], reading);
  });

  it('requires a prescription for every quantity even when the line is not sent to a lab', () => {
    assert.equal(
      labQuantityIssue(
        { quantity: 3, prescriptions: [{ labServiceIds: reading.labServiceIds }] },
        'Lens',
        true,
        {},
        { requireJobs: true },
      ),
      'Add a prescription for each quantity of Lens.',
    );
    assert.equal(
      labQuantityIssue({ quantity: 1 }, 'Lens', true, {}, { requireJobs: true }),
      'Add a prescription for Lens.',
    );
    assert.equal(
      labQuantityIssue(
        { quantity: 3, prescriptions: [reading], repeatPrescriptionAndLab: true },
        'Lens',
        true,
        {},
        { requireJobs: true },
      ),
      null,
    );
  });

  it('requires a lab job on each prescription that is going to a lab', () => {
    assert.equal(
      labQuantityIssue(
        {
          quantity: 2,
          prescriptions: [
            { labOrgId: reading.labOrgId },
            { labOrgId: reading.labOrgId, labServiceIds: reading.labServiceIds },
          ],
        },
        'Lens',
        true,
        {},
        { requireJobs: true },
      ),
      'Choose lab jobs for each prescription of Lens.',
    );
    assert.equal(
      labQuantityIssue(
        {
          quantity: 2,
          prescriptions: [{ labOrgId: reading.labOrgId, labServiceIds: reading.labServiceIds }],
          repeatPrescriptionAndLab: true,
        },
        'Lens',
        true,
        {},
        { requireJobs: true },
      ),
      null,
    );
  });
});
