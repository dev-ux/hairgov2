import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Alert,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config/constants';
import { ui, radius, type } from '../theme/ui';
import { EmptyState, Loading, ErrorBox } from '../components/kit';

const { width } = Dimensions.get('window');
const GAP = 14;
const ITEM_WIDTH = (width - 20 * 2 - GAP) / 2; // 2 colonnes

interface Salon {
  id: string;
  name: string;
  address: string;
  description?: string;
  latitude: number;
  longitude: number;
  phone?: string;
  photos: string[];
  average_rating?: number;
}

// En-tête natif (titre défini dans le navigateur) : pas d'en-tête dans l'écran.
const CreateBookingScreen = ({ navigation }: any) => {
  const [salons, setSalons] = useState<Salon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSalons();
  }, []);

  const fetchSalons = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${API_URL}/salons`);
      const result = await response.json();

      if (result.success && result.data) {
        setSalons(result.data);
      } else {
        setError('Impossible de charger les salons.');
      }
    } catch (err) {
      console.error('Erreur API salons:', err);
      setError('Impossible de charger les salons.');
    } finally {
      setLoading(false);
    }
  };

  const handleSalonPress = (salon: Salon) => {
    Alert.alert(
      salon.name,
      'Que souhaitez-vous faire ?',
      [
        { text: 'Voir le salon', onPress: () => navigation.navigate('SalonDetail', { salonId: salon.id }) },
        { text: 'Réserver', onPress: () => navigation.navigate('BookingForm', {
          salon: {
            id: salon.id,
            name: salon.name,
            address: salon.address,
            latitude: salon.latitude,
            longitude: salon.longitude,
          }
        })},
        { text: 'Annuler', style: 'cancel' }
      ]
    );
  };

  const formatImageUrl = (photoUrl: string) => {
    if (!photoUrl) return null;

    // Photo locale (file://) : inaccessible depuis le serveur
    if (photoUrl.startsWith('file://')) return null;

    // URL complète
    if (photoUrl.startsWith('http')) return photoUrl;

    // URL de base pour les fichiers statiques (sans /api/v1)
    const baseUrl = API_URL.replace('/api/v1', '');

    // "photos-…" ou simple nom de fichier : dossier /uploads/photos/
    if (photoUrl.startsWith('photos-') || !photoUrl.includes('/')) {
      return `${baseUrl}/uploads/photos/${photoUrl}`;
    }

    return `${baseUrl}${photoUrl}`;
  };

  const renderSalonItem = ({ item }: { item: Salon }) => {
    const hasPhotos = item.photos && item.photos.length > 0;
    const imageUrl = hasPhotos ? formatImageUrl(item.photos[0]) : null;

    return (
      <TouchableOpacity
        style={styles.salonItem}
        activeOpacity={0.85}
        onPress={() => handleSalonPress(item)}
      >
        <AppImage uri={imageUrl} style={styles.salonImage} />

        <View style={styles.salonInfo}>
          <Text style={styles.salonName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.salonAddress} numberOfLines={2}>{item.address}</Text>

          {item.average_rating ? (
            <View style={styles.ratingContainer}>
              <Ionicons name="star" size={13} color={ui.star} />
              <Text style={styles.ratingText}>{item.average_rating.toFixed(1)}</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Loading full />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.listContainer}>
          <ErrorBox message={error} onRetry={fetchSalons} />
        </ScrollView>
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          data={salons}
          renderItem={renderSalonItem}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.listContainer}
          ListHeaderComponent={<Text style={styles.intro}>Choisissez un salon pour réserver.</Text>}
          ListEmptyComponent={
            <EmptyState icon="business-outline" title="Aucun salon disponible" text="Réessayez un peu plus tard." />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ui.white,
  },
  intro: {
    ...type.secondary,
    marginBottom: 14,
  },
  listContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  row: {
    justifyContent: 'space-between',
  },
  salonItem: {
    width: ITEM_WIDTH,
    backgroundColor: ui.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: ui.border,
    marginBottom: GAP,
    overflow: 'hidden',
  },
  salonImage: {
    width: '100%',
    height: 120,
    backgroundColor: ui.surface,
  },
  salonInfo: {
    padding: 12,
  },
  salonName: {
    ...type.headline,
    marginBottom: 4,
  },
  salonAddress: {
    fontSize: 13,
    color: ui.muted,
    lineHeight: 18,
    minHeight: 36, // 2 lignes
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  ratingText: {
    fontSize: 13,
    color: ui.ink,
    fontWeight: '600',
  },
});

export default CreateBookingScreen;
