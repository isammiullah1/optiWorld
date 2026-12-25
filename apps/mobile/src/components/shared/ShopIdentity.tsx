import { useCallback, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { loadOrgIdentity, type OrgIdentity } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export function ShopIdentity({
  glassLook = true,
}: { glassLook?: boolean } = {}): React.ReactElement | null {
  const [shop, setShop] = useState<OrgIdentity | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadOrgIdentity()
        .then((next) => {
          if (active) {
            setShop(next);
          }
        })
        .catch(() => {
          if (active) {
            setShop(null);
          }
        });
      return () => {
        active = false;
      };
    }, []),
  );

  if (!shop) {
    return null;
  }
  const logoUrl = resolveLogo(shop.logoUrl);
  const contact = [shop.city, shop.phone]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  return (
    <View style={[styles.card, glassLook ? styles.cardGlass : null]}>
      <View style={[styles.mark, logoUrl ? styles.markLogo : null]}>
        {logoUrl ? (
          <Image
            accessibilityLabel={shop.name}
            resizeMode="contain"
            source={{ uri: logoUrl }}
            style={styles.logo}
          />
        ) : (
          <Text style={styles.initials}>{initials(shop.name)}</Text>
        )}
      </View>
      <View style={styles.copy}>
        <Text style={[styles.name, glassLook ? styles.nameGlass : null]}>{shop.name}</Text>
        {shop.about ? (
          <Text style={[styles.about, glassLook ? styles.metaGlass : null]}>{shop.about}</Text>
        ) : null}
        <Text style={[styles.meta, glassLook ? styles.metaGlass : null]}>
          {contact || 'Contact not set'}
        </Text>
        {shop.address ? (
          <Text style={[styles.meta, glassLook ? styles.metaGlass : null]}>{shop.address}</Text>
        ) : null}
      </View>
    </View>
  );
}

function resolveLogo(path: string | null): string | null {
  if (!path) {
    return null;
  }
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  return `${API_BASE}${path}`;
}

function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return letters || 'OW';
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'flex-start',
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 12,
  },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 44,
  },
  markLogo: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderWidth: 1,
  },
  logo: { height: 44, width: 44 },
  initials: { color: colors.white, fontSize: 16, fontWeight: '700' },
  cardGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
  },
  copy: { flex: 1, gap: 2 },
  name: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  nameGlass: { color: colors.ink },
  about: { color: colors.ink2, fontSize: 14, fontStyle: 'italic' },
  meta: { color: colors.ink2, fontSize: 14 },
  metaGlass: { color: colors.ink2 },
});
