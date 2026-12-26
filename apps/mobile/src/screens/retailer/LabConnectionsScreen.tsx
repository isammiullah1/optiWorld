import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ConnectionStatus, LabConnection, LabSearchHit } from '@optiworld/shared';

import { connectLab, loadLabConnections, searchLabs } from '../../services/lab-jobs';
import { AppHeader } from '../../components/shared';
import { colors } from '../../theme/colors';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import { nextFieldProps } from '../../utils/next-field';

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  APPROVED: 'Accepted',
  PENDING: 'Pending',
  REJECTED: 'Declined',
};

export function LabConnectionsScreen({ onBack }: { onBack: () => void }): React.ReactElement {
  const [labs, setLabs] = useState<LabConnection[]>([]);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<LabSearchHit[]>([]);
  const [lookedUp, setLookedUp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadLabConnections()
      .then(setLabs)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Laboratories could not be loaded'),
      );
  }, []);

  function lookup(): void {
    const term = query.trim();
    if (term.length < 3) {
      setHits([]);
      setLookedUp(false);
      setError('Enter the exact username or ID.');
      return;
    }
    void searchLabs(term)
      .then((next) => {
        setHits(next);
        setLookedUp(true);
        setError(null);
      })
      .catch((caught: unknown) => {
        setHits([]);
        setLookedUp(false);
        setError(caught instanceof Error ? caught.message : 'The laboratory could not be found');
      });
  }

  return (
    <View style={styles.screen}>
      <AppHeader title="Laboratories" onBack={onBack} />
      <RevealScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.meta}>
          A laboratory receives jobs only after it accepts the request.
        </Text>
        <TextInput
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            setHits([]);
            setLookedUp(false);
          }}
          placeholder="Exact username or ID"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          autoCapitalize="none"
          {...nextFieldProps()}
        />
        <Pressable onPress={lookup} style={styles.action}>
          <Text style={styles.actionText}>Find laboratory</Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <RevealSection open={hits.length > 0 || (lookedUp && hits.length === 0)}>
          {hits.map((hit) => (
            <View key={hit.id} style={styles.card}>
              <Text style={styles.name}>{hit.name}</Text>
              <Text style={styles.meta}>{hit.city ?? 'Location not set'}</Text>
              {hit.connectionStatus === 'PENDING' || hit.connectionStatus === 'APPROVED' ? (
                <Text style={styles.meta}>{STATUS_LABEL[hit.connectionStatus]}</Text>
              ) : (
                <Pressable
                  style={styles.back}
                  onPress={() => {
                    void connectLab(hit.id)
                      .then(() => loadLabConnections())
                      .then((next) => {
                        setLabs(next);
                        setHits((current) =>
                          current.map((row) =>
                            row.id === hit.id ? { ...row, connectionStatus: 'PENDING' } : row,
                          ),
                        );
                      })
                      .catch((caught: unknown) =>
                        setError(
                          caught instanceof Error
                            ? caught.message
                            : 'The request could not be sent',
                        ),
                      );
                  }}
                >
                  <Text style={styles.link}>Send request</Text>
                </Pressable>
              )}
            </View>
          ))}
          {lookedUp && hits.length === 0 ? (
            <Text style={styles.meta}>No laboratory matches that username or ID.</Text>
          ) : null}
        </RevealSection>
        <LabGroup
          labs={labs.filter((lab) => lab.status === 'PENDING' && lab.incoming)}
          title="Connection requests"
          tone="requests"
        />
        <LabGroup
          labs={labs.filter((lab) => lab.status === 'PENDING' && !lab.incoming)}
          title="Waiting for a laboratory"
          tone="waiting"
        />
        <LabGroup
          labs={labs.filter((lab) => lab.status === 'APPROVED')}
          title="Connected"
          tone="connected"
        />
        <LabGroup
          labs={labs.filter((lab) => lab.status === 'REJECTED')}
          title="Declined"
          tone="declined"
        />
      </RevealScrollView>
    </View>
  );
}

function LabGroup({
  labs,
  title,
  tone,
}: {
  labs: LabConnection[];
  title: string;
  tone: 'requests' | 'waiting' | 'connected' | 'declined';
}): React.ReactElement | null {
  if (labs.length === 0) {
    return null;
  }
  return (
    <View style={[styles.group, styles[tone]]}>
      <Text style={styles.section}>{title}</Text>
      {labs.map((lab) => (
        <View key={lab.id} style={styles.card}>
          <Text style={styles.name}>{lab.name}</Text>
          <Text style={styles.meta}>{lab.city ?? 'Location not set'}</Text>
          <Text style={styles.meta}>{STATUS_LABEL[lab.status]}</Text>
          {lab.status === 'APPROVED' ? (
            <Text style={styles.meta}>
              {lab.activeJobs} active ·{' '}
              {lab.averageTurnaroundDays === null
                ? 'No turnaround yet'
                : `${lab.averageTurnaroundDays} days`}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 12 },
  back: { minHeight: 44, justifyContent: 'center' },
  title: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    color: colors.ink,
  },
  action: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
  },
  group: {
    borderRadius: 12,
    borderWidth: 2,
    gap: 8,
    padding: 12,
  },
  requests: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  waiting: { backgroundColor: colors.amberSoft, borderColor: colors.line },
  connected: { backgroundColor: colors.tealSoft, borderColor: colors.teal },
  declined: { backgroundColor: colors.redSoft, borderColor: colors.red },
  section: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.ink3, fontSize: 14, marginTop: 4 },
  link: { color: colors.blue, fontSize: 16 },
  error: { color: colors.red, fontSize: 15 },
});
