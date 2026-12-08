import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ScrollView,
  RefreshControl, Alert,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { favoriteService, salonFavoriteService, hairstyleFavoriteService } from '../services/favoriteService';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, Chip, Badge, EmptyState, ErrorBox, Loading } from '../components/kit';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Favorites'>;
type TabKey = 'hairdresser' | 'salon' | 'hairstyle';
type IconName = keyof typeof Ionicons.glyphMap;

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'hairdresser', label: 'Coiffeurs',  icon: 'cut-outline' },
  { key: 'salon',       label: 'Salons',     icon: 'storefront-outline' },
  { key: 'hairstyle',   label: 'Coiffures',  icon: 'color-wand-outline' },
];

const EMPTY_CONFIG: Record<TabKey, { icon: IconName; title: string; hint: string }> = {
  hairdresser: { icon: 'cut-outline',        title: 'Aucun coiffeur favori',    hint: 'Touchez le cœur sur la fiche d’un coiffeur pour le retrouver ici.' },
  salon:       { icon: 'storefront-outline', title: 'Aucun salon favori',       hint: 'Touchez le cœur sur la fiche d’un salon pour le retrouver ici.' },
  hairstyle:   { icon: 'color-wand-outline', title: 'Aucune coiffure favorite', hint: 'Touchez le cœur sur une coiffure pour la retrouver ici.' },
};

export const FavoritesScreen = () => {
  const navigation = useNavigation<Nav>();
  const [activeTab, setActiveTab]             = useState<TabKey>('hairdresser');
  const [hairdresserFavs, setHairdresserFavs] = useState<any[]>([]);
  const [salonFavs, setSalonFavs]             = useState<any[]>([]);
  const [hairstyleFavs, setHairstyleFavs]     = useState<any[]>([]);
  const [loading, setLoading]                 = useState(true);
  const [refreshing, setRefreshing]           = useState(false);
  const [error, setError]                     = useState<string | null>(null);

  // ── Chargement ────────────────────────────────────────────────
  const loadFavorites = async () => {
    try {
      setError(null);
      const data = await favoriteService.getFavorites();
      setHairdresserFavs(data.filter((f: any) => f.favorite_type === 'hairdresser' && f.hairdresser));
      setSalonFavs(data.filter((f: any) => f.favorite_type === 'salon' && f.salon));
      setHairstyleFavs(data.filter((f: any) => f.favorite_type === 'hairstyle'));
    } catch {
      setError('Impossible de charger vos favoris.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { loadFavorites(); }, []));
  const onRefresh = () => { setRefreshing(true); loadFavorites(); };

  // ── Suppression ───────────────────────────────────────────────
  const confirmRemove = (label: string, onConfirm: () => void) => {
    Alert.alert(
      'Retirer des favoris',
      `Voulez-vous retirer « ${label} » de vos favoris ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Retirer', style: 'destructive', onPress: onConfirm },
      ],
    );
  };

  const handleRemoveHairdresser = (hairdresserId: string, name: string) => {
    confirmRemove(name, async () => {
      await favoriteService.removeFromFavorites(hairdresserId);
      setHairdresserFavs(prev => prev.filter(f => f.hairdresser?.id !== hairdresserId));
    });
  };

  const handleRemoveSalon = (salonId: string, name: string) => {
    confirmRemove(name, async () => {
      await salonFavoriteService.removeFromFavorites(salonId);
      setSalonFavs(prev => prev.filter(f => f.salon?.id !== salonId));
    });
  };

  const handleRemoveHairstyle = (hairstyleId: string, name: string) => {
    confirmRemove(name, async () => {
      await hairstyleFavoriteService.removeFromFavorites(hairstyleId);
      setHairstyleFavs(prev => prev.filter(f => (f.hairstyle?.id || f.hairstyle_id) !== hairstyleId));
    });
  };

  // ── Éléments communs des cartes ───────────────────────────────
  const HeartButton = ({ onPress }: { onPress: () => void }) => (
    <TouchableOpacity style={styles.heartBtn} onPress={onPress} hitSlop={8}>
      <Ionicons name="heart" size={22} color={ui.primary} />
    </TouchableOpacity>
  );

  // ── Cartes coiffeur ───────────────────────────────────────────
  const renderHairdresser = ({ item }: { item: any }) => {
    const h = item.hairdresser;
    const photoUri = h.user?.profile_photo && !h.user.profile_photo.startsWith('file://')
      ? h.user.profile_photo : null;
    const rating = typeof h.average_rating === 'number'
      ? h.average_rating : parseFloat(h.average_rating || '0');

    return (
      <Card style={styles.card} onPress={() => navigation.navigate('BarberDetail', { barberId: h.id })}>
        <AppImage uri={photoUri} style={styles.avatar} />
        <View style={styles.info}>
          <Text style={styles.cardName} numberOfLines={1}>{h.user?.full_name || 'Coiffeur'}</Text>
          <Badge label={h.profession || 'Coiffeur'} icon="cut-outline" />
          <View style={styles.metaRow}>
            <Ionicons name="star" size={14} color={ui.star} />
            <Text style={styles.ratingNum}>{rating.toFixed(1)}</Text>
            {h.total_jobs !== undefined && (
              <Text style={styles.metaText}>· {h.total_jobs} prestations</Text>
            )}
          </View>
        </View>
        <HeartButton onPress={() => handleRemoveHairdresser(h.id, h.user?.full_name || 'ce coiffeur')} />
      </Card>
    );
  };

  // ── Cartes salon ──────────────────────────────────────────────
  const renderSalon = ({ item }: { item: any }) => {
    const s = item.salon;
    const photoUri = s.photos?.[0]?.url || s.photo_url || s.cover_photo || null;

    return (
      <Card style={styles.card} onPress={() => navigation.navigate('SalonDetail' as any, { salonId: s.id })}>
        <AppImage uri={photoUri} style={styles.avatar} />
        <View style={styles.info}>
          <Text style={styles.cardName} numberOfLines={1}>{s.name || 'Salon'}</Text>
          <Badge label="Salon" icon="storefront-outline" />
          {s.address ? (
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color={ui.muted} />
              <Text style={[styles.metaText, { flex: 1 }]} numberOfLines={1}>{s.address}</Text>
            </View>
          ) : null}
        </View>
        <HeartButton onPress={() => handleRemoveSalon(s.id, s.name || 'ce salon')} />
      </Card>
    );
  };

  // ── Cartes coiffure ───────────────────────────────────────────
  const renderHairstyle = ({ item }: { item: any }) => {
    const h = item.hairstyle;
    const hairstyleId = h?.id || item.hairstyle_id;
    const photoUri = h?.photo || h?.photo_url || null;

    return (
      <Card style={styles.card}>
        <AppImage uri={photoUri} style={styles.avatar} />
        <View style={styles.info}>
          <Text style={styles.cardName} numberOfLines={1}>{h?.name || 'Coiffure'}</Text>
          <Badge label={h?.category || 'Coiffure'} icon="color-wand-outline" />
          {h?.estimated_duration ? (
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={ui.muted} />
              <Text style={styles.metaText}>{h.estimated_duration} min</Text>
            </View>
          ) : null}
        </View>
        <HeartButton onPress={() => handleRemoveHairstyle(hairstyleId, h?.name || 'cette coiffure')} />
      </Card>
    );
  };

  // ── Données actives ───────────────────────────────────────────
  const activeList = activeTab === 'hairdresser' ? hairdresserFavs : activeTab === 'salon' ? salonFavs : hairstyleFavs;
  const renderItem = activeTab === 'hairdresser' ? renderHairdresser : activeTab === 'salon' ? renderSalon : renderHairstyle;
  const totalLabel = `${hairdresserFavs.length} coiffeur${hairdresserFavs.length !== 1 ? 's' : ''} · ${salonFavs.length} salon${salonFavs.length !== 1 ? 's' : ''} · ${hairstyleFavs.length} coiffure${hairstyleFavs.length !== 1 ? 's' : ''}`;

  const header = (
    <ScreenHeader
      title="Mes favoris"
      onBack={() => navigation.goBack()}
      right={
        <TouchableOpacity onPress={onRefresh} hitSlop={12}>
          <Ionicons name="refresh-outline" size={24} color={ui.ink} />
        </TouchableOpacity>
      }
    />
  );

  // ── Chargement ────────────────────────────────────────────────
  if (loading) return (
    <Screen>
      {header}
      <Loading full />
    </Screen>
  );

  const cfg = EMPTY_CONFIG[activeTab];

  return (
    <Screen>
      {header}
      <Text style={styles.subtitle}>{totalLabel}</Text>

      {/* ── Onglets ── */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBar}>
          {TABS.map(tab => {
            const count = tab.key === 'hairdresser' ? hairdresserFavs.length : tab.key === 'salon' ? salonFavs.length : hairstyleFavs.length;
            return (
              <Chip
                key={tab.key}
                icon={tab.icon}
                label={count > 0 ? `${tab.label} (${count})` : tab.label}
                active={activeTab === tab.key}
                onPress={() => setActiveTab(tab.key)}
              />
            );
          })}
        </ScrollView>
      </View>

      {/* ── Contenu ── */}
      {error ? (
        <View style={styles.padded}>
          <ErrorBox message={error} onRetry={loadFavorites} />
        </View>
      ) : (
        <FlatList
          data={activeList}
          renderItem={renderItem as any}
          keyExtractor={(item) => item.id || item.hairdresser?.id || item.salon?.id || Math.random().toString()}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<EmptyState icon={cfg.icon} title={cfg.title} text={cfg.hint} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ui.primary]} tintColor={ui.primary} />
          }
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  subtitle: { ...type.secondary, textAlign: 'center', marginTop: -6, marginBottom: 8 },
  tabBar: { paddingHorizontal: 20, paddingVertical: 8, gap: 8 },
  padded: { padding: 20 },

  list: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: ui.surface },
  info: { flex: 1, gap: 6 },
  cardName: { ...type.headline },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingNum: { fontSize: 14, fontWeight: '700', color: ui.ink },
  metaText: { fontSize: 13, color: ui.muted },
  heartBtn: { padding: 4 },
});

export default FavoritesScreen;
