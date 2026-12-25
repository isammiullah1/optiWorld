import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_LOGO_BYTES } from '@optiworld/shared';

import { removeBillLogo, uploadBillLogo } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { LogoAdjust } from './LogoAdjust';
import { RevealSection } from '../../utils/reveal-section';
import { base64ToBytes, bytesToBase64, decodePng, type LogoPixels } from './logo-bitmap';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
const MAX_SIDE = 1024;

type Draft = {
  uri: string;
  pixels: LogoPixels;
};

export function BillLogoControls({
  canEdit,
  shopName,
  logoPath,
  onChange,
  help = 'PNG, JPG, or WebP, under 1 MB. It replaces the initials on the bill.',
  offerBillPad = false,
  uploadImage,
  removeImage,
}: {
  canEdit: boolean;
  shopName: string;
  logoPath: string | null;
  onChange: (logoPath: string | null) => void;
  help?: string;
  offerBillPad?: boolean;
  uploadImage?: (image: string, useForBillPad: boolean) => Promise<string | null>;
  removeImage?: () => Promise<string | null>;
}): React.ReactElement {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const logoUrl = resolveLogo(logoPath);

  async function chooseFile(): Promise<void> {
    if (!canEdit || busy || opening) {
      return;
    }
    setError(null);
    setOpening(true);
    try {
      const picker = await import('expo-image-picker');
      const permission = await picker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Allow photo access to choose a logo.');
      }
      const picked = await picker.launchImageLibraryAsync({
        allowsEditing: false,
        exif: false,
        mediaTypes: picker.MediaTypeOptions.Images,
        quality: 1,
      });
      if (picked.canceled) {
        return;
      }
      const asset = picked.assets[0];
      if (!asset || asset.width < 1 || asset.height < 1) {
        throw new Error('The logo could not be read.');
      }
      if (!acceptedType(asset.mimeType, asset.fileName)) {
        throw new Error('Use a PNG, JPG, or WebP logo.');
      }
      const size = await byteSize(asset.uri, asset.fileSize);
      if (size > MAX_LOGO_BYTES) {
        throw new Error('The logo must be under 1 MB.');
      }
      setDraft(await rasterize(asset.uri, asset.width, asset.height));
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be read.');
    } finally {
      setOpening(false);
    }
  }

  async function openSaved(): Promise<void> {
    if (!canEdit || !logoUrl || busy || opening) {
      return;
    }
    setError(null);
    setOpening(true);
    try {
      const response = await fetch(logoUrl);
      if (!response.ok) {
        throw new Error('The logo could not be read.');
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const mime = mimeFromResponse(response.headers.get('content-type'), logoUrl);
      const dataUri = `data:${mime};base64,${bytesToBase64(bytes)}`;
      setDraft(await rasterize(dataUri));
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be read.');
    } finally {
      setOpening(false);
    }
  }

  async function remove(): Promise<void> {
    if (!canEdit || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (removeImage) {
        onChange(await removeImage());
      } else {
        const settings = await removeBillLogo();
        onChange(settings.billLogoUrl);
      }
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be removed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={[styles.mark, logoUrl ? styles.markLogo : null]}>
        {logoUrl ? (
          <Image
            accessibilityLabel={shopName}
            resizeMode="contain"
            source={{ uri: logoUrl }}
            style={styles.logo}
          />
        ) : (
          <Text style={styles.initials}>{initials(shopName)}</Text>
        )}
      </View>
      <Text style={styles.help}>{help}</Text>
      {canEdit ? (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || opening}
            onPress={() => {
              void chooseFile();
            }}
            style={[styles.replace, busy || opening ? styles.disabled : null]}
          >
            <Text style={styles.replaceText}>
              {busy ? 'Saving logo…' : logoUrl ? 'Replace logo' : 'Upload logo'}
            </Text>
          </Pressable>
          {logoUrl ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy || opening}
              onPress={() => {
                void remove();
              }}
              style={styles.remove}
            >
              <Text style={styles.removeText}>Remove logo</Text>
            </Pressable>
          ) : null}
          {logoUrl ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy || opening}
              onPress={() => {
                void openSaved();
              }}
              style={[styles.adjust, busy || opening ? styles.disabled : null]}
            >
              <Text style={styles.adjustText}>{opening ? 'Opening logo…' : 'Adjust logo'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={styles.help}>Only the owner can change the logo.</Text>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <RevealSection open={draft !== null}>
        {draft ? (
          <LogoAdjust
            offerBillPad={offerBillPad}
            pixels={draft.pixels}
            uri={draft.uri}
            onCancel={() => {
              if (!busy) {
                setDraft(null);
              }
            }}
            onConfirm={async (image, useForBillPad) => {
              setBusy(true);
              try {
                if (uploadImage) {
                  onChange(await uploadImage(image, useForBillPad));
                } else {
                  const settings = await uploadBillLogo(image);
                  onChange(settings.billLogoUrl);
                }
                setDraft(null);
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : null}
      </RevealSection>
    </View>
  );
}

async function rasterize(uri: string, width?: number, height?: number): Promise<Draft> {
  const size =
    width && height && width > 0 && height > 0 ? { width, height } : await imageSize(uri);
  const manipulator = await import('expo-image-manipulator');
  const fitted = limitSide(size.width, size.height, MAX_SIDE);
  const actions =
    fitted.width === size.width && fitted.height === size.height
      ? []
      : [{ resize: { width: fitted.width, height: fitted.height } }];
  const rendered = await manipulator.manipulateAsync(uri, actions, {
    base64: true,
    compress: 1,
    format: manipulator.SaveFormat.PNG,
  });
  if (!rendered.base64) {
    throw new Error('The logo could not be read.');
  }
  return { uri: rendered.uri, pixels: decodePng(base64ToBytes(rendered.base64)) };
}

function imageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => reject(new Error('The logo could not be read.')),
    );
  });
}

async function byteSize(uri: string, fileSize: number | undefined): Promise<number> {
  if (typeof fileSize === 'number') {
    return fileSize;
  }
  const response = await fetch(uri);
  const blob = await response.blob();
  return blob.size;
}

function acceptedType(mime: string | undefined, fileName: string | null | undefined): boolean {
  const type = (mime ?? '').toLowerCase();
  if (
    type === 'image/png' ||
    type === 'image/jpeg' ||
    type === 'image/jpg' ||
    type === 'image/webp'
  ) {
    return true;
  }
  const name = (fileName ?? '').toLowerCase();
  return (
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp')
  );
}

function mimeFromResponse(header: string | null, url: string): string {
  const type = (header ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (type === 'image/png' || type === 'image/jpeg' || type === 'image/webp') {
    return type;
  }
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (path.endsWith('.webp')) {
    return 'image/webp';
  }
  return 'image/png';
}

function limitSide(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) {
    return { width, height };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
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
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const letters = parts.slice(0, 2).map((part) => part[0] ?? '');
  const mark = letters.join('').toUpperCase();
  return mark || 'S';
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 64,
  },
  markLogo: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderWidth: 1,
  },
  logo: { height: 64, width: 64 },
  initials: { color: colors.white, fontSize: 18, fontWeight: '700' },
  help: { color: colors.ink2, fontSize: 14 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  replace: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  replaceText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  remove: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 12 },
  removeText: { color: colors.red, fontSize: 15, fontWeight: '600' },
  adjust: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.blue,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  adjustText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  error: { color: colors.red, fontSize: 14 },
  disabled: { opacity: 0.5 },
});
