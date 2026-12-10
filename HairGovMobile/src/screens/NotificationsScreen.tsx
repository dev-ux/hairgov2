import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { API_URL } from '../config/constants';
import { formatBookingPrice } from '../utils/price';
import { useAuth } from '../contexts/AuthContext';
import { getHairdresserBookings, Reservation } from '../services/hairdresser.service';
import { RootStackParamList } from '../navigation/AppNavigator';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Chip, Badge, BOOKING_STATUS, EmptyState, ErrorBox, Loading } from '../components/kit';

type Nav = NativeStackNavigationProp<RootStackParamList>;

type NotificationType = 'booking' | 'appointment' | 'promotion' | 'system' | 'payment';

type Notification = {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type?: NotificationType;
  content?: string;
  date?: string;
};

type Filter = 'all' | 'unread' | 'read' | 'bookings';

type IconName = keyof typeof Ionicons.glyphMap;

const TYPE_CONFIG: Record<string, { icon: IconName; label: string }> = {
  booking:     { icon: 'calendar-outline',           label: 'Réservation' },
  appointment: { icon: 'calendar-outline',           label: 'Rendez-vous' },
  promotion:   { icon: 'pricetag-outline',           label: 'Promotion' },
  system:      { icon: 'information-circle-outline', label: 'Information' },
  payment:     { icon: 'card-outline',               label: 'Paiement' },
  default:     { icon: 'notifications-outline',      label: 'Notification' },
};

const getConfig = (type?: string) => TYPE_CONFIG[type ?? ''] ?? TYPE_CONFIG.default;

const formatRelativeTime = (time: string) => {
  const date = new Date(time);
  if (isNaN(date.getTime())) return time;
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'À l’instant';
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Hier';
  if (days < 7)  return `Il y a ${days} jours`;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
    + ' · '
    + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

export default function NotificationsScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const isHairdresser = user?.user_type === 'hairdresser';

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [bookings, setBookings] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(isHairdresser ? 'bookings' : 'all');

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_URL}/notifications`);
      const result = await res.json();
      if (result.success && result.data) {
        setNotifications(result.data);
      } else {
        setError('Impossible de charger vos notifications.');
      }
    } catch {
      setError('Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBookings = useCallback(async () => {
    try {
      setLoadingBookings(true);
      const res = await getHairdresserBookings();
      if (res.success && res.data) {
        setBookings(res.data.bookings ?? []);
      }
    } catch { /* silent */ } finally {
      setLoadingBookings(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    if (isHairdresser) fetchBookings();
  }, [fetchNotifications, fetchBookings, isHairdresser]);

  const unreadCount = notifications.filter(n => !n.read).length;
  const pendingCount = bookings.filter(b => b.status === 'pending').length;

  const filteredNotifications = notifications.filter(n => {
    if (filter === 'unread') return !n.read;
    if (filter === 'read')   return  n.read;
    return true;
  });

  const handleNotifPress = async (item: Notification) => {
    if (!item.read) {
      try {
        await fetch(`${API_URL}/notifications/${item.id}/read`, { method: 'PUT' });
        setNotifications(prev => prev.map(n => n.id === item.id ? { ...n, read: true } : n));
      } catch { /* silent */ }
    }
    navigation.navigate('NotificationDetail', { notification: { ...item, read: true } });
  };

  const handleMarkAll = async () => {
    try {
      await fetch(`${API_URL}/notifications/read-all`, { method: 'PUT' });
    } catch { /* silent */ }
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleBookingPress = (reservation: Reservation) => {
    navigation.navigate('ReservationDetail', {
      reservation: {
        id: reservation.id,
        clientName: reservation.client_name,
        clientAvatar: reservation.client_avatar,
        hairstyleName: reservation.hairstyle?.name,
        description: reservation.hairstyle?.description || 'Service de coiffure',
        price: formatBookingPrice(reservation.client_price),
        locationPreference: reservation.service_type === 'home' ? 'domicile' : 'salon',
        clientCoordinates: { latitude: 5.3486, longitude: -4.0082, address: reservation.location_address },
        phoneNumber: reservation.client_phone,
        status: reservation.status,
        date: new Date(reservation.scheduled_time).toLocaleDateString('fr-FR'),
        time: new Date(reservation.scheduled_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      },
    });
  };

  const renderNotification = ({ item }: { item: Notification }) => {
    const cfg = getConfig(item.type);
    return (
      <TouchableOpacity
        style={[styles.card, !item.read && styles.cardUnread]}
        onPress={() => handleNotifPress(item)}
        activeOpacity={0.85}
      >
        <View style={styles.iconCircle}>
          <Ionicons name={cfg.icon} size={22} color={ui.primary} />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, !item.read && styles.cardTitleBold]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.cardTime}>{formatRelativeTime(item.date ?? item.time)}</Text>
          </View>
          <Text style={styles.cardMessage} numberOfLines={2}>
            {item.message}
          </Text>
          <View style={styles.cardFooter}>
            <Badge label={cfg.label} tone={item.read ? 'neutral' : 'primary'} />
            {!item.read && <View style={styles.unreadDot} />}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderBooking = ({ item }: { item: Reservation }) => {
    const sc = BOOKING_STATUS[item.status] ?? { label: item.status, tone: 'neutral' as const };
    const isNew = item.status === 'pending';
    return (
      <TouchableOpacity
        style={[styles.card, isNew && styles.cardUnread]}
        onPress={() => handleBookingPress(item)}
        activeOpacity={0.85}
      >
        <View style={styles.iconCircle}>
          <Ionicons name="cut-outline" size={22} color={ui.primary} />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, isNew && styles.cardTitleBold]} numberOfLines={1}>
              {item.client_name}
            </Text>
            <Badge label={sc.label} tone={sc.tone} />
          </View>

          <Text style={styles.cardMessage} numberOfLines={1}>
            {item.hairstyle?.name || 'Prestation'} · {item.service_type === 'home' ? 'À domicile' : 'En salon'}
          </Text>

          <View style={styles.bookingMeta}>
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={ui.muted} />
              <Text style={styles.metaText}>{formatDateTime(item.scheduled_time)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="cash-outline" size={14} color={ui.ink} />
              <Text style={[styles.metaText, styles.price]}>
                {formatBookingPrice(item.client_price)}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const showingBookings = filter === 'bookings';
  const isLoading = showingBookings ? loadingBookings : loading;
  const listData = showingBookings ? bookings : filteredNotifications;

  const FILTERS: { key: Filter; label: string; badge?: number }[] = [
    ...(isHairdresser ? [{ key: 'bookings' as Filter, label: 'Réservations', badge: pendingCount }] : []),
    { key: 'all',    label: 'Toutes' },
    { key: 'unread', label: 'Non lues', badge: unreadCount },
    { key: 'read',   label: 'Lues' },
  ];

  const headerAction = !showingBookings && unreadCount > 0 ? (
    <TouchableOpacity onPress={handleMarkAll} hitSlop={12} accessibilityLabel="Tout marquer comme lu">
      <Ionicons name="checkmark-done" size={24} color={ui.ink} />
    </TouchableOpacity>
  ) : showingBookings ? (
    <TouchableOpacity onPress={fetchBookings} hitSlop={12} accessibilityLabel="Actualiser">
      <Ionicons name="refresh" size={24} color={ui.ink} />
    </TouchableOpacity>
  ) : null;

  const subtitle = showingBookings
    ? pendingCount > 0 ? `${pendingCount} réservation${pendingCount > 1 ? 's' : ''} en attente` : null
    : unreadCount > 0 ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : null;

  return (
    <Screen>
      <ScreenHeader title="Notifications" onBack={() => navigation.goBack()} right={headerAction} />

      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      {/* Filtres */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map(f => (
            <Chip
              key={f.key}
              label={f.badge && f.badge > 0 ? `${f.label} (${f.badge})` : f.label}
              active={filter === f.key}
              onPress={() => setFilter(f.key)}
            />
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <Loading full />
      ) : !showingBookings && error ? (
        <View style={styles.state}>
          <ErrorBox message={error} onRetry={fetchNotifications} />
        </View>
      ) : listData.length === 0 ? (
        <View style={styles.state}>
          <EmptyState
            icon={showingBookings ? 'calendar-outline' : 'notifications-off-outline'}
            title={showingBookings ? 'Aucune réservation' : 'Aucune notification'}
            text={showingBookings
              ? 'Les nouvelles réservations apparaîtront ici.'
              : filter === 'unread' ? 'Vous avez tout lu.' : 'Vous n’avez aucune notification pour le moment.'}
          />
        </View>
      ) : (
        <FlatList
          data={listData as any[]}
          renderItem={showingBookings
            ? ({ item }) => renderBooking({ item: item as Reservation })
            : ({ item }) => renderNotification({ item: item as Notification })
          }
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  subtitle: { ...type.secondary, textAlign: 'center', marginTop: -6, marginBottom: 6 },
  filterRow: { paddingHorizontal: 20, paddingVertical: 8, gap: 8 },

  list: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },

  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: ui.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: ui.border,
    padding: 16,
    gap: 14,
  },
  cardUnread: { backgroundColor: ui.surface, borderColor: ui.surface },
  iconCircle: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: ui.primarySoft,
    justifyContent: 'center', alignItems: 'center',
  },
  cardBody: { flex: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: ui.ink, flex: 1 },
  cardTitleBold: { fontWeight: '800' },
  cardTime: { ...type.caption },
  cardMessage: { ...type.secondary, marginBottom: 10 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ui.primary },

  bookingMeta: { gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 13, color: ui.muted },
  price: { color: ui.ink, fontWeight: '700' },

  state: { paddingHorizontal: 20, paddingTop: 24 },
});
