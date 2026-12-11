import { ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ui } from '../../theme/ui';
import { ProBooking, bookingDate, formatFcfa, toNumber, HairdresserProfile, ProUser } from '../../services/pro.service';

/** Ouvre l'itinéraire vers l'adresse du client (Plans sur iOS, Google Maps ailleurs) */
const openDirections = (b: ProBooking) => {
  const lat = toNumber(b.latitude);
  const lng = toNumber(b.longitude);
  const url = Platform.OS === 'ios'
    ? `http://maps.apple.com/?daddr=${lat},${lng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  Linking.openURL(url).catch(() => {});
};

export const STATUS_LABEL: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: 'En attente', color: ui.warning, bg: ui.warningSoft },
  accepted: { label: 'Confirmé', color: ui.success, bg: ui.successSoft },
  in_progress: { label: 'En cours', color: ui.primary, bg: ui.primarySoft },
  completed: { label: 'Terminé', color: ui.muted, bg: ui.surface },
  rejected: { label: 'Refusé', color: ui.danger, bg: ui.dangerSoft },
  cancelled: { label: 'Annulé', color: ui.danger, bg: ui.dangerSoft },
};

/** Ce qui manque au profil, uniquement des éléments modifiables dans l'app */
export const missingProfileItems = (user?: ProUser | null) => {
  const items: string[] = [];
  if (!user) return items;
  if (!user.profile_photo) items.push('photo de profil');
  if (!user.email) items.push('e-mail');
  if (!user.hairdresserProfile?.hairstyles?.length) items.push('prestations');
  return items;
};

export const ProfileBanner = ({ profile, missing, onPress }: { profile?: HairdresserProfile; missing: string[]; onPress: () => void }) => {
  if (profile?.registration_status === 'pending') {
    return (
      <View style={[styles.banner, { backgroundColor: ui.warningSoft }]}>
        <Ionicons name="hourglass-outline" size={22} color={ui.warning} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.bannerTitle, { color: ui.warning }]}>Profil en cours de validation</Text>
          <Text style={[styles.bannerText, { color: ui.warning }]}>
            L’équipe Scizz vérifie votre profil. Vous serez visible des clients dès sa validation.
            {missing.length ? ' En attendant, complétez votre profil.' : ''}
          </Text>
          {missing.length > 0 && (
            <TouchableOpacity onPress={onPress} style={styles.bannerButton}>
              <Text style={styles.bannerButtonText}>Compléter</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }
  if (!missing.length) return null;
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.banner, { backgroundColor: ui.secondary }]}>
      <Ionicons name="alert-circle" size={22} color={ui.white} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, { color: ui.white }]}>Votre profil n’est pas complet</Text>
        <Text style={[styles.bannerText, { color: ui.white }]}>Ajoutez : {missing.join(', ')}.</Text>
      </View>
      <Text style={styles.bannerLink}>Compléter</Text>
    </TouchableOpacity>
  );
};

export const SectionTitle = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {action && (
      <TouchableOpacity onPress={onAction} hitSlop={8}>
        <Text style={styles.sectionAction}>{action}</Text>
      </TouchableOpacity>
    )}
  </View>
);

export const EmptyState = ({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text?: string }) => (
  <View style={styles.empty}>
    <View style={styles.emptyIcon}>
      <Ionicons name={icon} size={30} color={ui.primary} />
    </View>
    <Text style={styles.emptyTitle}>{title}</Text>
    {text ? <Text style={styles.emptyText}>{text}</Text> : null}
  </View>
);

export const Loading = () => (
  <View style={{ paddingVertical: 40 }}>
    <ActivityIndicator color={ui.primary} />
  </View>
);

export const BookingCard = ({ booking, children }: { booking: ProBooking; children?: ReactNode }) => {
  const d = bookingDate(booking);
  const status = STATUS_LABEL[booking.status] ?? STATUS_LABEL.pending;
  return (
    <View style={styles.booking}>
      <View style={styles.bookingTop}>
        <View style={styles.dateBox}>
          <Text style={styles.dateDay}>{d.getDate()}</Text>
          <Text style={styles.dateMonth}>{d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bookingName} numberOfLines={1}>{booking.client_name}</Text>
          <Text style={styles.bookingSub} numberOfLines={1}>
            {booking.hairstyle?.name ?? 'Prestation'} · {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: status.bg }]}>
          <Text style={[styles.pillText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
      <View style={styles.bookingMeta}>
        <View style={styles.metaItem}>
          <Ionicons name={booking.service_type === 'home' ? 'home-outline' : 'storefront-outline'} size={16} color={ui.muted} />
          <Text style={styles.metaText}>{booking.service_type === 'home' ? 'À domicile' : 'En salon'}</Text>
        </View>
        {booking.loyalty_reward ? (
          <View style={styles.metaItem}>
            <Ionicons name="gift-outline" size={16} color={ui.primary} />
            <Text style={[styles.metaText, { color: ui.primary, fontWeight: '700' }]}>
              Coupe offerte{booking.loyalty_value ? ` · ${formatFcfa(booking.loyalty_value)} remboursés par Scizz` : ''}
            </Text>
          </View>
        ) : booking.client_price != null && (
          <View style={styles.metaItem}>
            <Ionicons name="cash-outline" size={16} color={ui.muted} />
            <Text style={styles.metaText}>{formatFcfa(booking.client_price)}</Text>
          </View>
        )}
      </View>
      {booking.location_address ? (
        <View style={[styles.metaItem, { marginTop: 6 }]}>
          <Ionicons name="location-outline" size={16} color={ui.muted} />
          <Text style={[styles.metaText, { flex: 1 }]} numberOfLines={2}>{booking.location_address}</Text>
          {booking.service_type === 'home' && toNumber(booking.latitude) !== 0 && (
            <TouchableOpacity onPress={() => openDirections(booking)} hitSlop={8} style={styles.metaItem}>
              <Ionicons name="navigate-outline" size={16} color={ui.primary} />
              <Text style={[styles.metaText, { color: ui.primary, fontWeight: '700' }]}>Itinéraire</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}
      {children}
    </View>
  );
};

export const PillButton = ({ label, onPress, variant = 'primary', loading }: { label: string; onPress: () => void; variant?: 'primary' | 'ghost'; loading?: boolean }) => (
  <TouchableOpacity
    style={[styles.pillButton, variant === 'primary' ? { backgroundColor: ui.primary } : { backgroundColor: ui.surface }]}
    onPress={onPress}
    disabled={loading}
    activeOpacity={0.85}
  >
    {loading ? (
      <ActivityIndicator color={variant === 'primary' ? ui.white : ui.ink} />
    ) : (
      <Text style={[styles.pillButtonText, { color: variant === 'primary' ? ui.white : ui.ink }]}>{label}</Text>
    )}
  </TouchableOpacity>
);

export const proStyles = StyleSheet.create({
  screenTitle: { fontSize: 30, fontWeight: '800', color: ui.ink, letterSpacing: -0.4 },
  card: { backgroundColor: ui.white, borderRadius: 20, borderWidth: 1, borderColor: ui.border, padding: 18 },
});

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderRadius: 18, padding: 16, marginBottom: 20 },
  bannerTitle: { fontSize: 15, fontWeight: '800' },
  bannerText: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  bannerLink: { color: ui.white, fontWeight: '800', fontSize: 14, textDecorationLine: 'underline', alignSelf: 'center' },
  bannerButton: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: ui.warning, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 7 },
  bannerButtonText: { color: ui.white, fontWeight: '700', fontSize: 13 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: ui.ink },
  sectionAction: { fontSize: 14, fontWeight: '700', color: ui.primary },

  empty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, backgroundColor: ui.surface, borderRadius: 20 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: ui.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, color: ui.muted, textAlign: 'center', marginTop: 6 },

  booking: { backgroundColor: ui.white, borderRadius: 20, borderWidth: 1, borderColor: ui.border, padding: 16, marginBottom: 12 },
  bookingTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateBox: { width: 52, height: 56, borderRadius: 14, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontSize: 20, fontWeight: '800', color: ui.primary, lineHeight: 22 },
  dateMonth: { fontSize: 12, fontWeight: '700', color: ui.primary, textTransform: 'uppercase' },
  bookingName: { fontSize: 16, fontWeight: '700', color: ui.ink },
  bookingSub: { fontSize: 14, color: ui.muted, marginTop: 3 },
  pill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: '700' },
  bookingMeta: { flexDirection: 'row', gap: 18, marginTop: 12 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 14, color: ui.muted },

  pillButton: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pillButtonText: { fontSize: 15, fontWeight: '700' },
});
