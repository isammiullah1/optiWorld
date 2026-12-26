import { useEffect, useState, type ReactElement } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';

const MAX_LINE_QUANTITY = 9999;
const MIN_LINE_QUANTITY = 1;
const MAX_QUANTITY_DIGITS = 4;

function ceilingFor(maxQuantity: number): number {
  if (!Number.isInteger(maxQuantity) || maxQuantity < 0) {
    return 0;
  }
  return Math.min(maxQuantity, MAX_LINE_QUANTITY);
}

export function QuantityInput({
  quantity,
  label,
  onChange,
  maxQuantity = MAX_LINE_QUANTITY,
  onOverMax,
  style,
  inputRef,
  nextField,
}: {
  quantity: number;
  label: string;
  onChange: (quantity: number) => void;
  maxQuantity?: number;
  onOverMax?: () => void;
  style?: object;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
}): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const [emptyError, setEmptyError] = useState(false);
  const [belowMinError, setBelowMinError] = useState(false);

  useEffect(() => {
    setDraft(null);
    setEmptyError(false);
    setBelowMinError(false);
  }, [quantity]);

  const invalid = (emptyError && draft === '') || belowMinError;

  function commitParsed(parsed: number): void {
    if (!Number.isInteger(parsed) || parsed < MIN_LINE_QUANTITY) {
      setBelowMinError(true);
      return;
    }
    const ceiling = ceilingFor(maxQuantity);
    if (parsed > ceiling) {
      onOverMax?.();
      if (ceiling >= MIN_LINE_QUANTITY) {
        setDraft(null);
        setBelowMinError(false);
        onChange(ceiling);
      }
      return;
    }
    setDraft(null);
    setBelowMinError(false);
    onChange(parsed);
  }

  return (
    <View style={styles.wrap}>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        keyboardType="number-pad"
        maxLength={MAX_QUANTITY_DIGITS}
        onBlur={() => {
          if (draft === '') {
            setEmptyError(true);
            setBelowMinError(false);
            return;
          }
          if (draft !== null) {
            const parsed = Number(draft);
            if (!Number.isInteger(parsed) || parsed < MIN_LINE_QUANTITY) {
              setDraft(null);
              setBelowMinError(false);
              return;
            }
            commitParsed(parsed);
          }
          setDraft(null);
        }}
        onChangeText={(value) => {
          const digits = value.replace(/\D/g, '').slice(0, MAX_QUANTITY_DIGITS);
          if (digits === '') {
            setDraft('');
            setEmptyError(false);
            setBelowMinError(false);
            return;
          }
          const parsed = Number(digits);
          if (!Number.isInteger(parsed)) {
            return;
          }
          if (parsed < MIN_LINE_QUANTITY) {
            setDraft(digits);
            setEmptyError(false);
            setBelowMinError(true);
            return;
          }
          setEmptyError(false);
          commitParsed(parsed);
        }}
        onFocus={(event) =>
          event.currentTarget.setNativeProps({ selection: { start: 0, end: 999 } })
        }
        style={[styles.input, style, invalid ? styles.inputInvalid : null]}
        value={draft !== null ? draft : String(quantity)}
        {...nextFieldProps(nextField)}
      />
      {invalid ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Enter QTY
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  input: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 14,
    minHeight: 44,
    paddingHorizontal: 4,
    textAlign: 'center',
  },
  inputInvalid: {
    borderColor: colors.red,
    borderWidth: 2,
  },
  error: {
    color: colors.red,
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
});
