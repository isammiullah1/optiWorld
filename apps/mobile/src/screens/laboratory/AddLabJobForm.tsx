import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  acceptPrescriptionInput,
  centsToMoney,
  CreateLabBoardJobSchema,
  isShopPhone,
  moneyToCents,
  prescriptionIssues,
  productTagLabel,
  shopPhoneMessage,
  type EyeReading,
  type ItemPrescription,
  type LabClientRow,
  type LabInventoryItem,
  type LabServiceRow,
  type PrescriptionIssueKey,
} from '@optiworld/shared';

import { loadLabServices } from '../../services/feature-api';
import {
  createLabBoardJob,
  loadLabClients,
  reserveLabReference,
} from '../../services/laboratory-jobs';
import { loadMobileLabInventory } from '../../services/mobile-directory';
import { ShopPhoneField } from '../../components/shared/ShopPhoneField';
import { colors } from '../../theme/colors';
import { emptyItemPrescription } from '../retailer/BillPrescription';
import { ScreenScaffold } from '../shared/ScreenScaffold';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

const LENS_NAMES = ['Blue Cut', 'CR-39', 'Photochromic', 'Progressive HD'] as const;
const LENS_TYPES = ['Single vision', 'Bifocal', 'Progressive', 'Office'] as const;
const FRAME_NAMES = ['Acetate', 'Metal', 'Combination'] as const;
const FRAME_TYPES = ['Full rim', 'Half rim', 'Rimless', 'Nylon'] as const;
const PRICE = /^\d{1,10}(\.\d{1,2})?$/;

export function AddLabJobForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (referenceNumber: string) => void;
}): ReactElement {
  const [serial, setSerial] = useState<string | null>(null);
  const [serialError, setSerialError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [clientId, setClientId] = useState('');
  const [clients, setClients] = useState<LabClientRow[]>([]);
  const [lensName, setLensName] = useState('');
  const [lensType, setLensType] = useState('');
  const [frameName, setFrameName] = useState('');
  const [frameType, setFrameType] = useState('');
  const [instructions, setInstructions] = useState('');
  const [prescription, setPrescription] = useState<ItemPrescription>(() => emptyItemPrescription());
  const [issues, setIssues] = useState<Partial<Record<PrescriptionIssueKey, string>>>({});
  const [services, setServices] = useState<LabServiceRow[]>([]);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [servicePrices, setServicePrices] = useState<Record<string, string>>({});
  const [paymentTaken, setPaymentTaken] = useState(false);
  const [deliver, setDeliver] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCharge, setDeliveryCharge] = useState('');
  const [inventory, setInventory] = useState<LabInventoryItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const lensNameRef = useRef<TextInput>(null);
  const lensTypeRef = useRef<TextInput>(null);
  const frameNameRef = useRef<TextInput>(null);
  const frameTypeRef = useRef<TextInput>(null);
  const instructionsRef = useRef<TextInput>(null);
  const titleRef = useRef<TextInput>(null);
  const pdRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const deliveryAddressRef = useRef<TextInput>(null);
  const deliveryChargeRef = useRef<TextInput>(null);

  useEffect(() => {
    let active = true;
    void reserveLabReference()
      .then((reference) => {
        if (active) {
          setSerial(reference);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setSerialError(
            caught instanceof Error ? caught.message : 'A product tag number could not be reserved',
          );
        }
      });
    void loadLabClients()
      .then((rows) => {
        if (active) {
          setClients(rows);
        }
      })
      .catch(() => undefined);
    void loadLabServices()
      .then((rows) => {
        if (active) {
          setServices(rows.filter((row) => row.isActive && moneyToCents(row.price) > 0));
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setFormError(
            caught instanceof Error ? caught.message : 'Lab services could not be loaded',
          );
        }
      });
    void loadMobileLabInventory()
      .then((rows) => {
        if (active) {
          setInventory(rows);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const walkIn = clientId.length === 0;
  const offered = useMemo(() => {
    const lensItems = inventory.filter((item) => isLensCategory(item.category));
    const frameItems = inventory.filter((item) => isFrameCategory(item.category));
    return {
      lensName: suggestionList(
        LENS_NAMES,
        lensItems.map((item) => item.name),
      ),
      lensType: suggestionList(
        LENS_TYPES,
        lensItems.map((item) => item.category),
      ),
      frameName: suggestionList(
        FRAME_NAMES,
        frameItems.map((item) => item.name),
      ),
      frameType: suggestionList(
        FRAME_TYPES,
        frameItems.map((item) => item.category),
      ),
    };
  }, [inventory]);
  const chargeOk = PRICE.test(deliveryCharge.trim());
  const deliveryCents = walkIn && deliver && chargeOk ? moneyToCents(deliveryCharge.trim()) : 0;
  const due =
    serviceChargeCents(services, serviceIds, walkIn ? servicePrices : undefined) + deliveryCents;

  function save(): void {
    const nextIssues = prescriptionIssues(prescription);
    setIssues(nextIssues);
    const productFilled = [lensName, lensType, frameName, frameType].some(
      (value) => value.trim().length > 0,
    );
    if (name.trim().length === 0) {
      setFormError('Enter the customer name.');
      return;
    }
    if (!isShopPhone(phone)) {
      setPhoneError(shopPhoneMessage(phone));
      setFormError(shopPhoneMessage(phone));
      return;
    }
    setPhoneError(null);
    if (!productFilled) {
      setFormError('Enter at least one lens or frame detail.');
      return;
    }
    if (Object.keys(nextIssues).length > 0) {
      setFormError(nextIssues.form ?? 'Check the prescription.');
      return;
    }
    if (!serial) {
      setFormError(serialError ?? 'Wait for the product tag number.');
      return;
    }
    if (serviceIds.length === 0) {
      setFormError('Choose at least one lab service.');
      return;
    }
    if (
      walkIn &&
      serviceIds.some((serviceId) => {
        const service = services.find((row) => row.id === serviceId);
        const raw = (service ? (servicePrices[serviceId] ?? service.price) : '').trim();
        return !PRICE.test(raw) || moneyToCents(raw) <= 0;
      })
    ) {
      setFormError('Enter a price above zero for each selected service.');
      return;
    }
    if (walkIn && deliver && deliveryAddress.trim().length === 0) {
      setFormError('Enter the delivery address.');
      return;
    }
    if (walkIn && deliver && (!chargeOk || deliveryCents <= 0)) {
      setFormError('Enter the delivery charges.');
      return;
    }
    if (walkIn && due > 0 && !paymentTaken) {
      setFormError('Take the full walk-in payment before saving the job.');
      return;
    }
    const parsed = CreateLabBoardJobSchema.safeParse({
      patientName: name,
      patientPhone: phone,
      labClientId: clientId,
      frameName,
      frameType,
      lensName,
      lensType,
      specialInstructions: instructions,
      referenceNumber: serial,
      prescription,
      serviceIds,
      servicePrices: walkIn
        ? serviceIds.flatMap((serviceId) => {
            const service = services.find((row) => row.id === serviceId);
            const price = (service ? (servicePrices[serviceId] ?? service.price) : '').trim();
            return service ? [{ serviceId, price }] : [];
          })
        : undefined,
      amountReceived: walkIn ? centsToMoney(due) : '',
      deliveryAddress: walkIn && deliver ? deliveryAddress.trim() : '',
      deliveryCharge: walkIn && deliver ? deliveryCharge.trim() : '',
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check the job details.');
      return;
    }
    setBusy(true);
    setFormError(null);
    void createLabBoardJob(parsed.data)
      .then((created) => onCreated(created.referenceNumber))
      .catch((caught: unknown) =>
        setFormError(caught instanceof Error ? caught.message : 'The job could not be added'),
      )
      .finally(() => setBusy(false));
  }

  return (
    <ScreenScaffold title="Add New Job" onBack={onClose}>
      <Text style={styles.note}>Write the tag on the product before it leaves the bench.</Text>
      <View style={styles.tag}>
        <Text style={styles.tagLabel}>Product tag</Text>
        <Text style={styles.tagValue}>{serial ? productTagLabel(serial) : 'Assigning…'}</Text>
      </View>
      {serialError ? <Text style={styles.error}>{serialError}</Text> : null}
      <Field
        label="Customer name"
        value={name}
        inputRef={nameRef}
        nextField={phoneRef}
        onChange={setName}
      />
      <ShopPhoneField
        label="Phone"
        required
        accessibilityLabel="Customer phone"
        error={phoneError ?? undefined}
        value={phone}
        inputRef={phoneRef}
        nextField={lensNameRef}
        onChange={(value) => {
          setPhone(value);
          setPhoneError(null);
        }}
      />
      <Text style={styles.label}>Account</Text>
      <View style={styles.wrap}>
        <Chip label="Walk-in" selected={clientId === ''} onPress={() => setClientId('')} />
        {clients.map((client) => (
          <Chip
            key={client.id}
            label={client.name}
            selected={clientId === client.id}
            onPress={() => setClientId(client.id)}
          />
        ))}
      </View>
      <SuggestionField
        label="Lens name"
        suggestions={offered.lensName}
        value={lensName}
        inputRef={lensNameRef}
        nextField={lensTypeRef}
        onChange={setLensName}
      />
      <SuggestionField
        label="Lens type"
        suggestions={offered.lensType}
        value={lensType}
        inputRef={lensTypeRef}
        nextField={frameNameRef}
        onChange={setLensType}
      />
      <SuggestionField
        label="Frame name"
        suggestions={offered.frameName}
        value={frameName}
        inputRef={frameNameRef}
        nextField={frameTypeRef}
        onChange={setFrameName}
      />
      <SuggestionField
        label="Frame type"
        suggestions={offered.frameType}
        value={frameType}
        inputRef={frameTypeRef}
        nextField={instructionsRef}
        onChange={setFrameType}
      />
      <Field
        label="Instructions"
        value={instructions}
        inputRef={instructionsRef}
        nextField={titleRef}
        onChange={setInstructions}
        multiline
      />
      <Text style={styles.section}>Prescription</Text>
      <Field
        label="Prescription title"
        value={prescription.title ?? ''}
        inputRef={titleRef}
        nextField={pdRef}
        onChange={(value) => setPrescription((current) => ({ ...current, title: value }))}
      />
      {issues.form ? <Text style={styles.error}>{issues.form}</Text> : null}
      <EyeBlock
        label="Right eye"
        eye={prescription.right}
        issues={issues}
        side="right"
        onChange={(eye) => setPrescription((current) => ({ ...current, right: eye }))}
      />
      <EyeBlock
        label="Left eye"
        eye={prescription.left}
        issues={issues}
        side="left"
        onChange={(eye) => setPrescription((current) => ({ ...current, left: eye }))}
      />
      <Reading
        label="PD"
        value={prescription.pd}
        error={issues.pd}
        inputRef={pdRef}
        nextField={notesRef}
        onChange={(value) => setPrescription((current) => ({ ...current, pd: value }))}
        field="pd"
      />
      <Field
        label="Prescription notes"
        value={prescription.notes}
        inputRef={notesRef}
        nextField={deliveryAddressRef}
        onChange={(value) => setPrescription((current) => ({ ...current, notes: value }))}
        multiline
      />
      <Text style={styles.section}>Lab services</Text>
      {services.length === 0 ? (
        <Text style={styles.note}>This laboratory has not priced a service yet.</Text>
      ) : null}
      {services.map((service) => {
        const selected = serviceIds.includes(service.id);
        return (
          <View key={service.id} style={styles.service}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setServiceIds((current) =>
                  current.includes(service.id)
                    ? current.filter((id) => id !== service.id)
                    : [...current, service.id],
                )
              }
              style={styles.serviceRow}
            >
              <View style={[styles.box, selected ? styles.boxOn : null]} />
              <Text style={styles.serviceName}>{service.name}</Text>
              {walkIn ? null : <Text style={styles.price}>₨ {service.price}</Text>}
            </Pressable>
            <RevealSection open={walkIn && selected}>
              <TextInput
                accessibilityLabel={`${service.name} price`}
                keyboardType="decimal-pad"
                onChangeText={(value) => {
                  if (value === '' || /^\d{0,10}(\.\d{0,2})?$/.test(value)) {
                    setServicePrices((current) => ({ ...current, [service.id]: value }));
                  }
                }}
                placeholder={service.price}
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={servicePrices[service.id] ?? service.price}
                {...nextFieldProps()}
              />
            </RevealSection>
          </View>
        );
      })}
      <RevealSection open={walkIn}>
        <Text style={styles.note}>
          Walk-in due ₨ {centsToMoney(due)}. Payment is taken in full.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPaymentTaken((current) => !current)}
          style={styles.serviceRow}
        >
          <View style={[styles.box, paymentTaken ? styles.boxOn : null]} />
          <Text style={styles.serviceName}>Payment taken</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setDeliver((current) => !current)}
          style={styles.serviceRow}
        >
          <View style={[styles.box, deliver ? styles.boxOn : null]} />
          <Text style={styles.serviceName}>Deliver this job</Text>
        </Pressable>
        <RevealSection open={deliver}>
          <Field
            label="Delivery address"
            value={deliveryAddress}
            inputRef={deliveryAddressRef}
            nextField={deliveryChargeRef}
            onChange={setDeliveryAddress}
          />
          <Field
            label="Delivery charges"
            value={deliveryCharge}
            inputRef={deliveryChargeRef}
            onChange={(value) => {
              if (value === '' || /^\d{0,10}(\.\d{0,2})?$/.test(value)) {
                setDeliveryCharge(value);
              }
            }}
            keyboard="decimal-pad"
          />
        </RevealSection>
      </RevealSection>
      {walkIn ? null : (
        <Text style={styles.note}>This connected account is billed at the laboratory prices.</Text>
      )}
      {formError ? <Text style={styles.error}>{formError}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={save}
        style={[styles.save, busy ? styles.disabled : null]}
      >
        <Text style={styles.saveText}>{busy ? 'Saving…' : 'Save job'}</Text>
      </Pressable>
    </ScreenScaffold>
  );
}

function EyeBlock({
  label,
  eye,
  issues,
  side,
  onChange,
}: {
  label: string;
  eye: EyeReading;
  issues: Partial<Record<PrescriptionIssueKey, string>>;
  side: 'right' | 'left';
  onChange: (eye: EyeReading) => void;
}): ReactElement {
  const sphereRef = useRef<TextInput>(null);
  const cylinderRef = useRef<TextInput>(null);
  const axisRef = useRef<TextInput>(null);
  const addRef = useRef<TextInput>(null);
  return (
    <View style={styles.eye}>
      <Text style={styles.label}>{label}</Text>
      <Reading
        label="Sphere"
        value={eye.sphere}
        error={issues[`${side}.sphere`]}
        field="sphere"
        inputRef={sphereRef}
        nextField={cylinderRef}
        onChange={(value) => onChange({ ...eye, sphere: value })}
      />
      <Reading
        label="Cylinder"
        value={eye.cylinder}
        error={issues[`${side}.cylinder`]}
        field="cylinder"
        inputRef={cylinderRef}
        nextField={axisRef}
        onChange={(value) => onChange({ ...eye, cylinder: value })}
      />
      <Reading
        label="Axis"
        value={eye.axis}
        error={issues[`${side}.axis`]}
        field="axis"
        inputRef={axisRef}
        nextField={addRef}
        onChange={(value) => onChange({ ...eye, axis: value })}
      />
      <Reading
        label="Add"
        value={eye.add ?? ''}
        error={issues[`${side}.add`]}
        field="add"
        inputRef={addRef}
        onChange={(value) => onChange({ ...eye, add: value })}
      />
    </View>
  );
}

function Reading({
  label,
  value,
  error,
  field,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  field: 'sphere' | 'cylinder' | 'axis' | 'add' | 'pd';
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        autoCapitalize="none"
        onChangeText={(next) => {
          if (acceptPrescriptionInput(field, next)) {
            onChange(next);
          }
        }}
        placeholder={label}
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={value}
        {...nextFieldProps(nextField)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  multiline,
  keyboard,
  inputRef,
  nextField,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  keyboard?: 'phone-pad' | 'decimal-pad';
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
}): ReactElement {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        keyboardType={keyboard}
        multiline={multiline}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.ink3}
        style={[styles.input, multiline ? styles.multiline : null]}
        value={value}
        {...nextFieldProps(nextField)}
      />
    </View>
  );
}

function SuggestionField({
  label,
  value,
  suggestions,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  suggestions: readonly string[];
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <View style={styles.field}>
      <Field
        label={label}
        value={value}
        inputRef={inputRef}
        nextField={nextField}
        onChange={onChange}
      />
      <View style={styles.wrap}>
        {suggestions.map((suggestion) => (
          <Chip
            key={suggestion}
            label={suggestion}
            selected={value.trim().toLowerCase() === suggestion.toLowerCase()}
            onPress={() => onChange(suggestion)}
          />
        ))}
      </View>
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : null]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

function serviceChargeCents(
  rows: readonly LabServiceRow[],
  selected: readonly string[],
  prices?: Readonly<Record<string, string>>,
): number {
  return rows.reduce((sum, service) => {
    if (!selected.includes(service.id)) {
      return sum;
    }
    const raw = (prices?.[service.id] ?? service.price).trim();
    return PRICE.test(raw) ? sum + moneyToCents(raw) : sum;
  }, 0);
}

function suggestionList(builtIn: readonly string[], inventoryValues: readonly string[]): string[] {
  const seen = new Set<string>(['received sample']);
  const rest: string[] = [];
  for (const value of [...builtIn, ...inventoryValues]) {
    const trimmed = value.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) {
      continue;
    }
    seen.add(key);
    rest.push(trimmed);
  }
  return ['Received Sample', ...rest];
}

function isLensCategory(category: string): boolean {
  const value = category.toLowerCase();
  return value.includes('lens') || value.includes('blank') || value.includes('coating');
}

function isFrameCategory(category: string): boolean {
  return category.toLowerCase().includes('frame');
}

const styles = StyleSheet.create({
  note: { color: colors.ink2, fontSize: 14 },
  section: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 8 },
  label: { color: colors.ink2, fontSize: 13, fontWeight: '600' },
  error: { color: colors.red, fontSize: 14 },
  field: { gap: 4 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 13 },
  tag: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  tagLabel: { color: colors.blue, fontSize: 12, fontWeight: '700' },
  tagValue: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  eye: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  service: { gap: 8 },
  serviceRow: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 },
  serviceName: { color: colors.ink, flex: 1, fontSize: 15 },
  price: { color: colors.ink2, fontSize: 14 },
  box: {
    borderColor: colors.line,
    borderRadius: 4,
    borderWidth: 1,
    height: 22,
    width: 22,
  },
  boxOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  save: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
