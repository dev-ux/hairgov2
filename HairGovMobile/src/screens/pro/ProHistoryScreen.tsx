import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import { proService, ProBooking, ProRating } from '../../services/pro.service';
import { BookingCard, EmptyState, Loading, proStyles } from './proUi';

// Historique des rendez-vous ou liste des avis (selon route.params.kind)
export default function ProHistoryScreen() {
  const route = useRoute<any>();
  const kind: 'history' | 'reviews' = route.params?.kind ?? 'history';
  const [bookings, setBookings] = useState<ProBooking[]>([]);
  const [ratings, setRatings] = useState<ProRating[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const p = kind === 'history'
      ? proService.bookings(['completed', 'rejected', 'cancelled']).then(setBookings)
      : proService.ratings(50).then((r) => setRatings(r.ratings));
    p.catch(() => {}).finally(() => setLoading(false));
  }, [kind]);

  if (kind === 'reviews') {
    return (
      <FlatList
        style={styles.root}
        contentContainerStyle={styles.content}
        data={ratings}
        keyExtractor={(r) => r.id}
        ListEmptyComponent={loading ? <Loading /> : <EmptyState icon="star-outline" title="Pas encore d’avis" text="Après chaque prestation, vos clients peuvent vous noter." />}
        renderItem={({ item: r }) => (
          <View style={[proStyles.card, { marginBottom: 12 }]}>
            <View style={styles.top}>
              <Text style={styles.name}>{r.client?.full_name ?? 'Client'}</Text>
              <View style={{ flexDirection: 'row', gap: 2 }}>
                {[1, 2, 3, 4, 5].map((i) => <Ionicons key={i} name={i <= r.rating ? 'star' : 'star-outline'} size={14} color={ui.star} />)}
              </View>
            </View>
            {r.booking?.hairstyle?.name ? <Text style={styles.sub}>{r.booking.hairstyle.name}</Text> : null}
            {r.comment ? <Text style={styles.comment}>{r.comment}</Text> : null}
            <Text style={styles.sub}>{new Date(r.created_at).toLocaleDateString('fr-FR')}</Text>
          </View>
        )}
      />
    );
  }

  return (
    <FlatList
      style={styles.root}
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: ui.ink },
  sub: { fontSize: 13, color: ui.muted, marginTop: 6 },
  comment: { fontSize: 14, color: ui.ink, marginTop: 8, lineHeight: 20 },
});
