import { useNavigation } from '@react-navigation/native';
import { isShopPhone, shopPhoneMessage, UpdateRetailerSettingsSchema } from '@optiworld/shared';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppHeader, ConfirmSheet, ShopPhoneField } from '../../components/shared';
import { useSessionValue } from '../../navigation/session';
import {
  loadBillPad,
  loadRetailerSession,
  saveRetailerShop,
  saveShopSettings,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView } from '../../utils/reveal-section';

export function SettingsScreen({ onBack }: { onBack?: () => void } = {}): React.ReactElement {
  const navigation = useNavigation();
  const { user, signOut } = useSessionValue();
  const [confirming, setConfirming] = useState(false);
  const isShop = user?.orgType === 'RETAILER' || user?.orgType === 'WHOLESALER';
  const canEdit =
    (user?.orgType === 'RETAILER' && user.role === 'OWNER') ||
    (user?.orgType === 'WHOLESALER' && user.role === 'ADMIN');
  const [threshold, setThreshold] = useState('5');
  const [username, setUsername] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const thresholdRef = useRef<TextInput>(null);
  const whatsappRef = useRef<TextInput>(null);
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [about, setAbout] = useState('');
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [whatsappError, setWhatsappError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isShop) {
      return;
    }
    void loadBillPad()
      .then((settings) => {
        setThreshold(String(settings.defaultLowStockThreshold));
        setUsername(settings.username ?? '');
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Settings could not be loaded'),
      );
    if (user?.orgType === 'RETAILER') {
      void loadRetailerSession()
        .then((profile) => {
          setWhatsappNumber(profile.shop.whatsappNumber ?? '');
          setShopName(profile.shop.name);
          setPhone(profile.shop.phone ?? '');
          setCity(profile.shop.city ?? '');
          setAddress(profile.shop.address ?? '');
          setAbout(profile.shop.about ?? '');
        })
        .catch(() => undefined);
    }
  }, [isShop, user?.orgType]);

  return (
    <View style={styles.screen}>
      <AppHeader title="Settings" onBack={onBack ?? (() => navigation.goBack())} />
      <RevealScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.name}>{user?.name ?? 'Signed in'}</Text>
          <Text style={styles.role}>{user?.role ?? ''}</Text>
        </View>
        {isShop ? (
          <View style={styles.card}>
            <Text style={styles.section}>Shop preferences</Text>
            <Text style={styles.label}>Username</Text>
            <TextInput
              editable={false}
              style={[styles.input, styles.locked]}
              value={username}
              {...nextFieldProps()}
            />
            <Text style={styles.help}>
              Laboratories and wholesalers use this exact username. Only OptiWorld can change it.
            </Text>
            <Text style={styles.label}>Default low-stock threshold</Text>
            <TextInput
              ref={thresholdRef}
              editable={canEdit}
              keyboardType="number-pad"
              onChangeText={(value) => {
                setThreshold(value);
                setThresholdError(null);
              }}
              style={[styles.input, thresholdError ? styles.inputBad : null]}
              value={threshold}
              {...nextFieldProps(user?.orgType === 'RETAILER' ? whatsappRef : undefined)}
            />
            {thresholdError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {thresholdError}
              </Text>
            ) : null}
            <Text style={styles.help}>
              Each batch can override this. An alert is created when a batch reaches its threshold.
            </Text>
            {canEdit ? (
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => {
                  const value = Number(threshold);
                  if (!Number.isInteger(value) || value < 0) {
                    setThresholdError('Enter a threshold of zero or more');
                    return;
                  }
                  const parsed = UpdateRetailerSettingsSchema.safeParse({
                    defaultLowStockThreshold: value,
                  });
                  if (!parsed.success) {
                    setThresholdError(
                      parsed.error.issues[0]?.message ?? 'Enter a threshold of zero or more',
                    );
                    return;
                  }
                  setThresholdError(null);
                  setSaving(true);
                  setError(null);
                  setNotice(null);
                  void saveShopSettings(parsed.data)
                    .then((settings) => {
                      setThreshold(String(settings.defaultLowStockThreshold));
                      setNotice('Shop settings saved.');
                    })
                    .catch((caught: unknown) =>
                      setError(
                        caught instanceof Error ? caught.message : 'Settings could not be saved',
                      ),
                    )
                    .finally(() => setSaving(false));
                }}
                style={[styles.save, saving ? styles.disabled : null]}
              >
                <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save settings'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {user?.orgType === 'RETAILER' ? (
          <View style={styles.card}>
            <Text style={styles.section}>WhatsApp</Text>
            <ShopPhoneField
              label="Shop WhatsApp number"
              accessibilityLabel="Shop WhatsApp number"
              editable={canEdit}
              value={whatsappNumber}
              error={whatsappError ?? undefined}
              inputRef={whatsappRef}
              onChange={(value) => {
                setWhatsappNumber(value);
                setWhatsappError(null);
              }}
            />
            <Text style={styles.help}>
              Receipts and payment reminders use this number as the shop contact.
            </Text>
            {canEdit ? (
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => {
                  const trimmed = whatsappNumber.trim();
                  if (trimmed.length > 0 && !isShopPhone(trimmed)) {
                    setWhatsappError(shopPhoneMessage(trimmed));
                    return;
                  }
                  setWhatsappError(null);
                  setSaving(true);
                  setError(null);
                  setNotice(null);
                  void saveRetailerShop({
                    name: shopName,
                    phone,
                    city,
                    address,
                    about,
                    whatsappNumber: trimmed,
                  })
                    .then((next) => {
                      setWhatsappNumber(next.shop.whatsappNumber ?? '');
                      setNotice('WhatsApp number saved.');
                    })
                    .catch((caught: unknown) =>
                      setError(
                        caught instanceof Error
                          ? caught.message
                          : 'The WhatsApp number could not be saved',
                      ),
                    )
                    .finally(() => setSaving(false));
                }}
                style={[styles.save, saving ? styles.disabled : null]}
              >
                <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save number'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <ConfirmSheet
          visible={confirming}
          title="Sign out"
          message="You will need your password to open OptiWorld again."
          confirmLabel="Sign out"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void signOut();
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setConfirming(true)}
          style={styles.signOut}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </RevealScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  content: { padding: 12, gap: 12, paddingBottom: 32 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 16,
  },
  name: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  role: { color: colors.ink3, fontSize: 14, marginTop: 4 },
  section: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  label: { color: colors.ink2, fontSize: 14 },
  help: { color: colors.ink3, fontSize: 12 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  locked: { backgroundColor: 'transparent', color: colors.ink3 },
  inputBad: { borderColor: colors.red },
  error: { color: colors.red, fontSize: 14 },
  notice: { color: colors.teal, fontSize: 14 },
  save: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  signOut: {
    justifyContent: 'center',
    minHeight: 44,
  },
  signOutText: {
    color: colors.red,
    fontSize: 16,
    fontWeight: '600',
  },
});
