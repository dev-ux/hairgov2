import { useEffect, useState } from 'react';
import { StyleSheet, FlatList } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import { proService, ProBooking } from '../../services/pro.service';
import { BookingCard, EmptyState, Loading } from './proUi';
import ProReviewsView from './ProReviewsView';

// Historique des rendez-vous ou liste des avis (selon route.params.kind)
export default function ProHistoryScreen() {
  const route = useRoute<any>();
  const kind: 'history' | 'reviews' = route.params?.kind ?? 'history';
  const [bookings, setBookings] = useState<ProBooking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (kind !== 'history') return;
    proService.bookings(['completed', 'rejected', 'cancelled'])
      .then(setBookings)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [kind]);

  if (kind === 'reviews') return <ProReviewsView />;

  return (
    <FlatList
      style={styles.root}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      data={bookings}
      keyExtractor={(b) => b.id}
      ListEmptyComponent={loading ? <Loading /> : <EmptyState icon="time-outline" title="Aucun rendez-vous passé" text="Vos prestations terminées, refusées ou annulées apparaîtront ici." />}
      renderItem={({ item }) => <BookingCard booking={item} />}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 40, flexGrow: 1 },
});
