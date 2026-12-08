import { useState, useEffect, useCallback } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Dimensions,
  ScrollView,
  FlatList,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { AppImage } from '../components/AppImage';
import { favoriteService, hairstyleFavoriteService } from '../services/favoriteService';
import { ui, radius, type } from '../theme/ui';
import {
  Screen, ScreenHeader, Button, TextField, Card, EmptyState, Loading, ErrorBox, Chip, Badge,
} from '../components/kit';

const API_BASE_URL = 'https://hairgov2.onrender.com';
const { width, height } = Dimensions.get('window');

type Nav = NativeStackNavigationProp<RootStackParamList, 'HairstylesGallery'>;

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

const CATEGORIES = ['Tout', 'Tresses', 'Lissage', 'Naturel', 'Afro', 'Locks', 'Coloration', 'Chignon'];

const HairstylesGalleryScreen = () => {
  const navigation = useNavigation<Nav>();

  const [hairstyles, setHairstyles] = useState<Hairstyle[]>([]);
  const [filtered, setFiltered] = useState<Hairstyle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('Tout');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [zoomItem, setZoomItem] = useState<Hairstyle | null>(null);

  useEffect(() => {
    loadHairstyles();
  }, []);

  useFocusEffect(useCallback(() => {
    loadFavorites();
  }, []));

  useEffect(() => {
    applyFilters(hairstyles, selectedCategory, search);
  }, [selectedCategory, search, hairstyles]);

  const loadHairstyles = async () => {
    try {
      setError(null);
      const response = await fetch(`${API_BASE_URL}/api/v1/hairstyles`, {
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await response.json();
      if (data.success) {
        const list: Hairstyle[] = data.data.hairstyles || [];
        setHairstyles(list);
        setFiltered(list);
      } else {
        setError(data.error?.message || 'Impossible de charger les coiffures.');
      }
    } catch {
      setError('Impossible de se connecter au serveur.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const applyFilters = (list: Hairstyle[], category: string, query: string) => {
    let result = list;
    if (category !== 'Tout') {
      result = result.filter(h =>
        h.category?.toLowerCase().includes(category.toLowerCase())
      );
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      result = result.filter(h =>
        h.name.toLowerCase().includes(q) || h.category?.toLowerCase().includes(q)
      );
    }
    setFiltered(result);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadHairstyles();
  };

  const loadFavorites = async () => {
    try {
      const data = await favoriteService.getFavorites();
      const ids = data
        .filter((f: any) => f.favorite_type === 'hairstyle')
        .map((f: any) => f.hairstyle?.id || f.hairstyle_id)
        .filter(Boolean);
      setFavorites(new Set(ids));
    } catch {
      // silently ignore
    }
  };

  const toggleFavorite = useCallback(async (id: string) => {
    const isFav = favorites.has(id);
    setFavorites(prev => {
      const next = new Set(prev);
      isFav ? next.delete(id) : next.add(id);
      return next;
    });
    const result = isFav
      ? await hairstyleFavoriteService.removeFromFavorites(id)
      : await hairstyleFavoriteService.addToFavorites(id);
    if (!result.success) {
      setFavorites(prev => {
        const next = new Set(prev);
        isFav ? next.add(id) : next.delete(id);
        return next;
      });
      if (result.error?.code === 'NO_TOKEN' || result.error?.code === 'INVALID_TOKEN') {
        Alert.alert('Connexion requise', 'Connectez-vous pour gérer vos favoris.');
      }
    }
  }, [favorites]);

  const renderCard = ({ item, index }: { item: Hairstyle; index: number }) => {
    const isFav = favorites.has(item.id);
    const imageHeight = index % 2 !== 0 ? 220 : 190;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate('HairstyleDetail', { hairstyleId: item.id })}
        activeOpacity={0.85}
      >
        <View>
          <TouchableOpacity onPress={() => item.photo && setZoomItem(item)} activeOpacity={0.9}>
            <AppImage uri={item.photo} style={[styles.cardImage, { height: imageHeight }]} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.favButton}
            onPress={() => toggleFavorite(item.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={isFav ? 'heart' : 'heart-outline'}
              size={18}
              color={isFav ? ui.secondary : ui.ink}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
        {item.category ? <Text style={styles.cardMeta} numberOfLines={1}>{item.category}</Text> : null}
        <View style={styles.cardRow}>
          <Text style={styles.cardPrice} numberOfLines={1}>{item.price} FCFA</Text>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={13} color={ui.muted} />
            <Text style={styles.cardMeta}>{item.estimated_duration} min</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View>
      <View style={styles.pad}>
        <Text style={type.display}>Galerie de coiffures</Text>
        <Text style={styles.subtitle}>Trouvez l’inspiration pour votre prochain rendez-vous</Text>

        <View style={styles.stats}>
          <Card style={styles.stat}>
            <Text style={styles.statNumber}>{hairstyles.length}</Text>
            <Text style={styles.statLabel}>Styles</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statNumber}>{CATEGORIES.length - 1}</Text>
            <Text style={styles.statLabel}>Catégories</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={styles.statNumber}>{favorites.size}</Text>
            <Text style={styles.statLabel}>Favoris</Text>
          </Card>
        </View>

        <TextField
          icon="search"
          placeholder="Rechercher une coiffure…"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          right={search.length > 0 ? (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={10}>
              <Ionicons name="close-circle" size={20} color={ui.muted} />
            </TouchableOpacity>
          ) : undefined}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoriesContainer}
      >
        {CATEGORIES.map(cat => (
          <Chip key={cat} label={cat} active={cat === selectedCategory} onPress={() => setSelectedCategory(cat)} />
        ))}
      </ScrollView>

      <View style={[styles.pad, styles.resultsRow]}>
        <Text style={type.secondary}>
          {filtered.length} coiffure{filtered.length !== 1 ? 's' : ''}
          {selectedCategory !== 'Tout' ? ` · ${selectedCategory}` : ''}
        </Text>
        <Ionicons name="grid-outline" size={18} color={ui.ink} />
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.pad}>
      <EmptyState
        icon="cut-outline"
        title="Aucune coiffure trouvée"
        text="Essayez une autre catégorie ou modifiez votre recherche."
        action="Voir tout"
        onAction={() => { setSelectedCategory('Tout'); setSearch(''); }}
      />
    </View>
  );

  return (
    <Screen>
      <StatusBar barStyle="dark-content" />
      <ScreenHeader onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          {renderHeader()}
          <View style={styles.pad}>
            <ErrorBox message={error} onRetry={() => { setLoading(true); loadHairstyles(); }} />
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={filtered}
          renderItem={renderCard}
          keyExtractor={item => item.id}
          numColumns={2}
          ListHeaderComponent={renderHeader()}
          ListEmptyComponent={renderEmpty()}
          contentContainerStyle={styles.gridContainer}
          columnWrapperStyle={styles.columnWrapper}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={ui.primary}
              colors={[ui.primary]}
            />
          }
        />
      )}

      {/* Aperçu en plein écran */}
      <Modal
        visible={!!zoomItem}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomItem(null)}
      >
        <View style={styles.modalOverlay}>
          <SafeAreaView edges={['top']}>
            <View style={styles.modalTop}>
              <TouchableOpacity style={styles.modalClose} onPress={() => setZoomItem(null)} hitSlop={8}>
                <Ionicons name="close" size={24} color={ui.ink} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setZoomItem(null)}>
            <AppImage uri={zoomItem?.photo} style={styles.modalImage} resizeMode="contain" />
          </TouchableOpacity>

          {zoomItem && (
            <View style={styles.modalSheet}>
              <View style={styles.modalInfo}>
                <View style={{ flex: 1 }}>
                  <Text style={type.headline} numberOfLines={1}>{zoomItem.name}</Text>
                  {zoomItem.category ? <View style={{ marginTop: 6 }}><Badge label={zoomItem.category} /></View> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.modalPrice}>{zoomItem.price} FCFA</Text>
                  <Text style={styles.cardMeta}>{zoomItem.estimated_duration} min</Text>
                </View>
              </View>
              <Button
                label="Voir les détails"
                icon="arrow-forward"
                onPress={() => {
                  setZoomItem(null);
                  navigation.navigate('HairstyleDetail', { hairstyleId: zoomItem.id });
                }}
              />
              <SafeAreaView edges={['bottom']} />
            </View>
          )}
        </View>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  subtitle: { ...type.secondary, fontSize: 15, marginTop: 6 },

  /* Statistiques */
  stats: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 18 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8 },
  statNumber: { fontSize: 22, fontWeight: '800', color: ui.ink },
  statLabel: { ...type.caption, marginTop: 2 },

  /* Catégories */
  categoriesContainer: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },

  /* Résultats */
  resultsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },

  /* Grille */
  gridContainer: { paddingBottom: 32 },
  columnWrapper: { paddingHorizontal: 20, gap: 14, marginBottom: 18 },

  /* Carte */
  card: { flex: 1, maxWidth: (width - 54) / 2 },
  cardImage: { width: '100%', borderRadius: radius.lg, backgroundColor: ui.surface },
  favButton: {
    position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17,
    backgroundColor: ui.white, justifyContent: 'center', alignItems: 'center',
  },
  cardName: { fontSize: 15, fontWeight: '700', color: ui.ink, marginTop: 10 },
  cardMeta: { fontSize: 13, color: ui.muted, marginTop: 2 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: 6 },
  cardPrice: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: ui.primary },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  /* Aperçu */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
  modalTop: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },
  modalClose: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: ui.white,
    justifyContent: 'center', alignItems: 'center',
  },
  modalBg: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  modalImage: { width, height: height * 0.6 },
  modalSheet: {
    backgroundColor: ui.white, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12,
  },
  modalInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  modalPrice: { fontSize: 18, fontWeight: '800', color: ui.primary },
});

export default HairstylesGalleryScreen;
