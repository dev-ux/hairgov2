import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { API_URL } from '../config/constants';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, Badge, Loading, ErrorBox, EmptyState } from '../components/kit';

interface Specialist {
  id: string;
  full_name: string;
  profession: string;
  experience_years: number;
  average_rating: number;
  total_jobs: number;
  profile_photo: string;
  salon_name?: string;
  salon_address?: string;
  is_available: boolean;
  price_range?: string;
  user?: {
    id: string;
    full_name: string;
    profile_photo?: string;
  };
}

const SpecialistsScreen = () => {
  const navigation = useNavigation();
  const [specialists, setSpecialists] = useState<Specialist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSpecialists();
  }, []); // Tableau vide pour n'exécuter qu'une seule fois

  const loadSpecialists = async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log('🔍 Debug: Chargement des spécialistes...');
      const response = await fetch(`${API_URL}/hairdressers?registration_status=approved`);
      const data = await response.json();
      
      
      // Accéder aux données dans data.data.hairdressers
      let hairdressers = [];
      if (data && data.success && data.data && Array.isArray(data.data.hairdressers)) {
        hairdressers = data.data.hairdressers.map((h: any) => {
          console.log('🔍 Mapping coiffeur:', {
            hairdresser_id: h.id,
            user_id: h.user?.id,
            full_name: h.user?.full_name || h.full_name || 'Nom inconnu'
          });
          
          return {
            id: h.id, // Utiliser directement l'ID du coiffeur
            full_name: h.user?.full_name || h.full_name || 'Nom inconnu',
            profession: h.profession || 'Coiffeur',
            average_rating: h.average_rating || 0,
            total_jobs: h.total_jobs || 0,
            profile_photo: h.user?.profile_photo || h.profile_photo || null,
            salon_name: h.salon_name || null,
            salon_address: h.salon_address || null,
            is_available: h.is_available !== undefined ? h.is_available : false,
            price_range: h.price_range !== undefined ? h.price_range : null,
            user: h.user
          };
        });
      } else {
        console.error('🔍 Debug - Structure de réponse inattendue:', data);
        setError('Impossible de charger les spécialistes.');
        return;
      }
      
      // Filtrer les coiffeurs avec une note >= 3.5
      const filteredSpecialists = hairdressers.filter((specialist: any) => 
        specialist.average_rating >= 3.5
      );
      console.log(`🔍 Debug: ${hairdressers.length} coiffeurs trouvés, ${filteredSpecialists.length} avec note >= 3.5`);
      console.log('🔍 IDs des coiffeurs filtrés:', filteredSpecialists.map((s: any) => ({ id: s.id, name: s.full_name })));
      setSpecialists(filteredSpecialists);
      
    } catch (err) {
      setError('Erreur de connexion. Vérifiez votre réseau.');
      console.error('Erreur lors du chargement des spécialistes:', err);
    } finally {
      setLoading(false);
    }
  };

  const renderSpecialist = ({ item }: { item: Specialist }) => (
    <Card
      style={styles.specialistCard}
      onPress={() => {
        console.log('Navigation vers BarberDetail avec ID:', item.id);
        navigation.navigate('BarberDetail' as any, { barberId: item.id });
      }}
    >
      <View>
        <AppImage uri={item.profile_photo} style={styles.specialistImage} />
        <View style={styles.availabilityBadge}>
          <Badge
            label={item.is_available ? 'Disponible' : 'Occupé'}
            tone={item.is_available ? 'success' : 'neutral'}
          />
        </View>
        <View style={styles.favoriteButtonContainer}>
          <FavoriteButton itemId={item.id} itemType="hairdresser" size={20} />
        </View>
      </View>

      <View style={styles.contentSection}>
        <View style={styles.nameRow}>
          <Text style={[type.headline, { flex: 1 }]} numberOfLines={1}>{item.full_name}</Text>
          <View style={styles.rating}>
            <Ionicons name="star" size={14} color={ui.star} />
            <Text style={styles.ratingText}>{item.average_rating.toFixed(1)}</Text>
          </View>
        </View>
        <Text style={type.secondary}>{item.profession}</Text>

        {item.salon_name && (
          <View style={styles.infoItem}>
            <Ionicons name="location-outline" size={16} color={ui.muted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.infoText} numberOfLines={1}>{item.salon_name}</Text>
              {item.salon_address && (
                <Text style={type.caption} numberOfLines={1}>{item.salon_address}</Text>
              )}
            </View>
          </View>
        )}

        {item.price_range && (
          <View style={styles.priceContainer}>
            <Ionicons name="pricetag-outline" size={14} color={ui.primary} />
            <Text style={styles.priceText}>{item.price_range}</Text>
          </View>
        )}
      </View>
    </Card>
  );

  return (
    <Screen>
      <ScreenHeader title="Spécialistes" onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <View style={styles.listContainer}>
          <ErrorBox message={error} onRetry={loadSpecialists} />
        </View>
      ) : (
        <FlatList
          data={specialists}
          renderItem={renderSpecialist}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title="Aucun spécialiste pour le moment"
              text="Les coiffeurs les mieux notés apparaîtront ici."
            />
          }
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  specialistCard: {
    padding: 0,
    overflow: 'hidden',
    marginBottom: 16,
  },
  specialistImage: {
    width: '100%',
    height: 180,
    backgroundColor: ui.surface,
  },
  availabilityBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  favoriteButtonContainer: {
    position: 'absolute',
    top: 10,
    right: 10,
  },
  contentSection: {
    padding: 16,
    gap: 6,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '700',
    color: ui.ink,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 4,
  },
  infoText: {
    fontSize: 14,
    color: ui.ink,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: ui.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    marginTop: 6,
  },
  priceText: {
    fontSize: 14,
    fontWeight: '700',
    color: ui.primary,
  },
});

export default SpecialistsScreen;
