import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  composeShopPhone,
  DEFAULT_PHONE_COUNTRY,
  isShopPhone,
  limitNationalDigits,
  PHONE_COUNTRIES,
  phoneCountry,
  shopPhoneMessage,
  type CustomerGender,
  type CustomerSearchHit,
  type PhoneCountryOption,
} from '@optiworld/shared';

import { colors } from '../../theme/colors';

export type BillGender = CustomerGender | '';

export type BillCustomerDraft = {
  id: string | null;
  name: string;
  phone: string;
  whatsappNumber: string;
  gender: BillGender;
  dateOfBirth: string;
  age: string;
  referredBy: string;
  creditLimit: string;
  outstanding: string | null;
};

export const EMPTY_BILL_CUSTOMER: BillCustomerDraft = {
  id: null,
  name: '',
  phone: '',
  whatsappNumber: '',
  gender: '',
  dateOfBirth: '',
  age: '',
  referredBy: '',
  creditLimit: '0.00',
  outstanding: null,
};

const GENDERS: ReadonlyArray<{ id: CustomerGender; label: string; color: string; soft: string }> = [
  { id: 'MALE', label: 'Male', color: colors.blue, soft: colors.blueSoft },
  { id: 'FEMALE', label: 'Female', color: colors.red, soft: colors.redSoft },
  { id: 'OTHER', label: 'Other', color: colors.teal, soft: colors.tealSoft },
];

export function draftFromHit(hit: CustomerSearchHit): BillCustomerDraft {
  return {
    id: hit.id,
    name: hit.name,
    phone: hit.phone ?? '',
    whatsappNumber: hit.whatsappNumber ?? '',
    gender: hit.gender ?? '',
    dateOfBirth: hit.dateOfBirth ?? '',
    age: '',
    referredBy: hit.referredBy ?? '',
    creditLimit: hit.creditLimit,
    outstanding: hit.outstanding,
  };
}

export function customerFieldIssues(draft: BillCustomerDraft): {
  name?: string;
  whatsapp?: string;
  phone?: string;
  gender?: string;
  dateOfBirth?: string;
} | null {
  const issues: {
    name?: string;
    whatsapp?: string;
    phone?: string;
    gender?: string;
    dateOfBirth?: string;
  } = {};
  if (draft.name.trim().length === 0) {
    issues.name = 'Enter the customer name.';
  }
  if (draft.whatsappNumber.trim().length === 0) {
    issues.whatsapp = 'Enter the WhatsApp number.';
  } else if (!isShopPhone(draft.whatsappNumber)) {
    issues.whatsapp = shopPhoneMessage(draft.whatsappNumber);
  }
  if (draft.phone.trim().length > 0 && !isShopPhone(draft.phone)) {
    issues.phone = shopPhoneMessage(draft.phone);
  }
  if (!draft.gender) {
    issues.gender = 'Choose the customer gender.';
  }
  if (
    draft.dateOfBirth.trim().length > 0 &&
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth.trim())
  ) {
    issues.dateOfBirth = 'Enter a date as YYYY-MM-DD.';
  }
  return issues.name || issues.whatsapp || issues.phone || issues.gender || issues.dateOfBirth
    ? issues
    : null;
}

export function BillCustomerFields({
  compact = false,
  draft,
  suggestions,
  showEmpty,
  match,
  nameError,
  whatsappError,
  phoneError,
  genderError,
  dateError,
  onName,
  onPhone,
  onWhatsapp,
  onGender,
  onDateOfBirth,
  onAge,
  onPick,
  onPhoneBlur,
  onWhatsappBlur,
  onUseMatch,
  onEditMatch,
}: {
  compact?: boolean;
  draft: BillCustomerDraft;
  suggestions: readonly CustomerSearchHit[];
  showEmpty: boolean;
  match: CustomerSearchHit | null;
  nameError?: string;
  whatsappError?: string;
  phoneError?: string;
  genderError?: string;
  dateError?: string;
  onName: (value: string) => void;
  onPhone: (value: string) => void;
  onWhatsapp: (value: string) => void;
  onGender: (value: BillGender) => void;
  onDateOfBirth: (value: string) => void;
  onAge: (value: string) => void;
  onPick: (customer: CustomerSearchHit) => void;
  onPhoneBlur: () => void;
  onWhatsappBlur: () => void;
  onUseMatch: () => void;
  onEditMatch: () => void;
}): ReactElement {
  const dobAge = ageFromDob(draft.dateOfBirth);
  const ageLocked = dobAge.length > 0;
  return (
    <View style={styles.block}>
      <Text style={styles.label}>
        Name <Text style={styles.required}>*</Text>
      </Text>
      <TextInput
        accessibilityLabel="Customer name"
        autoCorrect={false}
        onChangeText={onName}
        placeholder="Customer name"
        placeholderTextColor={colors.ink3}
        style={[styles.input, nameError ? styles.inputError : null]}
        value={draft.name}
      />
      {nameError ? <Text style={styles.error}>{nameError}</Text> : null}
      {suggestions.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          onPress={() => onPick(entry)}
          style={styles.match}
        >
          <Text style={styles.matchName}>{entry.name}</Text>
          <Text style={styles.hint}>
            {entry.phone || entry.whatsappNumber || 'No contact number'}
          </Text>
        </Pressable>
      ))}
      {showEmpty ? (
        <Text style={styles.hint}>
          No saved customer with this name. Continue to add a new customer.
        </Text>
      ) : null}
      <PhoneEntry
        label="WhatsApp"
        required
        accessibilityLabel="WhatsApp number"
        error={whatsappError}
        onBlur={onWhatsappBlur}
        onChange={onWhatsapp}
        value={draft.whatsappNumber}
      />
      {compact ? null : (
        <PhoneEntry
          label="Contact"
          accessibilityLabel="Contact number"
          error={phoneError}
          onBlur={onPhoneBlur}
          onChange={onPhone}
          value={draft.phone}
        />
      )}
      <Text style={styles.label}>
        Gender <Text style={styles.required}>*</Text>
      </Text>
      <View accessibilityRole="radiogroup" style={styles.genders}>
        {GENDERS.map((option) => {
          const selected = draft.gender === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onGender(option.id)}
              style={[
                styles.gender,
                selected ? { backgroundColor: option.soft, borderColor: option.color } : null,
              ]}
            >
              <Text style={[styles.genderText, selected ? { color: option.color } : null]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {genderError ? <Text style={styles.error}>{genderError}</Text> : null}
      {compact ? null : (
        <View style={styles.pair}>
          <View style={styles.pairItem}>
            <Text style={styles.label}>Date of birth</Text>
            <TextInput
              accessibilityLabel="Date of birth"
              autoCorrect={false}
              onChangeText={onDateOfBirth}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.ink3}
              style={[styles.input, dateError ? styles.inputError : null]}
              value={draft.dateOfBirth}
            />
            {dateError ? <Text style={styles.error}>{dateError}</Text> : null}
          </View>
          <View style={styles.pairItem}>
            <Text style={styles.label}>Age</Text>
            <TextInput
              accessibilityLabel="Age"
              editable={!ageLocked}
              keyboardType="number-pad"
              onChangeText={(value) => onAge(value.replace(/\D/g, '').slice(0, 3))}
              placeholder="Age"
              placeholderTextColor={colors.ink3}
              style={[styles.input, ageLocked ? styles.inputLocked : null]}
              value={ageLocked ? dobAge : draft.age}
            />
          </View>
        </View>
      )}
      {draft.id && draft.outstanding ? (
        <Text style={styles.hint}>Outstanding {rupee(draft.outstanding)}</Text>
      ) : null}
      {match ? (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>This contact is already on file</Text>
          <Text style={styles.noticeLine}>Name {match.name}</Text>
          <Text style={styles.noticeLine}>Contact {match.phone ?? '—'}</Text>
          <Text style={styles.noticeLine}>WhatsApp {match.whatsappNumber ?? '—'}</Text>
          <Text style={styles.hint}>
            Use the saved customer, or keep editing this name and number as a new customer.
          </Text>
          <View style={styles.pair}>
            <Pressable accessibilityRole="button" onPress={onEditMatch} style={styles.secondary}>
              <Text style={styles.secondaryText}>Edit as new</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onUseMatch} style={styles.primary}>
              <Text style={styles.primaryText}>Use these details</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function PhoneEntry({
  label,
  required = false,
  value,
  error,
  accessibilityLabel,
  onChange,
  onBlur,
}: {
  label: string;
  required?: boolean;
  value: string;
  error?: string;
  accessibilityLabel: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}): ReactElement {
  const [countryCode, setCountryCode] = useState(countryFromValue(value));
  useEffect(() => {
    setCountryCode(countryFromValue(value));
  }, [value]);
  const inputRef = useRef<TextInput>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = phoneCountry(countryCode) ?? PHONE_COUNTRIES[0];
  const national = selected ? nationalFrom(value, selected) : '';
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = needle
      ? PHONE_COUNTRIES.filter(
          (country) =>
            country.name.toLowerCase().includes(needle) ||
            country.dial.includes(needle.replace(/^\+/, '')),
        )
      : PHONE_COUNTRIES.slice(0, 12);
    return rows;
  }, [query]);
  const lengthLabel =
    selected && selected.min === selected.max
      ? `${selected.max} digits`
      : `${selected?.min ?? 0}–${selected?.max ?? 0} digits`;

  if (!selected) {
    return <Text style={styles.error}>Country codes are unavailable.</Text>;
  }

  return (
    <View style={styles.phoneBlock}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <View style={styles.phoneRow}>
        <Pressable
          accessibilityLabel="Country code"
          accessibilityRole="button"
          onPress={() => setOpen((current) => !current)}
          style={[styles.code, error ? styles.inputError : null]}
        >
          <Text style={styles.codeText}>
            {selected.flag} +{selected.dial}
          </Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          accessibilityLabel={accessibilityLabel}
          keyboardType="phone-pad"
          maxLength={selected.max + selected.trunk.length}
          onBlur={onBlur}
          onChangeText={(next) => {
            const limited = limitNationalDigits(selected.code, next);
            if (limited !== next.replace(/\D/g, '')) {
              inputRef.current?.setNativeProps({ text: limited });
            }
            onChange(composeShopPhone(selected.code, limited));
          }}
          placeholder={selected.code === DEFAULT_PHONE_COUNTRY ? '321 5550100' : 'Mobile number'}
          placeholderTextColor={colors.ink3}
          style={[styles.input, styles.phoneInput, error ? styles.inputError : null]}
          value={national}
        />
      </View>
      <Text style={styles.hint}>
        {lengthLabel} after +{selected.dial}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {open ? (
        <View style={styles.countryList}>
          <TextInput
            accessibilityLabel="Search country"
            onChangeText={setQuery}
            placeholder="Search country"
            placeholderTextColor={colors.ink3}
            style={styles.input}
            value={query}
          />
          <ScrollView nestedScrollEnabled style={styles.countryScroll}>
            {matches.map((country) => (
              <Pressable
                key={country.code}
                accessibilityRole="button"
                onPress={() => {
                  const nextNational = limitNationalDigits(country.code, national);
                  setCountryCode(country.code);
                  setOpen(false);
                  setQuery('');
                  onChange(composeShopPhone(country.code, nextNational));
                }}
                style={styles.countryRow}
              >
                <Text style={styles.matchName}>
                  {country.flag} {country.name}
                </Text>
                <Text style={styles.hint}>+{country.dial}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

function countryFromValue(value: string): string {
  const compact = value.replace(/[^\d+]/g, '');
  if (!compact.startsWith('+')) {
    return DEFAULT_PHONE_COUNTRY;
  }
  const digits = compact.slice(1);
  const matches = PHONE_COUNTRIES.filter((country) => digits.startsWith(country.dial));
  if (matches.length === 0) {
    return DEFAULT_PHONE_COUNTRY;
  }
  const longest = Math.max(...matches.map((country) => country.dial.length));
  return matches.find((country) => country.dial.length === longest)?.code ?? DEFAULT_PHONE_COUNTRY;
}

function nationalFrom(value: string, selected: PhoneCountryOption): string {
  const compact = value.replace(/[^\d+]/g, '');
  const dial = `+${selected.dial}`;
  if (compact.startsWith(dial)) {
    return limitNationalDigits(selected.code, compact.slice(dial.length));
  }
  return limitNationalDigits(selected.code, value);
}

function ageFromDob(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return '';
  }
  const born = new Date(`${value}T00:00:00`);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  const month = now.getMonth() - born.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < born.getDate())) {
    years -= 1;
  }
  return years >= 0 ? String(years) : '';
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const styles = {
  block: { gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' as const },
  required: { color: colors.red },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  inputError: { borderColor: colors.red },
  inputLocked: { backgroundColor: colors.canvas },
  error: { color: colors.red, fontSize: 12 },
  hint: { color: colors.ink3, fontSize: 12 },
  match: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  matchName: { color: colors.ink, fontSize: 15, fontWeight: '600' as const },
  phoneBlock: { gap: 4 },
  phoneRow: { flexDirection: 'row' as const, gap: 8 },
  phoneInput: { flex: 1 },
  code: {
    alignItems: 'center' as const,
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  codeText: { color: colors.ink, fontSize: 15 },
  countryList: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 8,
  },
  countryScroll: { maxHeight: 160 },
  countryRow: {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    minHeight: 44,
  },
  genders: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  gender: {
    alignItems: 'center' as const,
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  genderText: { color: colors.ink2, fontSize: 14, fontWeight: '600' as const },
  pair: { flexDirection: 'row' as const, gap: 8 },
  pairItem: { flex: 1, gap: 4 },
  notice: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 12,
  },
  noticeTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' as const },
  noticeLine: { color: colors.ink, fontSize: 14 },
  secondary: {
    alignItems: 'center' as const,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  secondaryText: { color: colors.ink2, fontSize: 14, fontWeight: '600' as const },
  primary: {
    alignItems: 'center' as const,
    backgroundColor: colors.blue,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 14, fontWeight: '600' as const },
};
