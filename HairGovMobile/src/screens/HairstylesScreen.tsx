import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, RefreshControl, Dimensions, StyleSheet } from 'react-native';
import { AppImage } from '../components/AppImage';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config/constants';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, Badge, Loading, ErrorBox, EmptyState } from '../components/kit';

const { width } = Dimensions.get('window');

// Fonction utilitaire pour formater les URLs d'images
const formatImageUrl = (url: string) => {
  try {
    console.log('🔥 HairstylesScreen formatImageUrl appelée 🔥');
    console.log('Hairstyle URL originale reçue:', url);
    
    if (!url) {
      console.log('Aucune URL fournie pour la coiffure');
      return null;
    }

    // Vérifier si l'URL contient déjà un domaine (URL externe)
    if (url.includes('://') && (url.includes('.com') || url.includes('.jpg') || url.includes('.png') || url.includes('.unsplash'))) {
      console.log('URL externe détectée pour la coiffure:', url);
      return url;
    }

    // Si l'URL commence par /uploads/, construire l'URL complète
    if (url.startsWith('/uploads/')) {
      const baseUrl = API_URL.replace('/api/v1', '').replace(/\/$/, '');
      const fullUrl = `${baseUrl}${url}`;
      console.log('✅ URL uploads détectée pour la coiffure, URL finale:', fullUrl);
      return fullUrl;
    }

    // Si l'URL est un chemin relatif simple, construire l'URL complète
    const baseUrl = API_URL.replace('/api/v1', '').replace(/\/$/, '');
    const fullUrl = `${baseUrl}${url}`;
    console.log('URL relative détectée pour la coiffure, URL finale:', fullUrl);
    return fullUrl;
  } catch (error) {
    console.error('Erreur lors du formatage de l\'URL de la coiffure:', error);
    return null;
  }
};

const HairstylesScreen = () => {
  const navigation = useNavigation();
  const [hairstyles, setHairstyles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHairstyles = async () => {
    try {
      setError(null);
      const response = await fetch(`${API_URL}/hairstyles`);
      const data = await response.json();
      
      if (data.success) {
        setHairstyles(Array.isArray(data.data) ? data.data : data.data?.hairstyles ?? []);
      } else {
        setError('Impossible de charger les coiffures.');
      }
    } catch (error) {
      setError('Erreur de connexion. Vérifiez votre réseau.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHairstyles();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchHairstyles();
  };

  const renderHairstyleCard = ({ item }: { item: any }) => (
    <Card
      style={styles.hairstyleCard}
      onPress={() => console.log('Hairstyle selected:', item.name)}
    >
      <View style={styles.hairstyleImageContainer}>
        <AppImage uri={formatImageUrl(item.photo) || item.photo} style={styles.hairstyleImage} />
        <View style={styles.favorite}>
          <FavoriteButton itemId={item.id} itemType="hairstyle" size={18} />
        </View>
      </View>

      <View style={styles.hairstyleInfo}>
        <Text style={styles.hairstyleName} numberOfLines={2}>{item.name}</Text>
        {item.description ? (
          <Text style={styles.hairstyleDescription} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <View style={styles.hairstyleMeta}>
          {item.category ? <Badge label={item.category} tone="primary" /> : <View />}
          <View style={styles.durationContainer}>
            <Ionicons name="time-outline" size={14} color={ui.muted} />
            <Text style={type.caption}>{item.estimated_duration} min</Text>
          </View>
        </View>
      </View>
    </Card>
  );

  return (
    <Screen>
      <ScreenHeader title="Nos coiffures" onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <View style={styles.listContainer}>
          <ErrorBox message={error} onRetry={fetchHairstyles} />
        </View>
      ) : (
        <FlatList
          data={hairstyles}
          renderItem={renderHairstyleCard}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContainer}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[ui.primary]}
              tintColor={ui.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="cut-outline"
              title="Aucune coiffure disponible"
              text="Le catalogue sera bientôt enrichi."
            />
          }
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  listContainer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  row: { justifyContent: 'space-between' },
  hairstyleCard: {
    width: (width - 52) / 2,
    padding: 0,
    overflow: 'hidden',
    marginBottom: 12,
  },
  hairstyleImageContainer: { width: '100%', height: 130, backgroundColor: ui.surface },
  hairstyleImage: { width: '100%', height: '100%' },
  favorite: { position: 'absolute', top: 8, right: 8 },
  hairstyleInfo: { padding: 12, gap: 6 },
  hairstyleName: { fontSize: 15, fontWeight: '700', color: ui.ink },
  hairstyleDescription: { fontSize: 13, color: ui.muted, lineHeight: 18 },
  hairstyleMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 2 },
  durationContainer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});

export default HairstylesScreen;
