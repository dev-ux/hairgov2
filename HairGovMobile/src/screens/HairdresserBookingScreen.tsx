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
import * as Location from 'expo-location';
import SlotPicker, { slotLabel } from '../components/SlotPicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParamList } from '../navigation/AppNavigator';
import { API_URL } from '../config/constants';
import {
  Screen, ScreenHeader, Button, TextField, Card, SectionTitle, EmptyState, Loading, Chip,
} from '../components/kit';
import { ui, radius, type } from '../theme/ui';

type RouteProps = RouteProp<RootStackParamList, 'HairdresserBooking'>;
type NavProps = NativeStackNavigationProp<RootStackParamList>;

/** Prestation proposée : coiffure + prix (null = à confirmer avec le coiffeur) et durée */
interface Offer {
  id: string; // id de la coiffure (hairstyle_id)
  name: string;
  category?: string | null;
  duration: number;
  price: number | null;
}

const formatPrice = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
const priceLabel = (p: number | null) => (p === null ? 'Prix à confirmer' : formatPrice(p));

type Coords = { latitude: number; longitude: number };

/** Adresse lisible à partir du géocodage inverse d'iOS / Android */
const formatPlace = (p: Location.LocationGeocodedAddress) =>
  [p.name && p.name !== p.street ? p.name : null, p.street, p.district, p.city]
    .filter((x, i, all): x is string => !!x && all.indexOf(x) === i)
    .join(', ');

export default function HairdresserBookingScreen() {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavProps>();
  const { hairdresserId, hairdresserName, serviceType: initialServiceType } = route.params;

  const [hairstyles, setHairstyles] = useState<Offer[]>([]);
  const [fromMenu, setFromMenu] = useState(false);
  const [loadingHairstyles, setLoadingHairstyles] = useState(true);
  const [selectedHairstyle, setSelectedHairstyle] = useState<Offer | null>(null);
  const [serviceType, setServiceType] = useState<'home' | 'salon'>(initialServiceType ?? 'salon');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<Coords | null>(null); // position de l'adresse à domicile
  const [locating, setLocating] = useState(false);
  const [homeOffered, setHomeOffered] = useState(false);
  const [travelFee, setTravelFee] = useState(0);
  const [slot, setSlot] = useState<string | null>(null);
  const [slotsVersion, setSlotsVersion] = useState(0); // force le rechargement des créneaux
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

  // Carte du coiffeur (ses prix) ; à défaut, catalogue général avec son prix indicatif
  const fetchHairstyles = async () => {
    try {
      const menuRes = await fetch(`${API_URL}/hairdressers/${hairdresserId}/services`);
      const menu = menuRes.ok ? await menuRes.json() : null;
      const services = menu?.data?.services ?? [];
      const home = menu?.data?.home_service;
      const offersHome = !!home?.offered;
      setHomeOffered(offersHome);
      setTravelFee(offersHome ? Number(home?.fee) || 0 : 0);
      if (!offersHome) setServiceType('salon');
      if (services.length > 0) {
        setFromMenu(true);
        setHairstyles(services.map((s: any) => ({
          id: s.hairstyle_id,
          name: s.hairstyle?.name ?? 'Prestation',
          category: s.hairstyle?.category,
          duration: s.duration,
          price: Number(s.price),
        })));
        return;
      }
      const response = await fetch(`${API_URL}/hairstyles`);
      const result = await response.json();
      const list = Array.isArray(result?.data?.hairstyles) ? result.data.hairstyles : Array.isArray(result?.data) ? result.data : [];
      setHairstyles(list.filter((h: any) => h.is_active !== false).map((h: any) => ({
        id: h.id,
        name: h.name,
        category: h.category,
        duration: h.estimated_duration,
        price: Number(h.price) > 0 ? Number(h.price) : null,
      })));
    } catch {
      Alert.alert('Erreur', 'Impossible de charger les prestations.');
    } finally {
      setLoadingHairstyles(false);
    }
  };


  const chooseHome = () => {
    if (homeOffered) {
      setServiceType('home');
      return;
    }
    Alert.alert('Pas de déplacement', `${hairdresserName} ne se déplace pas à domicile pour le moment. Vous pouvez réserver en salon.`);
  };

  const useMyPosition = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Localisation refusée', 'Autorisez la localisation dans les réglages, ou saisissez votre adresse.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setCoords(point);
      const [place] = await Location.reverseGeocodeAsync(point).catch(() => []);
      const label = place ? formatPlace(place) : '';
      setAddress(label || `Position GPS (${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)})`);
    } catch {
      Alert.alert('Position introuvable', 'Impossible d’obtenir votre position. Saisissez votre adresse.');
    } finally {
      setLocating(false);
    }
  };

  /** Coordonnées de l'adresse : position GPS si utilisée, sinon géocodage de l'adresse saisie */
  const resolveHomeCoords = async (): Promise<Coords | null> => {
    if (coords) return coords;
    try {
      const [hit] = await Location.geocodeAsync(`${address}, Côte d'Ivoire`);
      return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
    } catch {
      return null;
    }
  };

  const handleSubmit = async () => {
    if (!selectedHairstyle) {
      Alert.alert('Prestation requise', 'Veuillez choisir une prestation.');
      return;
    }
    if (!slot) {
      Alert.alert('Créneau requis', 'Veuillez choisir un jour et un horaire.');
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

      let point: Coords = { latitude: 5.3486, longitude: -4.0082 };
      if (serviceType === 'home') {
        const found = await resolveHomeCoords();
        if (!found) {
          Alert.alert('Adresse introuvable', 'Précisez votre adresse (quartier, commune) ou touchez « Utiliser ma position ».');
          return;
        }
        point = found;
      }

      const bookingData = {
        hairdresser_id: hairdresserId,
        client_id: clientId,
        client_name: clientName,
        client_phone: clientPhone,
        hairstyle_id: selectedHairstyle.id,
        service_type: serviceType,
        scheduled_time: slot,
        location_address: serviceType === 'home' ? address.trim() : `Salon de ${hairdresserName}`,
        latitude: point.latitude,
        longitude: point.longitude,
        // Prix et durée : fixés par le serveur à partir de la carte du coiffeur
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
        Alert.alert('Réservation impossible', result?.error?.message || result.message || 'Impossible de créer la réservation.');
        if (result?.error?.code === 'SLOT_UNAVAILABLE') {
          setSlot(null);
          setSlotsVersion((v) => v + 1);
        }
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
            onPress={chooseHome}
          />
        </View>
        {!homeOffered && (
          <Text style={[type.caption, { marginTop: 8 }]}>Ce coiffeur ne se déplace pas à domicile pour le moment.</Text>
        )}

        {serviceType === 'home' && (
          <View style={{ marginTop: 16 }}>
            <TextField
              label="Adresse où le coiffeur doit venir"
              icon="location-outline"
              value={address}
              onChangeText={(t) => { setAddress(t); setCoords(null); }}
              placeholder="Ex. : Cocody Angré, 8e tranche, villa 12"
            />
            <Button
              label={coords ? 'Position utilisée' : 'Utiliser ma position'}
              icon={coords ? 'checkmark-circle' : 'navigate-outline'}
              variant="soft"
              small
              loading={locating}
              onPress={useMyPosition}
              style={{ alignSelf: 'flex-start', marginTop: 10 }}
            />
            <Text style={[type.caption, { marginTop: 8 }]}>
              {travelFee > 0 ? `Frais de déplacement : ${formatPrice(travelFee)}.` : 'Déplacement offert par ce coiffeur.'}
            </Text>
          </View>
        )}

        {/* Prestation */}
        <SectionTitle title="Prestation" />
        {!fromMenu && hairstyles.length > 0 && (
          <Text style={[type.secondary, { marginTop: -4, marginBottom: 12 }]}>
            Ce coiffeur n’a pas encore publié ses tarifs : le prix sera confirmé avec lui.
          </Text>
        )}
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
                  onPress={() => { setSelectedHairstyle(h); setSlot(null); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={type.headline}>{h.name}</Text>
                    {h.category ? <Text style={[type.secondary, { marginTop: 2 }]}>{h.category}</Text> : null}
                    <View style={styles.durationRow}>
                      <Ionicons name="time-outline" size={14} color={ui.muted} />
                      <Text style={type.caption}>{h.duration} min</Text>
                    </View>
                  </View>
                  <View style={styles.serviceRight}>
                    <Text style={[styles.servicePrice, active && { color: ui.primary }]}>
                      {priceLabel(h.price)}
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
        {selectedHairstyle ? (
          <SlotPicker
            key={slotsVersion}
            hairdresserId={hairdresserId}
            hairstyleId={selectedHairstyle.id}
            value={slot}
            onChange={setSlot}
          />
        ) : (
          <Text style={type.secondary}>Choisissez d’abord une prestation pour voir les créneaux disponibles.</Text>
        )}

        {/* Récapitulatif */}
        {selectedHairstyle && (
          <>
            <SectionTitle title="Récapitulatif" />
            <Card>
              <SummaryRow label="Coiffeur" value={hairdresserName} />
              <SummaryRow label="Prestation" value={selectedHairstyle.name} />
              <SummaryRow label="Lieu" value={serviceType === 'home' ? 'À domicile' : 'En salon'} />
              <SummaryRow label="Rendez-vous" value={slot ? slotLabel(slot) : 'À choisir'} />
              <SummaryRow label="Durée estimée" value={`${selectedHairstyle.duration} min`} />
              {serviceType === 'home' && (
                <>
                  <SummaryRow label="Prix de la prestation" value={priceLabel(selectedHairstyle.price)} />
                  <SummaryRow label="Déplacement" value={travelFee > 0 ? formatPrice(travelFee) : 'Offert'} />
                </>
              )}
              <View style={styles.summarySep} />
              <View style={[styles.summaryRow, { marginBottom: 0, marginTop: 4 }]}>
                <Text style={type.headline}>Total</Text>
                <Text style={styles.summaryTotal}>
                  {selectedHairstyle.price === null
                    ? 'Prix à confirmer'
                    : formatPrice(selectedHairstyle.price + (serviceType === 'home' ? travelFee : 0))}
                </Text>
              </View>
              <Text style={[type.caption, { marginTop: 8 }]}>
                {serviceType === 'home'
                  ? 'Réglé directement au coiffeur, déplacement compris.'
                  : 'Réglé directement au coiffeur, sans frais supplémentaires.'}
              </Text>
            </Card>
          </>
        )}
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Button
          label="Confirmer la réservation"
          onPress={handleSubmit}
          loading={submitting}
          disabled={!selectedHairstyle || !slot}
        />
      </SafeAreaView>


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
