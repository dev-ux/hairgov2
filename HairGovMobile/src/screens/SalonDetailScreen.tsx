import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Linking,
    Platform,
    Dimensions
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MapView, { Marker } from 'react-native-maps';
import { API_URL } from '../config/constants';
import { FavoriteButton } from '../components/FavoriteButton';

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

    React.useLayoutEffect(() => {
        navigation.setOptions({ headerShown: false });
    }, [navigation]);

    const [salon, setSalon] = useState<SalonDetail | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const salonId = route.params?.salonId;

    const fetchSalonDetails = useCallback(async () => {
        if (!salonId) {
            setError('Aucun identifiant de salon fourni');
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
                    salonData.latitude = 48.8566;
                    salonData.longitude = 2.3522;
                }
                setSalon(salonData);
            } else {
                throw new Error(data.message || 'Données du salon non disponibles');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Une erreur est survenue');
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
            <View style={styles.centered}>
                <ActivityIndicator size="large" color="#6C63FF" />
            </View>
        );
    }

    if (error || !salon) {
        return (
            <View style={styles.centered}>
                <Ionicons name="alert-circle-outline" size={48} color="#ccc" />
                <Text style={styles.errorText}>{error || 'Aucune donnée disponible'}</Text>
                <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
                    <Text style={styles.retryButtonText}>Réessayer</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const hairdresserName = salon.hairdresser?.full_name
        || [salon.hairdresser?.first_name, salon.hairdresser?.last_name].filter(Boolean).join(' ')
        || null;

    return (
        <View style={styles.screen}>
            {/* Header personnalisé */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
                    <Ionicons name="arrow-back" size={22} color="#333" />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>{salon.name}</Text>
                <View style={styles.headerBtn}>
                    <FavoriteButton itemId={salon.id} itemType="salon" size={22} />
                </View>
            </View>

            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Photo principale */}
                {salon.photos && salon.photos.length > 0 && typeof salon.photos[0] === 'string' && (
                    <View style={styles.mainPhotoContainer}>
                        <AppImage uri={getWorkingImageUrl(salon.photos[0])} style={styles.mainPhoto} />
                    </View>
                )}

                <View style={styles.body}>
                    {/* Nom + adresse */}
                    <Text style={styles.salonName}>{salon.name}</Text>
                    <TouchableOpacity style={styles.addressRow} onPress={handleMapPress}>
                        <Ionicons name="location-outline" size={18} color="#6C63FF" />
                        <Text style={styles.addressText}>{salon.address}</Text>
                        <Ionicons name="open-outline" size={14} color="#6C63FF" style={{ marginLeft: 4 }} />
                    </TouchableOpacity>

                    {/* Description */}
                    {salon.description ? (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>À propos</Text>
                            <Text style={styles.descriptionText}>{salon.description}</Text>
                        </View>
                    ) : null}

                    {/* Coiffeur */}
                    {salon.hairdresser && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Votre coiffeur</Text>
                            <View style={styles.hairdresserCard}>
                                <View style={styles.hairdresserAvatar}>
                                    {salon.hairdresser.profile_photo ? (
                                        <AppImage
                                            uri={getWorkingImageUrl(salon.hairdresser.profile_photo)}
                                            style={styles.avatarImg}
                                        />
                                    ) : (
                                        <Ionicons name="person" size={28} color="#6C63FF" />
                                    )}
                                </View>
                                <View style={styles.hairdresserInfo}>
                                    {hairdresserName ? (
                                        <Text style={styles.hairdresserName}>{hairdresserName}</Text>
                                    ) : null}
                                    {salon.hairdresser.email ? (
                                        <Text style={styles.hairdresserSub}>{salon.hairdresser.email}</Text>
                                    ) : null}
                                </View>
                                {salon.hairdresser.phone ? (
                                    <TouchableOpacity
                                        style={styles.phoneBtn}
                                        onPress={() => handlePhonePress(salon.hairdresser?.phone)}
                                    >
                                        <Ionicons name="call" size={18} color="#fff" />
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    )}

                    {/* Galerie */}
                    {salon.photos && salon.photos.length > 1 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Photos</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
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
                        </View>
                    )}

                    {/* Carte */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Localisation</Text>
                        <TouchableOpacity style={styles.mapWrapper} onPress={handleMapPress} activeOpacity={0.9}>
                            {salon.latitude && salon.longitude ? (
                                <MapView
                                    style={styles.map}
                                    initialRegion={{
                                        latitude: Number(salon.latitude) || 48.8566,
                                        longitude: Number(salon.longitude) || 2.3522,
                                        latitudeDelta: 0.01,
                                        longitudeDelta: 0.01,
                                    }}
                                    scrollEnabled={false}
                                    zoomEnabled={false}
                                >
                                    <Marker
                                        coordinate={{
                                            latitude: Number(salon.latitude) || 48.8566,
                                            longitude: Number(salon.longitude) || 2.3522,
                                        }}
                                        title={salon.name}
                                        description={salon.address}
                                    />
                                </MapView>
                            ) : (
                                <View style={styles.mapPlaceholder}>
                                    <Ionicons name="location-outline" size={36} color="#ccc" />
                                    <Text style={styles.mapPlaceholderText}>Localisation non disponible</Text>
                                </View>
                            )}
                            <View style={styles.mapOverlay}>
                                <Ionicons name="open-outline" size={14} color="#fff" />
                                <Text style={styles.mapOverlayText}>Ouvrir dans Maps</Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Espace pour le bouton flottant */}
                    <View style={{ height: 80 }} />
                </View>
            </ScrollView>

            {/* Bouton de réservation */}
            <View style={styles.bookingBar}>
                <TouchableOpacity style={styles.bookingButton} onPress={handleBookPress} activeOpacity={0.85}>
                    <Ionicons name="calendar-outline" size={20} color="#fff" />
                    <Text style={styles.bookingButtonText}>Réserver un rendez-vous</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: '#fff',
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
        backgroundColor: '#fff',
    },
    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: Platform.OS === 'ios' ? 68 : 24,
        paddingBottom: 12,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    headerBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 20,
        backgroundColor: '#f5f5f5',
    },
    headerTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 17,
        fontWeight: '700',
        color: '#222',
        marginHorizontal: 8,
    },
    // Scroll
    scroll: { flex: 1 },
    scrollContent: { paddingBottom: 16 },
    // Photo principale
    mainPhotoContainer: {
        width: '100%',
        height: 260,
        backgroundColor: '#f0f0f0',
    },
    mainPhoto: {
        width: '100%',
        height: '100%',
    },
    // Body
    body: { padding: 16 },
    salonName: {
        fontSize: 26,
        fontWeight: '800',
        color: '#1a1a1a',
        marginBottom: 8,
        marginTop: 4,
    },
    addressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    addressText: {
        flex: 1,
        marginLeft: 6,
        color: '#555',
        fontSize: 14,
        lineHeight: 20,
    },
    // Sections
    section: {
        marginTop: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1a1a1a',
        marginBottom: 12,
    },
    descriptionText: {
        fontSize: 14,
        color: '#555',
        lineHeight: 22,
    },
    // Coiffeur
    hairdresserCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8f8ff',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#ebe9ff',
    },
    hairdresserAvatar: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#ebe9ff',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    avatarImg: { width: '100%', height: '100%' },
    hairdresserInfo: {
        flex: 1,
        marginLeft: 12,
    },
    hairdresserName: {
        fontSize: 15,
        fontWeight: '700',
        color: '#222',
    },
    hairdresserSub: {
        fontSize: 12,
        color: '#888',
        marginTop: 2,
    },
    phoneBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#6C63FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
    },
    // Galerie
    galleryScroll: { paddingRight: 16 },
    galleryItem: {
        marginRight: 10,
        borderRadius: 10,
        overflow: 'hidden',
        width: width * 0.55,
        height: 140,
        backgroundColor: '#f0f0f0',
    },
    galleryPhoto: { width: '100%', height: '100%' },
    // Carte
    mapWrapper: {
        height: 190,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#eee',
    },
    map: { flex: 1 },
    mapPlaceholder: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f5f5f5',
    },
    mapPlaceholderText: { color: '#999', marginTop: 8, fontSize: 13 },
    mapOverlay: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.45)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
        gap: 4,
    },
    mapOverlayText: { color: '#fff', fontSize: 12, fontWeight: '600' },
    // Bouton réservation
    bookingBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 16,
        paddingBottom: Platform.OS === 'ios' ? 32 : 16,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
    },
    bookingButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#6C63FF',
        paddingVertical: 15,
        borderRadius: 14,
        gap: 8,
        shadowColor: '#6C63FF',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
        elevation: 6,
    },
    bookingButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
    // États
    errorText: {
        color: '#888',
        textAlign: 'center',
        marginTop: 12,
        marginBottom: 20,
        fontSize: 14,
    },
    retryButton: {
        backgroundColor: '#6C63FF',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 10,
    },
    retryButtonText: {
        color: '#fff',
        fontWeight: '700',
        fontSize: 15,
    },
});

export default SalonDetailScreen;
