import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StatusBar,
  Share,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/AppNavigator';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, SectionTitle, EmptyState, Loading, Badge } from '../components/kit';

const API_BASE_URL = 'https://hairgov2.onrender.com';
const { width, height } = Dimensions.get('window');
const IMAGE_HEIGHT = Math.min(height * 0.46, 420);

type Nav = NativeStackNavigationProp<RootStackParamList, 'HairstyleDetail'>;
type RouteProps = RouteProp<RootStackParamList, 'HairstyleDetail'>;

interface Hairstyle {
  id: string;
  name: string;
  description?: string;
  photo?: string;
  category: string;
  price: number;
  estimated_duration: number;
  is_active: boolean;
}

const TIPS = [
  { icon: 'water-outline', label: 'Cheveux propres' },
  { icon: 'sunny-outline', label: 'Bien séchés' },
  { icon: 'cut-outline', label: 'Démêlés' },
  { icon: 'time-outline', label: 'Ponctualité' },
] as const;

const INCLUDED = [
  'Consultation personnalisée',
  'Shampooing et soin avant coiffure',
  'Finition et mise en forme',
  'Conseils d’entretien',
];

const HairstyleDetailScreen = () => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProps>();
  const { hairstyleId } = route.params;

  const [hairstyle, setHairstyle] = useState<Hairstyle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadHairstyleDetail();
  }, [hairstyleId]);

  const loadHairstyleDetail = async () => {
    try {
      setError(null);
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}/api/v1/hairstyles`, {
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await response.json();
      if (data.success) {
        const found = (data.data.hairstyles || []).find((h: Hairstyle) => h.id === hairstyleId);
        found ? setHairstyle(found) : setError('Cette coiffure est introuvable.');
      } else {
        setError(data.error?.message || 'Impossible de charger la coiffure.');
      }
    } catch {
      setError('Impossible de se connecter au serveur.');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = useCallback(async () => {
    if (!hairstyle) return;
    await Share.share({ message: `Découvrez « ${hairstyle.name} » sur Scizz, à partir de ${hairstyle.price} FCFA.` });
  }, [hairstyle]);

  /* ── Chargement ── */
  if (loading) {
    return (
      <Screen>
        <StatusBar barStyle="dark-content" />
        <ScreenHeader onBack={() => navigation.goBack()} />
        <Loading full />
      </Screen>
    );
  }

  /* ── Erreur ── */
  if (error || !hairstyle) {
    return (
      <Screen>
        <StatusBar barStyle="dark-content" />
        <ScreenHeader onBack={() => navigation.goBack()} />
        <View style={styles.errorWrap}>
          <EmptyState
            icon="alert-circle-outline"
            title="Oups !"
            text={error || 'Cette coiffure est introuvable.'}
            action="Réessayer"
            onAction={loadHairstyleDetail}
          />
        </View>
      </Screen>
    );
  }

  /* ── Fiche ── */
  return (
    <Screen>
      <StatusBar barStyle="dark-content" />
      <ScreenHeader
        title={hairstyle.name}
        onBack={() => navigation.goBack()}
        right={
          <View style={styles.headerRight}>
            <TouchableOpacity onPress={handleShare} hitSlop={8}>
              <Ionicons name="share-outline" size={24} color={ui.ink} />
            </TouchableOpacity>
            <FavoriteButton itemId={hairstyleId} itemType="hairstyle" size={24} style={{ padding: 0 }} />
          </View>
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppImage uri={hairstyle.photo} style={styles.image} />

        <View style={styles.badges}>
          {hairstyle.category ? <Badge label={hairstyle.category} /> : null}
          <Badge
            label={hairstyle.is_active ? 'Disponible' : 'Indisponible'}
            tone={hairstyle.is_active ? 'success' : 'warning'}
            icon={hairstyle.is_active ? 'checkmark-circle-outline' : 'pause-circle-outline'}
          />
        </View>

        <Text style={[type.display, { marginTop: 12 }]}>{hairstyle.name}</Text>

        {/* Infos clés */}
        <View style={styles.statsRow}>
          <Card style={styles.stat}>
            <Ionicons name="pricetag-outline" size={20} color={ui.primary} />
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{hairstyle.price} FCFA</Text>
            <Text style={styles.statLabel}>Prix</Text>
          </Card>
          <Card style={styles.stat}>
            <Ionicons name="time-outline" size={20} color={ui.primary} />
            <Text style={styles.statValue}>{hairstyle.estimated_duration} min</Text>
            <Text style={styles.statLabel}>Durée</Text>
          </Card>
          <Card style={styles.stat}>
            <Ionicons name="star-outline" size={20} color={ui.primary} />
            <Text style={styles.statValue}>Pro</Text>
            <Text style={styles.statLabel}>Niveau</Text>
          </Card>
        </View>

        <SectionTitle title="Description" />
        <Text style={styles.description}>
          {hairstyle.description ||
            'Un style élégant et tendance pour vous mettre en valeur. Réalisé par nos coiffeurs avec des produits de qualité adaptés à votre type de cheveux.'}
        </Text>

        <SectionTitle title="Comment vous préparer" />
        <View style={styles.tipsGrid}>
          {TIPS.map(tip => (
            <View key={tip.label} style={styles.tipCard}>
              <View style={styles.tipIcon}>
                <Ionicons name={tip.icon} size={18} color={ui.primary} />
              </View>
              <Text style={styles.tipLabel}>{tip.label}</Text>
            </View>
          ))}
        </View>

        <SectionTitle title="Inclus dans la prestation" />
        {INCLUDED.map(item => (
          <View key={item} style={styles.includeRow}>
            <View style={styles.includeDot}>
              <Ionicons name="checkmark" size={14} color={ui.primary} />
            </View>
            <Text style={styles.includeText}>{item}</Text>
          </View>
        ))}
      </ScrollView>

      {/* ── Réservation ── */}
      <View style={styles.cta}>
        <View style={styles.ctaInner}>
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>À partir de</Text>
            <Text style={styles.ctaAmount} numberOfLines={1}>{hairstyle.price} FCFA</Text>
          </View>
          <Button
            label={hairstyle.is_active ? 'Réserver' : 'Indisponible'}
            icon={hairstyle.is_active ? 'calendar-outline' : 'ban-outline'}
            disabled={!hairstyle.is_active}
            onPress={() => navigation.navigate('CreateBooking')}
            style={styles.ctaBtn}
          />
        </View>
        <SafeAreaView edges={['bottom']} />
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  errorWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },

  image: { width: width - 40, height: IMAGE_HEIGHT, borderRadius: radius.lg, backgroundColor: ui.surface },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },

  statsRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  stat: { flex: 1, paddingVertical: 14, paddingHorizontal: 12 },
  statValue: { fontSize: 15, fontWeight: '800', color: ui.ink, marginTop: 8 },
  statLabel: { ...type.caption, marginTop: 2 },

  description: { ...type.body, color: ui.muted },

  tipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tipCard: {
    width: (width - 50) / 2, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: radius.md, padding: 12, backgroundColor: ui.surface,
  },
  tipIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: ui.primarySoft,
    justifyContent: 'center', alignItems: 'center',
  },
  tipLabel: { fontSize: 14, fontWeight: '600', color: ui.ink, flex: 1 },

  includeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  includeDot: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: ui.primarySoft,
    justifyContent: 'center', alignItems: 'center',
  },
  includeText: { fontSize: 15, color: ui.ink, flex: 1 },

  cta: { backgroundColor: ui.white, borderTopWidth: 1, borderTopColor: ui.border },
  ctaInner: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 12 },
  ctaAmount: { fontSize: 20, fontWeight: '800', color: ui.ink, marginTop: 2 },
  ctaBtn: { minWidth: 170 },
});

export default HairstyleDetailScreen;
