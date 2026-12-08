import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { API_URL } from '../config/constants';
import { AppImage } from '../components/AppImage';
import { FavoriteButton } from '../components/FavoriteButton';
import {
  Screen, TextField, Chip, Card, Badge, EmptyState, Loading, ErrorBox,
} from '../components/kit';
import { ui, type } from '../theme/ui';

type BarberListScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Barber'>;

interface Hairdresser {
  id: string;
  full_name: string;
  average_rating: number;
  total_jobs: number;
  profile_photo?: string | null;
  profession?: string;
  address?: string;
  is_available: boolean;
  user?: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    profile_photo: string | null;
  };
}

const BarberListScreen: React.FC = () => {
  const [hairdressers, setHairdressers] = useState<Hairdresser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterAvailable, setFilterAvailable] = useState(false);
  const navigation = useNavigation<BarberListScreenNavigationProp>();

  const fetchHairdressers = useCallback(async () => {
    try {
      setError(null);
      const response = await fetch(`${API_URL}/hairdressers`, {
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error(`Erreur HTTP: ${response.status}`);
      const data = await response.json();
      if (data.success && data.data && Array.isArray(data.data.hairdressers)) {
        const mapped: Hairdresser[] = data.data.hairdressers.map((h: any) => ({
          id: h.user?.id || h.id,
          full_name: h.user?.full_name || 'Nom inconnu',
          profession: h.profession || 'Coiffeur',
          average_rating: h.average_rating || 0,
          total_jobs: h.total_jobs || 0,
          profile_photo: h.user?.profile_photo || null,
          address: h.address || '',
          is_available: h.is_available || false,
          user: h.user,
        }));
        setHairdressers(mapped);
      } else {
        setHairdressers([]);
      }
    } catch {
      setError('Impossible de charger les coiffeurs.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchHairdressers(); }, [fetchHairdressers]);

  const onRefresh = () => { setRefreshing(true); fetchHairdressers(); };

  const filtered = hairdressers.filter((h) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      h.full_name?.toLowerCase().includes(q) ||
      h.profession?.toLowerCase().includes(q) ||
      h.address?.toLowerCase().includes(q);
    return matchSearch && (!filterAvailable || h.is_available);
  });

  const renderItem = ({ item }: { item: Hairdresser }) => {
    const barberId = String(item.id);
    const photoUri = item.profile_photo && !item.profile_photo.startsWith('file://')
      ? item.profile_photo
      : null;

    return (
      <Card style={styles.card} onPress={() => navigation.navigate('BarberDetail', { barberId })}>
        <AppImage uri={photoUri} style={styles.avatar} />
        <View style={{ flex: 1 }}>
          <Text style={type.headline} numberOfLines={1}>{item.full_name}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.profession || 'Coiffeur'}{item.address ? `  •  ${item.address}` : ''}
          </Text>
          <View style={styles.infoRow}>
            <Ionicons name="star" size={13} color={ui.star} />
            <Text style={styles.rating}>{(item.average_rating || 0).toFixed(1)}</Text>
            <Text style={styles.jobs}>· {item.total_jobs} prestation{item.total_jobs > 1 ? 's' : ''}</Text>
          </View>
          <View style={{ marginTop: 8 }}>
            <Badge
              label={item.is_available ? 'Disponible' : 'Indisponible'}
              tone={item.is_available ? 'success' : 'neutral'}
            />
          </View>
        </View>
        <FavoriteButton itemId={item.id} itemType="hairdresser" size={22} />
      </Card>
    );
  };

  const renderBody = () => {
    if (loading) return <Loading full />;
    if (error) {
      return (
        <View style={styles.padded}>
          <ErrorBox message={error} onRetry={() => { setLoading(true); fetchHairdressers(); }} />
        </View>
      );
    }
    if (filtered.length === 0) {
      return (
        <View style={styles.padded}>
          <EmptyState
            icon="cut-outline"
            title="Aucun coiffeur trouvé"
            text={searchQuery || filterAvailable ? 'Essayez d’autres mots-clés ou retirez le filtre.' : 'Aucun coiffeur n’est inscrit pour le moment.'}
          />
        </View>
      );
    }
    return (
      <FlatList
        data={filtered}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.primary} colors={[ui.primary]} />
        }
      />
    );
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={type.display}>Recherche</Text>
        <View style={{ marginTop: 16 }}>
          <TextField
            icon="search"
            placeholder="Rechercher un coiffeur, un quartier…"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            autoCorrect={false}
            right={searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={20} color={ui.muted} />
              </TouchableOpacity>
            ) : undefined}
          />
        </View>
        <View style={styles.filterRow}>
          <Chip
            label="Tous"
            active={!filterAvailable}
            onPress={() => setFilterAvailable(false)}
          />
          <Chip
            label="Disponibles"
            icon="checkmark-circle-outline"
            active={filterAvailable}
            onPress={() => setFilterAvailable(true)}
          />
          <View style={{ flex: 1 }} />
          {!loading && !error && (
            <Text style={type.caption}>{filtered.length} résultat{filtered.length > 1 ? 's' : ''}</Text>
          )}
        </View>
      </View>
      {renderBody()}
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -4, marginBottom: 8 },
  padded: { paddingHorizontal: 20, paddingTop: 8 },
  list: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: ui.surface },
  meta: { ...type.secondary, marginTop: 2 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  rating: { fontSize: 13, fontWeight: '700', color: ui.ink },
  jobs: { fontSize: 13, color: ui.muted },
});

export default BarberListScreen;
