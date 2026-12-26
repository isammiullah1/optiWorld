import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { FieldRef, NextFieldTarget } from '../../utils/next-field';
import { advanceIfNewlyFilled, nextFieldProps, phoneDigitsComplete } from '../../utils/next-field';
import {
  composeShopPhone,
  DEFAULT_PHONE_COUNTRY,
  limitNationalDigits,
  PHONE_COUNTRIES,
  phoneCountry,
  type PhoneCountryOption,
} from '@optiworld/shared';

import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { RevealSection } from '../../utils/reveal-section';

export function ShopPhoneField({
  label,
  required = false,
  value,
  error,
  accessibilityLabel,
  editable = true,
  glassLook = false,
  onChange,
  onBlur,
  inputRef: forwardedRef,
  nextField,
}: {
  label: string;
  required?: boolean;
  value: string;
  error?: string;
  accessibilityLabel: string;
  editable?: boolean;
  glassLook?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
}): ReactElement {
  const [countryCode, setCountryCode] = useState(countryFromValue(value));
  useEffect(() => {
    setCountryCode(countryFromValue(value));
  }, [value]);
  const localRef = useRef<TextInput>(null);
  const inputRef = forwardedRef ?? localRef;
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
          disabled={!editable}
          onPress={() => setOpen((current) => !current)}
          style={[
            styles.code,
            glassLook ? styles.glassField : null,
            error ? styles.inputError : null,
          ]}
        >
          <Text numberOfLines={1} style={styles.codeText}>
            {selected.flag} +{selected.dial}
          </Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          accessibilityLabel={accessibilityLabel}
          editable={editable}
          keyboardType="phone-pad"
          maxLength={selected.max + selected.trunk.length}
          onBlur={onBlur}
          onChangeText={(next) => {
            const limited = limitNationalDigits(selected.code, next);
            if (limited !== next.replace(/\D/g, '')) {
              inputRef.current?.setNativeProps({ text: limited });
            }
            onChange(composeShopPhone(selected.code, limited));
            advanceIfNewlyFilled(
              national,
              limited,
              (value) => phoneDigitsComplete(value, selected.max),
              nextField,
            );
          }}
          placeholder={selected.code === DEFAULT_PHONE_COUNTRY ? '321 5550100' : 'Mobile number'}
          placeholderTextColor={colors.ink3}
          style={[
            styles.input,
            styles.phoneInput,
            glassLook ? styles.glassField : null,
            error ? styles.inputError : null,
          ]}
          value={national}
          {...nextFieldProps(nextField)}
        />
      </View>
      <Text style={styles.hint}>
        {lengthLabel} after +{selected.dial}
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <RevealSection open={open}>
        <View style={[styles.countryList, glassLook ? styles.glassField : null]}>
          <TextInput
            accessibilityLabel="Search country"
            onChangeText={setQuery}
            placeholder="Search country"
            placeholderTextColor={colors.ink3}
            style={[styles.input, glassLook ? styles.glassField : null]}
            value={query}
            {...nextFieldProps()}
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
      </RevealSection>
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

const styles = StyleSheet.create({
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  required: { color: colors.red },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    minHeight: 44,
    minWidth: 0,
    paddingHorizontal: 10,
  },
  inputError: { borderColor: colors.red },
  error: { color: colors.red, fontSize: 12 },
  hint: { color: colors.ink3, fontSize: 12 },
  matchName: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '600' },
  phoneBlock: { gap: 4 },
  phoneRow: { alignItems: 'stretch', flexDirection: 'row', gap: 8 },
  phoneInput: { flex: 1 },
  code: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
    justifyContent: 'center',
    maxWidth: 120,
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
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  glassField: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
  },
});
