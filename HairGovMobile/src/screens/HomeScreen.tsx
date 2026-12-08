import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  FlatList,
  Dimensions,
  StatusBar,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { AppImage } from '../components/AppImage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { API_URL } from '../config/constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { ui, radius, type } from '../theme/ui';
import {
  Screen, Button, TextField, Card, SectionTitle, EmptyState, Loading, ErrorBox, Badge,
} from '../components/kit';

const { width } = Dimensions.get('window');
const PROMO_W = width - 40;

const formatImageUrl = (url: string) => {
  try {
    if (!url) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    let cleanUrl = url.replace(/[{}"']/g, '').trim();
    const baseUrl = API_URL.replace('/api/v1', '').replace(/\/$/, '');
    if (cleanUrl.startsWith('/uploads/')) return `${baseUrl}${cleanUrl}`;
    if (cleanUrl.startsWith('profiles-')) return `${baseUrl}/uploads/${cleanUrl}`;
    if (cleanUrl.startsWith('photos-')) return `${baseUrl}/uploads/photos/${cleanUrl}`;
    if (!cleanUrl.includes('/')) return `${baseUrl}/uploads/photos/${cleanUrl}`;
    const fileName = cleanUrl.split('/').pop();
    return `${baseUrl}/uploads/photos/${fileName}`;
  } catch {
    return null;
  }
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
};

const getInitials = (name: string) =>
  name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

const formatPrice = (price: number) => (price > 0 ? `${price} FCFA` : 'Prix sur demande');

export interface Hairstyle {
  id: string;
  name: string;
  photo: string;
  estimated_duration: number;
  price: number;
}

export interface Salon {
  id: string;
  name: string;
  address: string;
  photos: string[];
  average_rating: number;
  latitude: string | number;
  longitude: string | number;
  distance?: number;
  hairdresser: { id: string; full_name: string; profile_photo: string | null };
}

interface Trend {
  id: string;
  name: string;
  description: string;
  image: string;
  category: string;
  difficulty: string;
  duration: number;
  price_range: string;
  trending_score: number;
}

interface UserData { full_name: string; user_type?: string; }

interface Hairdresser {
  id: string;
  full_name: string;
  profile_photo: string | null;
  average_rating: number;
  total_jobs: number;
  is_available: boolean;
  profession: string;
}

const QUICK_SERVICES = [
  { label: 'Salons', icon: 'storefront-outline', route: 'AllSalons' },
  { label: 'Coiffeurs', icon: 'cut-outline', route: 'Barber' },
  { label: 'Galerie', icon: 'images-outline', route: 'HairstylesGallery' },
  { label: 'Tendances', icon: 'flame-outline', route: 'TrendingHairstyles' },
] as const;

const DIFFICULTY: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  facile: { label: 'Facile', tone: 'success' },
  moyen: { label: 'Moyen', tone: 'warning' },
  difficile: { label: 'Difficile', tone: 'danger' },
};

export default function HomeScreen() {
  type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;
  const navigation = useNavigation<NavigationProp>();

  const [searchQuery, setSearchQuery] = useState('');
  const [salons, setSalons] = useState<Salon[] | null>(null);
  const [, setNearbySalons] = useState<Salon[] | null>(null);
  const [hairstyles, setHairstyles] = useState<Hairstyle[] | null>(null);
  const [trends, setTrends] = useState<Trend[]>([]);
  const [hairdressers, setHairdressers] = useState<Hairdresser[]>([]);
  const [loadingHairdressers, setLoadingHairdressers] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingHairstyles, setLoadingHairstyles] = useState(true);
  const [loadingTrends, setLoadingTrends] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [currentPromoIndex, setCurrentPromoIndex] = useState(0);
  const promoFlatListRef = useRef<FlatList>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formDuration, setFormDuration] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formPhoto, setFormPhoto] = useState<string | null>(null);

  const isAdmin = user?.user_type === 'admin';
  const firstName = (user?.full_name || '').trim().split(' ')[0];

  // Offres affichées en carrousel (contenu statique, non relié à l'API)
  const promotions = [
    { id: '1', title: 'Jour spécial', subtitle: '-30 %', description: 'Bénéficiez d’une réduction sur chaque prestation. Valable aujourd’hui uniquement.' },
    { id: '2', title: 'Service premium', subtitle: '-20 %', description: 'Découvrez nos prestations premium avec une réduction exclusive.' },
    { id: '3', title: 'Nouveaux clients', subtitle: '-15 %', description: 'Une offre spéciale pour votre première réservation.' },
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPromoIndex((prev) => {
        const next = prev === promotions.length - 1 ? 0 : prev + 1;
        promoFlatListRef.current?.scrollToIndex({ index: next, animated: true, viewPosition: 0.5 });
        return next;
      });
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const computeDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const getUserLocation = async (currentSalons?: Salon[]) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      const src = currentSalons ?? salons ?? [];
      if (src.length > 0) {
        const withDist = src.map((s) => {
          const sLat = parseFloat(s.latitude as string);
          const sLng = parseFloat(s.longitude as string);
          return isNaN(sLat) || isNaN(sLng) ? { ...s, distance: Infinity } : { ...s, distance: computeDistance(latitude, longitude, sLat, sLng) };
        });
        setNearbySalons(withDist.filter((s) => s.distance! < 50 && s.distance !== Infinity).sort((a, b) => a.distance! - b.distance!).slice(0, 5));
      }
    } catch { /* silent */ }
  };

  const pickHairstylePhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Autorisation refusée', 'Autorisez l’accès à vos photos pour ajouter une image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) setFormPhoto(result.assets[0].uri);
  };

  const resetForm = () => {
    setFormName('');
    setFormPrice('');
    setFormDuration('');
    setFormCategory('');
    setFormPhoto(null);
  };

  const handleAddHairstyle = async () => {
    if (!formName.trim() || !formDuration.trim()) {
      Alert.alert('Champs requis', 'Le nom et la durée sont obligatoires.');
      return;
    }
    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem('userToken');
      const formData = new FormData();
      formData.append('name', formName.trim());
      formData.append('price', formPrice || '0');
      formData.append('estimated_duration', formDuration);
      formData.append('category', formCategory.trim() || 'général');
      formData.append('is_active', 'true');
      if (formPhoto) {
        const fileName = formPhoto.split('/').pop() || 'photo.jpg';
        const fileType = fileName.endsWith('.png') ? 'image/png' : 'image/jpeg';
        formData.append('photo', { uri: formPhoto, name: fileName, type: fileType } as any);
      }
      const res = await fetch(`${API_URL}/hairstyles`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHairstyles((prev) => [data.data, ...(prev ?? [])]);
        setShowAddModal(false);
        resetForm();
      } else {
        Alert.alert('Erreur', data.message || 'Impossible d’ajouter la coiffure.');
      }
    } catch {
      Alert.alert('Erreur', 'Connexion impossible. Réessayez plus tard.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteHairstyle = (item: Hairstyle) => {
    Alert.alert(
      'Supprimer la coiffure',
      `Voulez-vous supprimer « ${item.name} » ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('userToken');
              const res = await fetch(`${API_URL}/hairstyles/${item.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              });
              if (res.ok) {
                setHairstyles((prev) => (prev ?? []).filter((h) => h.id !== item.id));
              } else {
                Alert.alert('Erreur', 'Impossible de supprimer la coiffure.');
              }
            } catch {
              Alert.alert('Erreur', 'Connexion impossible. Réessayez plus tard.');
            }
          },
        },
      ]
    );
  };

  useEffect(() => {
    const fetchSalons = async () => {
      try {
        const res = await fetch(`${API_URL}/salons?_=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
        const data = await res.json();
        if (data?.success && Array.isArray(data.data)) {
          setSalons(data.data);
          setTimeout(() => getUserLocation(data.data), 800);
        } else {
          setError(data?.message || 'Impossible de charger les salons.');
        }
      } catch {
        setError('Impossible de se connecter au serveur.');
      } finally {
        setLoading(false);
      }
    };

    const fetchHairstyles = async () => {
      try {
        const res = await fetch(`${API_URL}/hairstyles`);
        const data = await res.json();
        if (res.ok && data.success) setHairstyles(Array.isArray(data.data?.hairstyles) ? data.data.hairstyles : []);
      } catch { /* silent */ } finally { setLoadingHairstyles(false); }
    };

    const fetchTrends = async () => {
      try {
        const res = await fetch(`${API_URL}/trending-hairstyles`);
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) setTrends(data.data.slice(0, 6));
      } catch { /* silent */ } finally { setLoadingTrends(false); }
    };

    const fetchHairdressers = async () => {
      try {
        const res = await fetch(`${API_URL}/hairdressers`);
        const data = await res.json();
        if (data.success && Array.isArray(data.data?.hairdressers)) {
          setHairdressers(
            data.data.hairdressers
              .filter((h: any) => h.is_available)
              .slice(0, 6)
              .map((h: any) => ({
                id: h.id,
                full_name: h.user?.full_name || 'Coiffeur',
                profile_photo: h.user?.profile_photo || null,
                average_rating: h.average_rating || 0,
                total_jobs: h.total_jobs || 0,
                is_available: h.is_available || false,
                profession: h.profession || 'Coiffeur',
              }))
          );
        }
      } catch { /* silent */ } finally { setLoadingHairdressers(false); }
    };

    const loadUser = async () => {
      try {
        const raw = await AsyncStorage.getItem('userData');
        if (raw) setUser(JSON.parse(raw));
      } catch { /* silent */ }
    };

    fetchSalons();
    fetchHairstyles();
    fetchTrends();
    fetchHairdressers();
    loadUser();
  }, []);

  const displaySalons = salons ?? [];

  return (
    <Screen>
      <StatusBar barStyle="dark-content" />

      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* En-tête */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={type.display} numberOfLines={1}>
                {getGreeting()}{firstName ? ` ${firstName}` : ''}
              </Text>
              <Text style={styles.subtitle}>
                {isAdmin ? 'Gérez le catalogue des coiffures' : 'Trouvez le salon idéal près de chez vous'}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('Notifications')} hitSlop={6}>
                <Ionicons name="notifications-outline" size={22} color={ui.ink} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.avatarBtn} onPress={() => navigation.navigate('Profile')} hitSlop={6}>
                <Text style={styles.avatarText}>{getInitials(user?.full_name || 'Scizz')}</Text>
              </TouchableOpacity>
            </View>
          </View>
          {isAdmin && <View style={{ marginTop: 12 }}><Badge label="Administrateur" icon="shield-checkmark-outline" /></View>}

          <View style={styles.search}>
            <Ionicons name="search" size={20} color={ui.ink} />
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher un salon, un coiffeur…"
              placeholderTextColor={ui.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={20} color={ui.muted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Accès rapides */}
        <View style={styles.quickServices}>
          {QUICK_SERVICES.map((s) => (
            <TouchableOpacity
              key={s.label}
              style={styles.quickTile}
              activeOpacity={0.8}
              onPress={() => {
                try { navigation.navigate(s.route as never); }
                catch { navigation.getParent()?.navigate(s.route); }
              }}
            >
              <View style={styles.quickTileIcon}>
                <Ionicons name={s.icon} size={24} color={ui.primary} />
              </View>
              <Text style={styles.quickTileLabel}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Offres */}
        <View style={{ marginTop: 22 }}>
          <FlatList
            ref={promoFlatListRef}
            data={promotions}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(p) => p.id}
            snapToInterval={PROMO_W}
            decelerationRate="fast"
            getItemLayout={(_, index) => ({ length: PROMO_W, offset: PROMO_W * index, index })}
            contentContainerStyle={{ paddingHorizontal: 20 }}
            onMomentumScrollEnd={(e) =>
              setCurrentPromoIndex(Math.round(e.nativeEvent.contentOffset.x / PROMO_W))
            }
            renderItem={({ item }) => (
              <View style={{ width: PROMO_W }}>
                <Card style={styles.promoCard}>
                  <View style={styles.promoTop}>
                    <Badge label={item.subtitle} icon="pricetag-outline" />
                    <View style={styles.promoDots}>
                      {promotions.map((_, i) => (
                        <View key={i} style={[styles.promoDot, i === currentPromoIndex && styles.promoDotActive]} />
                      ))}
                    </View>
                  </View>
                  <Text style={[type.headline, { marginTop: 12 }]}>{item.title}</Text>
                  <Text style={[type.secondary, { marginTop: 4 }]} numberOfLines={2}>{item.description}</Text>
                </Card>
              </View>
            )}
          />
        </View>

        {/* Nos salons */}
        <View style={styles.pad}>
          <SectionTitle title="Nos salons" action="Voir tout" onAction={() => navigation.navigate('AllSalons')} />
        </View>
        {loading ? (
          <Loading />
        ) : error ? (
          <View style={styles.pad}><ErrorBox message={error} /></View>
        ) : displaySalons.length === 0 ? (
          <View style={styles.pad}><EmptyState icon="storefront-outline" title="Aucun salon disponible" /></View>
        ) : (
          <FlatList
            data={displaySalons.slice(0, 6)}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(s) => s.id}
            contentContainerStyle={styles.horizontalList}
            renderItem={({ item }) => {
              const imgUrl = item.photos?.[0] ? formatImageUrl(item.photos[0]) : null;
              return (
                <TouchableOpacity
                  style={styles.salonCard}
                  onPress={() => navigation.navigate('SalonDetail', { salonId: item.id })}
                  activeOpacity={0.85}
                >
                  <View>
                    <AppImage uri={imgUrl} style={styles.salonImg} />
                    {item.average_rating > 0 && (
                      <View style={styles.overlayPill}>
                        <Ionicons name="star" size={12} color={ui.star} />
                        <Text style={styles.overlayPillText}>{item.average_rating.toFixed(1)}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>
                    {item.distance !== undefined && item.distance < Infinity
                      ? `${item.distance < 1 ? `${Math.round(item.distance * 1000)} m` : `${item.distance.toFixed(1)} km`}  •  `
                      : ''}
                    {item.address}
                  </Text>
                  <Text style={styles.cardAccent} numberOfLines={1}>{item.hairdresser?.full_name || 'Coiffeur'}</Text>
                </TouchableOpacity>
              );
            }}
          />
        )}

        {/* Coiffeurs à domicile */}
        <View style={styles.pad}>
          <SectionTitle title="Coiffeurs à domicile" />
          <Card style={styles.homeCard}>
            <View style={styles.homeIcon}>
              <Ionicons name="home-outline" size={26} color={ui.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Badge label="Nouveau" icon="sparkles-outline" />
              <Text style={[type.headline, { marginTop: 8 }]}>Un coiffeur chez vous</Text>
              <Text style={[type.secondary, { marginTop: 2 }]}>Réservez un coiffeur qui se déplace à votre domicile.</Text>
            </View>
          </Card>
          <Button
            label="Voir les coiffeurs"
            variant="dark"
            icon="arrow-forward"
            small
            style={{ marginTop: 12 }}
            onPress={() => navigation.navigate('Barber' as never)}
          />
        </View>

        {loadingHairdressers ? (
          <Loading />
        ) : hairdressers.length === 0 ? (
          <View style={[styles.pad, { marginTop: 14 }]}><EmptyState icon="cut-outline" title="Aucun coiffeur disponible" /></View>
        ) : (
          <FlatList
            data={hairdressers}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(h) => h.id}
            contentContainerStyle={[styles.horizontalList, { paddingTop: 14 }]}
            renderItem={({ item }) => (
              <Card
                style={styles.barberCard}
                onPress={() => navigation.navigate('BarberDetail', { barberId: item.id })}
              >
                <View>
                  <AppImage uri={item.profile_photo} style={styles.barberAvatar} />
                  <View style={styles.barberAvailDot} />
                </View>
                <Text style={styles.barberName} numberOfLines={1}>{item.full_name}</Text>
                <View style={styles.barberRatingRow}>
                  <Ionicons name="star" size={12} color={ui.star} />
                  <Text style={styles.barberRating}>
                    {item.average_rating.toFixed(1)}  ·  {item.total_jobs} prestation{item.total_jobs > 1 ? 's' : ''}
                  </Text>
                </View>
                <Button
                  label="À domicile"
                  variant="soft"
                  small
                  style={styles.barberBookBtn}
                  onPress={() =>
                    navigation.navigate('HairdresserBooking', {
                      hairdresserId: item.id,
                      hairdresserName: item.full_name,
                      serviceType: 'home',
                    })
                  }
                />
              </Card>
            )}
          />
        )}

        {/* Tendances */}
        <View style={styles.pad}>
          <SectionTitle
            title="Tendances"
            action="Voir tout"
            onAction={() => {
              try { navigation.getParent()?.navigate('TrendingHairstyles'); }
              catch { navigation.navigate('TrendingHairstyles' as never); }
            }}
          />
        </View>
        {loadingTrends && loadingHairstyles ? (
          <Loading />
        ) : trends.length > 0 ? (
          <FlatList
            data={trends}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(t) => t.id}
            contentContainerStyle={styles.horizontalList}
            renderItem={({ item }) => {
              const diff = DIFFICULTY[item.difficulty];
              return (
                <View style={styles.trendCard}>
                  <AppImage uri={item.image} style={styles.trendImg} />
                  <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                  <View style={styles.metaRow}>
                    <Badge label={diff?.label ?? item.difficulty} tone={diff?.tone ?? 'neutral'} />
                    <View style={styles.metaItem}>
                      <Ionicons name="flame-outline" size={14} color={ui.primary} />
                      <Text style={styles.cardMeta}>{item.trending_score}</Text>
                    </View>
                  </View>
                </View>
              );
            }}
          />
        ) : hairstyles && hairstyles.length > 0 ? (
          <FlatList
            data={hairstyles.slice(0, 8)}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(h) => h.id.toString()}
            contentContainerStyle={styles.horizontalList}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.trendCard}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('HairstyleDetail', { hairstyleId: item.id })}
              >
                <AppImage uri={formatImageUrl(item.photo)} style={styles.trendImg} />
                <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.cardMeta} numberOfLines={1}>
                  {formatPrice(item.price)}  •  {item.estimated_duration} min
                </Text>
              </TouchableOpacity>
            )}
          />
        ) : (
          <View style={styles.pad}><EmptyState icon="flame-outline" title="Aucune tendance disponible" /></View>
        )}

        {/* Nos coiffures */}
        <View style={styles.pad}>
          <SectionTitle title="Nos coiffures" action="Galerie" onAction={() => navigation.navigate('HairstylesGallery')} />
          {isAdmin && (
            <Button
              label="Ajouter une coiffure"
              icon="add"
              variant="soft"
              small
              style={{ marginBottom: 14 }}
              onPress={() => setShowAddModal(true)}
            />
          )}
        </View>
        {loadingHairstyles ? (
          <Loading />
        ) : !hairstyles || hairstyles.length === 0 ? (
          <View style={styles.pad}><EmptyState icon="cut-outline" title="Aucune coiffure disponible" /></View>
        ) : (
          <FlatList
            data={hairstyles.slice(0, 6)}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(h) => h.id.toString()}
            contentContainerStyle={styles.horizontalList}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.hairstyleCard}
                onPress={() => navigation.navigate('HairstyleDetail', { hairstyleId: item.id })}
                activeOpacity={0.85}
              >
                <View>
                  <AppImage uri={formatImageUrl(item.photo)} style={styles.hairstyleImg} />
                  {isAdmin && (
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteHairstyle(item)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={ui.danger} />
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.cardAccent} numberOfLines={1}>{formatPrice(item.price)}</Text>
                <View style={styles.metaItem}>
                  <Ionicons name="time-outline" size={13} color={ui.muted} />
                  <Text style={styles.cardMeta}>{item.estimated_duration} min</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </ScrollView>

      {/* Ajout d'une coiffure (administrateur) */}
      <Modal visible={showAddModal} animationType="slide" transparent onRequestClose={() => setShowAddModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setShowAddModal(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={type.title}>Nouvelle coiffure</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)} hitSlop={10}>
                <Ionicons name="close" size={26} color={ui.ink} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.photoPickerBtn} onPress={pickHairstylePhoto} activeOpacity={0.8}>
              {formPhoto ? (
                <Image source={{ uri: formPhoto }} style={styles.photoPreview} />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Ionicons name="camera-outline" size={28} color={ui.primary} />
                  <Text style={styles.photoPlaceholderText}>Ajouter une photo</Text>
                </View>
              )}
            </TouchableOpacity>

            <TextField
              placeholder="Nom *"
              value={formName}
              onChangeText={setFormName}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <TextField
                  placeholder="Prix (FCFA)"
                  keyboardType="numeric"
                  value={formPrice}
                  onChangeText={setFormPrice}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  placeholder="Durée (min) *"
                  keyboardType="numeric"
                  value={formDuration}
                  onChangeText={setFormDuration}
                />
              </View>
            </View>
            <TextField
              placeholder="Catégorie (ex. : femme, homme)"
              value={formCategory}
              onChangeText={setFormCategory}
            />

            <Button label="Ajouter" onPress={handleAddHairstyle} loading={submitting} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },

  /* En-tête */
  header: { paddingHorizontal: 20, paddingTop: 12 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  subtitle: { ...type.secondary, fontSize: 15, marginTop: 4 },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 2 },
  iconBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: ui.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: ui.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: ui.primary, fontSize: 15, fontWeight: '800' },
  search: {
    marginTop: 18, height: 56, borderRadius: radius.pill, backgroundColor: ui.surface,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink, height: '100%' },

  /* Accès rapides */
  quickServices: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 22 },
  quickTile: { alignItems: 'center', gap: 8, width: (width - 40) / 4 },
  quickTileIcon: {
    width: 60, height: 60, borderRadius: radius.lg, backgroundColor: ui.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  quickTileLabel: { fontSize: 13, fontWeight: '600', color: ui.ink },

  /* Offres */
  promoCard: { marginRight: 12, minHeight: 130 },
  promoTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  promoDots: { flexDirection: 'row', gap: 5 },
  promoDot: { height: 6, width: 6, borderRadius: 3, backgroundColor: ui.border },
  promoDotActive: { width: 18, backgroundColor: ui.primary },

  /* Listes horizontales */
  horizontalList: { gap: 14, paddingHorizontal: 20 },
  cardName: { fontSize: 16, fontWeight: '700', color: ui.ink, marginTop: 10 },
  cardMeta: { fontSize: 13, color: ui.muted, marginTop: 2 },
  cardAccent: { fontSize: 13, fontWeight: '700', color: ui.primary, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  overlayPill: {
    position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: ui.white, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4,
  },
  overlayPillText: { fontSize: 12, fontWeight: '700', color: ui.ink },

  /* Salons */
  salonCard: { width: 200 },
  salonImg: { width: 200, height: 140, borderRadius: radius.lg, backgroundColor: ui.surface },

  /* À domicile */
  homeCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  homeIcon: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: ui.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },

  /* Coiffeurs */
  barberCard: { width: 150, alignItems: 'center', padding: 14 },
  barberAvatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: ui.surface },
  barberAvailDot: {
    position: 'absolute', bottom: 2, right: 2, width: 14, height: 14, borderRadius: 7,
    backgroundColor: ui.success, borderWidth: 2, borderColor: ui.white,
  },
  barberName: { fontSize: 15, fontWeight: '700', color: ui.ink, marginTop: 10, textAlign: 'center' },
  barberRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  barberRating: { fontSize: 12, color: ui.muted },
  barberBookBtn: { marginTop: 12, height: 40, alignSelf: 'stretch', paddingHorizontal: 10 },

  /* Tendances */
  trendCard: { width: 160 },
  trendImg: { width: 160, height: 200, borderRadius: radius.lg, backgroundColor: ui.surface },

  /* Coiffures */
  hairstyleCard: { width: 150 },
  hairstyleImg: { width: 150, height: 190, borderRadius: radius.lg, backgroundColor: ui.surface },
  deleteBtn: {
    position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17,
    backgroundColor: ui.white, alignItems: 'center', justifyContent: 'center',
  },

  /* Modale d'ajout */
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: {
    backgroundColor: ui.white, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36,
  },
  modalHandle: { width: 40, height: 5, borderRadius: 3, backgroundColor: ui.disabled, alignSelf: 'center', marginBottom: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  photoPickerBtn: {
    alignSelf: 'center', width: 110, height: 132, borderRadius: radius.md, overflow: 'hidden',
    borderWidth: 1.5, borderColor: ui.primary, borderStyle: 'dashed', backgroundColor: ui.primarySoft,
    marginBottom: 18,
  },
  photoPreview: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderText: { color: ui.primary, fontSize: 12, fontWeight: '600', marginTop: 6, textAlign: 'center' },
});
