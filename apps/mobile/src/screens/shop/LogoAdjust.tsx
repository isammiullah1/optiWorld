import { useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  LOGO_FRAME,
  clampPlacement,
  fittedPlacement,
  logoFit,
  placementAtScale,
  type LogoPlacement,
} from '@optiworld/shared';

import { colors } from '../../theme/colors';
import { framedLogoDataUrl, type LogoPixels } from './logo-bitmap';

const ZOOM_STEP = 1.15;

export function LogoAdjust({
  uri,
  pixels,
  offerBillPad = false,
  onCancel,
  onConfirm,
}: {
  uri: string;
  pixels: LogoPixels;
  offerBillPad?: boolean;
  onCancel: () => void;
  onConfirm: (image: string, useForBillPad: boolean) => Promise<void>;
}): React.ReactElement {
  const fit = logoFit(pixels.width, pixels.height, LOGO_FRAME);
  const [placement, setPlacement] = useState<LogoPlacement>(() => fittedPlacement(fit, LOGO_FRAME));
  const [saving, setSaving] = useState(false);
  const [useForBillPad, setUseForBillPad] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const placementRef = useRef(placement);
  const dragRef = useRef<LogoPlacement | null>(null);
  const savingRef = useRef(false);
  placementRef.current = placement;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragRef.current = placementRef.current;
      },
      onPanResponderMove: (event, gesture) => {
        void event;
        const origin = dragRef.current;
        if (!origin || savingRef.current) {
          return;
        }
        setPlacement(
          clampPlacement(
            {
              scale: origin.scale,
              x: origin.x + gesture.dx,
              y: origin.y + gesture.dy,
            },
            fit,
            LOGO_FRAME,
          ),
        );
      },
      onPanResponderRelease: () => {
        dragRef.current = null;
      },
      onPanResponderTerminate: () => {
        dragRef.current = null;
      },
    }),
  ).current;

  const percent = Math.round((placement.scale / fit.minScale) * 100);
  const atMin = placement.scale <= fit.minScale * 1.001;
  const atMax = placement.scale >= fit.maxScale * 0.999;

  function nudge(direction: 1 | -1): void {
    if (saving) {
      return;
    }
    const factor = direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    setPlacement((current) =>
      placementAtScale(
        current,
        current.scale * factor,
        LOGO_FRAME / 2,
        LOGO_FRAME / 2,
        fit,
        LOGO_FRAME,
      ),
    );
  }

  async function confirm(): Promise<void> {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const image = framedLogoDataUrl(pixels, placement, LOGO_FRAME);
      await onConfirm(image, offerBillPad && useForBillPad);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'The logo could not be saved');
      setSaving(false);
      savingRef.current = false;
    }
  }

  return (
    <Modal
      animationType="fade"
      transparent
      visible
      onRequestClose={() => (saving ? undefined : onCancel())}
    >
      <View style={styles.scrim}>
        <View style={styles.card}>
          <Text style={styles.title}>Adjust logo</Text>
          <Text style={styles.help}>
            Drag to choose the part that stays in the circle. Zoom in or out, then save. Cancel
            keeps the current logo.
          </Text>
          <View style={styles.well}>
            <View
              accessibilityLabel="Logo preview. Drag to move."
              style={styles.frame}
              {...pan.panHandlers}
            >
              <Image
                accessibilityLabel="Logo preview"
                source={{ uri }}
                style={{
                  height: pixels.height * placement.scale,
                  left: placement.x,
                  position: 'absolute',
                  top: placement.y,
                  width: pixels.width * placement.scale,
                }}
              />
            </View>
          </View>
          <View style={styles.zoomRow}>
            <Pressable
              accessibilityLabel="Zoom out"
              accessibilityRole="button"
              disabled={saving || atMin}
              onPress={() => nudge(-1)}
              style={[styles.zoomButton, saving || atMin ? styles.disabled : null]}
            >
              <Text style={styles.zoomMark}>−</Text>
            </Pressable>
            <Text style={styles.zoomLabel}>Zoom {percent}%</Text>
            <Pressable
              accessibilityLabel="Zoom in"
              accessibilityRole="button"
              disabled={saving || atMax}
              onPress={() => nudge(1)}
              style={[styles.zoomButton, saving || atMax ? styles.disabled : null]}
            >
              <Text style={styles.zoomMark}>+</Text>
            </Pressable>
          </View>
          {offerBillPad ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: useForBillPad, disabled: saving }}
              disabled={saving}
              onPress={() => setUseForBillPad((current) => !current)}
              style={styles.choice}
            >
              <View style={[styles.box, useForBillPad ? styles.boxOn : null]} />
              <Text style={styles.choiceText}>Use this Logo for Bill Pad</Text>
            </Pressable>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={onCancel}
              style={[styles.cancel, saving ? styles.disabled : null]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => {
                void confirm();
              }}
              style={[styles.confirm, saving ? styles.disabled : null]}
            >
              <Text style={styles.confirmText}>{saving ? 'Saving logo…' : 'Use this logo'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  title: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  help: { color: colors.ink2, fontSize: 14 },
  well: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: 12,
    padding: 16,
  },
  frame: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: LOGO_FRAME / 2,
    borderWidth: 2,
    height: LOGO_FRAME,
    overflow: 'hidden',
    width: LOGO_FRAME,
  },
  zoomRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  zoomButton: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  zoomMark: { color: colors.ink2, fontSize: 22, fontWeight: '600' },
  zoomLabel: { color: colors.ink, flex: 1, fontSize: 15, textAlign: 'center' },
  choice: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 44 },
  box: {
    borderColor: colors.blue,
    borderRadius: 4,
    borderWidth: 2,
    height: 20,
    width: 20,
  },
  boxOn: { backgroundColor: colors.blue },
  choiceText: { color: colors.ink, flex: 1, fontSize: 15 },
  error: { color: colors.red, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 8 },
  cancel: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  cancelText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  confirm: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  confirmText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
