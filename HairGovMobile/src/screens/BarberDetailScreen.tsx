import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { API_URL } from '../config/constants';
import { AppImage } from '../components/AppImage';
import { FavoriteButton } from '../components/FavoriteButton';
import { LoyaltyStampCard } from '../components/LoyaltyStampCard';
import { LoyaltyCardData, loyaltyService } from '../services/loyalty';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  Screen, ScreenHeader, Button, Card, SectionTitle, Badge, Stars, Loading, EmptyState, ListGroup, ListRow,
} from '../components/kit';
import { ui, type } from '../theme/ui';

type Nav = StackNavigationProp<RootStackParamList, 'BarberDetail'>;
type Route = RouteProp<RootStackParamList, 'BarberDetail'>;

interface HairdresserDetail {
  id: string;
  user: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    profile_photo: string | null;
    created_at: string;
  };
  profession: string | null;
  average_rating: number;
  total_jobs: number;
  is_available: boolean;
  address: string | null;
  created_at: string;
  description?: string;
  rating_count?: number;
  reviews: Review[];
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  client_name: string;
}

const reviewDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

/** « Awa K. » : prénom et initiale du nom, par discrétion */
const shortName = (full?: string | null) => {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Client';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

const BarberDetailScreen = () => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const barberId = String(route.params?.barberId || '');

  const [loading, setLoading] = useState(true);
  const [barber, setBarber] = useState<HairdresserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCardData | null>(null);
  // Carte de fidélité du client connecté (rien pour un invité ou un coiffeur)
  useEffect(() => {
    if (barber?.id) loyaltyService.cardFor(barber.id).then(setLoyaltyCard);
  }, [barber?.id]);

  useEffect(() => {
    if (!barberId) { navigation.goBack(); return; }

    const fetchBarberDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        const cleanId = barberId.replace(/[^a-zA-Z0-9-]/g, '');
        const response = await fetch(`${API_URL}/hairdressers/${cleanId}`, {
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        });
        if (!response.ok) throw new Error(`Erreur HTTP ${response.status}`);
        const data = await response.json();
        if (data.success && data.data) {
          const h = data.data;
          const u = h.user || {};
          setBarber({
            id: h.id,
            user: {
              id: u.id || h.id,
              full_name: u.full_name || 'Nom inconnu',
              email: u.email || '',
              phone: u.phone || '',
              profile_photo: u.profile_photo || null,
              created_at: u.created_at || h.created_at,
            },
            profession: h.profession || 'Coiffeur',
            address: h.address || '',
            is_available: h.is_available || false,
            average_rating: h.average_rating || 0,
            total_jobs: h.total_jobs || 0,
            created_at: h.created_at,
            description: h.description || '',
            rating_count: h.rating_count || 0,
            reviews: (Array.isArray(h.recent_ratings) ? h.recent_ratings : []).map((r: any) => ({
              id: String(r.id),
              rating: Number(r.rating) || 0,
              comment: r.comment || null,
              created_at: r.created_at,
              client_name: shortName(r.client?.full_name),
            })),
          });
        } else {
          throw new Error('Format de réponse inattendu');
        }
      } catch {
        setError('Impossible de charger ce coiffeur. Vérifiez votre connexion.');
      } finally {
        setLoading(false);
      }
    };

    fetchBarberDetails();
  }, [barberId]);

  const goBack = () => navigation.goBack();

  if (loading) {
    return (
      <Screen>
        <ScreenHeader onBack={goBack} />
        <Loading full />
      </Screen>
    );
  }

  if (error || !barber) {
    return (
      <Screen>
        <ScreenHeader onBack={goBack} />
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Coiffeur indisponible"
            text={error || 'Ce coiffeur est introuvable.'}
            action="Retour"
            onAction={goBack}
          />
        </View>
      </Screen>
    );
  }

  const photoUri =
    barber.user.profile_photo && !barber.user.profile_photo.startsWith('file://')
      ? barber.user.profile_photo
      : null;

  const memberYear = new Date(barber.created_at).getFullYear();

  const book = (serviceType: 'salon' | 'home') =>
    navigation.navigate('HairdresserBooking', {
      hairdresserId: barber.id,
      hairdresserName: barber.user.full_name,
      serviceType,
    });

  const stats = [
    { value: String(barber.total_jobs), label: 'Prestations' },
    { value: barber.average_rating.toFixed(1), label: 'Note', star: true },
    { value: String(barber.rating_count || 0), label: 'Avis' },
    { value: isNaN(memberYear) ? '—' : String(memberYear), label: 'Membre depuis' },
  ];

  return (
    <Screen>
      <ScreenHeader
        onBack={goBack}
        right={<FavoriteButton itemId={barber.id} itemType="hairdresser" size={24} />}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Identité */}
        <View style={styles.identity}>
          <AppImage uri={photoUri} style={styles.avatar} />
          <Text style={[type.title, styles.center, { marginTop: 14 }]}>{barber.user.full_name}</Text>
          <Text style={[type.secondary, styles.center, { marginTop: 4 }]}>{barber.profession || 'Coiffeur'}</Text>
          <View style={{ marginTop: 12 }}>
            <Badge
              label={barber.is_available ? 'Disponible' : 'Indisponible'}
              tone={barber.is_available ? 'success' : 'neutral'}
              icon={barber.is_available ? 'checkmark-circle' : 'time-outline'}
            />
          </View>
        </View>

        {/* Statistiques */}
        <Card style={styles.stats}>
          {stats.map((s, i) => (
            <View key={s.label} style={[styles.statItem, i > 0 && styles.statSep]}>
              <View style={styles.statValueRow}>
                <Text style={styles.statNum}>{s.value}</Text>
                {s.star && <Ionicons name="star" size={14} color={ui.star} />}
              </View>
              <Text style={styles.statLabel} numberOfLines={1}>{s.label}</Text>
            </View>
          ))}
        </Card>

        {/* Carte de fidélité du client chez ce coiffeur */}
        {loyaltyCard && (loyaltyCard.enabled || loyaltyCard.rewards_available > 0) && (
          <>
            <SectionTitle title="Ma carte de fidélité" />
            <LoyaltyStampCard card={loyaltyCard} />
          </>
        )}

        {/* Note */}
        <SectionTitle title="Avis clients" />
        <Card style={styles.ratingCard}>
          <Stars value={barber.average_rating} size={18} />
          <Text style={type.secondary}>
            {barber.rating_count ? `${barber.average_rating.toFixed(1)} / 5 · ${barber.rating_count} avis` : 'Pas encore d’avis'}
          </Text>
        </Card>
        {barber.reviews.length > 0 && (
          <View style={{ gap: 10, marginTop: 10 }}>
            {barber.reviews.map((r) => (
              <Card key={r.id}>
                <View style={styles.reviewHead}>
                  <Text style={type.headline} numberOfLines={1}>{r.client_name}</Text>
                  <Stars value={r.rating} size={14} />
                </View>
                {r.comment ? <Text style={[type.body, { marginTop: 6 }]}>{r.comment}</Text> : null}
                <Text style={[type.caption, { marginTop: 6 }]}>{reviewDate(r.created_at)}</Text>
              </Card>
            ))}
          </View>
        )}

        {/* À propos */}
        {barber.description ? (
          <>
            <SectionTitle title="À propos" />
            <Text style={type.body}>{barber.description}</Text>
          </>
        ) : null}

        {/* Coordonnées */}
        {barber.address || barber.user.phone || barber.user.email ? (
          <>
            <SectionTitle title="Coordonnées" />
            <ListGroup>
              {barber.address ? <ListRow icon="location-outline" label={barber.address} /> : null}
              {barber.user.phone ? <ListRow icon="call-outline" label={barber.user.phone} /> : null}
              {barber.user.email ? <ListRow icon="mail-outline" label={barber.user.email} /> : null}
            </ListGroup>
          </>
        ) : null}
      </ScrollView>

      {/* Réservation */}
      <SafeAreaView edges={['bottom']} style={styles.cta}>
        {!barber.is_available && (
          <Text style={[type.secondary, styles.center, { marginBottom: 10 }]}>
            Ce coiffeur n’accepte pas de réservation pour le moment.
          </Text>
        )}
        <View style={styles.ctaRow}>
          <Button
            label="En salon"
            icon="business-outline"
            disabled={!barber.is_available}
            onPress={() => book('salon')}
            style={{ flex: 1 }}
          />
          <Button
            label="À domicile"
            icon="home-outline"
            variant="dark"
            disabled={!barber.is_available}
            onPress={() => book('home')}
            style={{ flex: 1 }}
          />
        </View>
      </SafeAreaView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 20, paddingTop: 8 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24 },
  center: { textAlign: 'center' },

  identity: { alignItems: 'center', paddingTop: 4, paddingBottom: 22 },
  avatar: { width: 104, height: 104, borderRadius: 52, backgroundColor: ui.surface },

  stats: { flexDirection: 'row', paddingHorizontal: 0, paddingVertical: 16 },
  statItem: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statSep: { borderLeftWidth: 1, borderLeftColor: ui.border },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statNum: { fontSize: 20, fontWeight: '800', color: ui.ink },
  statLabel: { ...type.caption, marginTop: 2 },

  ratingCard: { alignItems: 'center', gap: 8 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  cta: {
    backgroundColor: ui.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: ui.border,
  },
  ctaRow: { flexDirection: 'row', gap: 10 },
});

export default BarberDetailScreen;
