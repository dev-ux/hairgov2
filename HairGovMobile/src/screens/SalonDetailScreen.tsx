import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Linking,
    Platform,
    Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MapView, { Marker } from 'react-native-maps';
import { API_URL } from '../config/constants';
import { FavoriteButton } from '../components/FavoriteButton';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, Card, SectionTitle, EmptyState, Loading } from '../components/kit';

const getWorkingImageUrl = (originalUrl: string): string => {
    if (originalUrl.startsWith('http://') || originalUrl.startsWith('https://')) {
        return originalUrl;
    }
    const filename = originalUrl.split('/').pop() || '';
    return `https://hairgov2.onrender.com/uploads/photos/${filename}`;
};

type RootStackParamList = {
    Home: undefined;
    SalonDetail: { salonId: string };
    Booking: { salonId: string; salonName: string };
};

type SalonDetailScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SalonDetail'>;
type SalonDetailScreenRouteProp = RouteProp<RootStackParamList, 'SalonDetail'>;

interface Hairdresser {
    id: string;
    full_name?: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
    profile_photo: string | null;
}

interface SalonDetail {
    id: string;
    name: string;
    address: string;
    description?: string;
    latitude: string | number;
    longitude: string | number;
    photos: string[];
    is_validated?: boolean;
    created_at: string;
    updated_at: string;
    hairdresser?: Hairdresser;
}

const { width } = Dimensions.get('window');

const SalonDetailScreen = () => {
    const navigation = useNavigation<SalonDetailScreenNavigationProp>();
    const route = useRoute<SalonDetailScreenRouteProp>();
    const insets = useSafeAreaInsets();

    React.useLayoutEffect(() => {
        navigation.setOptions({ headerShown: false });
    }, [navigation]);

    const [salon, setSalon] = useState<SalonDetail | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const salonId = route.params?.salonId;

    const fetchSalonDetails = useCallback(async () => {
        if (!salonId) {
            setError('Ce salon est introuvable.');
            setLoading(false);
            return;
        }

        try {
            const response = await fetch(`${API_URL}/salons/${salonId}`);

            if (response.status === 304) {
                throw new Error('Données non disponibles (304)');
            }

            if (!response.ok) {
                let errorMessage = `Erreur HTTP: ${response.status}`;
                try {
                    const errorData = await response.json();
                    if (errorData?.message) errorMessage = errorData.message;
                } catch { /* body vide */ }
                throw new Error(errorMessage);
            }

            const data = await response.json();

            if (data.success && data.data) {
                const salonData = data.data;
                if (salonData.latitude) salonData.latitude = parseFloat(salonData.latitude);
                if (salonData.longitude) salonData.longitude = parseFloat(salonData.longitude);
                if (isNaN(salonData.latitude) || isNaN(salonData.longitude)) {
                    // Pas de position connue : on affiche « Localisation non disponible »
                    salonData.latitude = null;
                    salonData.longitude = null;
                }
                setSalon(salonData);
            } else {
                throw new Error(data.message || 'Données du salon non disponibles');
            }
        } catch (err) {
            console.warn('Chargement du salon impossible :', err instanceof Error ? err.message : err);
            setError('Impossible de charger ce salon pour le moment.');
        } finally {
            setLoading(false);
        }
    }, [salonId]);

    useEffect(() => {
        fetchSalonDetails();
    }, [fetchSalonDetails]);

    const handleRetry = () => {
        setLoading(true);
        setError(null);
        fetchSalonDetails();
    };

    const handlePhonePress = (phoneNumber?: string) => {
        if (phoneNumber) Linking.openURL(`tel:${phoneNumber}`);
    };

    const handleMapPress = () => {
        if (!salon) return;
        const lat = Number(salon.latitude);
        const lng = Number(salon.longitude);
        const label = encodeURIComponent(salon.name);
        const url = Platform.select({
            ios: `maps:${lat},${lng}?q=${label}`,
            android: `geo:${lat},${lng}?q=${lat},${lng}(${label})`,
            default: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        });
        if (url) Linking.openURL(url).catch(console.error);
    };

    const handleBookPress = () => {
        if (!salon) return;
        navigation.navigate('Booking', { salonId: salon.id, salonName: salon.name });
    };

    if (loading) {
        return (
            <Screen>
                <ScreenHeader title="Détails du salon" onBack={() => navigation.goBack()} />
                <Loading full />
            </Screen>
        );
    }

    if (error || !salon) {
        return (
            <Screen>
                <ScreenHeader title="Détails du salon" onBack={() => navigation.goBack()} />
                <View style={styles.centered}>
                    <EmptyState
                        icon="alert-circle-outline"
                        title={error || 'Aucune information disponible.'}
                        action="Réessayer"
                        onAction={handleRetry}
                    />
                </View>
            </Screen>
        );
    }

    const hairdresserName = salon.hairdresser?.full_name
        || [salon.hairdresser?.first_name, salon.hairdresser?.last_name].filter(Boolean).join(' ')
        || null;

    return (
        <Screen>
            <ScreenHeader
                title={salon.name}
                onBack={() => navigation.goBack()}
                right={<FavoriteButton itemId={salon.id} itemType="salon" size={24} />}
            />

            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Photo principale */}
                {salon.photos && salon.photos.length > 0 && typeof salon.photos[0] === 'string' && (
                    <View style={styles.mainPhotoContainer}>
                        <AppImage uri={getWorkingImageUrl(salon.photos[0])} style={styles.mainPhoto} />
                    </View>
                )}

                {/* Nom + adresse */}
                <Text style={styles.salonName}>{salon.name}</Text>
                <TouchableOpacity style={styles.addressRow} onPress={handleMapPress} activeOpacity={0.7}>
                    <Ionicons name="location-outline" size={20} color={ui.primary} />
                    <Text style={styles.addressText}>{salon.address}</Text>
                    <Ionicons name="open-outline" size={16} color={ui.primary} />
                </TouchableOpacity>

                {/* Description */}
                {salon.description ? (
                    <>
                        <SectionTitle title="À propos" />
                        <Text style={styles.descriptionText}>{salon.description}</Text>
                    </>
                ) : null}

                {/* Coiffeur */}
                {salon.hairdresser && (
                    <>
                        <SectionTitle title="Votre coiffeur" />
                        <Card style={styles.hairdresserCard}>
                            <View style={styles.hairdresserAvatar}>
                                {salon.hairdresser.profile_photo ? (
                                    <AppImage
                                        uri={getWorkingImageUrl(salon.hairdresser.profile_photo)}
                                        style={styles.avatarImg}
                                    />
                                ) : (
                                    <Ionicons name="person" size={26} color={ui.primary} />
                                )}
                            </View>
                            <View style={styles.hairdresserInfo}>
                                {hairdresserName ? (
                                    <Text style={type.headline} numberOfLines={1}>{hairdresserName}</Text>
                                ) : null}
                                {salon.hairdresser.email ? (
                                    <Text style={styles.hairdresserSub} numberOfLines={1}>{salon.hairdresser.email}</Text>
                                ) : null}
                            </View>
                            {salon.hairdresser.phone ? (
                                <TouchableOpacity
                                    style={styles.phoneBtn}
                                    onPress={() => handlePhonePress(salon.hairdresser?.phone)}
                                    activeOpacity={0.85}
                                >
                                    <Ionicons name="call" size={20} color={ui.white} />
                                </TouchableOpacity>
                            ) : null}
                        </Card>
                    </>
                )}

                {/* Galerie */}
                {salon.photos && salon.photos.length > 1 && (
                    <>
                        <SectionTitle title="Photos" />
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.gallery}
                            contentContainerStyle={styles.galleryScroll}
                        >
                            {salon.photos.map((photo, index) => {
                                if (!photo || typeof photo !== 'string') return null;
                                return (
                                    <View key={index} style={styles.galleryItem}>
                                        <AppImage uri={getWorkingImageUrl(photo)} style={styles.galleryPhoto} />
                                    </View>
                                );
                            })}
                        </ScrollView>
                    </>
                )}

                {/* Carte */}
                <SectionTitle title="Localisation" />
                <TouchableOpacity style={styles.mapWrapper} onPress={handleMapPress} activeOpacity={0.9}>
                    {salon.latitude && salon.longitude ? (
                        <MapView
                            style={styles.map}
                            initialRegion={{
                                latitude: Number(salon.latitude),
                                longitude: Number(salon.longitude),
                                latitudeDelta: 0.01,
                                longitudeDelta: 0.01,
                            }}
                            scrollEnabled={false}
                            zoomEnabled={false}
                        >
                            <Marker
                                coordinate={{
                                    latitude: Number(salon.latitude),
                                    longitude: Number(salon.longitude),
                                }}
                                title={salon.name}
                                description={salon.address}
                                pinColor={ui.primary}
                            />
                        </MapView>
                    ) : (
                        <View style={styles.mapPlaceholder}>
                            <Ionicons name="location-outline" size={32} color={ui.muted} />
                            <Text style={styles.mapPlaceholderText}>Localisation non disponible</Text>
                        </View>
                    )}
                    <View style={styles.mapOverlay}>
                        <Ionicons name="open-outline" size={14} color={ui.ink} />
                        <Text style={styles.mapOverlayText}>Ouvrir la carte</Text>
                    </View>
                </TouchableOpacity>
            </ScrollView>

            {/* Bouton de réservation */}
            <View style={[styles.bookingBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <Button label="Réserver" icon="calendar-outline" onPress={handleBookPress} />
            </View>
        </Screen>
    );
};

const styles = StyleSheet.create({
    centered: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },
    // Photo principale
    mainPhotoContainer: {
        width: '100%',
        height: 240,
        borderRadius: radius.lg,
        overflow: 'hidden',
        backgroundColor: ui.surface,
        marginTop: 4,
    },
    mainPhoto: {
        width: '100%',
        height: '100%',
    },
    salonName: {
        ...type.display,
        marginTop: 20,
        marginBottom: 8,
    },
    addressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    addressText: {
        ...type.secondary,
        flex: 1,
    },
    descriptionText: {
        ...type.body,
        color: ui.muted,
    },
    // Coiffeur
    hairdresserCard: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    hairdresserAvatar: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: ui.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    avatarImg: { width: '100%', height: '100%' },
    hairdresserInfo: {
        flex: 1,
        marginLeft: 12,
    },
    hairdresserSub: {
        ...type.secondary,
        marginTop: 2,
    },
    phoneBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: ui.primary,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
    },
    // Galerie
    gallery: { marginHorizontal: -20 },
    galleryScroll: { paddingHorizontal: 20, gap: 10 },
    galleryItem: {
        borderRadius: radius.md,
        overflow: 'hidden',
        width: width * 0.55,
        height: 140,
        backgroundColor: ui.surface,
    },
    galleryPhoto: { width: '100%', height: '100%' },
    // Carte
    mapWrapper: {
        height: 190,
        borderRadius: radius.lg,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: ui.border,
    },
    map: { flex: 1 },
    mapPlaceholder: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: ui.surface,
    },
    mapPlaceholderText: { ...type.secondary, marginTop: 8 },
    mapOverlay: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: ui.white,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.pill,
        gap: 4,
    },
    mapOverlayText: { color: ui.ink, fontSize: 12, fontWeight: '700' },
    // Bouton réservation
    bookingBar: {
        paddingHorizontal: 20,
        paddingTop: 12,
        backgroundColor: ui.white,
        borderTopWidth: 1,
        borderTopColor: ui.border,
    },
});

export default SalonDetailScreen;
