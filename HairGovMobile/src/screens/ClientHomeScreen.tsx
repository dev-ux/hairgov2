import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ActivityIndicator,
  Dimensions, Linking, StatusBar, LayoutAnimation, Platform, UIManager, TextInput, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import AddressSheet from '../components/AddressSheet';
import {
  ClientPlace, BookingWhen, getClientPlace, setClientPlace, getBookingWhen, setBookingWhen,
} from '../services/clientPlace';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { API_URL } from '../config/constants';
import { AppImage } from '../components/AppImage';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui } from '../theme/ui';
import HomeScreen from './HomeScreen';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

const { width } = Dimensions.get('window');
const GAP = 14;
const CARD_W = (width - 20 * 2 - GAP) / 2;
const SUPPORT_EMAIL = 'contact@scizz.ci';

interface Salon {
  id: string;
  name: string;
  address: string;
  photos: string[];
  average_rating?: number;
  latitude: string | number;
  longitude: string | number;
  distance?: number;
  hairdresser?: { id: string; full_name: string; profile_photo: string | null };
}

interface Hairdresser {
  id: string;
  profession?: string;
  average_rating?: number;
  user?: { full_name: string; profile_photo: string | null };
}

const normalize = (t?: string | null) =>
  (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FAQ = [
  {
    q: 'Comment fonctionne Scizz ?',
    a: 'Trouvez un salon ou un coiffeur près de chez vous, choisissez votre prestation et envoyez une demande de réservation. Le coiffeur la confirme et vous êtes prévenu par notification.',
  },
  {
    q: 'Les coiffeurs sont-ils vérifiés ?',
    a: "Oui. Chaque inscription de coiffeur est examinée par l'équipe Scizz avant d'apparaître dans l'application.",
  },
  {
    q: 'Puis-je annuler un rendez-vous ?',
    a: "Oui, depuis l'onglet Rendez-vous. Pensez à prévenir le plus tôt possible pour libérer le créneau.",
  },
  {
    q: 'Un coiffeur peut-il venir chez moi ?',
    a: 'Oui, certains coiffeurs se déplacent à domicile. Choisissez « À domicile » sur la fiche du coiffeur pour réserver.',
  },
];

const imageUrl = (url?: string | null) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const base = API_URL.replace('/api/v1', '');
  const clean = url.replace(/[{}"']/g, '').trim();
  if (clean.startsWith('/uploads/')) return `${base}${clean}`;
  return `${base}/uploads/photos/${clean.split('/').pop()}`;
};

const distanceKm = (a: { latitude: number; longitude: number }, lat: number, lng: number) => {
  const R = 6371;
  const dLat = ((lat - a.latitude) * Math.PI) / 180;
  const dLng = ((lng - a.longitude) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.latitude * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const initials = (name?: string) =>
  (name || 'S').split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

export default function ClientHomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();

  const [userType, setUserType] = useState<string | null>(null);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [address, setAddress] = useState<string | null>(null); // adresse issue du GPS
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState<ClientPlace | null>(null); // adresse choisie dans la feuille « Adresse »
  const [when, setWhen] = useState<BookingWhen>('later');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [hairdressers, setHairdressers] = useState<Hairdresser[] | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('userData')
      .then((raw) => setUserType(raw ? JSON.parse(raw)?.user_type ?? 'client' : 'client'))
      .catch(() => setUserType('client'));
  }, []);

  useEffect(() => {
    getClientPlace().then((p) => { if (p && p.source !== 'gps') setPlace(p); });
    getBookingWhen().then(setWhen);
  }, []);

  /** Position GPS et adresse lisible ; null si la position est indisponible */
  const locate = useCallback(async (): Promise<ClientPlace | null> => {
    setLocating(true);
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
      setCoords(c);
      const [found] = await Location.reverseGeocodeAsync(c).catch(() => []);
      const street = found ? [found.streetNumber, found.street].filter(Boolean).join(' ') : '';
      const label = found ? [street || found.name, found.district || found.city].filter(Boolean).join(', ') : '';
      setAddress(label || 'Ma position');
      return { label: label || 'Ma position', ...c, source: 'gps' };
    } catch {
      setAddress(null);
      return null;
    } finally {
      setLocating(false);
    }
  }, []);

  // Depuis la feuille « Adresse » : autorisation si besoin, puis position actuelle
  const locateFromSheet = async (): Promise<ClientPlace | null> => {
    const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLocationGranted(false);
      if (!canAskAgain) Linking.openSettings();
      return null;
    }
    setLocationGranted(true);
    const found = await locate();
    if (!found) Alert.alert('Position indisponible', 'Impossible d’obtenir votre position. Recherchez votre adresse ou votre commune.');
    return found;
  };

  const choosePlace = (p: ClientPlace) => {
    setPlace(p.source === 'gps' ? null : p);
    setClientPlace(p);
  };

  const chooseWhen = (w: BookingWhen) => {
    setWhen(w);
    setBookingWhen(w);
  };

  useEffect(() => {
    Location.getForegroundPermissionsAsync().then(({ status }) => {
      const granted = status === 'granted';
      setLocationGranted(granted);
      if (granted) locate();
    });
  }, [locate]);

  const activateLocation = async () => {
    const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      setLocationGranted(true);
      locate();
    } else if (!canAskAgain) {
      Linking.openSettings();
    }
  };

  const fetchSalons = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(`${API_URL}/salons`);
      const data = await res.json();
      if (data?.success && Array.isArray(data.data)) setSalons(data.data);
      else setError('Impossible de charger les salons.');
    } catch {
      setError('Impossible de se connecter au serveur.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSalons(); }, [fetchSalons]);

  // Coiffeurs chargés au premier usage de la recherche
  const loadHairdressers = useCallback(async () => {
    if (hairdressers !== null) return;
    try {
      const res = await fetch(`${API_URL}/hairdressers?limit=50`);
      const data = await res.json();
      setHairdressers(Array.isArray(data?.data?.hairdressers) ? data.data.hairdressers : []);
    } catch {
      setHairdressers([]);
    }
  }, [hairdressers]);

  useEffect(() => {
    if (query.trim()) loadHairdressers();
  }, [query, loadHairdressers]);

  // Les administrateurs gardent l'ancien accueil (gestion des coiffures)
  if (userType === 'admin') return <HomeScreen />;

  // Point de référence : adresse choisie, sinon position GPS
  const origin = place ? { latitude: place.latitude, longitude: place.longitude } : coords;
  const headerAddress = place?.label
    ?? address
    ?? (locating ? 'Recherche de votre position…' : locationGranted ? 'Position non disponible' : 'Abidjan, Côte d’Ivoire');

  const nearby = salons
    .map((s) => {
      const lat = parseFloat(String(s.latitude));
      const lng = parseFloat(String(s.longitude));
      return origin && !isNaN(lat) && !isNaN(lng) ? { ...s, distance: distanceKm(origin, lat, lng) } : s;
    })
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
    .slice(0, 6);

  const q = normalize(query.trim());
  const searching = q.length > 0;
  const salonResults = searching
    ? salons.filter((s) => normalize(s.name).includes(q) || normalize(s.address).includes(q) || normalize(s.hairdresser?.full_name).includes(q))
    : [];
  const hairdresserResults = searching && hairdressers
    ? hairdressers.filter((h) => normalize(h.user?.full_name).includes(q) || normalize(h.profession).includes(q))
    : [];

  const toggleFaq = (i: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenFaq(openFaq === i ? null : i);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle={locationGranted === false ? 'light-content' : 'dark-content'} />

      {/* Bandeau géolocalisation */}
      {locationGranted === false ? (
        <View style={[styles.banner, { paddingTop: insets.top + 12 }]}>
          <Ionicons name="location-outline" size={26} color={ui.white} />
          <Text style={styles.bannerText}>
            Votre adresse est-elle à jour ? Activez la géolocalisation pour voir les coiffeurs autour de vous.
          </Text>
          <TouchableOpacity onPress={activateLocation} hitSlop={10}>
            <Text style={styles.bannerAction}>Activer</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ height: insets.top, backgroundColor: ui.white }} />
      )}

      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Adresse + recherche */}
        <View style={styles.header}>
          <Text style={styles.headerLabel}>{when === 'now' ? 'Dès que possible, près de' : 'Rendez-vous près de'}</Text>
          <TouchableOpacity style={styles.addressRow} onPress={() => setSheetOpen(true)} accessibilityLabel="Changer d’adresse">
            <Ionicons name="location-outline" size={22} color={ui.ink} />
            <Text style={styles.address} numberOfLines={1}>{headerAddress}</Text>
            <Ionicons name="chevron-down" size={20} color={ui.ink} />
          </TouchableOpacity>

          <View style={styles.search}>
            <Ionicons name="search" size={22} color={ui.ink} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              onFocus={loadHairdressers}
              placeholder="Rechercher un coiffeur, un salon…"
              placeholderTextColor={ui.muted}
              returnKeyType="search"
              autoCorrect={false}
              clearButtonMode="never"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={20} color={ui.muted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.divider} />

        {searching ? (
          <View style={styles.results}>
            <Text style={styles.resultsTitle}>Salons</Text>
            {loading ? <ActivityIndicator color={ui.primary} style={{ marginVertical: 16 }} /> : salonResults.length === 0 ? (
              <Text style={styles.noResult}>Aucun salon ne correspond à « {query.trim()} ».</Text>
            ) : salonResults.map((s) => (
              <TouchableOpacity key={s.id} style={styles.resultRow} activeOpacity={0.7} onPress={() => navigation.navigate('SalonDetail', { salonId: s.id })}>
                <AppImage uri={imageUrl(s.photos?.[0])} style={styles.resultImage} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultName} numberOfLines={1}>{s.name}</Text>
                  <Text style={styles.resultMeta} numberOfLines={1}>{s.address}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={ui.muted} />
              </TouchableOpacity>
            ))}

            <Text style={[styles.resultsTitle, { marginTop: 26 }]}>Coiffeurs</Text>
            {hairdressers === null ? <ActivityIndicator color={ui.primary} style={{ marginVertical: 16 }} /> : hairdresserResults.length === 0 ? (
              <Text style={styles.noResult}>Aucun coiffeur ne correspond à « {query.trim()} ».</Text>
            ) : hairdresserResults.map((h) => {
              const photo = imageUrl(h.user?.profile_photo);
              return (
                <TouchableOpacity key={h.id} style={styles.resultRow} activeOpacity={0.7} onPress={() => navigation.navigate('BarberDetail', { barberId: String(h.id) })}>
                  {photo ? (
                    <Image source={{ uri: photo }} style={[styles.resultImage, { borderRadius: 28 }]} />
                  ) : (
                    <View style={[styles.resultImage, styles.avatarFallback, { borderRadius: 28 }]}>
                      <Text style={styles.avatarText}>{initials(h.user?.full_name)}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName} numberOfLines={1}>{h.user?.full_name ?? 'Coiffeur'}</Text>
                    <Text style={styles.resultMeta} numberOfLines={1}>
                      {h.profession ?? 'Coiffeur'}{h.average_rating ? `  •  ★ ${Number(h.average_rating).toFixed(1)}` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={ui.muted} />
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (<>
        {/* Salons à proximité */}
        <Text style={styles.sectionTitle}>Salons à proximité</Text>
        {loading ? (
          <ActivityIndicator color={ui.primary} style={{ marginVertical: 40 }} />
        ) : error ? (
          <TouchableOpacity style={styles.errorBox} onPress={() => { setLoading(true); fetchSalons(); }}>
            <Text style={styles.errorText}>{error}</Text>
            <Text style={styles.retry}>Réessayer</Text>
          </TouchableOpacity>
        ) : nearby.length === 0 ? (
          <Text style={styles.empty}>Aucun salon disponible pour le moment.</Text>
        ) : (
          <View style={styles.grid}>
            {nearby.map((s) => {
              const avatar = imageUrl(s.hairdresser?.profile_photo);
              return (
                <TouchableOpacity
                  key={s.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('SalonDetail', { salonId: s.id })}
                >
                  <View>
                    <AppImage uri={imageUrl(s.photos?.[0])} style={styles.cardImage} />
                    <FavoriteButton itemId={s.id} itemType="salon" size={22} onPhoto style={styles.cardFav} />
                  </View>
                  <View style={styles.cardInfo}>
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={styles.avatar} />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback]}>
                        <Text style={styles.avatarText}>{initials(s.hairdresser?.full_name || s.name)}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardName} numberOfLines={1}>{s.name}</Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>
                        {s.distance !== undefined ? `${s.distance < 10 ? s.distance.toFixed(1) : Math.round(s.distance)} km  •  ` : ''}
                        <Ionicons name="star" size={12} color={ui.ink} /> {Number(s.average_rating || 0).toFixed(1)}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <TouchableOpacity style={styles.allButton} activeOpacity={0.85} onPress={() => navigation.navigate('AllSalons')}>
          <Text style={styles.allButtonText}>Voir tous les salons</Text>
          <Ionicons name="arrow-forward" size={20} color={ui.white} />
        </TouchableOpacity>

        <View style={styles.divider} />

        {/* FAQ */}
        <Text style={styles.sectionTitle}>On répond à vos questions</Text>
        <View style={styles.faq}>
          {FAQ.map((item, i) => (
            <View key={item.q} style={i > 0 && styles.faqSeparator}>
              <TouchableOpacity style={styles.faqRow} onPress={() => toggleFaq(i)} activeOpacity={0.7}>
                <Text style={styles.faqQuestion}>{item.q}</Text>
                <Ionicons name={openFaq === i ? 'chevron-up' : 'chevron-down'} size={22} color={ui.ink} />
              </TouchableOpacity>
              {openFaq === i && <Text style={styles.faqAnswer}>{item.a}</Text>}
            </View>
          ))}
        </View>

        {/* Support */}
        <View style={styles.supportCard}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="chatbubble-ellipses-outline" size={26} color={ui.white} />
            <Text style={styles.supportTitle}>Support client</Text>
          </View>
          <Text style={styles.supportText}>Un problème ? Une question ? L’équipe Scizz est là pour vous aider !</Text>
          <TouchableOpacity
            style={styles.supportButton}
            activeOpacity={0.85}
            onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Support Scizz')}`)}
          >
            <Text style={styles.supportButtonText}>Contacter Scizz</Text>
          </TouchableOpacity>
        </View>

        {/* Devenir pro */}
        <View style={styles.proCard}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="cut-outline" size={26} color={ui.primary} />
            <Text style={styles.proTitle}>Vous êtes coiffeur ?</Text>
          </View>
          <Text style={styles.proText}>Rejoignez Scizz et recevez des réservations de clients près de chez vous.</Text>
          <TouchableOpacity
            style={styles.proButton}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ProIntro')}
          >
            <Text style={styles.proButtonText}>Passer au mode pro</Text>
          </TouchableOpacity>
        </View>
        </>)}
      </ScrollView>

      <AddressSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        gpsLabel={address}
        locationGranted={locationGranted}
        locating={locating}
        onUseGps={locateFromSheet}
        selected={place ?? (address && coords ? { label: address, ...coords, source: 'gps' } : null)}
        onSelect={choosePlace}
        when={when}
        onWhenChange={chooseWhen}
        onOpenMap={() => navigation.navigate('Map')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },

  banner: {
    backgroundColor: ui.ink, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 18, paddingBottom: 16, gap: 14,
  },
  bannerText: { flex: 1, color: ui.white, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  bannerAction: { color: ui.primaryOnDark, fontSize: 17, fontWeight: '800' },

  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20 },
  headerLabel: { fontSize: 15, color: ui.muted, marginBottom: 6 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  address: { flexShrink: 1, fontSize: 19, fontWeight: '700', color: ui.ink },
  search: {
    marginTop: 18, height: 54, borderRadius: 27, backgroundColor: ui.surface,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink, height: '100%' },

  results: { paddingHorizontal: 20, paddingTop: 16 },
  resultsTitle: { fontSize: 20, fontWeight: '800', color: ui.ink, marginBottom: 10 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  resultImage: { width: 56, height: 56, borderRadius: 14, backgroundColor: ui.surface },
  resultName: { fontSize: 16, fontWeight: '700', color: ui.ink },
  resultMeta: { fontSize: 14, color: ui.muted, marginTop: 2 },
  noResult: { fontSize: 15, color: ui.muted, paddingVertical: 6 },

  divider: { height: 1, backgroundColor: ui.border, marginVertical: 8 },
  sectionTitle: { fontSize: 24, fontWeight: '800', color: ui.ink, paddingHorizontal: 20, marginTop: 22, marginBottom: 18, letterSpacing: -0.3 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: GAP },
  card: { width: CARD_W, marginBottom: 10 },
  cardImage: { width: CARD_W, height: CARD_W, borderRadius: 18, backgroundColor: ui.surface },
  cardFav: { position: 'absolute', top: 8, right: 8 },
  cardInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  avatarFallback: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ui.primary, fontWeight: '800', fontSize: 12 },
  cardName: { fontSize: 16, fontWeight: '700', color: ui.ink },
  cardMeta: { fontSize: 13, color: ui.muted, marginTop: 2 },

  errorBox: { marginHorizontal: 20, padding: 18, borderRadius: 16, backgroundColor: ui.surface, alignItems: 'center' },
  errorText: { color: ui.muted, fontSize: 14 },
  retry: { color: ui.primary, fontWeight: '700', marginTop: 6 },
  empty: { color: ui.muted, paddingHorizontal: 20, fontSize: 15 },

  allButton: {
    alignSelf: 'center', marginTop: 18, marginBottom: 22, height: 54, borderRadius: 27,
    backgroundColor: ui.ink, paddingHorizontal: 30, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  allButtonText: { color: ui.white, fontSize: 17, fontWeight: '700' },

  faq: { marginHorizontal: 20, borderRadius: 20, backgroundColor: ui.surface, overflow: 'hidden' },
  faqSeparator: { borderTopWidth: 1, borderTopColor: ui.disabled },
  faqRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 20, gap: 12 },
  faqQuestion: { flex: 1, fontSize: 16, fontWeight: '600', color: ui.ink, lineHeight: 22 },
  faqAnswer: { paddingHorizontal: 20, paddingBottom: 20, marginTop: -6, fontSize: 15, lineHeight: 22, color: ui.muted },

  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  supportCard: { marginHorizontal: 20, marginTop: 30, borderRadius: 22, backgroundColor: ui.ink, padding: 22 },
  supportTitle: { color: ui.white, fontSize: 22, fontWeight: '800' },
  supportText: { color: ui.onDarkMuted, fontSize: 16, lineHeight: 23, marginTop: 14 },
  supportButton: { marginTop: 22, height: 52, borderRadius: 26, backgroundColor: ui.inkSoft, alignItems: 'center', justifyContent: 'center' },
  supportButtonText: { color: ui.white, fontSize: 17, fontWeight: '700' },

  proCard: { marginHorizontal: 20, marginTop: 16, borderRadius: 22, backgroundColor: ui.surface, padding: 22 },
  proTitle: { color: ui.ink, fontSize: 22, fontWeight: '800' },
  proText: { color: ui.muted, fontSize: 16, lineHeight: 23, marginTop: 14 },
  proButton: { marginTop: 22, height: 52, borderRadius: 26, backgroundColor: ui.primary, alignItems: 'center', justifyContent: 'center' },
  proButtonText: { color: ui.white, fontSize: 17, fontWeight: '700' },
});
