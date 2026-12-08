import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { API_URL } from '../config/constants';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, Badge, Loading, ErrorBox, EmptyState } from '../components/kit';

interface Offer {
  id: string;
  title: string;
  description: string;
  discount: number;
  original_price: number;
  discounted_price: number;
  image?: string;
  salon_name: string;
  salon_address: string;
  end_date: string;
}

const SpecialOffersScreen = () => {
  const navigation = useNavigation();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSpecialOffers();
  }, []);

  const loadSpecialOffers = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${API_URL}/special-offers`);
      const data = await response.json();

      if (data.success) {
        setOffers(data.data);
      } else {
        setError('Impossible de charger les offres spéciales.');
      }
    } catch (err) {
      setError('Erreur de connexion. Vérifiez votre réseau.');
      console.error('Erreur lors du chargement des offres:', err);
    } finally {
      setLoading(false);
    }
  };

  const renderOffer = ({ item }: { item: Offer }) => (
    <Card style={styles.offerCard}>
      <AppImage uri={item.image} style={styles.offerImage} />
      <View style={styles.offerContent}>
        <Text style={type.headline}>{item.title}</Text>
        <Text style={[type.secondary, styles.offerDescription]} numberOfLines={2}>{item.description}</Text>

        <View style={styles.priceContainer}>
          <Text style={styles.discountedPrice}>{item.discounted_price} €</Text>
          <Text style={styles.originalPrice}>{item.original_price} €</Text>
          <Badge label={`-${item.discount} %`} tone="primary" />
        </View>

        <View style={styles.salonInfo}>
          <Ionicons name="location-outline" size={16} color={ui.muted} />
          <Text style={[type.secondary, { flex: 1 }]} numberOfLines={1}>{item.salon_name}</Text>
        </View>

        <Text style={type.caption}>
          Valable jusqu’au {new Date(item.end_date).toLocaleDateString('fr-FR')}
        </Text>
      </View>
    </Card>
  );

  return (
    <Screen>
      <ScreenHeader title="Offres spéciales" onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <View style={styles.listContainer}>
          <ErrorBox message={error} onRetry={loadSpecialOffers} />
        </View>
      ) : (
        <FlatList
          data={offers}
          renderItem={renderOffer}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyState
              icon="pricetag-outline"
              title="Aucune offre pour le moment"
              text="Revenez bientôt pour découvrir nos offres spéciales."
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
  offerCard: {
    padding: 0,
    overflow: 'hidden',
    marginBottom: 16,
  },
  offerImage: {
    width: '100%',
    height: 160,
    backgroundColor: ui.surface,
  },
  offerContent: {
    padding: 16,
    gap: 10,
  },
  offerDescription: {
    marginTop: -4,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  discountedPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: ui.ink,
  },
  originalPrice: {
    fontSize: 14,
    color: ui.muted,
    textDecorationLine: 'line-through',
  },
  salonInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});

export default SpecialOffersScreen;
