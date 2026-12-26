import { useRef, type ReactElement } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  isShopPhone,
  shopPhoneMessage,
  type CustomerGender,
  type CustomerSearchHit,
} from '@optiworld/shared';

import { ShopPhoneField } from '../../components/shared/ShopPhoneField';
import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { nextFieldProps } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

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
  const nameRef = useRef<TextInput>(null);
  const whatsappRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const dobRef = useRef<TextInput>(null);
  const ageRef = useRef<TextInput>(null);
  return (
    <View style={styles.block}>
      <Text style={styles.label}>
        Name <Text style={styles.required}>*</Text>
      </Text>
      <TextInput
        ref={nameRef}
        accessibilityLabel="Customer name"
        autoCorrect={false}
        maxLength={120}
        onChangeText={onName}
        placeholder="Customer name"
        placeholderTextColor={colors.ink3}
        style={[styles.input, nameError ? styles.inputError : null]}
        value={draft.name}
        {...nextFieldProps(whatsappRef)}
      />
      {nameError ? <Text style={styles.error}>{nameError}</Text> : null}
      <RevealSection
        open={suggestions.length > 0 || showEmpty}
        revision={`${draft.name.trim()}|${suggestions.map((entry) => entry.id).join(',')}|${showEmpty ? 'empty' : ''}`}
      >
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
      </RevealSection>
      <ShopPhoneField
        label="WhatsApp"
        required
        accessibilityLabel="WhatsApp number"
        error={whatsappError}
        glassLook
        inputRef={whatsappRef}
        nextField={compact ? undefined : phoneRef}
        onBlur={onWhatsappBlur}
        onChange={onWhatsapp}
        value={draft.whatsappNumber}
      />
      {compact ? null : (
        <ShopPhoneField
          label="Contact"
          accessibilityLabel="Contact number"
          error={phoneError}
          glassLook
          inputRef={phoneRef}
          nextField={dobRef}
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
              ref={dobRef}
              accessibilityLabel="Date of birth"
              autoCorrect={false}
              onChangeText={onDateOfBirth}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.ink3}
              style={[styles.input, dateError ? styles.inputError : null]}
              value={draft.dateOfBirth}
              {...nextFieldProps(ageLocked ? undefined : ageRef)}
            />
            {dateError ? <Text style={styles.error}>{dateError}</Text> : null}
          </View>
          <View style={styles.pairItem}>
            <Text style={styles.label}>Age</Text>
            <TextInput
              ref={ageRef}
              accessibilityLabel="Age"
              editable={!ageLocked}
              keyboardType="number-pad"
              onChangeText={(value) => onAge(value.replace(/\D/g, '').slice(0, 3))}
              placeholder="Age"
              placeholderTextColor={colors.ink3}
              style={[styles.input, ageLocked ? styles.inputLocked : null]}
              value={ageLocked ? dobAge : draft.age}
              {...nextFieldProps()}
            />
          </View>
        </View>
      )}
      {draft.id && draft.outstanding ? (
        <Text style={styles.hint}>Outstanding {rupee(draft.outstanding)}</Text>
      ) : null}
      <RevealSection open={match !== null}>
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
      </RevealSection>
    </View>
  );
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
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 15,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  inputError: { borderColor: colors.red },
  inputLocked: { backgroundColor: glass.chip },
  error: { color: colors.red, fontSize: 12 },
  hint: { color: colors.ink3, fontSize: 12 },
  match: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 2,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  matchName: { color: colors.ink, fontSize: 15, fontWeight: '600' as const },
  genders: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  gender: {
    alignItems: 'center' as const,
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  genderText: { color: colors.ink2, fontSize: 14, fontWeight: '600' as const },
  pair: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  pairItem: { flex: 1, gap: 4, minWidth: 120 },
  notice: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    padding: 12,
  },
  noticeTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' as const },
  noticeLine: { color: colors.ink, fontSize: 14 },
  secondary: {
    alignItems: 'center' as const,
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  secondaryText: { color: colors.ink2, fontSize: 14, fontWeight: '600' as const },
  primary: {
    alignItems: 'center' as const,
    backgroundColor: colors.blue,
    borderRadius: 16,
    flex: 1,
    justifyContent: 'center' as const,
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 14, fontWeight: '600' as const },
};
