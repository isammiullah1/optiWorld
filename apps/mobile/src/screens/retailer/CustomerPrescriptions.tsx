import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  prescriptionIssues,
  type EyeReading,
  type ItemPrescription,
  type PrescriptionIssueKey,
  type SavedPrescription,
} from '@optiworld/shared';

import {
  loadMobilePrescriptions,
  saveMobilePrescription,
  updateMobilePrescription,
} from '../../services/customers';
import { colors } from '../../theme/colors';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { emptyItemPrescription } from './BillPrescription';

type CustomerPrescriptionsProps = {
  customerId: string;
};

export function CustomerPrescriptions({
  customerId,
}: CustomerPrescriptionsProps): React.ReactElement {
  const [rows, setRows] = useState<SavedPrescription[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ItemPrescription>(emptyItemPrescription());
  const [issues, setIssues] = useState<Partial<Record<PrescriptionIssueKey, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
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

  useEffect(() => {
    let active = true;
    void loadMobilePrescriptions(customerId)
      .then((loaded) => {
        if (!active) {
          return;
        }
        const ordered = [...loaded].sort((left, right) =>
          right.createdAt.localeCompare(left.createdAt),
        );
        setRows(ordered);
        const latest = ordered[0];
        setSelectedId(latest?.id ?? null);
        setDraft(latest ? readingOf(latest) : emptyItemPrescription());
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }
        setRows([]);
        setError(caught instanceof Error ? caught.message : 'Prescriptions could not be loaded');
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  const selected = rows?.find((row) => row.id === selectedId) ?? rows?.[0] ?? null;

  function choose(id: string): void {
    const next = rows?.find((row) => row.id === id);
    if (!next) {
      return;
    }
    setSelectedId(next.id);
    setDraft(readingOf(next));
    setIssues({});
    setPickerOpen(false);
  }

  function save(): void {
    if (!selected) {
      return;
    }
    const found = prescriptionIssues(draft);
    setIssues(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    setError(null);
    const request =
      selected.source === 'SAVED'
        ? updateMobilePrescription(customerId, selected.id, draft)
        : saveMobilePrescription(customerId, draft);
    void request
      .then((saved) => {
        setRows((current) => {
          const rest = (current ?? []).filter((row) => row.id !== saved.id);
          return [saved, ...rest].sort((left, right) =>
            right.createdAt.localeCompare(left.createdAt),
          );
        });
        setSelectedId(saved.id);
        setDraft(readingOf(saved));
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The prescription could not be saved'),
      )
      .finally(() => setSaving(false));
  }

  if (rows === null && !error) {
    return <View style={styles.skeleton} />;
  }

  return (
    <View style={styles.wrap}>
      {rows && rows.length > 1 ? (
        <View style={styles.field}>
          <Text style={styles.label}>Earlier prescriptions</Text>
          <Pressable
            accessibilityLabel="Earlier prescriptions"
            accessibilityRole="button"
            onPress={() => setPickerOpen((open) => !open)}
            style={styles.input}
          >
            <Text style={styles.inputText}>
              {selected
                ? `${selected.title ? `${selected.title} · ` : ''}${selected.summary || 'Prescription'} · ${formatShortDate(selected.createdAt)}`
                : 'Choose a prescription'}
            </Text>
          </Pressable>
          {pickerOpen
            ? rows.map((row, index) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  onPress={() => choose(row.id)}
                  style={[styles.option, row.id === selected?.id ? styles.optionOn : null]}
                >
                  <Text style={row.id === selected?.id ? styles.optionOnText : styles.optionText}>
                    {row.title ? `${row.title} · ` : ''}
                    {index === 0 ? 'Latest' : 'Earlier'} · {row.summary || 'Prescription'} ·{' '}
                    {formatShortDate(row.createdAt)}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
      {rows && rows.length === 0 ? (
        <Text style={styles.meta}>No prescription records yet.</Text>
      ) : (
        <>
          <Field
            label="Title"
            value={draft.title ?? ''}
            onChange={(title) => setDraft((current) => ({ ...current, title }))}
            maxLength={40}
            placeholder="Mother, father, son"
            inputRef={titleRef}
            nextField={rightSphereRef}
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
            onChange={(right) => {
              setIssues({});
              setDraft((current) => ({ ...current, right }));
            }}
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
            onChange={(left) => {
              setIssues({});
              setDraft((current) => ({ ...current, left }));
            }}
          />
          <View style={styles.pd}>
            <Field
              label="Pupillary distance (PD)"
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
          <Field
            label="Notes"
            value={draft.notes}
            maxLength={500}
            multiline
            inputRef={notesRef}
            onChange={(notes) => setDraft((current) => ({ ...current, notes }))}
          />
        </>
      )}
      {issues.form ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {issues.form}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {selected ? (
        <Pressable accessibilityRole="button" disabled={saving} onPress={save} style={styles.save}>
          <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save prescription'}</Text>
        </Pressable>
      ) : null}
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
  onChange: (value: EyeReading) => void;
}): React.ReactElement {
  return (
    <View style={tone === 'right' ? styles.right : styles.left}>
      <Text style={styles.eyeTitle}>{label}</Text>
      <View style={styles.pair}>
        <Field
          label="Sphere"
          value={value.sphere}
          error={issues[`${side}.sphere`]}
          inputRef={sphereRef}
          nextField={cylinderRef}
          onChange={(sphere) => onChange({ ...value, sphere })}
        />
        <Field
          label="Cylinder"
          value={value.cylinder}
          error={issues[`${side}.cylinder`]}
          inputRef={cylinderRef}
          nextField={axisRef}
          onChange={(cylinder) => onChange({ ...value, cylinder })}
        />
      </View>
      <View style={styles.pair}>
        <Field
          label="Axis"
          value={value.axis}
          error={issues[`${side}.axis`]}
          inputRef={axisRef}
          nextField={addRef}
          onChange={(axis) => onChange({ ...value, axis })}
        />
        <Field
          label="Add"
          value={value.add ?? sharedAdd}
          error={issues[`${side}.add`]}
          inputRef={addRef}
          nextField={nextAfterAdd}
          onChange={(add) => onChange({ ...value, add })}
        />
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  error,
  placeholder,
  maxLength,
  multiline = false,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        maxLength={maxLength}
        multiline={multiline}
        onChangeText={onChange}
        placeholder={placeholder ?? label}
        placeholderTextColor={colors.ink3}
        style={[styles.input, multiline ? styles.area : null, error ? styles.inputBad : null]}
        value={value}
        {...nextFieldProps(nextField)}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function readingOf(row: SavedPrescription): ItemPrescription {
  return {
    title: row.title ?? '',
    right: row.right,
    left: row.left,
    add: row.add,
    pd: row.pd.trim() || '62',
    notes: row.notes,
  };
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: 'transparent',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  skeleton: {
    backgroundColor: 'transparent',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    height: 120,
  },
  field: { flex: 1, gap: 4, minWidth: 0 },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  section: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  inputText: { color: colors.ink, fontSize: 14 },
  inputBad: { borderColor: colors.red },
  area: { minHeight: 88, paddingVertical: 8, textAlignVertical: 'top' },
  option: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  optionOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  optionText: { color: colors.ink, fontSize: 14 },
  optionOnText: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  right: { backgroundColor: colors.blueSoft, borderRadius: 12, gap: 8, padding: 10 },
  left: { backgroundColor: colors.redSoft, borderRadius: 12, gap: 8, padding: 10 },
  pd: { backgroundColor: colors.tealSoft, borderRadius: 12, padding: 10 },
  eyeTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  meta: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 13 },
  save: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '600' },
});
