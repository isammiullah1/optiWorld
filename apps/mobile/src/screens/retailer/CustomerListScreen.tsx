import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  CreateCustomerSchema,
  UpdateCustomerSchema,
  type CustomerGender,
  type CustomerListItem,
  type CustomerListQuery,
} from '@optiworld/shared';

import { AppHeader, ShopPhoneField } from '../../components/shared';
import {
  createMobileCustomer,
  deleteMobileCustomer,
  loadMobileCustomer,
  loadMobileCustomerPage,
  updateMobileCustomer,
} from '../../services/customers';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { issuesFromZod } from '../../utils/field-issues';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';

type CustomerListScreenProps = {
  onBack: () => void;
  onOpen: (customerId: string) => void;
  onNewInvoice: (customerId: string) => void;
};

const PAGE_SIZES = [10, 20, 30, 40] as const;
const TILE_BACKGROUNDS = [glass.tileAmber, glass.tileWork, glass.tileNavy] as const;
const DUES_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'HAS_DUES', label: 'Has dues' },
  { id: 'NO_DUES', label: 'No dues' },
] as const;
const GENDERS: ReadonlyArray<{ id: CustomerGender; label: string; color: string }> = [
  { id: 'MALE', label: 'Male', color: colors.blue },
  { id: 'FEMALE', label: 'Female', color: colors.red },
  { id: 'OTHER', label: 'Other', color: colors.teal },
];
const GENDER_FILTERS: ReadonlyArray<{ id: '' | CustomerGender; label: string; color: string }> = [
  { id: '', label: 'Any gender', color: colors.ink3 },
  ...GENDERS,
];
const SORTS: ReadonlyArray<{ id: CustomerListQuery['sort']; label: string }> = [
  { id: 'NAME', label: 'Name' },
  { id: 'RECENT', label: 'Recent' },
  { id: 'HIGHEST_DUES', label: 'Highest dues' },
];

type Filters = {
  q: string;
  dues: CustomerListQuery['dues'];
  sort: CustomerListQuery['sort'];
  gender: '' | CustomerGender;
  minAge: string;
  maxAge: string;
  minOutstanding: string;
  maxOutstanding: string;
};

const EMPTY_FILTERS: Filters = {
  q: '',
  dues: 'ALL',
  sort: 'NAME',
  gender: '',
  minAge: '',
  maxAge: '',
  minOutstanding: '',
  maxOutstanding: '',
};

export function CustomerListScreen({
  onBack,
  onOpen,
  onNewInvoice,
}: CustomerListScreenProps): React.ReactElement {
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(10);
  const [rows, setRows] = useState<CustomerListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'' | CustomerGender>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [creditLimit, setCreditLimit] = useState('0.00');
  const [currentCredit, setCurrentCredit] = useState('');
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const whatsappRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const dobRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const creditRef = useRef<TextInput>(null);
  const currentCreditRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const filterSearchRef = useRef<TextInput>(null);
  const minAgeRef = useRef<TextInput>(null);
  const maxAgeRef = useRef<TextInput>(null);
  const minOutstandingRef = useRef<TextInput>(null);
  const maxOutstandingRef = useRef<TextInput>(null);
  const [removing, setRemoving] = useState<CustomerListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const screen = useWindowDimensions();
  const promptMaxHeight = Math.max(320, screen.height - 48);

  const reload = useCallback((): void => {
    setLoading(true);
    void loadMobileCustomerPage(toQuery(applied, page, pageSize))
      .then((next) => {
        setRows(next.rows);
        setTotal(next.total);
        const nextCount = Math.max(1, Math.ceil(next.total / pageSize));
        if (page > nextCount) {
          setPage(nextCount);
        }
        setError(null);
      })
      .catch(() => setError('Customers could not be loaded'))
      .finally(() => setLoading(false));
  }, [applied, page, pageSize]);

  useEffect(() => {
    reload();
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);

  function resetForm(): void {
    setName('');
    setPhone('');
    setWhatsappNumber('');
    setEmail('');
    setGender('');
    setDateOfBirth('');
    setAddress('');
    setCreditLimit('0.00');
    setCurrentCredit('');
    setNotes('');
    setIssues({});
  }

  function closeForm(): void {
    resetForm();
    setAdding(false);
    setEditingId(null);
  }

  function openEdit(id: string): void {
    setAdding(false);
    setError(null);
    void loadMobileCustomer(id)
      .then((profile) => {
        setEditingId(profile.id);
        setName(profile.name);
        setPhone(profile.phone ?? '');
        setWhatsappNumber(profile.whatsappNumber ?? '');
        setEmail(profile.email ?? '');
        setGender(profile.gender ?? '');
        setDateOfBirth(profile.dateOfBirth ?? '');
        setAddress(profile.address ?? '');
        setCreditLimit(profile.creditLimit);
        setNotes(profile.notes ?? '');
        setIssues({});
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The customer could not be loaded'),
      );
  }

  function save(): void {
    if (editingId) {
      const parsed = UpdateCustomerSchema.safeParse({
        name,
        phone,
        whatsappNumber,
        email: email.trim(),
        ...(gender ? { gender } : {}),
        dateOfBirth,
        address,
        creditLimit,
        notes,
      });
      if (!parsed.success) {
        setIssues(issuesFromZod(parsed.error));
        return;
      }
      setIssues({});
      setSaving(true);
      void updateMobileCustomer(editingId, parsed.data)
        .then(() => {
          closeForm();
          reload();
        })
        .catch((caught: unknown) =>
          setError(caught instanceof Error ? caught.message : 'The customer could not be saved'),
        )
        .finally(() => setSaving(false));
      return;
    }
    const parsed = CreateCustomerSchema.safeParse({
      name,
      phone,
      whatsappNumber,
      email: email.trim(),
      dateOfBirth,
      address,
      creditLimit,
      currentCredit,
      notes,
      ...(gender ? { gender } : {}),
    });
    if (!parsed.success) {
      setIssues(issuesFromZod(parsed.error));
      return;
    }
    setIssues({});
    setSaving(true);
    void createMobileCustomer(parsed.data)
      .then(() => {
        closeForm();
        reload();
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The customer could not be saved'),
      )
      .finally(() => setSaving(false));
  }

  function confirmDelete(): void {
    if (!removing) {
      return;
    }
    setBusy(true);
    setError(null);
    void deleteMobileCustomer(removing.id)
      .then(() => {
        setRemoving(null);
        reload();
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The customer could not be deleted'),
      )
      .finally(() => setBusy(false));
  }

  function openFilters(): void {
    setDraft(applied);
    setFiltersOpen(true);
  }

  function closeFilters(): void {
    setDraft(applied);
    setFiltersOpen(false);
  }

  function applyDraft(): void {
    setPage(1);
    setApplied(draft);
    setFiltersOpen(false);
  }

  const formOpen = adding || editingId !== null;

  return (
    <View style={styles.screen}>
      <AppHeader title="Customers" onBack={onBack} />
      <RevealScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (formOpen) {
              closeForm();
              return;
            }
            resetForm();
            setAdding(true);
          }}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>{formOpen ? 'Close form' : 'Add customer'}</Text>
        </Pressable>
        <RevealSection open={formOpen}>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{editingId ? 'Edit customer' : 'Add customer'}</Text>
            <Field
              label="Name"
              value={name}
              error={issues.name}
              maxLength={120}
              inputRef={nameRef}
              nextField={whatsappRef}
              onChange={(value) => {
                setName(value);
                setIssues((current) => ({ ...current, name: '' }));
              }}
            />
            <ShopPhoneField
              label="WhatsApp"
              required
              accessibilityLabel="WhatsApp number"
              value={whatsappNumber}
              error={issues.whatsappNumber}
              inputRef={whatsappRef}
              nextField={phoneRef}
              onChange={(value) => {
                setWhatsappNumber(value);
                setIssues((current) => ({ ...current, whatsappNumber: '' }));
              }}
            />
            <ShopPhoneField
              label="Phone"
              accessibilityLabel="Phone number"
              value={phone}
              error={issues.phone}
              inputRef={phoneRef}
              nextField={dobRef}
              onChange={(value) => {
                setPhone(value);
                setIssues((current) => ({ ...current, phone: '' }));
              }}
            />
            <Text style={styles.label}>Gender</Text>
            <View style={styles.row}>
              {GENDERS.map((option) => (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  onPress={() => setGender(option.id)}
                  style={[styles.chip, gender === option.id ? styles.chipOn : null]}
                >
                  <Text style={gender === option.id ? styles.chipOnText : styles.meta}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Field
              label="Date of birth"
              value={dateOfBirth}
              error={issues.dateOfBirth}
              placeholder="YYYY-MM-DD"
              maxLength={10}
              inputRef={dobRef}
              nextField={emailRef}
              onChange={setDateOfBirth}
            />
            <Field
              label="Email"
              value={email}
              error={issues.email}
              maxLength={160}
              keyboard="email-address"
              inputRef={emailRef}
              nextField={addressRef}
              onChange={setEmail}
            />
            <Field
              label="Address"
              value={address}
              error={issues.address}
              maxLength={500}
              multiline
              inputRef={addressRef}
              nextField={creditRef}
              onChange={setAddress}
            />
            <Field
              label="Credit limit"
              value={creditLimit}
              error={issues.creditLimit}
              keyboard="decimal-pad"
              inputRef={creditRef}
              nextField={[currentCreditRef, notesRef]}
              onChange={setCreditLimit}
            />
            {editingId ? null : (
              <>
                <Field
                  label="Current credit"
                  value={currentCredit}
                  error={issues.currentCredit}
                  placeholder="0.00"
                  keyboard="decimal-pad"
                  inputRef={currentCreditRef}
                  nextField={notesRef}
                  onChange={setCurrentCredit}
                />
                <Text style={styles.hint}>
                  Amount this customer already owes. It is added to the ledger.
                </Text>
              </>
            )}
            <Field
              label="Notes"
              value={notes}
              error={issues.notes}
              maxLength={2000}
              multiline
              inputRef={notesRef}
              onChange={setNotes}
            />
            <Pressable disabled={saving} onPress={save} style={styles.primary}>
              <Text style={styles.primaryText}>{saving ? 'Saving…' : 'Save customer'}</Text>
            </Pressable>
          </View>
        </RevealSection>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filters"
          onPress={openFilters}
          style={styles.filtersButton}
        >
          <View style={styles.hamburger}>
            <View style={styles.hamburgerLine} />
            <View style={styles.hamburgerLine} />
            <View style={styles.hamburgerLine} />
          </View>
          <Text style={styles.filtersButtonText}>Filters</Text>
        </Pressable>
        {error ? (
          <Text accessibilityRole="alert" style={styles.errorBox}>
            {error}
          </Text>
        ) : null}
        {loading ? (
          <View style={styles.skeleton} />
        ) : (
          <View style={styles.listCard}>
            {rows.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No customers</Text>
                <Text style={styles.body}>Add a customer or change the search.</Text>
              </View>
            ) : (
              <>
                <Text accessibilityRole="header" style={styles.listTitle}>
                  Customers
                </Text>
                {rows.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.customerRow,
                      {
                        backgroundColor: TILE_BACKGROUNDS[index % TILE_BACKGROUNDS.length],
                      },
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onOpen(row.id)}
                      style={styles.customerBody}
                    >
                      <View style={styles.nameRow}>
                        <GenderMark gender={row.gender} />
                        <Text style={styles.name}>{row.name}</Text>
                      </View>
                      <View style={styles.metaGrid}>
                        <LabeledValue label="Age" value={ageLabel(row.dateOfBirth)} />
                        <LabeledValue label="Phone" value={row.phone ?? '—'} muted={!row.phone} />
                        <LabeledValue
                          label="Total purchases"
                          value={formatRupee(row.totalPurchases)}
                          tone={colors.blue}
                        />
                        <LabeledValue
                          label="Outstanding"
                          value={formatRupee(row.outstanding)}
                          tone={row.outstanding === '0.00' ? colors.teal : colors.amber}
                        />
                        <LabeledValue
                          label="Last invoice"
                          value={
                            row.lastInvoice
                              ? `#${row.lastInvoice.invoiceNumber} · ${formatShortDate(row.lastInvoice.issuedAt)}`
                              : '—'
                          }
                          tone={row.lastInvoice ? colors.navy : colors.ink3}
                        />
                      </View>
                    </Pressable>
                    <View style={styles.actions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => onOpen(row.id)}
                        style={styles.action}
                      >
                        <Text style={styles.actionView}>View</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => onNewInvoice(row.id)}
                        style={styles.action}
                      >
                        <Text style={styles.actionInvoice}>New invoice</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openEdit(row.id)}
                        style={styles.action}
                      >
                        <Text style={styles.actionEdit}>Edit</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => setRemoving(row)}
                        style={styles.action}
                      >
                        <Text style={styles.actionDelete}>Delete</Text>
                      </Pressable>
                    </View>
                    {removing?.id === row.id ? (
                      <View style={styles.deletePrompt}>
                        <Text style={styles.body}>
                          Delete {row.name}? Past invoices stay on file. This customer leaves the
                          list.
                        </Text>
                        <View style={styles.actions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => setRemoving(null)}
                            style={styles.keep}
                          >
                            <Text style={styles.keepText}>Keep</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={confirmDelete}
                            style={styles.deleteConfirm}
                          >
                            <Text style={styles.primaryText}>
                              {busy ? 'Deleting…' : 'Delete customer'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                  </View>
                ))}
              </>
            )}
            <View style={styles.pager}>
              <Text style={styles.body}>
                {rows.length} of {total}
              </Text>
              <View style={styles.row}>
                <Text style={styles.body}>Show</Text>
                {PAGE_SIZES.map((size) => (
                  <Pressable
                    key={size}
                    accessibilityRole="button"
                    accessibilityLabel={`${size} customers per page`}
                    onPress={() => {
                      setPageSize(size);
                      setPage(1);
                    }}
                    style={[styles.sizeChip, pageSize === size && styles.chipOn]}
                  >
                    <Text style={pageSize === size ? styles.chipOnText : styles.meta}>{size}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  disabled={currentPage <= 1}
                  onPress={() => setPage(currentPage - 1)}
                  style={[styles.pageButton, currentPage <= 1 ? styles.pageOff : null]}
                >
                  <Text style={currentPage <= 1 ? styles.pageOffText : styles.body}>Previous</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={currentPage >= pageCount}
                  onPress={() => setPage(currentPage + 1)}
                  style={[styles.pageButton, currentPage >= pageCount ? styles.pageOff : null]}
                >
                  <Text style={currentPage >= pageCount ? styles.pageOffText : styles.body}>
                    Next
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </RevealScrollView>
      <Modal animationType="fade" onRequestClose={closeFilters} transparent visible={filtersOpen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close filters"
            onPress={closeFilters}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <Text style={styles.promptTitle}>Filters</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
              <Text style={styles.label}>Search customers</Text>
              <TextInput
                ref={filterSearchRef}
                accessibilityLabel="Search customers"
                value={draft.q}
                onChangeText={(q) => setDraft((current) => ({ ...current, q }))}
                placeholder="Name, phone, or email"
                placeholderTextColor={colors.ink3}
                maxLength={120}
                style={styles.input}
                {...nextFieldProps(minAgeRef)}
              />
              <Text style={styles.label}>Gender</Text>
              <View style={styles.row}>
                {GENDER_FILTERS.map((option) => (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    onPress={() => setDraft((current) => ({ ...current, gender: option.id }))}
                    style={[styles.chip, draft.gender === option.id && styles.chipOn]}
                  >
                    <Text
                      style={
                        draft.gender === option.id
                          ? styles.chipOnText
                          : [styles.meta, { color: option.color }]
                      }
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.pair}>
                <View style={styles.grow}>
                  <Field
                    label="Age from"
                    value={draft.minAge}
                    keyboard="number-pad"
                    maxLength={3}
                    inputRef={minAgeRef}
                    nextField={maxAgeRef}
                    onChange={(minAge) =>
                      setDraft((current) => ({
                        ...current,
                        minAge: minAge.replace(/\D/g, '').slice(0, 3),
                      }))
                    }
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Age up to"
                    value={draft.maxAge}
                    keyboard="number-pad"
                    maxLength={3}
                    inputRef={maxAgeRef}
                    nextField={minOutstandingRef}
                    onChange={(maxAge) =>
                      setDraft((current) => ({
                        ...current,
                        maxAge: maxAge.replace(/\D/g, '').slice(0, 3),
                      }))
                    }
                  />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.grow}>
                  <Field
                    label="Outstanding from"
                    value={draft.minOutstanding}
                    keyboard="decimal-pad"
                    inputRef={minOutstandingRef}
                    nextField={maxOutstandingRef}
                    onChange={(minOutstanding) =>
                      setDraft((current) => ({ ...current, minOutstanding }))
                    }
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Outstanding up to"
                    value={draft.maxOutstanding}
                    keyboard="decimal-pad"
                    inputRef={maxOutstandingRef}
                    onChange={(maxOutstanding) =>
                      setDraft((current) => ({ ...current, maxOutstanding }))
                    }
                  />
                </View>
              </View>
              <Text style={styles.label}>Sort</Text>
              <View style={styles.row}>
                {SORTS.map((option) => (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    onPress={() => setDraft((current) => ({ ...current, sort: option.id }))}
                    style={[styles.chip, draft.sort === option.id && styles.chipOn]}
                  >
                    <Text style={draft.sort === option.id ? styles.chipOnText : styles.meta}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Dues</Text>
              <View style={styles.row}>
                {DUES_FILTERS.map((filter) => (
                  <Pressable
                    key={filter.id}
                    accessibilityRole="button"
                    onPress={() => setDraft((current) => ({ ...current, dues: filter.id }))}
                    style={[styles.pill, draft.dues === filter.id && styles.chipOn]}
                  >
                    <Text style={draft.dues === filter.id ? styles.chipOnText : styles.meta}>
                      {filter.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={closeFilters}
                  style={styles.closeFilters}
                >
                  <Text style={styles.closeFiltersText}>Close</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={applyDraft} style={styles.apply}>
                  <Text style={styles.applyText}>Apply filters</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  keyboard,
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
  keyboard?: 'email-address' | 'decimal-pad' | 'number-pad';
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
        keyboardType={keyboard}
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

function LabeledValue({
  label,
  value,
  tone,
  muted = false,
}: {
  label: string;
  value: string;
  tone?: string;
  muted?: boolean;
}): React.ReactElement {
  return (
    <View style={styles.labeled}>
      <Text style={styles.labeledName}>{label}</Text>
      <Text
        style={[
          styles.labeledValue,
          tone ? { color: tone, fontWeight: '600' } : null,
          muted ? { color: colors.ink3 } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function GenderMark({ gender }: { gender: CustomerListItem['gender'] }): React.ReactElement | null {
  if (gender === 'MALE') {
    return (
      <Text accessibilityLabel="Male" style={[styles.genderMark, { color: colors.blue }]}>
        ♂
      </Text>
    );
  }
  if (gender === 'FEMALE') {
    return (
      <Text accessibilityLabel="Female" style={[styles.genderMark, { color: colors.red }]}>
        ♀
      </Text>
    );
  }
  if (gender === 'OTHER') {
    return (
      <Text accessibilityLabel="Other" style={[styles.genderMark, { color: colors.teal }]}>
        ●
      </Text>
    );
  }
  return null;
}

function toQuery(filters: Filters, page: number, limit: number): CustomerListQuery {
  const minAge = numberOrUndefined(filters.minAge);
  const maxAge = numberOrUndefined(filters.maxAge);
  return {
    q: filters.q,
    dues: filters.dues,
    sort: filters.sort,
    page,
    limit,
    ...(filters.gender ? { gender: filters.gender } : {}),
    ...(minAge !== undefined ? { minAge } : {}),
    ...(maxAge !== undefined ? { maxAge } : {}),
    ...(moneyOrUndefined(filters.minOutstanding)
      ? { minOutstanding: moneyOrUndefined(filters.minOutstanding) }
      : {}),
    ...(moneyOrUndefined(filters.maxOutstanding)
      ? { maxOutstanding: moneyOrUndefined(filters.maxOutstanding) }
      : {}),
  };
}

function numberOrUndefined(value: string): number | undefined {
  if (value.trim().length === 0) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function moneyOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return /^\d{1,10}(\.\d{1,2})?$/.test(trimmed) ? trimmed : undefined;
}

function ageLabel(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return '—';
  }
  const born = new Date(`${value}T00:00:00`);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  const month = now.getMonth() - born.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < born.getDate())) {
    years -= 1;
  }
  return years >= 0 ? String(years) : '—';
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

function formatRupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  field: { gap: 4 },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  hint: { color: colors.ink3, fontSize: 12 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    color: colors.ink,
  },
  inputBad: { borderColor: colors.red },
  area: { minHeight: 88, paddingVertical: 8, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flexGrow: 1, flexBasis: '46%', minWidth: 0 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  pill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  chipOnText: { color: colors.white, fontSize: 14 },
  filtersButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  hamburger: { width: 18, justifyContent: 'center', gap: 3 },
  hamburgerLine: { height: 2, borderRadius: 1, backgroundColor: colors.navy },
  filtersButtonText: { color: colors.navy, fontSize: 16, fontWeight: '600' },
  promptFill: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  promptBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
  },
  promptCard: {
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
  },
  promptTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  promptBody: { gap: 8, padding: 16, paddingBottom: 20 },
  promptActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  closeFilters: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeFiltersText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  formCard: {
    backgroundColor: glass.cardStrong,
    borderWidth: 1,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    padding: 12,
    gap: 8,
  },
  formTitle: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  skeleton: {
    height: 160,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: glass.cardStrong,
  },
  listCard: {
    overflow: 'hidden',
    borderRadius: glass.radius,
    borderWidth: 1,
    borderColor: glass.edge,
    backgroundColor: glass.card,
  },
  empty: { padding: 24, gap: 4 },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  listTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  customerRow: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  customerBody: { gap: 8, minHeight: 44 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  genderMark: { fontSize: 16, fontWeight: '700' },
  name: { color: colors.blue, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  labeled: { minWidth: 92, flexGrow: 1, flexBasis: '46%', gap: 2 },
  labeledName: { color: colors.ink3, fontSize: 11, textTransform: 'uppercase' },
  labeledValue: { color: colors.ink, fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  actionView: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  actionInvoice: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  actionEdit: { color: colors.amber, fontSize: 14, fontWeight: '600' },
  actionDelete: { color: colors.red, fontSize: 14, fontWeight: '600' },
  deletePrompt: {
    backgroundColor: colors.redSoft,
    borderRadius: 8,
    padding: 12,
    gap: 8,
  },
  keep: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  keepText: { color: colors.ink2, fontSize: 14 },
  deleteConfirm: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.red,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  pager: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  sizeChip: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  pageButton: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  pageOff: { opacity: 0.6 },
  pageOffText: { color: colors.ink3, fontSize: 14 },
  body: { color: colors.ink2, fontSize: 14 },
  meta: { color: colors.ink2, fontSize: 14 },
  apply: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  primary: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  error: { color: colors.red, fontSize: 14 },
  errorBox: {
    color: colors.red,
    fontSize: 14,
    backgroundColor: colors.redSoft,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
