import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

export type AppIconName =
  | 'dashboard'
  | 'billing'
  | 'customers'
  | 'inventory'
  | 'more'
  | 'orders'
  | 'catalog'
  | 'retailers'
  | 'jobs'
  | 'reports'
  | 'alerts'
  | 'wholesalers'
  | 'laboratories'
  | 'labJobs'
  | 'sales'
  | 'ledger'
  | 'billPad'
  | 'deliveries'
  | 'team'
  | 'settings'
  | 'price'
  | 'profile'
  | 'services'
  | 'chevron';

export function AppIcon({
  name,
  color,
  size = 22,
}: {
  name: AppIconName;
  color: string;
  size?: number;
}): ReactElement {
  const stroke = Math.max(1.5, size / 11);
  return (
    <View style={{ width: size, height: size }}>
      <Glyph color={color} name={name} size={size} stroke={stroke} />
    </View>
  );
}

function Glyph({
  name,
  color,
  size,
  stroke,
}: {
  name: AppIconName;
  color: string;
  size: number;
  stroke: number;
}): ReactElement {
  if (name === 'dashboard') {
    return (
      <View style={styles.fill}>
        <View
          style={{
            alignSelf: 'center',
            borderColor: color,
            borderLeftWidth: stroke,
            borderTopWidth: stroke,
            height: size * 0.46,
            marginTop: size * 0.06,
            transform: [{ rotate: '45deg' }],
            width: size * 0.46,
          }}
        />
        <View
          style={{
            alignSelf: 'center',
            borderColor: color,
            borderWidth: stroke,
            height: size * 0.38,
            marginTop: -size * 0.08,
            width: size * 0.52,
          }}
        />
      </View>
    );
  }
  if (name === 'billing' || name === 'billPad') {
    return (
      <View style={[styles.fill, { alignItems: 'center' }]}>
        <View
          style={{
            borderColor: color,
            borderRadius: 2,
            borderWidth: stroke,
            height: size * 0.84,
            justifyContent: 'space-evenly',
            marginTop: size * 0.06,
            paddingHorizontal: size * 0.12,
            width: size * 0.68,
          }}
        >
          <View style={{ backgroundColor: color, height: stroke, width: '100%' }} />
          <View style={{ backgroundColor: color, height: stroke, width: '70%' }} />
          <View style={{ backgroundColor: color, height: stroke, width: '84%' }} />
        </View>
      </View>
    );
  }
  if (name === 'customers' || name === 'team' || name === 'profile') {
    return (
      <View style={[styles.fill, { alignItems: 'center', justifyContent: 'flex-end' }]}>
        <View
          style={{
            borderColor: color,
            borderRadius: size,
            borderWidth: stroke,
            height: size * 0.34,
            width: size * 0.34,
          }}
        />
        <View
          style={{
            borderColor: color,
            borderTopLeftRadius: size,
            borderTopRightRadius: size,
            borderWidth: stroke,
            height: size * 0.32,
            marginTop: size * 0.06,
            width: size * 0.62,
          }}
        />
      </View>
    );
  }
  if (name === 'inventory' || name === 'catalog') {
    return (
      <View style={[styles.fill, { alignItems: 'center', justifyContent: 'center' }]}>
        <View
          style={{
            borderColor: color,
            borderWidth: stroke,
            height: size * 0.62,
            width: size * 0.62,
          }}
        />
        <View
          style={{
            backgroundColor: color,
            height: stroke,
            position: 'absolute',
            top: size * 0.38,
            width: size * 0.62,
          }}
        />
      </View>
    );
  }
  if (name === 'more') {
    const dot = size * 0.28;
    return (
      <View
        style={[
          styles.fill,
          { flexDirection: 'row', flexWrap: 'wrap', gap: size * 0.12, padding: size * 0.08 },
        ]}
      >
        {[0, 1, 2, 3].map((key) => (
          <View
            key={key}
            style={{ backgroundColor: color, borderRadius: dot / 2, height: dot, width: dot }}
          />
        ))}
      </View>
    );
  }
  if (name === 'orders' || name === 'labJobs') {
    return (
      <View style={[styles.fill, { justifyContent: 'space-evenly', paddingVertical: size * 0.08 }]}>
        {[0, 1, 2].map((key) => (
          <View key={key} style={{ alignItems: 'center', flexDirection: 'row', gap: size * 0.1 }}>
            <View
              style={{
                backgroundColor: color,
                borderRadius: size,
                height: size * 0.16,
                width: size * 0.16,
              }}
            />
            <View style={{ backgroundColor: color, height: stroke, width: size * 0.58 }} />
          </View>
        ))}
      </View>
    );
  }
  if (name === 'reports' || name === 'sales') {
    return (
      <View
        style={[
          styles.fill,
          { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' },
        ]}
      >
        <View style={{ backgroundColor: color, height: size * 0.38, width: stroke * 2 }} />
        <View style={{ backgroundColor: color, height: size * 0.62, width: stroke * 2 }} />
        <View style={{ backgroundColor: color, height: size * 0.48, width: stroke * 2 }} />
        <View style={{ backgroundColor: color, height: size * 0.8, width: stroke * 2 }} />
      </View>
    );
  }
  if (name === 'alerts') {
    return (
      <View style={[styles.fill, { alignItems: 'center' }]}>
        <View
          style={{
            borderColor: color,
            borderTopLeftRadius: size,
            borderTopRightRadius: size,
            borderWidth: stroke,
            height: size * 0.52,
            marginTop: size * 0.06,
            width: size * 0.62,
          }}
        />
        <View
          style={{
            backgroundColor: color,
            height: stroke,
            marginTop: size * 0.04,
            width: size * 0.72,
          }}
        />
        <View
          style={{
            backgroundColor: color,
            borderRadius: size,
            height: size * 0.12,
            marginTop: size * 0.04,
            width: size * 0.12,
          }}
        />
      </View>
    );
  }
  if (name === 'retailers' || name === 'wholesalers') {
    return (
      <View style={[styles.fill, { alignItems: 'center' }]}>
        <View
          style={{
            backgroundColor: color,
            height: stroke * 2.2,
            marginTop: size * 0.12,
            width: size * 0.84,
          }}
        />
        <View
          style={{
            borderColor: color,
            borderTopWidth: 0,
            borderWidth: stroke,
            height: size * 0.46,
            width: size * 0.68,
          }}
        />
      </View>
    );
  }
  if (name === 'jobs' || name === 'services') {
    return (
      <View style={[styles.fill, { alignItems: 'center', justifyContent: 'center' }]}>
        <View
          style={{
            backgroundColor: color,
            borderRadius: stroke,
            height: stroke * 2,
            transform: [{ rotate: '45deg' }],
            width: size * 0.72,
          }}
        />
      </View>
    );
  }
  if (name === 'laboratories') {
    return (
      <View style={[styles.fill, { alignItems: 'center' }]}>
        <View
          style={{
            borderBottomWidth: size * 0.42,
            borderColor: color,
            borderLeftWidth: size * 0.16,
            borderRightWidth: size * 0.16,
            borderTopWidth: 0,
            height: 0,
            marginTop: size * 0.12,
            width: size * 0.28,
          }}
        />
        <View style={{ backgroundColor: color, height: size * 0.16, width: stroke * 2 }} />
      </View>
    );
  }
  if (name === 'ledger') {
    return (
      <View style={[styles.fill, { flexDirection: 'row', justifyContent: 'center' }]}>
        <View
          style={{
            borderColor: color,
            borderWidth: stroke,
            height: size * 0.78,
            marginTop: size * 0.1,
            width: size * 0.34,
          }}
        />
        <View
          style={{
            borderColor: color,
            borderWidth: stroke,
            height: size * 0.78,
            marginLeft: -stroke,
            marginTop: size * 0.1,
            width: size * 0.34,
          }}
        />
      </View>
    );
  }
  if (name === 'deliveries') {
    return (
      <View style={[styles.fill, { justifyContent: 'flex-end' }]}>
        <View
          style={{
            backgroundColor: color,
            borderRadius: 2,
            height: size * 0.28,
            width: size * 0.7,
          }}
        />
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: size * 0.06 }}
        >
          <View
            style={{
              backgroundColor: color,
              borderRadius: size,
              height: size * 0.22,
              width: size * 0.22,
            }}
          />
          <View
            style={{
              backgroundColor: color,
              borderRadius: size,
              height: size * 0.22,
              width: size * 0.22,
            }}
          />
        </View>
      </View>
    );
  }
  if (name === 'settings' || name === 'price') {
    return (
      <View style={[styles.fill, { justifyContent: 'space-evenly' }]}>
        {[0.2, 0.55, 0.35].map((knob, index) => (
          <View key={index} style={{ justifyContent: 'center' }}>
            <View style={{ backgroundColor: color, height: stroke, width: '100%' }} />
            <View
              style={{
                backgroundColor: color,
                borderRadius: size,
                height: size * 0.22,
                left: size * knob,
                position: 'absolute',
                width: size * 0.22,
              }}
            />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.fill, { alignItems: 'flex-end', justifyContent: 'center' }]}>
      <View
        style={{
          borderColor: color,
          borderRightWidth: stroke,
          borderTopWidth: stroke,
          height: size * 0.38,
          transform: [{ rotate: '45deg' }],
          width: size * 0.38,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
