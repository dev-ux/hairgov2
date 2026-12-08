import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { acceptBooking, startBooking, completeBooking } from '../services/hairdresser.service';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config/constants';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, Badge, BOOKING_STATUS } from '../components/kit';

interface ReservationDetail {
  id: string;
  clientName: string;
  clientAvatar?: string;
  hairstyleName?: string;
  description: string;
  price: string;
  locationPreference: 'domicile' | 'salon';
  clientCoordinates?: {
    latitude: number;
    longitude: number;
    address: string;
  };
  phoneNumber?: string;
  status?: string;
  date?: string;
  time?: string;
}

interface Props {
  route: {
    params: {
      reservation: ReservationDetail;
    };
  };
}

export default function ReservationDetailScreen({ route }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { reservation: initialReservation } = route.params;
  const [reservation, setReservation] = useState(initialReservation);
  const [loading, setLoading] = useState(false);

  const statusConfig = BOOKING_STATUS[reservation.status || 'pending'] ?? { label: reservation.status ?? '', tone: 'neutral' as const };

  const handleCall = () => {
    if (reservation.phoneNumber) {
      Linking.openURL(`tel:${reservation.phoneNumber}`);
    }
  };

  const handleAcceptBooking = async () => {
    Alert.alert(
      'Accepter la réservation',
      'Voulez-vous accepter cette réservation ?',
      [
        { text: 'Retour', style: 'cancel' },
        {
          text: 'Accepter',
          onPress: async () => {
            try {
              setLoading(true);
              const response = await acceptBooking(reservation.id);
              if (response.success) {
                setReservation(prev => ({ ...prev, status: 'accepted' }));
                Alert.alert('Réservation acceptée', 'Le client a été notifié.');
              }
            } catch (error: any) {
              Alert.alert('Erreur', error?.message || 'Impossible d’accepter la réservation.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleStartBooking = async () => {
    Alert.alert(
      'Démarrer la prestation',
      'Voulez-vous démarrer la prestation ?',
      [
        { text: 'Retour', style: 'cancel' },
        {
          text: 'Démarrer',
          onPress: async () => {
            try {
              setLoading(true);
              const response = await startBooking(reservation.id);
              if (response.success) {
                setReservation(prev => ({ ...prev, status: 'in_progress' }));
                Alert.alert('Prestation démarrée', 'La prestation est maintenant en cours.');
              }
            } catch (error: any) {
              Alert.alert('Erreur', error?.message || 'Impossible de démarrer la prestation.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleCompleteBooking = async () => {
    Alert.alert(
      'Terminer la prestation',
      'Voulez-vous terminer la prestation ?',
      [
        { text: 'Retour', style: 'cancel' },
        {
          text: 'Terminer',
          onPress: async () => {
            try {
              setLoading(true);
              const response = await completeBooking(reservation.id);
              if (response.success) {
                setReservation(prev => ({ ...prev, status: 'completed' }));
                Alert.alert(
                  'Prestation terminée',
                  'Le client sera invité à vous laisser un avis.',
                  [{ text: 'OK', onPress: () => navigation.goBack() }]
                );
              }
            } catch (error: any) {
              Alert.alert('Erreur', error?.message || 'Impossible de terminer la prestation.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleCancelReservation = async () => {
    Alert.alert(
      'Annuler la réservation',
      'Voulez-vous vraiment annuler cette réservation ?',
      [
        { text: 'Retour', style: 'cancel' },
        {
          text: 'Annuler la réservation',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              const token = await AsyncStorage.getItem('userToken');
              const response = await fetch(`${API_URL}/bookings/${reservation.id}/cancel`, {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
              });
              const result = await response.json();
              if (result.success) {
                Alert.alert('Réservation annulée', 'La réservation a été annulée.', [
                  { text: 'OK', onPress: () => navigation.goBack() },
                ]);
              } else {
                Alert.alert('Erreur', result.message || 'Impossible d’annuler la réservation.');
              }
            } catch {
              Alert.alert('Erreur', 'Vérifiez votre connexion et réessayez.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const detail = (icon: keyof typeof Ionicons.glyphMap, text: string) => (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={20} color={ui.primary} />
      <Text style={styles.detailText}>{text}</Text>
    </View>
  );

  const closed = reservation.status === 'completed' || reservation.status === 'cancelled' || reservation.status === 'rejected';

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title="Réservation" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Statut */}
        <Badge label={statusConfig.label} tone={statusConfig.tone} />

        {/* Client */}
        <Text style={styles.sectionTitle}>Client</Text>
        <Card>
          <View style={styles.clientRow}>
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person-outline" size={26} color={ui.primary} />
            </View>
            <View style={styles.clientInfo}>
              <Text style={styles.clientName}>{reservation.clientName}</Text>
              {reservation.phoneNumber && (
                <TouchableOpacity style={styles.phoneRow} onPress={handleCall}>
                  <Text style={styles.phoneText}>{reservation.phoneNumber}</Text>
                </TouchableOpacity>
              )}
            </View>
            {reservation.phoneNumber && (
              <TouchableOpacity style={styles.callBtn} onPress={handleCall} accessibilityLabel="Appeler le client">
                <Ionicons name="call" size={20} color={ui.white} />
              </TouchableOpacity>
            )}
          </View>
        </Card>

        {/* Prestation */}
        <Text style={styles.sectionTitle}>Prestation</Text>
        <Card>
          {detail('cut-outline', reservation.hairstyleName || reservation.description)}
          {detail('cash-outline', reservation.price)}
          {detail(
            reservation.locationPreference === 'domicile' ? 'home-outline' : 'storefront-outline',
            reservation.locationPreference === 'domicile' ? 'À domicile' : 'En salon',
          )}
          {reservation.clientCoordinates?.address
            ? detail('location-outline', reservation.clientCoordinates.address)
            : null}
          {reservation.date
            ? detail('calendar-outline', `${reservation.date}${reservation.time ? ` à ${reservation.time}` : ''}`)
            : null}
        </Card>

        {/* Actions selon statut */}
        <View style={styles.actions}>
          {reservation.status === 'pending' && (
            <Button
              label="Accepter la réservation"
              icon="checkmark-circle-outline"
              onPress={handleAcceptBooking}
              loading={loading}
            />
          )}

          {reservation.status === 'accepted' && (
            <Button
              label="Démarrer la prestation"
              icon="play-circle-outline"
              onPress={handleStartBooking}
              loading={loading}
            />
          )}

          {reservation.status === 'in_progress' && (
            <Button
              label="Terminer la prestation"
              icon="checkmark-done"
              variant="dark"
              onPress={handleCompleteBooking}
              loading={loading}
            />
          )}

          {(reservation.status === 'pending' || reservation.status === 'accepted') && (
            <Button
              label="Annuler la réservation"
              icon="close-circle-outline"
              variant="danger"
              onPress={handleCancelReservation}
              disabled={loading}
            />
          )}

          {closed && (
            <View style={styles.finalState}>
              <View style={[styles.finalIcon, { backgroundColor: reservation.status === 'completed' ? ui.successSoft : ui.dangerSoft }]}>
                <Ionicons
                  name={reservation.status === 'completed' ? 'checkmark' : 'close'}
                  size={30}
                  color={reservation.status === 'completed' ? ui.success : ui.danger}
                />
              </View>
              <Text style={type.headline}>
                {reservation.status === 'completed'
                  ? 'Prestation terminée'
                  : 'Réservation clôturée'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  sectionTitle: { ...type.section, marginTop: 26, marginBottom: 12 },
  clientRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: ui.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientInfo: { flex: 1 },
  clientName: { ...type.headline, fontSize: 17, marginBottom: 2 },
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  phoneText: { fontSize: 15, color: ui.primary, fontWeight: '600' },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ui.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8 },
  detailText: { ...type.body, flex: 1 },
  actions: { marginTop: 28, gap: 12 },
  finalState: { alignItems: 'center', paddingVertical: 20, gap: 10 },
  finalIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
