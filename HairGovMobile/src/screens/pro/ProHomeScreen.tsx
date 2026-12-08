import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Switch, Alert, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import {
  proService, ProUser, ProBooking, ProRating, bookingDate, formatFcfa, toNumber, firstName,
} from '../../services/pro.service';
import { ProfileBanner, SectionTitle, EmptyState, BookingCard, Loading, missingProfileItems, proStyles } from './proUi';

export default function ProHomeScreen() {
  const navigation = useNavigation<any>();
  const [user, setUser] = useState<ProUser | null>(null);
  const [completed, setCompleted] = useState<ProBooking[]>([]);
  const [upcoming, setUpcoming] = useState<ProBooking[]>([]);
  const [ratings, setRatings] = useState<ProRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    const [me, done, next, rate] = await Promise.allSettled([
      proService.me(),
      proService.bookings(['completed']),
      proService.bookings(['accepted', 'in_progress']),
      proService.ratings(3),
    ]);
    if (me.status === 'fulfilled') setUser(me.value);
    if (done.status === 'fulfilled') setCompleted(done.value);
    if (next.status === 'fulfilled') {
      const now = Date.now() - 2 * 3600 * 1000;
      setUpcoming(
        next.value
          .filter((b) => b.status === 'in_progress' || bookingDate(b).getTime() >= now)
          .sort((a, b) => bookingDate(a).getTime() - bookingDate(b).getTime())
          .slice(0, 3)
      );
    }
    if (rate.status === 'fulfilled') setRatings(rate.value.ratings);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const profile = user?.hairdresserProfile;
  const online = !!profile?.is_available;
  const revenue = completed.reduce((sum, b) => sum + toNumber(b.client_price), 0);

  const toggleOnline = async (value: boolean) => {
    if (!profile) return;
    setSwitching(true);
    try {
      let coords: { latitude: number; longitude: number } | undefined;
      if (value) {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted = perm.granted || (await Location.requestForegroundPermissionsAsync()).granted;
        if (granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        }
      }
      const isAvailable = await proService.setAvailability(value, coords);
      setUser((u) => (u && u.hairdresserProfile ? { ...u, hairdresserProfile: { ...u.hairdresserProfile, is_available: isAvailable } } : u));
    } catch (e: any) {
      Alert.alert('Impossible de changer votre statut', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.primary} />}
      >
        <ProfileBanner profile={profile} missing={missingProfileItems(user)} onPress={() => navigation.navigate('ProProfile')} />

        <Text style={proStyles.screenTitle}>
          Bonjour {firstName(user?.full_name) || ''} !
        </Text>
        <Text style={styles.subtitle}>Suivez votre activité</Text>

        {loading ? <Loading /> : (
          <>
            <View style={styles.stats}>
              <View style={[styles.stat, { backgroundColor: ui.primary }]}>
                <Ionicons name="wallet-outline" size={22} color={ui.white} />
                <Text style={styles.statValueLight} numberOfLines={1} adjustsFontSizeToFit>{formatFcfa(revenue)}</Text>
                <Text style={styles.statLabelLight}>Chiffre d’affaires</Text>
              </View>
              <View style={[styles.stat, { backgroundColor: ui.primarySoft }]}>
                <Ionicons name="checkmark-done-outline" size={22} color={ui.primary} />
                <Text style={styles.statValue}>{completed.length}</Text>
                <Text style={styles.statLabel}>Rendez-vous réalisés</Text>
              </View>
            </View>

            <View style={[styles.onlineCard, online ? styles.onlineOn : styles.onlineOff]}>
              <View style={[styles.onlineDot, { backgroundColor: online ? ui.success : ui.placeholder }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.onlineTitle}>{online ? 'Vous êtes en ligne' : 'Vous êtes hors ligne'}</Text>
                <Text style={styles.onlineText}>
                  {profile?.registration_status !== 'approved'
                    ? 'Disponible après la validation de votre profil.'
                    : online ? 'Les clients proches peuvent vous envoyer des demandes.' : 'Passez en ligne pour recevoir des demandes.'}
                </Text>
              </View>
              <Switch
                value={online}
                onValueChange={toggleOnline}
                disabled={switching || profile?.registration_status !== 'approved'}
                trackColor={{ true: ui.success, false: ui.track }}
              />
            </View>

            <SectionTitle title="Rendez-vous à venir" action={upcoming.length ? 'Agenda' : undefined} onAction={() => navigation.navigate('ProAgenda')} />
            {upcoming.length ? upcoming.map((b) => <BookingCard key={b.id} booking={b} />) : (
              <EmptyState icon="calendar-outline" title="Aucun rendez-vous à venir" text="Les demandes que vous acceptez apparaîtront ici." />
            )}

            <SectionTitle title="Derniers avis" />
            {ratings.length ? ratings.map((r) => (
              <View key={r.id} style={[proStyles.card, { marginBottom: 12 }]}>
                <View style={styles.reviewTop}>
                  <Text style={styles.reviewName}>{r.client?.full_name ?? 'Client'}</Text>
                  <View style={styles.stars}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Ionicons key={i} name={i <= r.rating ? 'star' : 'star-outline'} size={14} color={ui.star} />
                    ))}
                  </View>
                </View>
                {r.comment ? <Text style={styles.reviewText}>{r.comment}</Text> : null}
                <Text style={styles.reviewDate}>{new Date(r.created_at).toLocaleDateString('fr-FR')}</Text>
              </View>
            )) : (
              <EmptyState icon="star-outline" title="Pas encore d’avis" text="Après chaque prestation, vos clients peuvent vous noter." />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 40 },
  subtitle: { fontSize: 16, color: ui.muted, marginTop: 4 },
  stats: { flexDirection: 'row', gap: 12, marginTop: 22 },
  stat: { flex: 1, borderRadius: 20, padding: 16, minHeight: 124, justifyContent: 'space-between' },
  statValue: { fontSize: 26, fontWeight: '800', color: ui.ink, marginTop: 12 },
  statLabel: { fontSize: 13, fontWeight: '600', color: ui.ink, marginTop: 2 },
  statValueLight: { fontSize: 22, fontWeight: '800', color: ui.white, marginTop: 12 },
  statLabelLight: { fontSize: 13, fontWeight: '600', color: ui.white, marginTop: 2, opacity: 0.9 },

  onlineCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 16, marginTop: 14 },
  onlineOn: { backgroundColor: ui.successSoft },
  onlineOff: { backgroundColor: ui.surface },
  onlineDot: { width: 12, height: 12, borderRadius: 6 },
  onlineTitle: { fontSize: 16, fontWeight: '800', color: ui.ink },
  onlineText: { fontSize: 13, color: ui.muted, marginTop: 2, lineHeight: 18 },

  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewName: { fontSize: 15, fontWeight: '700', color: ui.ink },
  stars: { flexDirection: 'row', gap: 2 },
  reviewText: { fontSize: 14, color: ui.ink, marginTop: 8, lineHeight: 20 },
  reviewDate: { fontSize: 12, color: ui.muted, marginTop: 8 },
});
