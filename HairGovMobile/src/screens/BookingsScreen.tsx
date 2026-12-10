import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { GuestPrompt, useIsGuest } from '../components/GuestPrompt';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config/constants';
import { formatBookingPrice } from '../utils/price';
import { ui, radius, type } from '../theme/ui';
import {
  Screen, ScreenHeader, Button, Card, EmptyState, Loading, ErrorBox, Chip, Badge, BOOKING_STATUS,
} from '../components/kit';

type Booking = {
  id: string;
  client_name: string;
  client_phone: string;
  hairstyle?: { name: string; description?: string };
  service_type: 'home' | 'salon';
  status: 'pending' | 'accepted' | 'rejected' | 'in_progress' | 'completed' | 'cancelled';
  scheduled_time: string;
  location_address: string;
  client_price: number;
  service_fee: number;
  estimated_duration: number;
  created_at: string;
  // L'API renvoie le nom et la photo du coiffeur dans hairdresser.user
  hairdresser?: { full_name?: string; profile_photo?: string; user?: { full_name?: string; profile_photo?: string | null } };
  salon?: { name: string; address: string };
  has_rating?: boolean;
};

/** Nom du coiffeur (ou du salon) et sa photo */
const providerOf = (b: Booking) =>
  b.hairdresser?.user?.full_name || b.hairdresser?.full_name || b.salon?.name || 'Coiffeur';

const photoOf = (b: Booking) => {
  const url = b.hairdresser?.user?.profile_photo || b.hairdresser?.profile_photo;
  if (!url || url.startsWith('file://')) return null;
  if (/^https?:\/\//.test(url)) return url;
  const base = API_URL.replace('/api/v1', '');
  return url.startsWith('/') ? `${base}${url}` : `${base}/uploads/photos/${url.split('/').pop()}`;
};

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'C';

const Avatar = ({ booking, size = 48 }: { booking: Booking; size?: number }) => {
  const uri = photoOf(booking);
  const box = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={{ uri }} style={[box, { backgroundColor: ui.surface }]} />
  ) : (
    <View style={[box, { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: ui.primary, fontWeight: '800', fontSize: size * 0.36 }}>{initialsOf(providerOf(booking))}</Text>
    </View>
  );
};

type FilterKey = 'all' | 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';

const statusOf = (s: string) => BOOKING_STATUS[s] ?? BOOKING_STATUS.pending;

const DetailRow = ({ icon, label, value, sub }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; sub?: string | null }) => (
  <View style={detailStyles.row}>
    <View style={detailStyles.rowIcon}><Ionicons name={icon} size={18} color={ui.primary} /></View>
    <View style={detailStyles.rowBody}>
      <Text style={detailStyles.rowLabel}>{label}</Text>
      <Text style={detailStyles.rowValue}>{value}</Text>
      {sub ? <Text style={detailStyles.rowSub}>{sub}</Text> : null}
    </View>
  </View>
);

const BookingDetailModal = ({
  booking,
  onClose,
  onCancel,
  onRate,
  formatDate,
}: {
  booking: Booking | null;
  onClose: () => void;
  onCancel: (id: string) => void;
  onRate: (id: string) => void;
  formatDate: (d: string) => string;
}) => {
  const insets = useSafeAreaInsets();
  if (!booking) return null;
  const b = booking;
  const status = statusOf(b.status);
  const provider = providerOf(b);

  return (
    <View style={[sheet.card, { paddingBottom: 24 + insets.bottom }]}>
      <View style={sheet.handle} />
      <View style={sheet.header}>
        <Text style={type.section}>Détails du rendez-vous</Text>
        <TouchableOpacity onPress={onClose} hitSlop={12}>
          <Ionicons name="close" size={26} color={ui.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ marginBottom: 12 }}>
          <Badge label={status.label} tone={status.tone} />
        </View>

        <DetailRow icon="storefront-outline" label="Prestataire" value={provider} />
        <DetailRow
          icon="cut-outline"
          label="Prestation"
          value={b.hairstyle?.name || 'Prestation coiffure'}
          sub={b.hairstyle?.description}
        />
        <DetailRow icon="calendar-outline" label="Date et heure" value={formatDate(b.scheduled_time)} />
        <DetailRow
          icon={b.service_type === 'home' ? 'home-outline' : 'storefront-outline'}
          label="Lieu"
          value={b.service_type === 'home' ? 'À domicile' : 'En salon'}
          sub={b.location_address}
        />
        <DetailRow
          icon="cash-outline"
          label="Prix"
          value={formatBookingPrice(b.client_price)}
          sub={null}
        />
        {b.estimated_duration > 0 && (
          <DetailRow icon="time-outline" label="Durée estimée" value={`${b.estimated_duration} min`} />
        )}
        <DetailRow icon="person-outline" label="Client" value={b.client_name} sub={b.client_phone} />

        {b.status === 'pending' && (
          <Button
            label="Annuler le rendez-vous"
            variant="danger"
            icon="close-circle-outline"
            onPress={() => { onClose(); onCancel(b.id); }}
            style={{ marginTop: 20 }}
          />
        )}
        {b.status === 'completed' && !b.has_rating && (
          <Button
            label="Donner un avis"
            icon="star"
            onPress={() => { onClose(); onRate(b.id); }}
            style={{ marginTop: 20 }}
          />
        )}
      </ScrollView>
    </View>
  );
};

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tout' },
  { key: 'pending', label: BOOKING_STATUS.pending.label },
  { key: 'accepted', label: BOOKING_STATUS.accepted.label },
  { key: 'in_progress', label: BOOKING_STATUS.in_progress.label },
  { key: 'completed', label: BOOKING_STATUS.completed.label },
  { key: 'cancelled', label: BOOKING_STATUS.cancelled.label },
];

export const BookingsScreen = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const isGuest = useIsGuest();

  // Onglet « Rendez-vous » : pas de flèche retour. Écran empilé : flèche retour.
  const isTab = navigation.getState()?.type === 'tab';
  const showBack = !isTab && navigation.canGoBack();

  const [detailModal, setDetailModal] = useState<{ visible: boolean; booking: Booking | null }>({
    visible: false,
    booking: null,
  });

  const [ratingModal, setRatingModal] = useState<{ visible: boolean; bookingId: string | null }>({
    visible: false,
    bookingId: null,
  });
  const [selectedStars, setSelectedStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  const fetchBookings = async () => {
    try {
      setError(null);
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        setError('Connectez-vous pour voir vos rendez-vous.');
        return;
      }
      const response = await fetch(`${API_URL}/bookings/client`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        if (response.status === 401) {
          setError('Votre session a expiré. Déconnectez-vous puis reconnectez-vous.');
        } else if (response.status === 403) {
          setError('Ce compte n’est pas un compte client : les rendez-vous client ne sont pas disponibles.');
        } else if (response.status === 502 || response.status === 503) {
          setError('Le serveur démarre, réessayez dans quelques secondes.');
        } else {
          setError(body?.error?.message || body?.message || `Impossible de charger vos rendez-vous (erreur ${response.status}).`);
        }
        return;
      }
      const data = await response.json();
      if (data.success) {
        const bookingsData = data.data?.bookings ?? data.data ?? [];
        setBookings(Array.isArray(bookingsData) ? bookingsData : []);
      } else {
        setError(data.message || 'Impossible de charger vos rendez-vous.');
      }
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchBookings(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchBookings(); };

  const handleCancelBooking = async (bookingId: string) => {
    Alert.alert('Annuler le rendez-vous', 'Voulez-vous vraiment annuler ce rendez-vous ?', [
      { text: 'Non', style: 'cancel' },
      {
        text: 'Oui, annuler',
        style: 'destructive',
        onPress: async () => {
          try {
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${API_URL}/bookings/${bookingId}/cancel`, {
              method: 'PUT',
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            });
            const data = await response.json();
            if (data.success) {
              fetchBookings();
            } else {
              Alert.alert('Annulation impossible', data.message || 'Réessayez plus tard.');
            }
          } catch {
            Alert.alert('Annulation impossible', 'Une erreur est survenue. Réessayez plus tard.');
          }
        },
      },
    ]);
  };

  const openRatingModal = (bookingId: string) => {
    setSelectedStars(5);
    setComment('');
    setRatingModal({ visible: true, bookingId });
  };

  const handleSubmitRating = async () => {
    if (!ratingModal.bookingId) return;
    try {
      setSubmittingRating(true);
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${API_URL}/bookings/${ratingModal.bookingId}/rate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: selectedStars, comment }),
      });
      const data = await response.json();
      if (data.success) {
        setRatingModal({ visible: false, bookingId: null });
        Alert.alert('Merci !', 'Votre avis a bien été enregistré.');
        fetchBookings();
      } else {
        Alert.alert('Envoi impossible', data?.error?.message || data.message || 'Impossible d’enregistrer votre avis.');
        if (data?.error?.code === 'ALREADY_RATED') {
          setRatingModal({ visible: false, bookingId: null });
          fetchBookings();
        }
      }
    } catch {
      Alert.alert('Envoi impossible', 'Une erreur est survenue. Réessayez plus tard.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString('fr-FR', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

  const filtered = activeFilter === 'all'
    ? bookings
    : bookings.filter((b) => b.status === activeFilter);

  const stats = {
    total: bookings.length,
    pending: bookings.filter((b) => b.status === 'pending').length,
    completed: bookings.filter((b) => b.status === 'completed').length,
  };

  const renderItem = ({ item }: { item: Booking }) => {
    const status = statusOf(item.status);
    const provider = providerOf(item);

    return (
      <Card onPress={() => setDetailModal({ visible: true, booking: item })}>
        <View style={styles.cardTop}>
          <Avatar booking={item} />
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>{provider}</Text>
            <Text style={[type.secondary, { marginTop: 2 }]} numberOfLines={1}>
              {item.hairstyle?.name || 'Prestation coiffure'}
            </Text>
          </View>
          <Badge label={status.label} tone={status.tone} />
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Ionicons name="calendar-outline" size={16} color={ui.muted} />
            <Text style={styles.infoText}>{formatDate(item.scheduled_time)}</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name={item.service_type === 'home' ? 'home-outline' : 'storefront-outline'} size={16} color={ui.muted} />
            <Text style={styles.infoText} numberOfLines={1}>
              {item.service_type === 'home' ? 'À domicile' : 'En salon'}
              {item.location_address ? ` · ${item.location_address}` : ''}
            </Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="cash-outline" size={16} color={ui.muted} />
            <Text style={styles.infoText}>
              {formatBookingPrice(item.client_price)}
            </Text>
          </View>
        </View>

        <View style={styles.cardActions}>
          <Button
            small
            variant="ghost"
            label="Voir les détails"
            onPress={() => setDetailModal({ visible: true, booking: item })}
            style={styles.actionBtn}
          />
          {item.status === 'pending' && (
            <Button
              small
              variant="danger"
              label="Annuler"
              onPress={() => handleCancelBooking(item.id)}
              style={styles.actionBtn}
            />
          )}
          {item.status === 'completed' && !item.has_rating && (
            <Button
              small
              icon="star"
              label="Donner un avis"
              onPress={() => openRatingModal(item.id)}
              style={styles.actionBtn}
            />
          )}
          {item.status === 'completed' && item.has_rating && (
            <View style={styles.ratedPill}>
              <Ionicons name="star" size={14} color={ui.star} />
              <Text style={styles.ratedText}>Avis déposé</Text>
            </View>
          )}
        </View>
      </Card>
    );
  };

  if (isGuest) {
    return (
      <GuestPrompt
        icon="calendar-outline"
        title="Vos rendez-vous"
        message="Connectez-vous pour réserver un coiffeur et suivre vos rendez-vous."
      />
    );
  }

  const refreshButton = (
    <TouchableOpacity onPress={onRefresh} hitSlop={12}>
      <Ionicons name="refresh-outline" size={24} color={ui.ink} />
    </TouchableOpacity>
  );

  const header = showBack ? (
    <ScreenHeader title="Mes rendez-vous" large onBack={() => navigation.goBack()} right={refreshButton} />
  ) : (
    <View style={styles.titleRow}>
      <Text style={type.display}>Mes rendez-vous</Text>
      {refreshButton}
    </View>
  );

  if (loading) {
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

      {/* Résumé */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.total}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.pending}</Text>
          <Text style={styles.statLabel}>En attente</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.completed}</Text>
          <Text style={styles.statLabel}>Terminés</Text>
        </View>
      </View>

      {/* Filtres */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterList}
        >
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={activeFilter === f.key} onPress={() => setActiveFilter(f.key)} />
          ))}
        </ScrollView>
      </View>

      {error ? (
        <View style={styles.padded}>
          <ErrorBox message={error} onRetry={fetchBookings} />
        </View>
      ) : filtered.length > 0 ? (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.primary} colors={[ui.primary]} />}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.padded}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.primary} colors={[ui.primary]} />}
        >
          <EmptyState
            icon="calendar-outline"
            title={activeFilter === 'all' ? 'Aucun rendez-vous' : `Aucun rendez-vous ${BOOKING_STATUS[activeFilter]?.label?.toLowerCase() || ''}`}
            text="Prenez rendez-vous dès maintenant."
          />
        </ScrollView>
      )}

      {/* Nouvelle réservation */}
      <View style={[styles.footer, { bottom: 16 + (isTab ? 0 : insets.bottom) }]} pointerEvents="box-none">
        <Button label="Réserver" icon="add" onPress={() => navigation.navigate('CreateBooking')} />
      </View>

      {/* Détails */}
      <Modal visible={detailModal.visible} transparent animationType="slide" onRequestClose={() => setDetailModal({ visible: false, booking: null })}>
        <View style={sheet.overlay}>
          <BookingDetailModal
            booking={detailModal.booking}
            onClose={() => setDetailModal({ visible: false, booking: null })}
            onCancel={handleCancelBooking}
            onRate={openRatingModal}
            formatDate={formatDate}
          />
        </View>
      </Modal>

      {/* Avis */}
      <Modal
        visible={ratingModal.visible}
        transparent
        animationType="slide"
        onRequestClose={() => setRatingModal({ visible: false, bookingId: null })}
      >
        <View style={sheet.overlay}>
          <View style={[sheet.card, { gap: 16, paddingBottom: 24 + insets.bottom }]}>
            <View style={sheet.handle} />
            <View style={sheet.header}>
              <Text style={type.section}>Votre avis</Text>
              <TouchableOpacity onPress={() => setRatingModal({ visible: false, bookingId: null })} hitSlop={12}>
                <Ionicons name="close" size={26} color={ui.ink} />
              </TouchableOpacity>
            </View>

            <Text style={type.label}>Note</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setSelectedStars(star)} hitSlop={4}>
                  <Ionicons
                    name={star <= selectedStars ? 'star' : 'star-outline'}
                    size={40}
                    color={star <= selectedStars ? ui.star : ui.placeholder}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={type.label}>Commentaire (facultatif)</Text>
            <TextInput
              style={styles.commentInput}
              value={comment}
              onChangeText={setComment}
              placeholder="Décrivez votre expérience…"
              maxLength={1000}
              placeholderTextColor={ui.placeholder}
              multiline
              numberOfLines={3}
            />

            <Button label="Envoyer mon avis" onPress={handleSubmitRating} loading={submittingRating} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
};

const sheet = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  card: {
    backgroundColor: ui.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    maxHeight: '85%',
  },
  handle: { width: 36, height: 4, backgroundColor: ui.border, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
});

const detailStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: ui.border },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: ui.primarySoft, justifyContent: 'center', alignItems: 'center', marginRight: 12, marginTop: 2 },
  rowBody: { flex: 1 },
  rowLabel: { ...type.caption, marginBottom: 2 },
  rowValue: { fontSize: 15, color: ui.ink, fontWeight: '600' },
  rowSub: { fontSize: 13, color: ui.muted, marginTop: 2 },
});

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
  },
  padded: { padding: 20, paddingBottom: 120 },

  statsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 4 },
  statBox: { flex: 1, backgroundColor: ui.surface, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: '800', color: ui.ink },
  statLabel: { ...type.caption, marginTop: 2 },

  filterList: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },

  list: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 120, gap: 12 },

  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  infoGrid: { gap: 6 },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { fontSize: 14, color: ui.muted, flex: 1 },
  cardActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  actionBtn: { paddingHorizontal: 16 },
  ratedPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratedText: { fontSize: 13, color: ui.muted, fontWeight: '600' },

  footer: { position: 'absolute', left: 20, right: 20 },

  starsRow: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  commentInput: {
    borderRadius: radius.md,
    padding: 16,
    fontSize: 16,
    color: ui.ink,
    textAlignVertical: 'top',
    minHeight: 96,
    backgroundColor: ui.surface,
  },
});

export default BookingsScreen;
