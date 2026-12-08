import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParamList } from '../navigation/AppNavigator';
import { API_URL } from '../config/constants';
import {
  Screen, ScreenHeader, Button, TextField, Card, SectionTitle, EmptyState, Loading, Chip,
} from '../components/kit';
import { ui, radius, type } from '../theme/ui';

type RouteProps = RouteProp<RootStackParamList, 'HairdresserBooking'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

interface Hairstyle {
  id: string;
  name: string;
  category: string;
  estimated_duration: number;
  price?: number;
}

const SERVICE_FEE = 500;
const PRICE_PER_MIN = 200;

const formatPrice = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

export default function HairdresserBookingScreen() {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { hairdresserId, hairdresserName, serviceType: initialServiceType } = route.params;

  const [hairstyles, setHairstyles] = useState<Hairstyle[]>([]);
  const [loadingHairstyles, setLoadingHairstyles] = useState(true);
  const [selectedHairstyle, setSelectedHairstyle] = useState<Hairstyle | null>(null);
  const [serviceType, setServiceType] = useState<'home' | 'salon'>(initialServiceType ?? 'salon');
  const [address, setAddress] = useState('');
  const [scheduledTime, setScheduledTime] = useState(new Date(Date.now() + 3600000));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientId, setClientId] = useState<string | null>(null);

  useEffect(() => {
    fetchHairstyles();
    loadClientData();
  }, []);

  const loadClientData = async () => {
    try {
      const raw = await AsyncStorage.getItem('userData');
      if (raw) {
        const u = JSON.parse(raw);
        setClientName(u.full_name || '');
        setClientPhone(u.phone || '');
        setClientId(u.id || null);
      }
    } catch { /* silent */ }
  };

  const fetchHairstyles = async () => {
    try {
      const response = await fetch(`${API_URL}/hairstyles`);
      const result = await response.json();
      if (result.success && result.data) {
        const list = Array.isArray(result.data.hairstyles)
          ? result.data.hairstyles
          : Array.isArray(result.data)
          ? result.data
          : [];
        setHairstyles(list);
      }
    } catch {
      Alert.alert('Erreur', 'Impossible de charger les prestations.');
    } finally {
      setLoadingHairstyles(false);
    }
  };

  const handleDateChange = (_: any, date?: Date) => {
    setShowDatePicker(false);
    if (date) setScheduledTime(date);
  };

  const formatDate = (date: Date) =>
    date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });

  const estimatedPrice = selectedHairstyle
    ? selectedHairstyle.estimated_duration * PRICE_PER_MIN
    : 0;

  const handleSubmit = async () => {
    if (!selectedHairstyle) {
      Alert.alert('Prestation requise', 'Veuillez choisir une prestation.');
      return;
    }
    if (serviceType === 'home' && !address.trim()) {
      Alert.alert('Adresse requise', 'Veuillez indiquer votre adresse pour une prestation à domicile.');
      return;
    }

    try {
      setSubmitting(true);

      if (!clientName || !clientPhone) {
        Alert.alert('Connexion requise', 'Veuillez vous connecter pour réserver.');
        navigation.navigate('Login');
        return;
      }

      const bookingData = {
        hairdresser_id: hairdresserId,
        client_id: clientId,
        client_name: clientName,
        client_phone: clientPhone,
        hairstyle_id: selectedHairstyle.id,
        service_type: serviceType,
        scheduled_time: scheduledTime.toISOString(),
        location_address: serviceType === 'home' ? address : `Salon de ${hairdresserName}`,
        latitude: 5.3486,
        longitude: -4.0082,
        client_price: estimatedPrice,
        service_fee: SERVICE_FEE,
        estimated_duration: selectedHairstyle.estimated_duration,
      };

      const response = await fetch(`${API_URL}/bookings/public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (result.success) {
        setShowSuccess(true);
      } else {
        Alert.alert('Erreur', result.message || 'Impossible de créer la réservation.');
      }
    } catch {
      Alert.alert('Erreur', 'Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <View>
      <ScreenHeader title="Réserver" onBack={() => navigation.goBack()} />
      <Text style={[type.secondary, styles.subtitle]} numberOfLines={1}>{hairdresserName}</Text>
    </View>
  );

  if (loadingHairstyles) {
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

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Type de prestation */}
        <SectionTitle title="Où ?" />
        <View style={styles.typeRow}>
          <Chip
            label="En salon"
            icon="business-outline"
            active={serviceType === 'salon'}
            onPress={() => setServiceType('salon')}
          />
          <Chip
            label="À domicile"
            icon="home-outline"
            active={serviceType === 'home'}
            onPress={() => setServiceType('home')}
          />
        </View>

        {serviceType === 'home' && (
          <View style={{ marginTop: 16 }}>
            <TextField
              label="Votre adresse"
              icon="location-outline"
              value={address}
              onChangeText={setAddress}
              placeholder="Ex. : Cocody, rue des Jardins, Abidjan"
            />
          </View>
        )}

        {/* Prestation */}
        <SectionTitle title="Prestation" />
        {hairstyles.length === 0 ? (
          <EmptyState icon="cut-outline" title="Aucune prestation disponible" text="Veuillez réessayer plus tard." />
        ) : (
          <View style={{ gap: 10 }}>
            {hairstyles.map((h) => {
              const active = selectedHairstyle?.id === h.id;
              return (
                <Card
                  key={h.id}
                  style={[styles.serviceCard, active && styles.serviceCardActive]}
                  onPress={() => setSelectedHairstyle(h)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={type.headline}>{h.name}</Text>
                    {h.category ? <Text style={[type.secondary, { marginTop: 2 }]}>{h.category}</Text> : null}
                    <View style={styles.durationRow}>
                      <Ionicons name="time-outline" size={14} color={ui.muted} />
                      <Text style={type.caption}>{h.estimated_duration} min</Text>
                    </View>
                  </View>
                  <View style={styles.serviceRight}>
                    <Text style={[styles.servicePrice, active && { color: ui.primary }]}>
                      {formatPrice(h.estimated_duration * PRICE_PER_MIN)}
                    </Text>
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={active ? ui.primary : ui.border}
                    />
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* Date et heure */}
        <SectionTitle title="Date et heure" />
        <TouchableOpacity style={styles.dateRow} onPress={() => setShowDatePicker(true)} activeOpacity={0.8}>
          <Ionicons name="calendar-outline" size={20} color={ui.ink} />
          <Text style={styles.dateText}>{formatDate(scheduledTime)}</Text>
          <Ionicons name="chevron-forward" size={20} color={ui.muted} />
        </TouchableOpacity>

        {/* Récapitulatif */}
        {selectedHairstyle && (
          <>
            <SectionTitle title="Récapitulatif" />
            <Card>
              <SummaryRow label="Coiffeur" value={hairdresserName} />
              <SummaryRow label="Prestation" value={selectedHairstyle.name} />
              <SummaryRow label="Lieu" value={serviceType === 'home' ? 'À domicile' : 'En salon'} />
              <SummaryRow label="Durée estimée" value={`${selectedHairstyle.estimated_duration} min`} />
              <View style={styles.summarySep} />
              <SummaryRow label="Prix de la prestation" value={formatPrice(estimatedPrice)} />
              <SummaryRow label="Frais de service" value={formatPrice(SERVICE_FEE)} />
              <View style={[styles.summaryRow, { marginBottom: 0, marginTop: 4 }]}>
                <Text style={type.headline}>Total</Text>
                <Text style={styles.summaryTotal}>{formatPrice(estimatedPrice + SERVICE_FEE)}</Text>
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Button
          label="Confirmer la réservation"
          onPress={handleSubmit}
          loading={submitting}
          disabled={!selectedHairstyle}
        />
      </SafeAreaView>

      {showDatePicker && (
        <DateTimePicker
          value={scheduledTime}
          mode="datetime"
          display="default"
          onChange={handleDateChange}
          minimumDate={new Date()}
        />
      )}

      {/* Confirmation */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.successModal}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={40} color={ui.success} />
            </View>
            <Text style={[type.title, { textAlign: 'center' }]}>Demande envoyée</Text>
            <Text style={[type.secondary, styles.successText]}>
              Votre demande a été envoyée à {hairdresserName}. Vous serez prévenu dès qu’elle sera confirmée.
            </Text>
            <Button
              label="Voir mes rendez-vous"
              onPress={() => {
                setShowSuccess(false);
                navigation.navigate('Bookings');
              }}
              style={{ alignSelf: 'stretch' }}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const SummaryRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.summaryRow}>
    <Text style={type.secondary}>{label}</Text>
    <Text style={styles.summaryValue} numberOfLines={1}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  subtitle: { textAlign: 'center', marginTop: -8, marginBottom: 4, paddingHorizontal: 60 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },

  typeRow: { flexDirection: 'row', gap: 10 },

  serviceCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  serviceCardActive: { borderColor: ui.primary, backgroundColor: ui.primarySoft },
  durationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  serviceRight: { alignItems: 'flex-end', gap: 8 },
  servicePrice: { fontSize: 15, fontWeight: '700', color: ui.ink },

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 56,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: ui.surface,
  },
  dateText: { flex: 1, fontSize: 16, color: ui.ink, textTransform: 'capitalize' },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 10 },
  summaryValue: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: ui.ink, textAlign: 'right' },
  summarySep: { height: 1, backgroundColor: ui.border, marginVertical: 6 },
  summaryTotal: { fontSize: 18, fontWeight: '800', color: ui.primary },

  footer: {
    backgroundColor: ui.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: ui.border,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(31,29,43,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  successModal: {
    backgroundColor: ui.white,
    borderRadius: radius.lg,
    padding: 28,
    alignItems: 'center',
    width: '100%',
  },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: ui.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successText: { textAlign: 'center', marginTop: 10, marginBottom: 24 },
});
