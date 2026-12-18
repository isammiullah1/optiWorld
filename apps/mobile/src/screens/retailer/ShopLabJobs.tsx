import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { centsToMoney, moneyToCents, type ShopLabService } from '@optiworld/shared';

import { colors } from '../../theme/colors';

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
  return (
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
              style={styles.price}
              value={prices[service.id] ?? ''}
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
    </View>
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
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
    marginTop: 8,
    padding: 10,
  },
  title: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 44 },
  hit: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 8, minHeight: 44 },
  check: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 4,
    borderWidth: 1,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  checkOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  tick: { color: colors.white, fontSize: 14, fontWeight: '700' },
  name: { color: colors.ink, flex: 1, fontSize: 14 },
  price: {
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    height: 44,
    textAlign: 'right',
    width: 96,
  },
  warn: { color: colors.red, fontSize: 12 },
  charge: { color: colors.navy, fontSize: 12, fontWeight: '600' },
  note: { color: colors.ink3, fontSize: 12 },
  empty: { color: colors.amber, fontSize: 12, marginTop: 6 },
});
