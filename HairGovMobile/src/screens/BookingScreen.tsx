import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL, STORAGE_KEYS } from '../config/constants';
import { ui, type } from '../theme/ui';
import {
  Screen, ScreenHeader, Card, EmptyState, Loading, ErrorBox, Badge, BOOKING_STATUS,
} from '../components/kit';

interface Booking {
  id: string;
  client_name: string;
  client_phone: string;
  hairdresser: {
    id: string;
    full_name: string;
    profile_photo?: string;
  } | null;
  hairstyle: {
    id: string;
    name: string;
    description: string;
    estimated_duration: number;
    category: string;
  } | null;
  salon?: { name: string; address?: string } | null;
  service_type: string;
  service_fee: number;
  client_price: number;
  status: string;
  location_address: string;
  latitude: number;
  longitude: number;
  estimated_duration: number;
  scheduled_time: string;
  started_at?: string;
  completed_at?: string;
  cancelled_at?: string;
  cancellation_reason?: string;
  created_at: string;
  updated_at: string;
}

const statusOf = (s: string) => BOOKING_STATUS[s === 'started' ? 'in_progress' : s] ?? BOOKING_STATUS.pending;

const BookingScreen = ({ navigation }: any) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Récupérer les réservations depuis l'API
  useEffect(() => {
    fetchBookings();
  }, []);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await AsyncStorage.getItem(STORAGE_KEYS.USER_TOKEN);
      if (!token) {
        setError('Connectez-vous pour voir vos rendez-vous.');
        return;
      }

      const response = await fetch(`${API_URL}/bookings/client`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const result = await response.json();

      if (result.success && result.data) {
        setBookings(result.data.bookings ?? result.data);
      } else {
        setError('Impossible de charger vos rendez-vous.');
      }
    } catch (err) {
      console.error('Erreur API bookings:', err);
      setError('Impossible de charger vos rendez-vous.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderBookingItem = ({ item }: { item: Booking }) => {
    const status = statusOf(item.status);
    const provider = item.hairdresser?.full_name || item.salon?.name || 'Coiffeur';
    return (
      <Card style={styles.card}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>{provider}</Text>
            <Text style={[type.secondary, { marginTop: 2 }]} numberOfLines={1}>
              {item.hairstyle?.name || 'Prestation non précisée'}
            </Text>
          </View>
          <Badge label={status.label} tone={status.tone} />
        </View>
        <View style={styles.meta}>
          <Ionicons name="calendar-outline" size={16} color={ui.muted} />
          <Text style={styles.metaText}>{formatDate(item.scheduled_time)}</Text>
        </View>
      </Card>
    );
  };

  const header = (
    <ScreenHeader
      title="Mes rendez-vous"
      onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      right={
        <TouchableOpacity onPress={() => navigation.navigate('CreateBooking')} hitSlop={12}>
          <Ionicons name="add" size={28} color={ui.primary} />
        </TouchableOpacity>
      }
    />
  );

  if (loading && !refreshing) {
    return (
      <Screen>
        {header}
        <Loading full />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}

      {error ? (
        <View style={styles.list}>
          <ErrorBox message={error} onRetry={fetchBookings} />
        </View>
      ) : (
        <FlatList
          data={bookings}
          renderItem={renderBookingItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          ListEmptyComponent={
            <EmptyState
              icon="calendar-outline"
              title="Aucun rendez-vous"
              text="Prenez rendez-vous dès maintenant."
              action="Réserver"
              onAction={() => navigation.navigate('CreateBooking')}
            />
          }
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  list: { padding: 20, paddingTop: 8 },
  card: { marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  metaText: { fontSize: 14, color: ui.muted },
});

export default BookingScreen;
