import { useRef, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { format } from 'date-fns';
import {
  acceptPrescriptionInput,
  addOptions,
  axisOptions,
  cylinderOptions,
  pdOptions,
  prescriptionIssues,
  resolvedEyeAdd,
  sphereOptions,
  type ConnectedLab,
  type EyeReading,
  type ItemPrescription,
  type LinePrescriptionInput,
  type PrescriptionIssueKey,
  type SavedPrescription,
} from '@optiworld/shared';

import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

export type BillLinePrescription = {
  lineId: string;
  productName: string;
  savedId?: string;
  labOrgId: string;
  prescription: ItemPrescription;
};

const OPTIONS = {
  sphere: sphereOptions(),
  cylinder: cylinderOptions(),
  axis: axisOptions(),
  add: addOptions(),
  pd: pdOptions(),
} as const;

type ReadingFieldName = keyof typeof OPTIONS;

export function emptyItemPrescription(): ItemPrescription {
  return {
    title: '',
    right: { sphere: '', cylinder: '', axis: '' },
    left: { sphere: '', cylinder: '', axis: '' },
    add: '',
    pd: '62',
    notes: '',
  };
}

export function hasFilledPrescription(value: ItemPrescription | null | undefined): boolean {
  if (!value) {
    return false;
  }
  return [
    value.right.sphere,
    value.right.cylinder,
    value.left.sphere,
    value.left.cylinder,
    value.add,
    value.right.add ?? '',
    value.left.add ?? '',
    value.pd,
  ].some((part) => part.trim().length > 0);
}

export function linePrescription(
  value: ItemPrescription,
  savedId?: string,
  labOrgId?: string,
): LinePrescriptionInput {
  return {
    ...value,
    remember: savedId === undefined,
    ...(savedId ? { savedId } : {}),
    ...(labOrgId ? { labOrgId } : {}),
  };
}

export function LinePrescriptionPanel({
  productName,
  customerName,
  saved,
  billLines,
  labs,
  initialLabId,
  initialPrescription,
  onClose,
  onSkip,
  onUse,
  onSaveNew,
  onUpdate,
}: {
  productName: string;
  customerName: string | null;
  saved: readonly SavedPrescription[];
  billLines: readonly BillLinePrescription[];
  labs: readonly ConnectedLab[];
  initialLabId: string;
  initialPrescription: ItemPrescription | null;
  onClose: () => void;
  onSkip: () => void;
  onUse: (prescription: SavedPrescription, labOrgId: string) => void;
  onSaveNew: (prescription: ItemPrescription, labOrgId: string) => void;
  onUpdate: (
    record: SavedPrescription,
    prescription: ItemPrescription,
    labOrgId: string,
  ) => Promise<void>;
}): ReactElement {
  const [draft, setDraft] = useState<ItemPrescription>(() =>
    initialPrescription
      ? {
          title: initialPrescription.title ?? '',
          right: { ...initialPrescription.right },
          left: { ...initialPrescription.left },
          add: initialPrescription.add,
          pd: initialPrescription.pd.trim() || '62',
          notes: initialPrescription.notes,
        }
      : emptyItemPrescription(),
  );
  const [loaded, setLoaded] = useState<SavedPrescription | null>(null);
  const [editing, setEditing] = useState<SavedPrescription | null>(null);
  const [labId, setLabId] = useState(initialLabId);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [issues, setIssues] = useState<Partial<Record<PrescriptionIssueKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [mirror, setMirror] = useState(false);
  const titleRef = useRef<TextInput>(null);
  const rightSphereRef = useRef<TextInput>(null);
  const rightCylinderRef = useRef<TextInput>(null);
  const rightAxisRef = useRef<TextInput>(null);
  const rightAddRef = useRef<TextInput>(null);
  const leftSphereRef = useRef<TextInput>(null);
  const leftCylinderRef = useRef<TextInput>(null);
  const leftAxisRef = useRef<TextInput>(null);
  const leftAddRef = useRef<TextInput>(null);
  const pdRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const visionSummary = hasVision(draft) ? prescriptionLabel(draft) : null;
  const chooserLabel = visionSummary
    ? prescriptionChoiceLabel(draft.title, visionSummary)
    : 'Earlier Prescriptions';
  const labLabel = labs.find((lab) => lab.id === labId)?.name ?? 'Do not send to a lab';

  function fillFrom(record: SavedPrescription, labOrgId?: string): void {
    setLoaded(record);
    setEditing(record.source === 'SAVED' ? record : null);
    setFormError(null);
    setIssues({});
    setSelectedKey(`${record.source}-${record.id}`);
    setChooserOpen(false);
    if (labOrgId) {
      setLabId(labOrgId);
    }
    setDraft({
      title: record.title ?? '',
      right: { ...record.right },
      left: { ...record.left },
      add: record.add,
      pd: record.pd.trim() || '62',
      notes: record.notes,
    });
  }

  function fillFromBill(entry: BillLinePrescription): void {
    const savedMatch = entry.savedId
      ? saved.find((record) => record.source === 'SAVED' && record.id === entry.savedId)
      : undefined;
    if (savedMatch) {
      fillFrom(savedMatch, entry.labOrgId);
      setSelectedKey(`BILL-${entry.lineId}`);
      return;
    }
    setLoaded(null);
    setEditing(null);
    setFormError(null);
    setIssues({});
    setSelectedKey(`BILL-${entry.lineId}`);
    setChooserOpen(false);
    if (entry.labOrgId) {
      setLabId(entry.labOrgId);
    }
    setDraft({
      title: entry.prescription.title ?? '',
      right: { ...entry.prescription.right },
      left: { ...entry.prescription.left },
      add: entry.prescription.add,
      pd: entry.prescription.pd.trim() || '62',
      notes: entry.prescription.notes,
    });
  }

  function savePrescription(): void {
    const nextIssues = prescriptionIssues(draft);
    setIssues(nextIssues);
    if (Object.keys(nextIssues).length > 0) {
      return;
    }
    if (editing && !sameReading(editing, draft)) {
      setFormError(null);
      void onUpdate(editing, draft, labId).catch((reason: unknown) => {
        setFormError(
          reason instanceof Error ? reason.message : 'The prescription could not be updated.',
        );
      });
      return;
    }
    if (loaded && sameReading(loaded, draft)) {
      onUse(loaded, labId);
      return;
    }
    onSaveNew(draft, labId);
  }

  function changeRight(right: EyeReading): void {
    setIssues({});
    setDraft((current) => ({
      ...current,
      right,
      ...(mirror ? { left: { ...right, add: right.add ?? current.add } } : {}),
    }));
  }

  return (
    <View style={styles.card}>
      <View style={styles.chooserRow}>
        <View style={styles.flex}>
          <Text style={styles.label}>Earlier Prescriptions</Text>
          <Pressable
            accessibilityLabel={
              customerName
                ? `Earlier Prescriptions for ${customerName}`
                : `Earlier Prescriptions for ${productName}`
            }
            accessibilityRole="button"
            onPress={() => setChooserOpen((open) => !open)}
            style={styles.input}
          >
            <Text style={styles.inputText}>{chooserLabel}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>
      <RevealSection open={chooserOpen}>
        <View style={styles.menu}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSelectedKey(null);
              setLoaded(null);
              setEditing(null);
              setDraft(emptyItemPrescription());
              setIssues({});
              setChooserOpen(false);
            }}
            style={styles.option}
          >
            <Text style={styles.optionText}>Earlier Prescriptions</Text>
          </Pressable>
          {billLines.map((entry) => (
            <Pressable
              key={`BILL-${entry.lineId}`}
              accessibilityRole="button"
              onPress={() => fillFromBill(entry)}
              style={[
                styles.option,
                selectedKey === `BILL-${entry.lineId}` ? styles.optionOn : null,
              ]}
            >
              <Text style={styles.optionText}>
                {prescriptionChoiceLabel(
                  entry.prescription.title,
                  `${entry.productName} · ${prescriptionLabel(entry.prescription) ?? 'Prescription'} · This bill`,
                )}
              </Text>
            </Pressable>
          ))}
          {saved.map((record) => (
            <Pressable
              key={`${record.source}-${record.id}`}
              accessibilityRole="button"
              onPress={() => fillFrom(record)}
              style={[
                styles.option,
                selectedKey === `${record.source}-${record.id}` ? styles.optionOn : null,
              ]}
            >
              <Text style={styles.optionText}>
                {prescriptionChoiceLabel(
                  record.title,
                  `${record.summary} · ${record.source === 'LAB_JOB' ? 'Lab job' : 'Saved'} · ${formatShortDate(record.createdAt)}`,
                )}
              </Text>
            </Pressable>
          ))}
        </View>
      </RevealSection>
      <Text style={styles.label}>Title</Text>
      <TextInput
        ref={titleRef}
        accessibilityLabel="Prescription title"
        maxLength={40}
        onChangeText={(title) => {
          setIssues({});
          setDraft((current) => ({ ...current, title }));
        }}
        placeholder="Mother, father, son"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        value={draft.title ?? ''}
        {...nextFieldProps(rightSphereRef)}
      />
      <Text style={styles.section}>Vision</Text>
      <EyeCard
        label="Right eye"
        tone="right"
        value={draft.right}
        sharedAdd={draft.add}
        issues={issues}
        side="right"
        sphereRef={rightSphereRef}
        cylinderRef={rightCylinderRef}
        axisRef={rightAxisRef}
        addRef={rightAddRef}
        nextAfterAdd={leftSphereRef}
        onChange={changeRight}
      />
      <EyeCard
        label="Left eye"
        tone="left"
        value={draft.left}
        sharedAdd={draft.add}
        issues={issues}
        side="left"
        sphereRef={leftSphereRef}
        cylinderRef={leftCylinderRef}
        axisRef={leftAxisRef}
        addRef={leftAddRef}
        nextAfterAdd={pdRef}
        mirror={mirror}
        onMirror={(next) => {
          setMirror(next);
          if (next) {
            setIssues({});
            setDraft((current) => ({
              ...current,
              left: { ...current.right, add: current.right.add ?? current.add },
            }));
          }
        }}
        onChange={(left) => {
          setMirror(false);
          setIssues({});
          setDraft((current) => ({ ...current, left }));
        }}
      />
      <View style={styles.pd}>
        <ReadingField
          label="Pupillary distance (PD)"
          field="pd"
          value={draft.pd}
          error={issues.pd}
          inputRef={pdRef}
          nextField={notesRef}
          onChange={(pd) => {
            setIssues({});
            setDraft((current) => ({ ...current, pd }));
          }}
        />
      </View>
      <Text style={styles.quiet}>Notes</Text>
      <TextInput
        ref={notesRef}
        accessibilityLabel="Notes"
        maxLength={500}
        onChangeText={(notes) => {
          setIssues({});
          setDraft((current) => ({ ...current, notes }));
        }}
        style={styles.input}
        value={draft.notes}
        {...nextFieldProps()}
      />
      <Text style={styles.quiet}>
        Sphere −20.00 to +20.00 and cylinder −6.00 to +6.00, in steps of 0.25. Axis is 1–180 when a
        cylinder is entered. Each eye has its own add, from +0.25 to +4.00. PD is 46–80 mm.
      </Text>
      {labs.length > 0 ? (
        <>
          <Text style={styles.quiet}>Send this prescription to a lab</Text>
          <Pressable
            accessibilityLabel="Send this prescription to a lab"
            accessibilityRole="button"
            onPress={() => setLabOpen((open) => !open)}
            style={styles.input}
          >
            <Text style={styles.inputText}>{labLabel}</Text>
          </Pressable>
          <RevealSection open={labOpen}>
            <View style={styles.menu}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setLabId('');
                  setLabOpen(false);
                }}
                style={styles.option}
              >
                <Text style={styles.optionText}>Do not send to a lab</Text>
              </Pressable>
              {labs.map((lab) => (
                <Pressable
                  key={lab.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setLabId(lab.id);
                    setLabOpen(false);
                  }}
                  style={[styles.option, labId === lab.id ? styles.optionOn : null]}
                >
                  <Text style={styles.optionText}>{lab.name}</Text>
                </Pressable>
              ))}
            </View>
          </RevealSection>
          <Text style={styles.quiet}>
            Optional. Leave this blank if the lens stays in the shop.
          </Text>
        </>
      ) : null}
      {issues.form ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {issues.form}
        </Text>
      ) : null}
      {formError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {formError}
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" onPress={savePrescription} style={styles.save}>
        <Text style={styles.saveText}>Save prescription</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onSkip} style={styles.skip}>
        <Text style={styles.skipText}>No prescription for this item</Text>
      </Pressable>
    </View>
  );
}

function EyeCard({
  label,
  tone,
  value,
  sharedAdd,
  issues,
  side,
  sphereRef,
  cylinderRef,
  axisRef,
  addRef,
  nextAfterAdd,
  mirror,
  onMirror,
  onChange,
}: {
  label: string;
  tone: 'right' | 'left';
  value: EyeReading;
  sharedAdd: string;
  issues: Partial<Record<PrescriptionIssueKey, string>>;
  side: 'right' | 'left';
  sphereRef: FieldRef;
  cylinderRef: FieldRef;
  axisRef: FieldRef;
  addRef: FieldRef;
  nextAfterAdd: FieldRef;
  mirror?: boolean;
  onMirror?: (next: boolean) => void;
  onChange: (value: EyeReading) => void;
}): ReactElement {
  return (
    <View style={tone === 'right' ? styles.right : styles.left}>
      <View style={styles.eyeHead}>
        <Text style={styles.eyeTitle}>{label}</Text>
        {onMirror ? (
          <Pressable accessibilityRole="checkbox" onPress={() => onMirror(!mirror)}>
            <Text style={styles.mirror}>{mirror ? '☑ Same as right' : '☐ Same as right'}</Text>
          </Pressable>
        ) : null}
      </View>
      <ReadingField
        label="SPH"
        name={`${label} sphere`}
        field="sphere"
        value={value.sphere}
        error={issues[`${side}.sphere`]}
        inputRef={sphereRef}
        nextField={cylinderRef}
        onChange={(sphere) => onChange({ ...value, sphere })}
      />
      <View style={styles.pair}>
        <ReadingField
          label="CYL"
          name={`${label} cylinder`}
          field="cylinder"
          value={value.cylinder}
          error={issues[`${side}.cylinder`]}
          inputRef={cylinderRef}
          nextField={axisRef}
          onChange={(cylinder) => onChange({ ...value, cylinder })}
        />
        <ReadingField
          label="Axis"
          name={`${label} axis`}
          field="axis"
          value={value.axis}
          error={issues[`${side}.axis`]}
          inputRef={axisRef}
          nextField={addRef}
          onChange={(axis) => onChange({ ...value, axis })}
        />
      </View>
      <ReadingField
        label="Add"
        name={`${label} add`}
        field="add"
        value={value.add ?? sharedAdd}
        error={issues[`${side}.add`]}
        inputRef={addRef}
        nextField={nextAfterAdd}
        onChange={(add) => onChange({ ...value, add })}
      />
    </View>
  );
}

function ReadingField({
  label,
  name,
  field,
  value,
  error,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  name?: string;
  field: ReadingFieldName;
  value: string;
  error?: string;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const options = OPTIONS[field];
  const shown = options.filter((option) => matchesReading(field, value, option));
  const fieldName = name ?? label;
  function holdOpen(): void {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
    }
  }
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.combo}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={fieldName}
          accessibilityRole="combobox"
          autoCorrect={false}
          keyboardType={field === 'axis' ? 'number-pad' : 'decimal-pad'}
          onBlur={() => {
            closeTimer.current = setTimeout(() => {
              const next = commitReading(field, value, options);
              if (next !== value) {
                onChange(next);
              }
              setOpen(false);
            }, 180);
          }}
          onChangeText={(raw) => {
            const next = raw.replace('−', '-');
            if (acceptPrescriptionInput(field, next)) {
              onChange(next);
              setOpen(true);
            }
          }}
          onFocus={() => setOpen(true)}
          style={[styles.input, styles.comboInput, error ? styles.inputBad : null]}
          value={value}
          {...nextFieldProps(nextField)}
        />
        <Pressable
          accessibilityLabel={`Show ${fieldName} options`}
          accessibilityRole="button"
          onPress={() => {
            holdOpen();
            setOpen((current) => !current);
          }}
          style={styles.chevron}
        >
          <Text style={styles.chevronText}>▾</Text>
        </Pressable>
      </View>
      <RevealSection open={open}>
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.list}>
          {shown.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              onPressIn={holdOpen}
              onPress={() => {
                holdOpen();
                onChange(option);
                setOpen(false);
              }}
              style={[styles.option, option === value ? styles.optionOn : null]}
            >
              <Text style={option === value ? styles.optionOnText : styles.optionText}>
                {option}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </RevealSection>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function hasVision(draft: ItemPrescription): boolean {
  return (
    draft.right.sphere !== '' ||
    draft.right.cylinder !== '' ||
    draft.left.sphere !== '' ||
    draft.left.cylinder !== '' ||
    resolvedEyeAdd(draft.right, draft.add) !== '' ||
    resolvedEyeAdd(draft.left, draft.add) !== '' ||
    draft.pd !== ''
  );
}

function prescriptionChoiceLabel(title: string | undefined, detail: string): string {
  const name = title?.trim() ?? '';
  return name.length > 0 ? `(${name}) ${detail}` : detail;
}

export function prescriptionLabel(value: ItemPrescription | null): string | null {
  if (!value) {
    return null;
  }
  const rightAdd = resolvedEyeAdd(value.right, value.add);
  const leftAdd = resolvedEyeAdd(value.left, value.add);
  const right = eyeText(value.right);
  const left = eyeText(value.left);
  if (rightAdd && rightAdd === leftAdd) {
    return `R ${right} · L ${left} · Add ${rightAdd}`;
  }
  return `R ${withAdd(right, rightAdd)} · L ${withAdd(left, leftAdd)}`;
}

function eyeText(eye: EyeReading): string {
  return `${eye.sphere || '—'} / ${eye.cylinder || '—'} × ${eye.axis || '—'}`;
}

function withAdd(eye: string, add: string): string {
  return add ? `${eye} Add ${add}` : eye;
}

function sameReading(record: SavedPrescription, value: ItemPrescription): boolean {
  return (
    record.right.sphere === value.right.sphere &&
    record.right.cylinder === value.right.cylinder &&
    record.right.axis === value.right.axis &&
    record.left.sphere === value.left.sphere &&
    record.left.cylinder === value.left.cylinder &&
    record.left.axis === value.left.axis &&
    resolvedEyeAdd(record.right, record.add) === resolvedEyeAdd(value.right, value.add) &&
    resolvedEyeAdd(record.left, record.add) === resolvedEyeAdd(value.left, value.add) &&
    record.add === value.add &&
    record.pd === value.pd &&
    record.notes === value.notes &&
    (record.title ?? '') === (value.title ?? '')
  );
}

function matchesReading(field: ReadingFieldName, query: string, option: string): boolean {
  const typed = query.trim().replace('−', '-');
  if (typed === '') {
    return true;
  }
  if (field === 'axis' || field === 'pd') {
    return option.startsWith(typed);
  }
  if (typed === '+') {
    return option.startsWith('+');
  }
  if (typed === '-') {
    return option.startsWith('-');
  }
  if (powerPrefix(typed, option)) {
    return true;
  }
  if (!typed.startsWith('+') && !typed.startsWith('-')) {
    return powerPrefix(typed, option.replace(/^[+-]/, ''));
  }
  return false;
}

function powerPrefix(query: string, option: string): boolean {
  if (!option.startsWith(query)) {
    return false;
  }
  const rest = option.slice(query.length);
  if (rest === '' || rest.startsWith('.')) {
    return true;
  }
  return query.includes('.') || !/^\d/.test(rest);
}

function commitReading(field: ReadingFieldName, query: string, options: readonly string[]): string {
  const typed = query.trim().replace('−', '-');
  if (typed === '' || typed === '+' || typed === '-') {
    return query;
  }
  const exact = options.find((option) => option === typed);
  if (exact) {
    return exact;
  }
  const matches = options.filter((option) => matchesReading(field, typed, option));
  if (matches.length === 1) {
    return matches[0] ?? typed;
  }
  if (field === 'axis' || field === 'pd' || matches.length === 0) {
    return typed;
  }
  const sign = typed.startsWith('-') ? '-' : '+';
  return matches.find((option) => option.startsWith(sign) && option.endsWith('.00')) ?? typed;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return format(date, 'd MMM yyyy');
}

const styles = {
  card: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    marginTop: 8,
    padding: 12,
  },
  chooserRow: { alignItems: 'flex-end' as const, flexDirection: 'row' as const, gap: 8 },
  flex: { flex: 1, gap: 4 },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' as const },
  quiet: { color: colors.ink3, fontSize: 12 },
  section: { color: colors.ink, fontSize: 15, fontWeight: '600' as const },
  input: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 15,
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  inputText: { color: colors.ink, fontSize: 14 },
  inputBad: { borderColor: colors.red },
  close: { justifyContent: 'center' as const, minHeight: 44, paddingHorizontal: 8 },
  closeText: { color: colors.blue, fontSize: 13, fontWeight: '600' as const },
  menu: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 12,
    borderWidth: 1,
    maxHeight: 220,
  },
  right: {
    backgroundColor: 'rgba(229, 242, 247, 0.72)',
    borderColor: glass.edgeSoft,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 10,
  },
  left: {
    backgroundColor: 'rgba(253, 234, 234, 0.72)',
    borderColor: glass.edgeSoft,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 10,
  },
  pd: {
    backgroundColor: 'rgba(231, 243, 244, 0.72)',
    borderColor: glass.edgeSoft,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  eyeHead: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
  },
  eyeTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' as const },
  mirror: { color: colors.ink2, fontSize: 13, minHeight: 44, textAlignVertical: 'center' as const },
  pair: { gap: 8 },
  field: { flex: 1, gap: 4 },
  combo: { justifyContent: 'center' as const },
  comboInput: { paddingRight: 36 },
  chevron: {
    alignItems: 'center' as const,
    bottom: 0,
    justifyContent: 'center' as const,
    position: 'absolute' as const,
    right: 0,
    top: 18,
    width: 36,
  },
  chevronText: { color: colors.ink3, fontSize: 16 },
  list: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 12,
    borderWidth: 1,
    maxHeight: 192,
  },
  option: {
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  optionOn: { backgroundColor: colors.blueSoft },
  optionText: { color: colors.ink, fontSize: 14 },
  optionOnText: { color: colors.blue, fontSize: 14, fontWeight: '600' as const },
  error: { color: colors.red, fontSize: 13 },
  save: {
    alignItems: 'center' as const,
    backgroundColor: colors.blue,
    borderRadius: 16,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '600' as const },
  skip: {
    alignItems: 'center' as const,
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  skipText: { color: colors.ink2, fontSize: 15 },
};
