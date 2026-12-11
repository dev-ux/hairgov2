import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL, STORAGE_KEYS } from '../config/constants';
import { LoyaltyCardData, loyaltyService } from '../services/loyalty';
import { LoyaltyStampCard, RewardToggle } from '../components/LoyaltyStampCard';
import SlotPicker, { slotLabel } from '../components/SlotPicker';
import { BookingWhen, getBookingWhen, getClientPlace } from '../services/clientPlace';
import ServiceLocationPicker, {
  Coords, HomeService, NO_HOME_SERVICE, ServiceType, parseHomeService, resolveHomeCoords, travelFeeOf, formatFcfa,
} from '../components/ServiceLocationPicker';
import { ui, radius, type } from '../theme/ui';
import { Screen, Button, Card, TextField, SectionTitle, Loading, EmptyState } from '../components/kit';

interface RouteParams {
  salon: {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    hairdresser_id?: string;
  };
}

/** Prestation proposée : coiffure + prix (null = à confirmer) et durée */
interface Hairstyle {
  id: string; // id de la coiffure
  name: string;
  category?: string | null;
  estimated_duration: number;
  price: number | null;
}

const priceLabel = (p: number | null) => (p === null ? 'Prix à confirmer' : `${Math.round(p).toLocaleString('fr-FR')} FCFA`);

const BookingFormScreen = ({ navigation }: any) => {
  const route = useRoute();
  const { salon } = route.params as RouteParams;
  
  const [hairstyles, setHairstyles] = useState<Hairstyle[]>([]);
  const [fromMenu, setFromMenu] = useState(false);
  const [selectedHairstyle, setSelectedHairstyle] = useState<Hairstyle | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hairdresserId, setHairdresserId] = useState<string | null>(salon.hairdresser_id ?? null);
  const [slot, setSlot] = useState<string | null>(null);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [serviceType, setServiceType] = useState<ServiceType>('salon');
  const [homeService, setHomeService] = useState<HomeService>(NO_HOME_SERVICE);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const zone = homeService.zones.find((z) => z.id === zoneId) ?? null;
  const travelFee = travelFeeOf(homeService, zoneId) ?? 0;
  // Carte de fidélité chez le coiffeur du salon ; coupe offerte appliquée par défaut si disponible
  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCardData | null>(null);
  const [useReward, setUseReward] = useState(false);
  const rewardApplied = useReward && !!loyaltyCard && loyaltyCard.rewards_available > 0;
  useEffect(() => {
    if (!hairdresserId) return;
    loyaltyService.cardFor(hairdresserId).then((card) => {
      setLoyaltyCard(card);
      setUseReward(!!card && card.rewards_available > 0);
    });
  }, [hairdresserId]);

  // Adresse et moment choisis sur l'accueil : pré-remplissent l'adresse à domicile et le créneau
  const [when, setWhen] = useState<BookingWhen>('later');
  const [preferredCity, setPreferredCity] = useState<string | null>(null);
  useEffect(() => {
    getBookingWhen().then(setWhen);
    getClientPlace().then((p) => {
      if (!p) return;
      if (p.source !== 'commune') {
        setHomeAddress((a) => a || p.label);
        setHomeCoords((c) => c ?? { latitude: p.latitude, longitude: p.longitude });
      }
      if (p.cityId) setPreferredCity(p.cityId);
    });
  }, []);
  useEffect(() => {
    if (preferredCity && !zoneId && homeService.zones.some((z) => z.id === preferredCity)) setZoneId(preferredCity);
  }, [preferredCity, zoneId, homeService]);
  const [homeAddress, setHomeAddress] = useState('');
  const [homeCoords, setHomeCoords] = useState<Coords | null>(null);
  
  const [formData, setFormData] = useState({
    client_name: '',
    client_phone: '',
    location_address: salon.address,
    latitude: salon.latitude,
    longitude: salon.longitude,
  });

  // Client connecté : nom et téléphone repris de son compte, sans les ressaisir
  const [knownClient, setKnownClient] = useState(false);
  useEffect(() => {
    fetchHairstyles();
    (async () => {
      try {
        const [token, raw] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.USER_TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.USER_DATA),
        ]);
        const u = raw ? JSON.parse(raw) : null;
        if (!token || !u || u.user_type === 'guest') return;
        setFormData((prev) => ({
          ...prev,
          client_name: prev.client_name || u.full_name || '',
          client_phone: prev.client_phone || u.phone || '',
        }));
        setKnownClient(!!u.full_name?.trim() && !!u.phone?.trim());
      } catch { /* formulaire affiché */ }
    })();
  }, []);

  const fetchHairstyles = async () => {
    try {
      setLoading(true);
      
      // Carte (prix) du coiffeur qui tient le salon ; à défaut, catalogue général
      let ownerId = salon.hairdresser_id;
      if (!ownerId) {
        const salonRes = await fetch(`${API_URL}/salons/${salon.id}`).catch(() => null);
        const salonJson = salonRes?.ok ? await salonRes.json() : null;
        ownerId = salonJson?.data?.hairdresser_id ?? salonJson?.data?.salon?.hairdresser_id;
      }
      setHairdresserId(ownerId ?? null);
      if (ownerId) {
        const menuRes = await fetch(`${API_URL}/hairdressers/${ownerId}/services`).catch(() => null);
        const menu = menuRes?.ok ? await menuRes.json() : null;
        const services = menu?.data?.services ?? [];
        setHomeService(parseHomeService(menu?.data?.home_service));
        if (services.length > 0) {
          setFromMenu(true);
          setHairstyles(services.map((sv: any) => ({
            id: sv.hairstyle_id,
            name: sv.hairstyle?.name ?? 'Prestation',
            category: sv.hairstyle?.category,
            estimated_duration: sv.duration,
            price: Number(sv.price),
          })));
          return;
        }
      }

      const response = await fetch(`${API_URL}/hairstyles`);
      const result = await response.json();
      const list = Array.isArray(result?.data) ? result.data : result?.data?.hairstyles ?? [];
      setHairstyles(list.filter((h: any) => h.is_active !== false).map((h: any) => ({
        id: h.id,
        name: h.name,
        category: h.category,
        estimated_duration: h.estimated_duration,
        price: Number(h.price) > 0 ? Number(h.price) : null,
      })));
    } catch (err) {
      console.error('Erreur API hairstyles:', err);
      Alert.alert('Chargement impossible', 'Impossible de charger les prestations. Réessayez plus tard.');
    } finally {
      setLoading(false);
    }
  };

  const handleHairstyleSelect = (hairstyle: Hairstyle) => {
    setSelectedHairstyle(hairstyle);
    setSlot(null);
  };

  const handleSubmit = async () => {
    if (!formData.client_name.trim()) {
      Alert.alert('Nom requis', 'Veuillez saisir votre nom.');
      return;
    }
    
    if (!formData.client_phone.trim()) {
      Alert.alert('Téléphone requis', 'Veuillez saisir votre numéro de téléphone.');
      return;
    }
    
    if (!selectedHairstyle) {
      Alert.alert('Prestation requise', 'Veuillez choisir une prestation.');
      return;
    }

    if (!slot) {
      Alert.alert('Créneau requis', 'Veuillez choisir un jour et un horaire.');
      return;
    }

    const atHome = serviceType === 'home';
    if (atHome && homeService.zones.length > 0 && !zone) {
      Alert.alert('Commune requise', 'Choisissez votre commune parmi celles où le coiffeur se déplace.');
      return;
    }
    if (atHome && !homeAddress.trim()) {
      Alert.alert('Adresse requise', 'Indiquez l’adresse où le coiffeur doit venir.');
      return;
    }

    try {
      setSubmitting(true);

      const [token, userDataStr] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.USER_TOKEN),
        AsyncStorage.getItem(STORAGE_KEYS.USER_DATA),
      ]);
      const userData = userDataStr ? JSON.parse(userDataStr) : null;
      const clientId = userData?.id ?? null;

      let place = { address: formData.location_address, latitude: formData.latitude, longitude: formData.longitude };
      if (atHome) {
        const found = await resolveHomeCoords(homeAddress, homeCoords, zone?.name);
        if (!found) {
          Alert.alert('Adresse introuvable', 'Précisez votre adresse (quartier, commune) ou touchez « Utiliser ma position ».');
          return;
        }
        place = { address: homeAddress.trim(), ...found };
      }

      const bookingData = {
        client_name: formData.client_name,
        client_phone: formData.client_phone,
        hairdresser_id: hairdresserId,
        hairstyle_id: selectedHairstyle.id,
        service_type: serviceType,
        use_reward: rewardApplied,
        home_zone: atHome ? zoneId : undefined,
        scheduled_time: slot,
        location_address: place.address,
        latitude: place.latitude,
        longitude: place.longitude,
        salon_id: salon.id,
        client_id: clientId,
      };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const response = await fetch(`${API_URL}/bookings/public`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (result && result.success) {
        Alert.alert(
          'Demande envoyée',
          'Votre demande de rendez-vous a bien été envoyée.',
          [
            { 
              text: 'OK', 
              onPress: () => {
                try {
                  navigation.goBack();
                } catch (error) {
                  console.error('Navigation error:', error);
                }
              }
            }
          ]
        );
      } else {
        Alert.alert('Réservation impossible', result?.error?.message || result?.message || 'Impossible de créer le rendez-vous. Réessayez plus tard.');
        if (result?.error?.code === 'SLOT_UNAVAILABLE') {
          setSlot(null);
          setSlotsVersion((v) => v + 1);
        }
      }
    } catch (error) {
      console.error('Erreur création réservation:', error);
      Alert.alert('Réservation impossible', 'Impossible de créer le rendez-vous. Réessayez plus tard.');
    } finally {
      setSubmitting(false);
    }
  };

  // En-tête natif (titre défini dans le navigateur) : pas d'en-tête dans l'écran.
  if (loading) {
    return (
      <Screen edges={['bottom']}>
        <Loading full />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        keyboardShouldPersistTaps="handled"
      >
        {/* Salon */}
        <Card style={styles.salonCard}>
          <View style={styles.salonIcon}>
            <Ionicons name="storefront-outline" size={22} color={ui.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>{salon.name}</Text>
            <Text style={[type.secondary, { marginTop: 2 }]} numberOfLines={2}>{salon.address}</Text>
          </View>
        </Card>

        {/* Lieu */}
        {hairdresserId && (
          <>
            <SectionTitle title="Où ?" />
            <ServiceLocationPicker
              value={serviceType}
              onChange={setServiceType}
              homeService={homeService}
              address={homeAddress}
              coords={homeCoords}
              onAddressChange={(a, c) => { setHomeAddress(a); setHomeCoords(c); }}
              zoneId={zoneId}
              onZoneChange={setZoneId}
            />
          </>
        )}

        {/* Client : demandé seulement s'il n'est pas connu (invité, compte incomplet) */}
        {!knownClient && (<>
        <SectionTitle title="Vos informations" />
        <TextField
          label="Nom complet"
          icon="person-outline"
          value={formData.client_name}
          onChangeText={(text) => setFormData(prev => ({ ...prev, client_name: text }))}
          placeholder="Votre nom"
          autoCapitalize="words"
        />
        <TextField
          label="Téléphone"
          icon="call-outline"
          value={formData.client_phone}
          onChangeText={(text) => setFormData(prev => ({ ...prev, client_phone: text }))}
          placeholder="Votre numéro"
          keyboardType="phone-pad"
        />
        </>)}

        {/* Prestation */}
        <SectionTitle title="Choisir une prestation" />
        {!fromMenu && hairstyles.length > 0 && (
          <Text style={[type.secondary, { marginTop: -4, marginBottom: 12 }]}>
            Ce salon n’a pas encore publié ses tarifs : le prix sera confirmé sur place.
          </Text>
        )}
        {hairstyles.length === 0 ? (
          <EmptyState icon="cut-outline" title="Aucune prestation disponible" />
        ) : (
          hairstyles.map((hairstyle) => {
            const selected = selectedHairstyle?.id === hairstyle.id;
            return (
              <TouchableOpacity
                key={hairstyle.id}
                activeOpacity={0.85}
                style={[styles.hairstyleItem, selected && styles.selectedHairstyleItem]}
                onPress={() => handleHairstyleSelect(hairstyle)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={type.headline}>{hairstyle.name}</Text>
                  {hairstyle.category ? <Text style={[type.secondary, { marginTop: 2 }]}>{hairstyle.category}</Text> : null}
                  <Text style={styles.hairstyleDuration}>{`${hairstyle.estimated_duration} min · ${priceLabel(hairstyle.price)}`}</Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={selected ? ui.primary : ui.placeholder}
                />
              </TouchableOpacity>
            );
          })
        )}

        {/* Date et heure */}
        <SectionTitle title="Date et heure" />
        {selectedHairstyle && hairdresserId ? (
          <SlotPicker
            key={slotsVersion}
            hairdresserId={hairdresserId}
            hairstyleId={selectedHairstyle.id}
            value={slot}
            onChange={setSlot}
            autoPickEarliest={when === 'now'}
          />
        ) : (
          <Text style={type.secondary}>
            {selectedHairstyle ? 'Ce salon ne prend pas encore de réservation en ligne.' : 'Choisissez d’abord une prestation pour voir les créneaux disponibles.'}
          </Text>
        )}

        {/* Carte de fidélité */}
        {loyaltyCard && (loyaltyCard.enabled || loyaltyCard.rewards_available > 0) && (
          <>
            <SectionTitle title="Fidélité" />
            <LoyaltyStampCard card={loyaltyCard} compact />
            {loyaltyCard.rewards_available > 0 && <RewardToggle value={useReward} onChange={setUseReward} />}
          </>
        )}

        {/* Récapitulatif */}
        {selectedHairstyle && (
          <>
            <SectionTitle title="Récapitulatif" />
            <Card>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Salon</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{salon.name}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Prestation</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{selectedHairstyle.name}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Lieu</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{serviceType === 'home' ? 'À domicile' : 'En salon'}</Text>
              </View>
              {rewardApplied && (
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Prix de la prestation</Text>
                  <Text style={styles.summaryValue}>Offerte 🎁</Text>
                </View>
              )}
              {serviceType === 'home' && (
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Déplacement</Text>
                  <Text style={styles.summaryValue}>{travelFeeOf(homeService, zoneId) === null ? 'Selon votre commune' : travelFee > 0 ? formatFcfa(travelFee) : 'Offert'}</Text>
                </View>
              )}
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Rendez-vous</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{slot ? slotLabel(slot) : 'À choisir'}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Durée</Text>
                <Text style={styles.summaryValue}>{`${selectedHairstyle.estimated_duration} minutes`}</Text>
              </View>
              <View style={[styles.summaryItem, styles.summaryTotal]}>
                <Text style={styles.summaryLabel}>{serviceType === 'home' ? 'Total' : 'Prix'}</Text>
                <Text style={styles.summaryPrice}>
                  {rewardApplied
                    ? serviceType === 'home' && travelFee > 0 ? formatFcfa(travelFee) : 'Offert'
                    : selectedHairstyle.price === null
                    ? 'Prix à confirmer'
                    : priceLabel(selectedHairstyle.price + (serviceType === 'home' ? travelFee : 0))}
                </Text>
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Réserver" onPress={handleSubmit} loading={submitting} disabled={!selectedHairstyle || !slot} />
      </View>

    </Screen>
  );
};

const styles = StyleSheet.create({
  content: {
    flex: 1,
  },
  contentInner: {
    padding: 20,
    paddingBottom: 32,
  },
  salonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  salonIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ui.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hairstyleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: ui.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: ui.border,
    marginBottom: 10,
  },
  selectedHairstyleItem: {
    backgroundColor: ui.primarySoft,
    borderColor: ui.primary,
  },
  hairstyleDuration: {
    ...type.caption,
    marginTop: 4,
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingHorizontal: 20,
    backgroundColor: ui.surface,
    borderRadius: radius.pill,
  },
  dateText: {
    flex: 1,
    fontSize: 16,
    color: ui.ink,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  summaryTotal: {
    borderTopWidth: 1,
    borderTopColor: ui.border,
    marginTop: 6,
    paddingTop: 12,
  },
  summaryLabel: {
    fontSize: 14,
    color: ui.muted,
  },
  summaryValue: {
    flexShrink: 1,
    fontSize: 15,
    color: ui.ink,
    fontWeight: '600',
  },
  summaryPrice: {
    fontSize: 17,
    color: ui.primary,
    fontWeight: '800',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: ui.border,
    backgroundColor: ui.white,
  },
});

export default BookingFormScreen;
