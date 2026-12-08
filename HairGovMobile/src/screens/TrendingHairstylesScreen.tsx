import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, ScrollView, StatusBar } from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { FavoriteButton } from '../components/FavoriteButton';
import { API_URL } from '../config/constants';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, EmptyState, Loading, ErrorBox, Chip, Badge } from '../components/kit';

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface Trend {
  id: string;
  name: string;
  description: string;
  image: string;
  category: string;
  difficulty: 'facile' | 'moyen' | 'difficile';
  duration: number;
  price_range: string;
  trending_score: number;
  hairstyle_id?: string;
}

const CATEGORIES = ['Tous', 'Femme', 'Homme', 'Mixte', 'Enfant'];

const DIFFICULTY_CONFIG = {
  facile: { tone: 'success', label: 'Facile' },
  moyen: { tone: 'warning', label: 'Moyen' },
  difficile: { tone: 'danger', label: 'Difficile' },
} as const;

const TrendingHairstylesScreen = () => {
  const navigation = useNavigation<Nav>();
  const [trends, setTrends] = useState<Trend[]>([]);
  const [filtered, setFiltered] = useState<Trend[]>([]);
  const [activeCategory, setActive] = useState('Tous');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  useEffect(() => {
    setFiltered(
      activeCategory === 'Tous' ? trends : trends.filter(t => t.category === activeCategory)
    );
  }, [activeCategory, trends]);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/trending-hairstyles`);
      const data = await res.json();
      if (data.success) {
        setTrends(data.data);
      } else {
        setError('Impossible de charger les tendances.');
      }
    } catch {
      setError('Impossible de se connecter au serveur.');
    } finally {
      setLoading(false);
    }
  };

  const handleCardPress = useCallback((trend: Trend) => {
    if (trend.hairstyle_id) {
      (navigation as any).navigate('HairstyleDetail', { hairstyleId: trend.hairstyle_id });
    }
  }, [navigation]);

  const renderTrend = useCallback(({ item, index }: { item: Trend; index: number }) => {
    const diff = DIFFICULTY_CONFIG[item.difficulty] ?? DIFFICULTY_CONFIG.moyen;
    const score = item.trending_score?.toFixed(1);
    const isTop3 = index < 3;

    return (
      <Card style={styles.card} onPress={() => handleCardPress(item)}>
        <View>
          <AppImage uri={item.image} style={styles.image} />

          <View style={styles.topLeft}>
            {isTop3 && (
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>#{index + 1}</Text>
              </View>
            )}
            <View style={styles.overlayPill}>
              <Text style={styles.overlayPillText}>{item.category}</Text>
            </View>
          </View>

          <FavoriteButton
            itemId={item.hairstyle_id ?? item.id}
            itemType="hairstyle"
            size={20}
            onPhoto
            style={styles.favBtn}
          />

          <View style={[styles.overlayPill, styles.scoreWrap]}>
            <Ionicons name="trending-up" size={14} color={ui.primary} />
            <Text style={styles.overlayPillText}>{score}</Text>
          </View>
        </View>

        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Badge label={diff.label} tone={diff.tone} />
          </View>

          {item.description ? <Text style={styles.description} numberOfLines={2}>{item.description}</Text> : null}

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={16} color={ui.ink} />
              <Text style={styles.metaText}>{item.duration} min</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="pricetag-outline" size={16} color={ui.ink} />
              <Text style={styles.metaText}>{item.price_range}</Text>
            </View>
          </View>

          <Button
            label="Voir les détails"
            variant="soft"
            icon="arrow-forward"
            small
            onPress={() => handleCardPress(item)}
          />
        </View>
      </Card>
    );
  }, [handleCardPress]);

  const header = (
    <View>
      <View style={styles.pad}>
        <Text style={type.display}>Coiffures tendances</Text>
        <Text style={styles.subtitle}>
          {filtered.length} style{filtered.length > 1 ? 's' : ''} disponible{filtered.length > 1 ? 's' : ''}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {CATEGORIES.map(cat => (
          <Chip key={cat} label={cat} active={activeCategory === cat} onPress={() => setActive(cat)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <Screen>
      <StatusBar barStyle="dark-content" />
      <ScreenHeader onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <View style={styles.pad}>
          <Text style={[type.display, { marginBottom: 20 }]}>Coiffures tendances</Text>
          <ErrorBox message={error} onRetry={load} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          renderItem={renderTrend}
          keyExtractor={item => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.pad}>
              <EmptyState icon="color-wand-outline" title="Aucune coiffure dans cette catégorie" />
            </View>
          }
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  subtitle: { ...type.secondary, fontSize: 15, marginTop: 6 },
  chipRow: { paddingHorizontal: 20, paddingVertical: 18, gap: 8 },
  list: { paddingBottom: 32 },

  /* Carte */
  card: { marginHorizontal: 20, marginBottom: 18, padding: 0, overflow: 'hidden' },
  image: { width: '100%', height: 210, backgroundColor: ui.surface },
  topLeft: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 },
  rankBadge: {
    backgroundColor: ui.primary, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4,
  },
  rankText: { color: ui.white, fontSize: 12, fontWeight: '800' },
  overlayPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: ui.white, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4,
  },
  overlayPillText: { color: ui.ink, fontSize: 12, fontWeight: '700' },
  favBtn: { position: 'absolute', top: 8, right: 8 },
  scoreWrap: { position: 'absolute', bottom: 12, right: 12 },

  content: { padding: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  name: { ...type.headline, fontSize: 18, flex: 1 },
  description: { ...type.secondary, marginBottom: 10 },
  metaRow: { flexDirection: 'row', gap: 18, marginBottom: 14 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 14, color: ui.ink },
});

export default TrendingHairstylesScreen;
