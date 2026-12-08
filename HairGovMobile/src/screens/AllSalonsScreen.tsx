import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  FlatList,
  Image,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { Salon } from './HomeScreen';
import { API_URL } from '../config/constants';
import { AppImage } from '../components/AppImage';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Chip, Badge, EmptyState, Loading } from '../components/kit';

type Nav = NativeStackNavigationProp<RootStackParamList, 'AllSalons'>;

interface ExtendedSalon extends Salon {
  is_validated?: boolean;
}

type SortOption = 'recommended' | 'rating_desc' | 'name_az' | 'name_za';

const SORT_OPTIONS: { key: SortOption; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'recommended', label: 'Recommandés', icon: 'sparkles-outline' },
  { key: 'rating_desc', label: 'Mieux notés', icon: 'star-outline' },
  { key: 'name_az', label: 'A → Z', icon: 'text-outline' },
  { key: 'name_za', label: 'Z → A', icon: 'text-outline' },
];

const { width } = Dimensions.get('window');
const GAP = 14;
const CARD_W = (width - 20 * 2 - GAP) / 2;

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

const distanceKm = (a: { latitude: number; longitude: number }, lat: number, lng: number) => {
  const R = 6371;
  const dLat = ((lat - a.latitude) * Math.PI) / 180;
  const dLng = ((lng - a.longitude) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.latitude * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const initials = (name?: string) =>
  (name || 'S').split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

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

  const [salons, setSalons] = useState<ExtendedSalon[]>([]);
  const [filtered, setFiltered] = useState<ExtendedSalon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  // Distance affichée seulement si la localisation est déjà autorisée (aucune demande ici)
  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then(async ({ status }) => {
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      })
      .catch(() => { /* position indisponible */ });
  }, []);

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
        setSalons(result.data as ExtendedSalon[]);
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

  const goBack = () => navigation.goBack();

  const salonDistance = (s: ExtendedSalon) => {
    if (!coords) return undefined;
    const lat = parseFloat(String(s.latitude));
    const lng = parseFloat(String(s.longitude));
    return !isNaN(lat) && !isNaN(lng) ? distanceKm(coords, lat, lng) : undefined;
  };

  /* ── Carte salon (même look que l’accueil) ── */
  const renderCard = ({ item }: { item: ExtendedSalon }) => {
    const photo = item.photos?.[0] ? getWorkingImageUrl(item.photos[0]) : undefined;
    const avatar = item.hairdresser?.profile_photo ? getWorkingImageUrl(item.hairdresser.profile_photo) : null;
    const rating = Number(item.average_rating || 0);
    const isAvailable = item.is_validated !== false;
    const distance = salonDistance(item);

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('SalonDetail', { salonId: item.id })}
      >
        <View>
          <AppImage uri={photo} style={styles.cardImage} />
          <FavoriteButton itemId={item.id} itemType="salon" size={20} onPhoto style={styles.cardFav} />
          {!isAvailable && (
            <View style={styles.cardBadge}>
              <Badge label="Indisponible" tone="warning" />
            </View>
          )}
        </View>
        <View style={styles.cardInfo}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarText}>{initials(item.hairdresser?.full_name || item.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {distance !== undefined ? `${distance < 10 ? distance.toFixed(1) : Math.round(distance)} km  •  ` : ''}
              <Ionicons name="star" size={12} color={ui.ink} /> {rating > 0 ? rating.toFixed(1) : '—'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const availableCount = salons.filter(s => s.is_validated !== false).length;
  const averageRating = salons.length > 0
    ? (salons.reduce((sum, s) => sum + (s.average_rating || 0), 0) / salons.length).toFixed(1)
    : null;

  /* ── En-tête de liste ── */
  const renderHeader = () => (
    <View>
      <Text style={styles.stats}>
        {salons.length} salon{salons.length !== 1 ? 's' : ''}  •  {availableCount} disponible{availableCount !== 1 ? 's' : ''}
        {averageRating ? `  •  note moyenne ${averageRating}` : ''}
      </Text>

      {/* Recherche */}
      <View style={styles.search}>
        <Ionicons name="search" size={22} color={ui.ink} />
        <TextInput
          style={styles.searchInput}
          placeholder="Rechercher un salon, une adresse…"
          placeholderTextColor={ui.muted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCorrect={false}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={ui.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Tri et filtre */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContainer}
        keyboardShouldPersistTaps="handled"
      >
        {SORT_OPTIONS.map(opt => (
          <Chip
            key={opt.key}
            label={opt.label}
            icon={opt.icon}
            active={sortBy === opt.key}
            onPress={() => setSortBy(opt.key)}
          />
        ))}
        <Chip
          label="Disponibles"
          icon="checkmark-circle-outline"
          active={onlyAvailable}
          onPress={() => setOnlyAvailable(v => !v)}
        />
      </ScrollView>

      {/* Nombre de résultats */}
      <Text style={styles.resultsText}>
        {filtered.length} résultat{filtered.length !== 1 ? 's' : ''}
        {search.trim() ? ` pour « ${search.trim()} »` : ''}
      </Text>
    </View>
  );

  /* ── Aucun résultat ── */
  const renderEmpty = () => (
    <EmptyState
      icon="storefront-outline"
      title="Aucun salon trouvé"
      text="Essayez de modifier votre recherche ou vos filtres."
      action="Réinitialiser les filtres"
      onAction={() => { setSearch(''); setSortBy('recommended'); setOnlyAvailable(false); }}
    />
  );

  /* ── Chargement ── */
  if (loading) {
    return (
      <Screen>
        <ScreenHeader title="Tous les salons" onBack={goBack} />
        <Loading full />
      </Screen>
    );
  }

  /* ── Erreur ── */
  if (error) {
    return (
      <Screen>
        <ScreenHeader title="Tous les salons" onBack={goBack} />
        <View style={styles.center}>
          <EmptyState
            icon="wifi-outline"
            title="Connexion impossible"
            text={error}
            action="Réessayer"
            onAction={() => { setLoading(true); loadSalons(); }}
          />
        </View>
      </Screen>
    );
  }

  /* ── Liste ── */
  return (
    <Screen>
      <ScreenHeader title="Tous les salons" onBack={goBack} />
      <FlatList
        data={filtered}
        renderItem={renderCard}
        keyExtractor={item => item.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={ui.primary}
            colors={[ui.primary]}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },

  listContent: { paddingHorizontal: 20, paddingBottom: 32 },
  row: { gap: GAP },

  stats: { ...type.secondary, marginTop: 2 },

  search: {
    marginTop: 14, height: 56, borderRadius: radius.pill, backgroundColor: ui.surface,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink, height: '100%' },

  chipsScroll: { marginHorizontal: -20 },
  chipsContainer: { paddingHorizontal: 20, paddingVertical: 14, gap: 8 },

  resultsText: { ...type.caption, marginBottom: 12 },

  card: { width: CARD_W, marginBottom: 18 },
  cardImage: { width: CARD_W, height: CARD_W, borderRadius: 18, backgroundColor: ui.surface },
  cardFav: { position: 'absolute', top: 8, right: 8 },
  cardBadge: { position: 'absolute', top: 10, left: 10 },
  cardInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  avatarFallback: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ui.primary, fontWeight: '800', fontSize: 12 },
  cardName: { fontSize: 16, fontWeight: '700', color: ui.ink },
  cardMeta: { fontSize: 13, color: ui.muted, marginTop: 2 },
});
