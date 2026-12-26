import { useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { centsToMoney, moneyToCents, type ShopLabService } from '@optiworld/shared';

import { colors } from '../../theme/colors';
import { billFieldBorder, glass } from '../../theme/glass';
import { nextFieldProps } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

const PRICE = /^\d{1,10}(\.\d{1,2})?$/;

export function ShopLabJobs({
  services,
  selected,
  prices,
  title,
  onToggle,
  onPrice,
}: {
  services: readonly ShopLabService[];
  selected: readonly string[];
  prices: Readonly<Record<string, string>>;
  title: string;
  onToggle: (serviceId: string) => void;
  onPrice: (serviceId: string, price: string) => void;
}): ReactElement {
  const [open, setOpen] = useState(true);
  if (services.length === 0) {
    return <Text style={styles.empty}>Lab jobs are still loading.</Text>;
  }
  const charge = services.reduce((sum, service) => {
    if (!selected.includes(service.id)) {
      return sum;
    }
    const raw = (prices[service.id] ?? '').trim();
    return PRICE.test(raw) ? sum + moneyToCents(raw) : sum;
  }, 0);
  const chosenNames = services
    .filter((service) => selected.includes(service.id))
    .map((service) => service.name);
  const summary =
    chosenNames.length === 0
      ? 'No lab jobs selected'
      : `${chosenNames.join(', ')} · Lab expense ${rupee(centsToMoney(charge))}`;

  return (
    <>
      {open ? null : (
        <Pressable
          accessibilityLabel="Open lab jobs"
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          style={styles.closedBar}
        >
          <Text style={styles.closedSummary}>{summary}</Text>
          <Text style={styles.openText}>Open</Text>
        </Pressable>
      )}
      <RevealSection open={open}>
        <View style={styles.box}>
          <Text style={styles.title}>{title}</Text>
          {services.map((service) => {
            const on = selected.includes(service.id);
            return (
              <View key={service.id} style={styles.row}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => onToggle(service.id)}
                  style={styles.hit}
                >
                  <View style={[styles.check, on ? styles.checkOn : null]}>
                    {on ? <Text style={styles.tick}>✓</Text> : null}
                  </View>
                  <Text style={styles.name}>{service.name}</Text>
                </Pressable>
                <TextInput
                  accessibilityLabel={`${service.name} price`}
                  keyboardType="decimal-pad"
                  onChangeText={(value) => onPrice(service.id, value)}
                  placeholder="0.00"
                  placeholderTextColor={colors.ink3}
                  style={styles.price}
                  value={prices[service.id] ?? ''}
                  {...nextFieldProps()}
                />
              </View>
            );
          })}
          {selected.length === 0 ? (
            <Text style={styles.warn}>Choose at least one service.</Text>
          ) : charge <= 0 ? (
            <Text style={styles.warn}>Enter a price above zero for each service.</Text>
          ) : (
            <>
              <Text style={styles.charge}>Lab expense {rupee(centsToMoney(charge))}</Text>
              <Text style={styles.note}>Recorded as lab expense. Not added to this bill.</Text>
            </>
          )}
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </RevealSection>
    </>
  );
}

export function shopJobPrices(
  reading: { labServicePrices?: readonly { serviceId: string; price: string }[] },
  services: readonly ShopLabService[],
): Record<string, string> {
  const prices: Record<string, string> = {};
  for (const service of services) {
    const override = reading.labServicePrices?.find((row) => row.serviceId === service.id)?.price;
    prices[service.id] =
      override !== undefined ? override : moneyToCents(service.price) === 0 ? '' : service.price;
  }
  return prices;
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    marginTop: 8,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  title: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  row: {
    alignItems: 'center',
    borderTopColor: glass.edgeSoft,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingVertical: 4,
  },
  hit: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 10, minHeight: 44, minWidth: 0 },
  check: {
    alignItems: 'center',
    borderColor: glass.edge,
    borderRadius: 4,
    borderWidth: 1,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  checkOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  tick: { color: colors.white, fontSize: 14, fontWeight: '700' },
  name: { color: colors.ink, flex: 1, flexShrink: 1, fontSize: 14 },
  price: {
    backgroundColor: glass.cardStrong,
    ...billFieldBorder,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 14,
    height: 44,
    paddingHorizontal: 8,
    textAlign: 'right',
    width: 88,
  },
  warn: { color: colors.red, fontSize: 12 },
  charge: { color: colors.navy, fontSize: 12, fontWeight: '600' },
  note: { color: colors.ink3, fontSize: 12 },
  empty: { color: colors.amber, fontSize: 12, marginTop: 6 },
  done: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 16,
    justifyContent: 'center',
    marginTop: 6,
    minHeight: 44,
    width: '100%',
  },
  doneText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  closedBar: {
    alignItems: 'center',
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    width: '100%',
  },
  closedSummary: { color: colors.ink, flex: 1, flexShrink: 1, fontSize: 13 },
  openText: { color: colors.blue, flexShrink: 0, fontSize: 13, fontWeight: '600' },
});
