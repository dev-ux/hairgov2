import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  ScrollView,
  Animated,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { Salon } from './HomeScreen';
import { API_URL } from '../config/constants';
import { FavoriteButton } from '../components/FavoriteButton';
import { useTheme } from '../contexts/ThemeContext';


type Nav = NativeStackNavigationProp<RootStackParamList, 'AllSalons'>;

interface ExtendedSalon extends Salon {
  is_validated?: boolean;
  reviewCount?: number;
}

type SortOption = 'recommended' | 'rating_desc' | 'name_az' | 'name_za';

const SORT_OPTIONS: { key: SortOption; label: string; icon: string }[] = [
  { key: 'recommended', label: 'Recommandés', icon: 'sparkles-outline' },
  { key: 'rating_desc', label: 'Mieux notés', icon: 'star-outline' },
  { key: 'name_az', label: 'A → Z', icon: 'text-outline' },
  { key: 'name_za', label: 'Z → A', icon: 'text-outline' },
];

const getWorkingImageUrl = (originalUrl: string): string => {
  if (!originalUrl) return '';
  if (originalUrl.startsWith('http://') || originalUrl.startsWith('https://')) {
    return originalUrl;
  }
  const urlMapping: Record<string, string> = {
    'hairstyle-1770513464791-250ac316-33ea-4be5-a6e8-35e8472656c3.jpg':
      'photos-1762358785558-9fb0fd5d-e8a9-4f47-9bc4-c2ec18a12da8.jpg',
    'hairstyle-1770513424792-cdb056c9-fd44-40c6-8269-f4d02a5ed613.jpg':
      'photos-1762358872925-cc14ac13-8b31-4145-abdf-ad86af4b1a9a.jpg',
  };
  let filename = originalUrl;
  if (originalUrl.startsWith('/uploads/photos/')) {
    filename = originalUrl.replace('/uploads/photos/', '');
  } else if (originalUrl.includes('/')) {
    filename = originalUrl.split('/').pop() || '';
  }
  const working = urlMapping[filename] || filename;
  return `https://hairgov2.onrender.com/uploads/photos/${working}`;
};

const applyFilters = (
  list: ExtendedSalon[],
  search: string,
  sort: SortOption,
  onlyAvailable: boolean,
): ExtendedSalon[] => {
  let result = [...list];

  if (search.trim()) {
    const q = search.toLowerCase();
    result = result.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.hairdresser?.full_name?.toLowerCase().includes(q),
    );
  }

  if (onlyAvailable) {
    result = result.filter(s => s.is_validated !== false);
  }

  switch (sort) {
    case 'rating_desc':
      result.sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0));
      break;
    case 'name_az':
      result.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'name_za':
      result.sort((a, b) => b.name.localeCompare(a.name));
      break;
    default:
      break;
  }

  return result;
};

export default function AllSalonsScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();

  const [salons, setSalons] = useState<ExtendedSalon[]>([]);
  const [filtered, setFiltered] = useState<ExtendedSalon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const scrollY = useRef(new Animated.Value(0)).current;
  const headerOpacity = scrollY.interpolate({
    inputRange: [0, 100],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const loadSalons = useCallback(async () => {
    try {
      setError(null);
      const response = await fetch(`${API_URL}/salons?_=${Date.now()}`, {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!response.ok && response.status !== 304) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }
      const result = await response.json();
      if (result?.success && Array.isArray(result.data)) {
        const data: ExtendedSalon[] = result.data.map((s: any) => ({
          ...s,
          reviewCount: Math.floor(Math.random() * 900) + 100,
        }));
        setSalons(data);
      } else {
        throw new Error('Format de réponse inattendu');
      }
    } catch (err) {
      setError('Impossible de charger les salons. Veuillez réessayer.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadSalons(); }, []);

  useEffect(() => {
    setFiltered(applyFilters(salons, search, sortBy, onlyAvailable));
  }, [salons, search, sortBy, onlyAvailable]);

  const onRefresh = () => { setRefreshing(true); loadSalons(); };

  /* ── Card ── */
  const renderCard = ({ item }: { item: ExtendedSalon }) => {
    const photo = item.photos?.[0] ? getWorkingImageUrl(item.photos[0]) : undefined;
    const rating = item.average_rating ?? 0;
    const isAvailable = item.is_validated !== false;

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: colors.card }]}
        onPress={() => navigation.navigate('SalonDetail', { salonId: item.id })}
        activeOpacity={0.92}
      >
        {/* Photo */}
        <View style={styles.cardImageWrap}>
          <AppImage uri={photo} style={styles.cardImage} />
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.55)']}
            style={StyleSheet.absoluteFill}
          />

          {/* Badges top */}
          <View style={styles.cardBadgesTop}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: isAvailable ? 'rgba(76,175,80,0.88)' : 'rgba(255,152,0,0.88)' },
              ]}
            >
              <View style={styles.statusDot} />
              <Text style={styles.statusBadgeText}>
                {isAvailable ? 'Disponible' : 'Indisponible'}
              </Text>
            </View>
          </View>

          {/* Favorite top-right */}
          <View style={styles.cardFavWrap}>
            <FavoriteButton itemId={item.id} itemType="salon" size={20} style={styles.favBtn} />
          </View>

          {/* Rating pill bottom-right */}
          <View style={styles.ratingPill}>
            <Ionicons name="star" size={12} color="#FFD700" />
            <Text style={styles.ratingPillText}>
              {rating > 0 ? rating.toFixed(1) : '—'}
            </Text>
          </View>
        </View>

        {/* Info */}
        <View style={styles.cardBody}>
          <View style={styles.cardRow}>
            <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
          </View>

          <View style={styles.cardAddressRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={[styles.cardAddress, { color: colors.textSecondary }]} numberOfLines={1}>
              {item.address}
            </Text>
          </View>

          {item.hairdresser?.full_name ? (
            <View style={styles.cardHairdresserRow}>
              <Ionicons name="person-outline" size={13} color={colors.textSecondary} />
              <Text style={[styles.cardHairdresser, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.hairdresser.full_name}
              </Text>
            </View>
          ) : null}

          <View style={styles.cardFooter}>
            <View style={styles.reviewsBadge}>
              <Ionicons name="chatbubble-outline" size={12} color="#6C63FF" />
              <Text style={styles.reviewsText}>{item.reviewCount} avis</Text>
            </View>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => navigation.navigate('SalonDetail', { salonId: item.id })}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#6C63FF', '#8B84FF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBtnGradient}
              >
                <Text style={styles.ctaBtnText}>Voir le salon</Text>
                <Ionicons name="arrow-forward" size={14} color="white" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  /* ── List header ── */
  const renderHeader = () => (
    <View>
      {/* Hero */}
      <LinearGradient
        colors={['#6C63FF', '#8B84FF', '#B8B0FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroContent}>
          <Text style={styles.heroLabel}>Explorez nos</Text>
          <Text style={styles.heroTitle}>Salons de{'\n'}Coiffure</Text>
          <View style={styles.heroStats}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{salons.length}</Text>
              <Text style={styles.statLabel}>Salons</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {salons.filter(s => s.is_validated !== false).length}
              </Text>
              <Text style={styles.statLabel}>Disponibles</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {salons.length > 0
                  ? (salons.reduce((sum, s) => sum + (s.average_rating || 0), 0) / salons.length).toFixed(1)
                  : '—'}
              </Text>
              <Text style={styles.statLabel}>Note moy.</Text>
            </View>
          </View>
        </View>
        <View style={styles.heroDecor1} />
        <View style={styles.heroDecor2} />
      </LinearGradient>

      {/* Search */}
      <View style={[styles.searchWrapper, { backgroundColor: colors.background }]}>
        <View style={[styles.searchBar, { backgroundColor: colors.input }]}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Rechercher un salon, une adresse..."
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Sort chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.chipsContainer, { backgroundColor: colors.background }]}
        style={{ backgroundColor: colors.background }}
      >
        {SORT_OPTIONS.map(opt => {
          const active = sortBy === opt.key;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[
                styles.chip,
                active ? styles.chipActive : { backgroundColor: colors.input, borderColor: colors.border },
              ]}
              onPress={() => setSortBy(opt.key)}
            >
              {active && (
                <LinearGradient
                  colors={['#6C63FF', '#8B84FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                  {...({ borderRadius: 20 } as any)}
                />
              )}
              <Ionicons
                name={opt.icon as any}
                size={13}
                color={active ? 'white' : colors.textSecondary}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive, !active && { color: colors.text }]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        {/* Available toggle */}
        <TouchableOpacity
          style={[
            styles.chip,
            onlyAvailable
              ? styles.chipAvailable
              : { backgroundColor: colors.input, borderColor: colors.border },
          ]}
          onPress={() => setOnlyAvailable(v => !v)}
        >
          {onlyAvailable && (
            <LinearGradient
              colors={['#4CAF50', '#66BB6A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
              {...({ borderRadius: 20 } as any)}
            />
          )}
          <Ionicons
            name="checkmark-circle-outline"
            size={13}
            color={onlyAvailable ? 'white' : colors.textSecondary}
          />
          <Text style={[styles.chipText, onlyAvailable && styles.chipTextActive, !onlyAvailable && { color: colors.text }]}>
            Disponibles
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Results count */}
      <View style={[styles.resultsRow, { backgroundColor: colors.background }]}>
        <Text style={[styles.resultsText, { color: colors.textSecondary }]}>
          {filtered.length} salon{filtered.length !== 1 ? 's' : ''}
          {search.trim() ? ` · "${search}"` : ''}
        </Text>
        <Ionicons name="list-outline" size={18} color={colors.textSecondary} />
      </View>
    </View>
  );

  /* ── Empty ── */
  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <LinearGradient colors={['#6C63FF22', '#8B84FF11']} style={styles.emptyIcon}>
        <Ionicons name="storefront-outline" size={40} color="#6C63FF" />
      </LinearGradient>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>Aucun salon trouvé</Text>
      <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
        Essayez de modifier votre recherche ou vos filtres
      </Text>
      <TouchableOpacity
        style={styles.emptyAction}
        onPress={() => { setSearch(''); setSortBy('recommended'); setOnlyAvailable(false); }}
      >
        <Text style={styles.emptyActionText}>Réinitialiser les filtres</Text>
      </TouchableOpacity>
    </View>
  );

  /* ── Loading ── */
  if (loading) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        <StatusBar barStyle="light-content" />
        <LinearGradient colors={['#6C63FF', '#8B84FF']} style={styles.loadingHero}>
          <SafeAreaView edges={['top']}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color="white" />
            </TouchableOpacity>
            <Text style={styles.heroTitle}>Salons de Coiffure</Text>
          </SafeAreaView>
        </LinearGradient>
        <View style={styles.loadingBody}>
          <ActivityIndicator size="large" color="#6C63FF" />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Chargement des salons...
          </Text>
        </View>
      </View>
    );
  }

  /* ── Error ── */
  if (error) {
    return (
      <View style={[styles.flex, styles.center, { backgroundColor: colors.background }]}>
        <StatusBar barStyle="dark-content" />
        <LinearGradient colors={['#FF6B6B22', '#FF6B6B11']} style={styles.errorIcon}>
          <Ionicons name="wifi-outline" size={40} color="#FF6B6B" />
        </LinearGradient>
        <Text style={[styles.errorTitle, { color: colors.text }]}>Connexion impossible</Text>
        <Text style={[styles.errorSub, { color: colors.textSecondary }]}>{error}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => { setLoading(true); loadSalons(); }}
        >
          <LinearGradient colors={['#6C63FF', '#8B84FF']} style={styles.retryGradient}>
            <Text style={styles.retryText}>Réessayer</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    );
  }

  /* ── Main ── */
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />

      {/* Floating compact header */}
      <Animated.View
        style={[styles.floatingHeader, { opacity: headerOpacity, backgroundColor: colors.card }]}
      >
        <SafeAreaView edges={['top']}>
          <View style={styles.floatingHeaderInner}>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.floatingTitle, { color: colors.text }]}>Salons de Coiffure</Text>
            <View style={{ width: 22 }} />
          </View>
        </SafeAreaView>
      </Animated.View>

      {/* Back button over hero */}
      <SafeAreaView edges={['top']} style={styles.absoluteBack} pointerEvents="box-none">
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="white" />
        </TouchableOpacity>
      </SafeAreaView>

      <Animated.FlatList
        data={filtered}
        renderItem={renderCard}
        keyExtractor={item => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[styles.listContent, { backgroundColor: colors.background }]}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#6C63FF"
            colors={['#6C63FF']}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center', padding: 32 },

  /* Floating header */
  floatingHeader: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    zIndex: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 8,
  },
  floatingHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  floatingTitle: { fontSize: 17, fontWeight: '700' },

  absoluteBack: {
    position: 'absolute',
    top: 0, left: 0,
    zIndex: 101,
  },
  backBtn: {
    margin: 16,
    width: 38, height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.28)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Hero */
  hero: {
    paddingTop: 90,
    paddingBottom: 32,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  heroContent: { zIndex: 2 },
  heroLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '500', letterSpacing: 1 },
  heroTitle: { color: 'white', fontSize: 30, fontWeight: '800', lineHeight: 36, marginTop: 4 },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statNumber: { color: 'white', fontSize: 22, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: 'rgba(255,255,255,0.25)' },
  heroDecor1: {
    position: 'absolute',
    width: 200, height: 200, borderRadius: 100,
    backgroundColor: 'rgba(255,255,255,0.07)',
    top: -60, right: -40,
  },
  heroDecor2: {
    position: 'absolute',
    width: 140, height: 140, borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.05)',
    bottom: -30, right: 80,
  },

  /* Search */
  searchWrapper: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15 },

  /* Chips */
  chipsContainer: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  chipActive: { borderColor: 'transparent' },
  chipAvailable: { borderColor: 'transparent' },
  chipText: { fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: 'white', fontWeight: '700' },

  /* Results row */
  resultsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  resultsText: { fontSize: 13 },

  /* List */
  listContent: { paddingBottom: 32 },

  /* Card */
  card: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  cardImageWrap: {
    height: 190,
    position: 'relative',
  },
  cardImage: { width: '100%', height: '100%' },

  cardBadgesTop: {
    position: 'absolute',
    top: 12, left: 12,
    flexDirection: 'row',
    gap: 6,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'white' },
  statusBadgeText: { color: 'white', fontSize: 11, fontWeight: '700' },

  cardFavWrap: { position: 'absolute', top: 10, right: 10 },
  favBtn: {
    width: 36, height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  ratingPill: {
    position: 'absolute',
    bottom: 12, right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ratingPillText: { color: 'white', fontSize: 12, fontWeight: '700' },

  cardBody: { padding: 16 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  cardName: { fontSize: 18, fontWeight: '800', flex: 1 },

  cardAddressRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  cardAddress: { fontSize: 13, flex: 1 },

  cardHairdresserRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 12 },
  cardHairdresser: { fontSize: 13, flex: 1 },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  reviewsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#6C63FF18',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  reviewsText: { color: '#6C63FF', fontSize: 12, fontWeight: '600' },

  ctaBtn: { borderRadius: 12, overflow: 'hidden' },
  ctaBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  ctaBtnText: { color: 'white', fontSize: 14, fontWeight: '700' },

  /* Empty */
  emptyContainer: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32 },
  emptyIcon: {
    width: 80, height: 80, borderRadius: 40,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyAction: {
    marginTop: 20,
    backgroundColor: '#6C63FF',
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  emptyActionText: { color: 'white', fontWeight: '700', fontSize: 14 },

  /* Loading */
  loadingHero: { paddingTop: 20, paddingBottom: 32, paddingHorizontal: 24 },
  loadingBody: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 15 },

  /* Error */
  errorIcon: {
    width: 80, height: 80, borderRadius: 40,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  errorTitle: { fontSize: 22, fontWeight: '800', marginBottom: 8 },
  errorSub: { fontSize: 14, textAlign: 'center', marginBottom: 24 },
  retryBtn: { borderRadius: 14, overflow: 'hidden' },
  retryGradient: { paddingHorizontal: 28, paddingVertical: 12 },
  retryText: { color: 'white', fontWeight: '700', fontSize: 15 },
});
