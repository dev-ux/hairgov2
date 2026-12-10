import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, Badge, BOOKING_STATUS, Loading, ErrorBox, EmptyState } from '../components/kit';
import { formatBookingPrice } from '../utils/price';

// Constants
const API_BASE_URL = 'https://hairgov2.onrender.com';

type HistoryScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'History'>;

interface Booking {
  id: string;
  client_name: string;
  client_phone: string;
  status: 'completed' | 'cancelled';
  service_fee: number;
  client_price?: number;
  scheduled_time: string;
  completed_at?: string;
  cancelled_at?: string;
  location_address: string;
  hairdresser: {
    id: string;
    user: {
      id: string;
      full_name: string;
      profile_photo?: string;
    };
  };
  hairstyle: {
    id: string;
    name: string;
    description?: string;
    photo?: string;
    category: string;
    estimated_duration: number;
  };
}

export const HistoryScreen = () => {
  const navigation = useNavigation<HistoryScreenNavigationProp>();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setError(null);
      
      // Récupérer le token depuis AsyncStorage
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        setError('Connectez-vous pour voir votre historique.');
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/v1/history/user`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (data.success) {
        setBookings(data.data.bookings || []);
      } else {
        setError(data.error?.message || 'Impossible de charger l’historique.');
      }
    } catch (err) {
      console.error('Error loading history:', err);
      setError('Erreur de connexion. Vérifiez votre réseau.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadHistory();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderBookingItem = ({ item }: { item: Booking }) => {
    const status = BOOKING_STATUS[item.status] ?? { label: item.status, tone: 'neutral' as const };
    return (
      <Card style={styles.bookingItem}>
        <View style={styles.bookingHeader}>
          <AppImage uri={item.hairdresser.user.profile_photo} style={styles.hairdresserAvatar} />
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>{item.hairdresser.user.full_name}</Text>
            <Text style={type.secondary} numberOfLines={1}>{item.hairstyle.name}</Text>
          </View>
          <Badge label={status.label} tone={status.tone} />
        </View>

        <View style={styles.separator} />

        <View style={styles.bookingDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={18} color={ui.muted} />
            <Text style={styles.detailText}>{formatDate(item.scheduled_time)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={18} color={ui.muted} />
            <Text style={styles.detailText} numberOfLines={1}>{item.location_address}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="time-outline" size={18} color={ui.muted} />
            <Text style={styles.detailText}>{item.hairstyle.estimated_duration} min</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="card-outline" size={18} color={ui.muted} />
            <Text style={[styles.detailText, styles.price]}>{formatBookingPrice(item.client_price)}</Text>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <Screen>
      <ScreenHeader title="Historique" onBack={() => navigation.goBack()} />

      {loading ? (
        <Loading full />
      ) : error ? (
        <View style={styles.listContainer}>
          <ErrorBox message={error} onRetry={loadHistory} />
        </View>
      ) : (
        <FlatList
          data={bookings}
          renderItem={renderBookingItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={ui.primary}
              colors={[ui.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="time-outline"
              title="Aucun historique pour le moment"
              text="Vos réservations terminées apparaîtront ici."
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
  bookingItem: {
    marginBottom: 14,
  },
  bookingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hairdresserAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ui.surface,
  },
  separator: {
    height: 1,
    backgroundColor: ui.border,
    marginVertical: 14,
  },
  bookingDetails: {
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailText: {
    flex: 1,
    fontSize: 14,
    color: ui.ink,
  },
  price: {
    fontWeight: '700',
  },
});
