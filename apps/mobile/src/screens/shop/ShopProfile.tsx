import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useSignedInUser } from '../../navigation/session';
import { UpdateRetailerShopProfileSchema } from '@optiworld/shared';

import {
  loadRetailerSession,
  removeShopLogo,
  saveRetailerShop,
  uploadShopLogo,
} from '../../services/feature-api';
import { issuesFromZod } from '../../utils/field-issues';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { colors } from '../../theme/colors';
import { ScreenScaffold } from '../shared/ScreenScaffold';
import { ShopPhoneField } from '../../components/shared';
import { BillLogoControls } from './BillLogo';

export function ShopProfileScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const user = useSignedInUser();
  const canEdit = user.role === 'OWNER' || user.role === 'ADMIN';
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [about, setAbout] = useState('');
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const nameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const whatsappRef = useRef<TextInput>(null);
  const cityRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const aboutRef = useRef<TextInput>(null);

  useEffect(() => {
    void loadRetailerSession()
      .then((profile) => {
        setName(profile.shop.name);
        setUsername(profile.shop.username ?? '');
        setPhone(profile.shop.phone ?? '');
        setWhatsappNumber(profile.shop.whatsappNumber ?? '');
        setCity(profile.shop.city ?? '');
        setAddress(profile.shop.address ?? '');
        setAbout(profile.shop.about ?? '');
        setLogoPath(profile.shop.logoUrl);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'The profile could not be loaded'),
      );
  }, []);

  return (
    <ScreenScaffold title="Profile" onBack={onBack}>
      <View style={styles.card}>
        <Text style={styles.title}>Shop profile</Text>
        <Text style={styles.help}>
          Laboratories and wholesalers use the username when they send a connection request.
        </Text>
        <BillLogoControls
          canEdit={canEdit}
          help="PNG, JPG, or WebP, under 1 MB. It appears beside the shop name."
          logoPath={logoPath}
          offerBillPad
          shopName={name || 'Shop'}
          uploadImage={async (image, useForBillPad) => {
            const result = await uploadShopLogo(image, useForBillPad);
            setError(null);
            setNotice(
              useForBillPad ? 'Shop logo saved and copied to the bill pad.' : 'Shop logo saved.',
            );
            return result.logoUrl;
          }}
          removeImage={async () => {
            const result = await removeShopLogo();
            setError(null);
            setNotice('Shop logo removed.');
            return result.logoUrl;
          }}
          onChange={setLogoPath}
        />
        <Field
          label="Shop name"
          value={name}
          editable={canEdit}
          error={issues.name}
          maxLength={160}
          inputRef={nameRef}
          nextField={phoneRef}
          onChange={setName}
        />
        <Field label="Username" value={username} editable={false} onChange={() => undefined} />
        <Field
          label="Phone"
          value={phone}
          editable={canEdit}
          error={issues.phone}
          maxLength={30}
          inputRef={phoneRef}
          nextField={whatsappRef}
          onChange={setPhone}
        />
        <ShopPhoneField
          label="WhatsApp"
          accessibilityLabel="WhatsApp number"
          editable={canEdit}
          value={whatsappNumber}
          error={issues.whatsappNumber}
          inputRef={whatsappRef}
          nextField={cityRef}
          onChange={setWhatsappNumber}
        />
        <Field
          label="City"
          value={city}
          editable={canEdit}
          error={issues.city}
          maxLength={80}
          inputRef={cityRef}
          nextField={addressRef}
          onChange={setCity}
        />
        <Field
          label="Address"
          value={address}
          editable={canEdit}
          error={issues.address}
          maxLength={300}
          inputRef={addressRef}
          nextField={aboutRef}
          onChange={setAddress}
        />
        <Field
          label="About us"
          value={about}
          editable={canEdit}
          error={issues.about}
          maxLength={1000}
          multiline
          inputRef={aboutRef}
          onChange={setAbout}
        />
        <Text style={styles.help}>
          About us is shown with your shop profile. The username can only be changed by OptiWorld.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => {
              const parsed = UpdateRetailerShopProfileSchema.safeParse({
                name,
                phone,
                city,
                address,
                whatsappNumber,
                about,
              });
              if (!parsed.success) {
                setIssues(issuesFromZod(parsed.error));
                setError(null);
                return;
              }
              setIssues({});
              setSaving(true);
              setError(null);
              setNotice(null);
              void saveRetailerShop(parsed.data)
                .then(() => setNotice('Shop profile saved.'))
                .catch((caught: unknown) =>
                  setError(
                    caught instanceof Error
                      ? caught.message
                      : 'The shop profile could not be saved',
                  ),
                )
                .finally(() => setSaving(false));
            }}
            style={[styles.save, saving ? styles.disabled : null]}
          >
            <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save shop'}</Text>
          </Pressable>
        ) : (
          <Text style={styles.help}>Only an owner can change the shop profile.</Text>
        )}
      </View>
    </ScreenScaffold>
  );
}

function Field({
  label,
  value,
  editable,
  multiline = false,
  error,
  maxLength,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  editable: boolean;
  multiline?: boolean;
  error?: string;
  maxLength?: number;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        editable={editable}
        maxLength={maxLength}
        multiline={multiline}
        onChangeText={onChange}
        {...nextFieldProps(nextField)}
        style={[
          styles.input,
          multiline ? styles.area : null,
          editable ? null : styles.locked,
          error ? styles.inputBad : null,
        ]}
        value={value}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  title: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  help: { color: colors.ink2, fontSize: 14 },
  field: { gap: 4 },
  label: { color: colors.ink2, fontSize: 14 },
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
  area: { minHeight: 96, paddingVertical: 8, textAlignVertical: 'top' },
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
});
