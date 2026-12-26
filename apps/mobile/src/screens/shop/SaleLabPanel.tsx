import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  JOB_STATUS_LABEL,
  labJobNeedsLabDecision,
  prescriptionIssuePaths,
  type ConnectedLab,
  type JobStatus,
  type LabServiceRow,
  type PosReceipt,
  type ReceiptPrescription,
  type ShopLabOrderList,
  type ShopLabOrderStatus,
  type ShopLabService,
} from '@optiworld/shared';

import { colors } from '../../theme/colors';
import { RevealSection } from '../../utils/reveal-section';
import { loadShopLabOrders, loadShopLabServices } from '../../services/feature-api';
import {
  cancelMobileInvoiceLab,
  loadMobileLabRateCard,
  loadMobileLabs,
  sendMobileInvoiceLab,
  unsendMobileInvoiceLab,
  updateMobilePrescription,
} from '../../services/pos-billing';
import { mobileOrgType } from '../../services/shop-scope';
import {
  mappedFieldRef,
  nextFieldProps,
  type FieldRef,
  type NextFieldTarget,
} from '../../utils/next-field';

const SHOP_LAB_STATUS_LABEL: Record<ShopLabOrderStatus, string> = {
  NEW: 'New Order',
  IN_LAB: 'In Lab',
  RECEIVED: 'Received',
  COMPLETED: 'Completed',
  DELIVERED: 'Delivered',
};

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function SaleLabPanel({
  receipt,
  canEdit,
  onChanged,
  onNotice,
  onError,
}: {
  receipt: PosReceipt;
  canEdit: boolean;
  onChanged: () => Promise<void>;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}): React.ReactElement | null {
  const retailer = mobileOrgType() === 'RETAILER';
  const prescriptionItems = receipt.items.filter((item) => item.prescription);
  const [drafts, setDrafts] = useState<Record<string, ReceiptPrescription>>({});
  const [labs, setLabs] = useState<ConnectedLab[]>([]);
  const [labsReady, setLabsReady] = useState(false);
  const [labId, setLabId] = useState('');
  const [services, setServices] = useState<LabServiceRow[]>([]);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [shopOrder, setShopOrder] = useState<ShopLabOrderList['orders'][number] | null>(null);
  const [shopServices, setShopServices] = useState<ShopLabService[]>([]);
  const [busy, setBusy] = useState(false);
  const [cancelLab, setCancelLab] = useState(false);
  const [reason, setReason] = useState('');
  const fieldRefs = useRef<Record<string, FieldRef>>({});

  useEffect(() => {
    const next: Record<string, ReceiptPrescription> = {};
    for (const item of receipt.items) {
      if (item.prescription) {
        next[item.id] = item.prescription;
      }
    }
    setDrafts(next);
  }, [receipt]);

  useEffect(() => {
    if (!retailer) {
      return;
    }
    setLabsReady(false);
    void loadMobileLabs()
      .then((rows) => {
        setLabs(rows);
        setLabsReady(true);
      })
      .catch(() => {
        setLabs([]);
        setLabsReady(true);
      });
  }, [retailer]);

  useEffect(() => {
    if (!retailer || !labsReady || labs.length > 0) {
      setShopOrder(null);
      setShopServices([]);
      return;
    }
    void loadShopLabOrders()
      .then((list) => {
        setShopOrder(list.orders.find((order) => order.invoiceId === receipt.id) ?? null);
      })
      .catch(() => setShopOrder(null));
    void loadShopLabServices()
      .then((rows) => setShopServices(rows.filter((row) => row.isActive)))
      .catch(() => setShopServices([]));
  }, [labs.length, labsReady, receipt.id, retailer]);

  useEffect(() => {
    setServiceIds([]);
    if (!labId) {
      setServices([]);
      return;
    }
    void loadMobileLabRateCard(labId)
      .then(setServices)
      .catch(() => setServices([]));
  }, [labId]);

  if (prescriptionItems.length === 0 && receipt.labJobs.length === 0 && !retailer) {
    return null;
  }

  const activeJobs = receipt.labJobs.filter(
    (job) => job.status !== 'CANCELLED' && job.status !== 'OUTSOURCED',
  );
  const early = (status: JobStatus): boolean =>
    status === 'SUBMITTED' || status === 'CONFIRMED' || status === 'REJECTED';
  const canTakeBack = activeJobs.length > 0 && activeJobs.every((job) => early(job.status));
  const held = activeJobs.filter((job) => labJobNeedsLabDecision(job.status));
  const updateHold =
    held.some((job) => job.status === 'RECEIVED') &&
    held.every((job) => job.status === 'RECEIVED') &&
    activeJobs.every((job) => early(job.status) || job.status === 'RECEIVED');
  const cancelHold =
    held.length > 0 &&
    activeJobs.every((job) => early(job.status) || labJobNeedsLabDecision(job.status));
  const finished = activeJobs.some((job) => job.status === 'DISPATCHED');
  const canEditPrescription =
    canEdit && !receipt.cancelledAt && (activeJobs.length === 0 || canTakeBack || updateHold);
  const ownLab = retailer && labsReady && labs.length === 0;
  const labLabel =
    activeJobs.length > 0
      ? activeJobs
          .map((job) => `${job.referenceNumber} · ${job.labName} · ${JOB_STATUS_LABEL[job.status]}`)
          .join(', ')
      : shopOrder
        ? `Shop lab · ${SHOP_LAB_STATUS_LABEL[shopOrder.status]}`
        : 'Not sent to a laboratory';
  const ownLabNames = shopOrder?.services.length
    ? shopOrder.services
    : shopServices.map((service) => service.name);

  async function run(action: () => Promise<{ message: string }>): Promise<void> {
    setBusy(true);
    onError('');
    try {
      const result = await action();
      setCancelLab(false);
      setReason('');
      onNotice(result.message);
      await onChanged();
    } catch (caught: unknown) {
      onError(caught instanceof Error ? caught.message : 'The bill could not be updated');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      {prescriptionItems.map((item) => {
        const draft = drafts[item.id] ?? item.prescription;
        if (!draft) {
          return null;
        }
        const titleRef = mappedFieldRef(fieldRefs, `${item.id}-title`);
        const rightSphereRef = mappedFieldRef(fieldRefs, `${item.id}-rs`);
        const rightCylinderRef = mappedFieldRef(fieldRefs, `${item.id}-rc`);
        const rightAxisRef = mappedFieldRef(fieldRefs, `${item.id}-ra`);
        const rightAddRef = mappedFieldRef(fieldRefs, `${item.id}-radd`);
        const leftSphereRef = mappedFieldRef(fieldRefs, `${item.id}-ls`);
        const leftCylinderRef = mappedFieldRef(fieldRefs, `${item.id}-lc`);
        const leftAxisRef = mappedFieldRef(fieldRefs, `${item.id}-la`);
        const leftAddRef = mappedFieldRef(fieldRefs, `${item.id}-ladd`);
        const addRef = mappedFieldRef(fieldRefs, `${item.id}-add`);
        const pdRef = mappedFieldRef(fieldRefs, `${item.id}-pd`);
        const notesRef = mappedFieldRef(fieldRefs, `${item.id}-notes`);
        return (
          <View key={item.id} style={styles.block}>
            <Text style={styles.section}>{item.productName}</Text>
            <Field
              editable={canEditPrescription}
              label="Title"
              inputRef={titleRef}
              nextField={rightSphereRef}
              onChange={(title) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, title } }))
              }
              value={draft.title ?? ''}
            />
            <Text style={styles.hint}>Right eye</Text>
            <EyeFields
              editable={canEditPrescription}
              eye={draft.right}
              sphereRef={rightSphereRef}
              cylinderRef={rightCylinderRef}
              axisRef={rightAxisRef}
              addRef={rightAddRef}
              nextAfterAdd={leftSphereRef}
              onChange={(right) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, right } }))
              }
            />
            <Text style={styles.hint}>Left eye</Text>
            <EyeFields
              editable={canEditPrescription}
              eye={draft.left}
              sphereRef={leftSphereRef}
              cylinderRef={leftCylinderRef}
              axisRef={leftAxisRef}
              addRef={leftAddRef}
              nextAfterAdd={addRef}
              onChange={(left) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, left } }))
              }
            />
            <Field
              editable={canEditPrescription}
              label="Add"
              inputRef={addRef}
              nextField={pdRef}
              onChange={(add) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, add } }))
              }
              value={draft.add}
            />
            <Field
              editable={canEditPrescription}
              label="PD"
              inputRef={pdRef}
              nextField={notesRef}
              onChange={(pd) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, pd } }))
              }
              value={draft.pd}
            />
            <Field
              editable={canEditPrescription}
              label="Notes"
              inputRef={notesRef}
              onChange={(notes) =>
                setDrafts((current) => ({ ...current, [item.id]: { ...draft, notes } }))
              }
              value={draft.notes}
            />
          </View>
        );
      })}
      {canEditPrescription && prescriptionItems.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={styles.primary}
          onPress={() => {
            const items = prescriptionItems.flatMap((item) => {
              const prescription = drafts[item.id];
              if (!prescription || prescriptionIssuePaths(prescription).length > 0) {
                return [];
              }
              return [{ itemId: item.id, prescription }];
            });
            if (items.length !== prescriptionItems.length) {
              onError('Complete the prescription before saving it.');
              return;
            }
            void run(() => updateMobilePrescription(receipt.id, items));
          }}
        >
          <Text style={styles.primaryText}>
            {updateHold ? 'Propose prescription' : 'Save prescription'}
          </Text>
        </Pressable>
      ) : null}
      {retailer || receipt.labJobs.length > 0 ? (
        <View style={styles.block}>
          <Text style={styles.section}>Laboratory</Text>
          <Text style={styles.body}>{receipt.cancelledAt ? 'Cancelled' : labLabel}</Text>
          {ownLab && activeJobs.length === 0 ? (
            <>
              {shopOrder ? null : <Text style={styles.body}>Send Prescription to Lab</Text>}
              <Text style={styles.hint}>
                {shopOrder
                  ? 'This bill was sent to the shop lab. Lab jobs are recorded as lab expense and stay off the customer total.'
                  : 'Every prescription on this bill needs at least one lab job. The price is kept as lab expense and stays off the customer total.'}
              </Text>
              {ownLabNames.map((name) => (
                <Text key={name} style={styles.body}>
                  {name}
                </Text>
              ))}
              {shopOrder ? (
                <Text style={styles.hint}>Lab expense {rupee(shopOrder.labExpense)}</Text>
              ) : null}
            </>
          ) : null}
          {retailer &&
          canEdit &&
          !receipt.cancelledAt &&
          activeJobs.length === 0 &&
          labsReady &&
          labs.length > 0 ? (
            <>
              <Text style={styles.hint}>Send to laboratory</Text>
              {labs.map((lab) => (
                <Pressable
                  key={lab.id}
                  accessibilityRole="button"
                  onPress={() => setLabId(lab.id)}
                  style={[styles.chip, labId === lab.id ? styles.chipOn : null]}
                >
                  <Text style={labId === lab.id ? styles.chipOnText : styles.chipText}>
                    {lab.name}
                  </Text>
                </Pressable>
              ))}
              <RevealSection open={labId.length > 0}>
                {services
                  .filter((service) => service.isActive)
                  .map((service) => {
                    const on = serviceIds.includes(service.id);
                    return (
                      <Pressable
                        key={service.id}
                        accessibilityRole="button"
                        onPress={() =>
                          setServiceIds((current) =>
                            on
                              ? current.filter((id) => id !== service.id)
                              : [...current, service.id],
                          )
                        }
                        style={[styles.chip, on ? styles.chipOn : null]}
                      >
                        <Text style={on ? styles.chipOnText : styles.chipText}>{service.name}</Text>
                      </Pressable>
                    );
                  })}
              </RevealSection>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !labId || serviceIds.length === 0}
                style={styles.primary}
                onPress={() => {
                  if (serviceIds.length === 0) {
                    onError('Choose at least one lab service.');
                    return;
                  }
                  void run(() => sendMobileInvoiceLab(receipt.id, labId, serviceIds));
                }}
              >
                <Text style={styles.primaryText}>Send to lab</Text>
              </Pressable>
            </>
          ) : null}
          {retailer && canEdit && !receipt.cancelledAt && activeJobs.length > 0 ? (
            <>
              {canTakeBack ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  style={styles.secondary}
                  onPress={() => {
                    void run(() => unsendMobileInvoiceLab(receipt.id));
                  }}
                >
                  <Text style={styles.secondaryText}>Unsend</Text>
                </Pressable>
              ) : finished ? (
                <Text style={styles.hint}>
                  The laboratory has finished this job, so it cannot be cancelled.
                </Text>
              ) : (
                <>
                  <RevealSection open={cancelLab}>
                    <TextInput
                      onChangeText={setReason}
                      placeholder="Why is this laboratory job being cancelled?"
                      placeholderTextColor={colors.ink3}
                      style={styles.input}
                      value={reason}
                      {...nextFieldProps()}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || reason.trim().length === 0}
                      style={styles.danger}
                      onPress={() => {
                        void run(() => cancelMobileInvoiceLab(receipt.id, reason.trim()));
                      }}
                    >
                      <Text style={styles.primaryText}>
                        {cancelHold ? 'Send request' : 'Cancel lab job'}
                      </Text>
                    </Pressable>
                  </RevealSection>
                  {cancelLab ? null : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      style={styles.danger}
                      onPress={() => setCancelLab(true)}
                    >
                      <Text style={styles.primaryText}>
                        {cancelHold ? 'Request cancellation' : 'Cancel lab job'}
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Field({
  label,
  value,
  editable,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  editable: boolean;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <View style={styles.field}>
      <Text style={styles.hint}>{label}</Text>
      <TextInput
        ref={inputRef}
        editable={editable}
        onChangeText={onChange}
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={value}
        {...nextFieldProps(nextField)}
      />
    </View>
  );
}

function EyeFields({
  eye,
  editable,
  sphereRef,
  cylinderRef,
  axisRef,
  addRef,
  nextAfterAdd,
  onChange,
}: {
  eye: ReceiptPrescription['right'];
  editable: boolean;
  sphereRef: FieldRef;
  cylinderRef: FieldRef;
  axisRef: FieldRef;
  addRef: FieldRef;
  nextAfterAdd: FieldRef;
  onChange: (eye: ReceiptPrescription['right']) => void;
}): React.ReactElement {
  return (
    <View style={styles.row}>
      <Field
        editable={editable}
        label="SPH"
        inputRef={sphereRef}
        nextField={cylinderRef}
        onChange={(sphere) => onChange({ ...eye, sphere })}
        value={eye.sphere}
      />
      <Field
        editable={editable}
        label="CYL"
        inputRef={cylinderRef}
        nextField={axisRef}
        onChange={(cylinder) => onChange({ ...eye, cylinder })}
        value={eye.cylinder}
      />
      <Field
        editable={editable}
        label="Axis"
        inputRef={axisRef}
        nextField={addRef}
        onChange={(axis) => onChange({ ...eye, axis })}
        value={eye.axis}
      />
      <Field
        editable={editable}
        label="Add"
        inputRef={addRef}
        nextField={nextAfterAdd}
        onChange={(add) => onChange({ ...eye, add })}
        value={eye.add ?? ''}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  block: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  section: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 14 },
  hint: { color: colors.ink2, fontSize: 13 },
  field: { flexGrow: 1, minWidth: 70 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.ink2, fontWeight: '600' },
  chipOnText: { color: colors.white, fontWeight: '700' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  secondary: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  secondaryText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  danger: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
