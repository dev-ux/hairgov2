import { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, Region, PROVIDER_DEFAULT } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config/constants';
import * as Location from 'expo-location';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Badge, Loading } from '../components/kit';

const { width, height } = Dimensions.get('window');
const LATITUDE_DELTA = 0.3;
const LONGITUDE_DELTA = LATITUDE_DELTA * (width / height);

interface Salon {
  id: string;
  name: string;
  address: string;
  latitude: string | number;
  longitude: string | number;
  photos: string[];
  phone?: string;
  average_rating?: number;
  distance?: number;
}

const DEFAULT_REGION: Region = {
  latitude: 5.3600,
  longitude: -4.0083,
  latitudeDelta: LATITUDE_DELTA,
  longitudeDelta: LONGITUDE_DELTA,
};

const MapScreen = ({ navigation }: any) => {
  const mapRef = useRef<MapView>(null);
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(true);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [_userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [selectedSalon, setSelectedSalon] = useState<Salon | null>(null);
  const [mapRegion, setMapRegion] = useState<Region>(DEFAULT_REGION);

  useEffect(() => {
    getCurrentLocation();
  }, []);

  const getCurrentLocation = async (centerMap = false) => {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationError('Localisation non autorisée : salons affichés sans distance.');
        fetchSalons();
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = location.coords;
      setUserLocation({ latitude, longitude });

      if (centerMap) {
        setMapRegion({
          latitude,
          longitude,
          latitudeDelta: LATITUDE_DELTA,
          longitudeDelta: LONGITUDE_DELTA,
        });
      }

      fetchSalons(latitude, longitude);
    } catch (error) {
      setLocationError('Impossible d’obtenir votre position.');
      fetchSalons();
    }
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const fetchSalons = async (userLat?: number, userLon?: number) => {
    try {
      setIsLoading(true);
      const response = await fetch(`${API_URL}/salons`);
      const result = await response.json();

      if (result.success && result.data) {
        let processedSalons: Salon[] = result.data;

        if (userLat && userLon) {
          processedSalons = result.data.map((salon: Salon) => {
            const salonLat = parseFloat(String(salon.latitude));
            const salonLon = parseFloat(String(salon.longitude));
            if (!isNaN(salonLat) && !isNaN(salonLon)) {
              return { ...salon, distance: calculateDistance(userLat, userLon, salonLat, salonLon) };
            }
            return salon;
          });
          processedSalons.sort((a, b) => (a.distance || 0) - (b.distance || 0));
        }

        setSalons(processedSalons);

        // If we have salons with coordinates and no user location, center on first salon
        if (!userLat && processedSalons.length > 0) {
          const first = processedSalons[0];
          const lat = parseFloat(String(first.latitude));
          const lon = parseFloat(String(first.longitude));
          if (!isNaN(lat) && !isNaN(lon)) {
            setMapRegion({
              latitude: lat,
              longitude: lon,
              latitudeDelta: LATITUDE_DELTA * 2,
              longitudeDelta: LONGITUDE_DELTA * 2,
            });
          }
        }
      }
    } catch (err) {
      console.error('Error fetching salons:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const formatImageUrl = (photoUrl: string) => {
    if (!photoUrl) return null;
    if (photoUrl.startsWith('file://')) return null;
    if (photoUrl.startsWith('http')) return photoUrl;
    const baseUrl = API_URL.replace('/api/v1', '');
    if (photoUrl.startsWith('photos-')) return `${baseUrl}/uploads/photos/${photoUrl}`;
    if (!photoUrl.includes('/')) return `${baseUrl}/uploads/photos/${photoUrl}`;
    return `${baseUrl}${photoUrl}`;
  };

  const handleSalonMarkerPress = (salon: Salon) => {
    setSelectedSalon(salon);
    const lat = parseFloat(String(salon.latitude));
    const lon = parseFloat(String(salon.longitude));
    if (!isNaN(lat) && !isNaN(lon) && mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: lat - 0.005,
        longitude: lon,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }, 500);
    }
  };

  const handleGoToSalon = () => {
    if (selectedSalon) {
      setSelectedSalon(null);
      navigation.navigate('SalonDetail', { salonId: selectedSalon.id });
    }
  };

  const formatDistance = (d?: number) => {
    if (d === undefined) return null;
    return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;
  };

  const backAction = navigation.canGoBack() ? () => navigation.goBack() : undefined;
  const countLabel = `${salons.length} salon${salons.length > 1 ? 's' : ''}`;

  if (isLoading) {
    return (
      <Screen>
        <ScreenHeader title="Carte des salons" onBack={backAction} />
        <View style={styles.loadingContainer}>
          <Loading />
          <Text style={styles.loadingText}>Chargement de la carte…</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {/* En-tête */}
      <ScreenHeader
        title="Carte des salons"
        onBack={backAction}
        right={
          <TouchableOpacity onPress={() => getCurrentLocation(true)} hitSlop={12}>
            <Ionicons name="locate" size={24} color={ui.ink} />
          </TouchableOpacity>
        }
      />
      <Text style={styles.headerSubtitle}>{countLabel} autour de vous</Text>
      {locationError && (
        <View style={styles.locationErrorBar}>
          <Ionicons name="alert-circle-outline" size={16} color={ui.warning} />
          <Text style={styles.locationErrorText}>{locationError}</Text>
        </View>
      )}

      {/* Carte */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={PROVIDER_DEFAULT}
          region={mapRegion}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass
        >
          {salons.map((salon) => {
            const lat = parseFloat(String(salon.latitude));
            const lon = parseFloat(String(salon.longitude));
            if (isNaN(lat) || isNaN(lon)) return null;
            const isSelected = selectedSalon?.id === salon.id;
            return (
              <Marker
                key={salon.id}
                coordinate={{ latitude: lat, longitude: lon }}
                onPress={() => handleSalonMarkerPress(salon)}
              >
                <View style={[styles.markerContainer, isSelected && styles.markerContainerSelected]}>
                  <View style={[styles.markerDot, isSelected && styles.markerDotSelected]}>
                    <Ionicons name="cut" size={isSelected ? 18 : 14} color={ui.white} />
                  </View>
                  {isSelected && <View style={styles.markerArrow} />}
                </View>
              </Marker>
            );
          })}
        </MapView>

        {/* Fiche du salon sélectionné */}
        {selectedSalon && (
          <View style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.bottomSheetHandle} />

            <View style={styles.bottomSheetContent}>
              <View style={styles.salonImageWrapper}>
                <AppImage uri={formatImageUrl(selectedSalon.photos?.[0])} style={styles.salonImage} />
              </View>

              <View style={styles.salonDetails}>
                <Text style={styles.salonName} numberOfLines={1}>{selectedSalon.name}</Text>
                <View style={styles.salonMeta}>
                  <Ionicons name="location-outline" size={14} color={ui.primary} />
                  <Text style={styles.salonAddress} numberOfLines={1}>{selectedSalon.address}</Text>
                </View>
                <View style={styles.salonBadgeRow}>
                  {selectedSalon.distance !== undefined && (
                    <Badge label={formatDistance(selectedSalon.distance) ?? ''} icon="navigate" tone="primary" />
                  )}
                  {selectedSalon.average_rating !== undefined && selectedSalon.average_rating > 0 && (
                    <Badge label={Number(selectedSalon.average_rating).toFixed(1)} icon="star" tone="warning" />
                  )}
                </View>
              </View>

              <TouchableOpacity onPress={() => setSelectedSalon(null)} style={styles.closeBtn} hitSlop={8}>
                <Ionicons name="close" size={20} color={ui.ink} />
              </TouchableOpacity>
            </View>

            <Button label="Voir le salon" icon="storefront-outline" onPress={handleGoToSalon} />
          </View>
        )}

        {/* Accès à la liste des salons */}
        {!selectedSalon && salons.length > 0 && (
          <TouchableOpacity
            style={[styles.countPill, { bottom: Math.max(insets.bottom, 24) }]}
            onPress={() => navigation.navigate('AllSalons')}
            activeOpacity={0.85}
          >
            <Ionicons name="list-outline" size={18} color={ui.primary} />
            <Text style={styles.countPillText}>Voir les {countLabel}</Text>
            <Ionicons name="chevron-forward" size={16} color={ui.primary} />
          </TouchableOpacity>
        )}
      </View>
    </Screen>
  );
};

const shadow = {
  shadowColor: ui.ink,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.12,
  shadowRadius: 12,
  elevation: 6,
};

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { ...type.secondary, marginTop: -24 },

  headerSubtitle: { ...type.secondary, textAlign: 'center', marginTop: -6, marginBottom: 10 },
  locationErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 10,
    backgroundColor: ui.warningSoft,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  locationErrorText: { flex: 1, fontSize: 13, color: ui.warning, fontWeight: '600' },

  mapContainer: { flex: 1 },
  map: { flex: 1 },

  markerContainer: { alignItems: 'center' },
  markerContainerSelected: { transform: [{ scale: 1.2 }] },
  markerDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ui.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: ui.white,
    ...shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  markerDotSelected: { backgroundColor: ui.ink },
  markerArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: ui.ink,
    marginTop: -2,
  },

  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: ui.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    ...shadow,
    shadowOffset: { width: 0, height: -4 },
  },
  bottomSheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: ui.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  bottomSheetContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  salonImageWrapper: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: ui.surface,
  },
  salonImage: { width: '100%', height: '100%' },
  salonDetails: { flex: 1 },
  salonName: { ...type.headline, marginBottom: 4 },
  salonMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  salonAddress: { fontSize: 13, color: ui.muted, flex: 1 },
  salonBadgeRow: { flexDirection: 'row', gap: 8 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ui.surface,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },

  countPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    backgroundColor: ui.white,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: ui.border,
    ...shadow,
  },
  countPillText: { fontSize: 15, fontWeight: '700', color: ui.primary },
});

export default MapScreen;
