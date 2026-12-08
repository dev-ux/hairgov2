import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import { proService, ProBooking } from '../../services/pro.service';
import { BookingCard, EmptyState, Loading, PillButton, proStyles } from './proUi';

export default function ProRequestsScreen() {
  const [requests, setRequests] = useState<ProBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests(await proService.pending());
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const act = async (b: ProBooking, action: 'accept' | 'reject') => {
    setBusy(`${b.id}:${action}`);
    try {
      if (action === 'accept') await proService.accept(b.id);
      else await proService.reject(b.id);
      setRequests((list) => list.filter((x) => x.id !== b.id));
    } catch (e: any) {
      Alert.alert('Action impossible', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setBusy(null);
    }
  };

  const confirmReject = (b: ProBooking) =>
    Alert.alert('Refuser la demande', `Refuser la demande de ${b.client_name} ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Refuser', style: 'destructive', onPress: () => act(b, 'reject') },
    ]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <FlatList
        data={requests}
        keyExtractor={(b) => b.id}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.primary} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 20 }}>
            <Text style={proStyles.screenTitle}>Demandes</Text>
            <Text style={styles.subtitle}>Mes demandes en attente ({requests.length})</Text>
          </View>
        }
        ListEmptyComponent={loading ? <Loading /> : (
          <EmptyState
            icon="mail-unread-outline"
            title="Aucune demande en attente"
            text="Quand un client vous envoie une demande de rendez-vous, elle apparaît ici. Restez en ligne pour en recevoir."
          />
        )}
        renderItem={({ item }) => (
          <BookingCard booking={item}>
            <View style={styles.actions}>
              <PillButton label="Refuser" variant="ghost" onPress={() => confirmReject(item)} loading={busy === `${item.id}:reject`} />
              <PillButton label="Accepter" onPress={() => act(item, 'accept')} loading={busy === `${item.id}:accept`} />
            </View>
            <Text style={styles.call} onPress={() => Linking.openURL(`tel:${item.client_phone}`)}>
              Appeler le client · {item.client_phone}
            </Text>
          </BookingCard>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 40, flexGrow: 1 },
  subtitle: { fontSize: 16, color: ui.muted, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  call: { textAlign: 'center', color: ui.primary, fontWeight: '600', fontSize: 14, marginTop: 12 },
});
