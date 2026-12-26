import { Keyboard, type TextInput, type TextInputProps } from 'react-native';

export type FieldRef = { current: TextInput | null };

export type NextFieldTarget = FieldRef | readonly FieldRef[];

export function focusNextField(target?: NextFieldTarget): void {
  const refs = !target ? [] : Array.isArray(target) ? target : [target];
  requestAnimationFrame(() => {
    for (const ref of refs) {
      if (ref.current) {
        ref.current.focus();
        return;
      }
    }
    Keyboard.dismiss();
  });
}

export function nextFieldProps(
  target?: NextFieldTarget,
): Pick<TextInputProps, 'blurOnSubmit' | 'onSubmitEditing' | 'returnKeyType'> {
  const hasNext = Boolean(target && (!Array.isArray(target) || target.length > 0));
  if (!hasNext) {
    return {
      blurOnSubmit: true,
      onSubmitEditing: () => {
        Keyboard.dismiss();
      },
      returnKeyType: 'done',
    };
  }
  return {
    blurOnSubmit: false,
    onSubmitEditing: () => {
      focusNextField(target);
    },
    returnKeyType: 'next',
  };
}

export function advanceIfNewlyFilled(
  previous: string,
  nextValue: string,
  complete: (value: string) => boolean,
  target?: NextFieldTarget,
): void {
  if (
    !target ||
    !complete(nextValue) ||
    complete(previous) ||
    nextValue.length <= previous.length
  ) {
    return;
  }
  focusNextField(target);
}

export function phoneDigitsComplete(national: string, maxDigits: number): boolean {
  const digits = national.replace(/\D/g, '');
  return maxDigits > 0 && digits.length >= maxDigits;
}

export function mappedFieldRef(
  store: { current: Record<string, FieldRef> },
  key: string,
): FieldRef {
  const existing = store.current[key];
  if (existing) {
    return existing;
  }
  const created: FieldRef = { current: null };
  store.current[key] = created;
  return created;
}
