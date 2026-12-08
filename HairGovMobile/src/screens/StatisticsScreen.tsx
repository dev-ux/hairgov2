import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PieChart } from 'react-native-chart-kit';
import { API_URL, STORAGE_KEYS } from '../config/constants';
import { ui, radius, type } from '../theme/ui';
import { Screen, ScreenHeader, Card, SectionTitle, EmptyState, Loading, ErrorBox, BOOKING_STATUS } from '../components/kit';

const { width: SCREEN_W } = Dimensions.get('window');
const BAR_H = 90;
const MONTHS_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

// ── Types ──────────────────────────────────────────────────────────────────
type BookingStatus = 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled' | 'rejected';
type Booking = {
  id: string;
  status: BookingStatus;
  service_type: 'home' | 'salon';
  client_price: number;
  service_fee: number;
  created_at: string;
  hairstyle?: { id: string; name: string };
  hairdresser?: { id: string };
};

// ── Stats computation ──────────────────────────────────────────────────────
function computeStats(bookings: Booking[]) {
  const count = (s: BookingStatus) => bookings.filter(b => b.status === s).length;
  const completed = count('completed');
  const cancelled  = count('cancelled');

  const totalSpent = bookings
    .filter(b => b.status === 'completed')
    .reduce((sum, b) => sum + (Number(b.client_price) || 0) + (Number(b.service_fee) || 0), 0);

  const hairstyleCounts: Record<string, number> = {};
  bookings.forEach(b => {
    if (b.hairstyle?.name)
      hairstyleCounts[b.hairstyle.name] = (hairstyleCounts[b.hairstyle.name] || 0) + 1;
  });

  const now = new Date();
  const monthlyData = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return {
      month: MONTHS_FR[d.getMonth()],
      count: bookings.filter(b => {
        const bd = new Date(b.created_at);
        return bd.getFullYear() === d.getFullYear() && bd.getMonth() === d.getMonth();
      }).length,
    };
  });

  return {
    total:        bookings.length,
    completed,
    cancelled,
    pending:      count('pending'),
    accepted:     count('accepted'),
    in_progress:  count('in_progress'),
    rejected:     count('rejected'),
    totalSpent:   Math.round(totalSpent),
    avgPerBooking: completed > 0 ? Math.round(totalSpent / completed) : 0,
    completionRate: (completed + cancelled) > 0
      ? Math.round((completed / (completed + cancelled)) * 100) : 0,
    homeCount:  bookings.filter(b => b.service_type === 'home').length,
    salonCount: bookings.filter(b => b.service_type === 'salon').length,
    topHairstyles: Object.entries(hairstyleCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    monthlyData,
    uniqueHairdressers: new Set(
      bookings.filter(b => b.hairdresser?.id).map(b => b.hairdresser!.id)
    ).size,
  };
}

// ── Sub-components ─────────────────────────────────────────────────────────
const KpiCard = ({ icon, label, value }: { icon: any; label: string; value: string }) => (
  <Card style={styles.kpiCard}>
    <View style={styles.kpiIcon}>
      <Ionicons name={icon} size={20} color={ui.primary} />
    </View>
    <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={styles.kpiLabel}>{label}</Text>
  </Card>
);

const ServiceBar = ({ label, count, total, icon }: {
  label: string; count: number; total: number; icon: any;
}) => (
  <View style={styles.svcRow}>
    <View style={styles.svcLeft}>
      <Ionicons name={icon} size={16} color={ui.ink} />
      <Text style={styles.svcLabel}>{label}</Text>
    </View>
    <View style={styles.track}>
      <View style={[styles.fill, { width: total > 0 ? `${Math.round((count / total) * 100)}%` : '0%' }]} />
    </View>
    <Text style={styles.svcCount}>{count}</Text>
  </View>
);

// ── Main Screen ────────────────────────────────────────────────────────────
const PIE_COLORS: Record<string, string> = {
  completed: ui.success,
  accepted: ui.primary,
  pending: ui.warning,
  in_progress: ui.primaryOnDark,
  cancelled: ui.danger,
  rejected: ui.muted,
};
const PIE_KEYS = ['completed', 'accepted', 'pending', 'in_progress', 'cancelled', 'rejected'] as const;

export const StatisticsScreen = () => {
  const navigation = useNavigation<any>();
  const [bookings, setBookings]   = useState<Booking[]>([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]         = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setError(null);
      const token = await AsyncStorage.getItem(STORAGE_KEYS.USER_TOKEN);
      if (!token) { setError('Connectez-vous pour voir vos statistiques.'); return; }

      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
      const [r1, r2] = await Promise.all([
        fetch(`${API_URL}/bookings/client`, { headers }),
        fetch(`${API_URL}/history/client`,  { headers }),
      ]);
      const [d1, d2] = await Promise.all([r1.json(), r2.json()]);

      const seen = new Set<string>();
      const all: Booking[] = [];
      const push = (b: Booking) => { if (!seen.has(b.id)) { seen.add(b.id); all.push(b); } };
      (d1.success ? d1.data?.bookings ?? [] : []).forEach(push);
      (d2.success ? d2.data?.bookings ?? [] : []).forEach(push);
      setBookings(all);
    } catch {
      setError('Impossible de charger les statistiques.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));

  const refresh = () => { setRefreshing(true); fetchData(); };

  const header = (
    <ScreenHeader
      title="Statistiques"
      onBack={() => navigation.goBack()}
      right={
        !loading ? (
          <TouchableOpacity onPress={refresh} hitSlop={12}>
            <Ionicons name="refresh-outline" size={24} color={ui.ink} />
          </TouchableOpacity>
        ) : undefined
      }
    />
  );

  if (loading) return (
    <Screen>
      {header}
      <Loading full />
    </Screen>
  );

  const s = computeStats(bookings);
  const maxMonthly   = Math.max(...s.monthlyData.map(m => m.count), 1);
  const maxHairstyle = s.topHairstyles[0]?.count || 1;

  const pieData = PIE_KEYS
    .map(key => ({
      name: BOOKING_STATUS[key].label,
      population: s[key as keyof typeof s] as number,
      color: PIE_COLORS[key],
      legendFontColor: ui.muted,
      legendFontSize: 12,
    }))
    .filter(d => d.population > 0);

  return (
    <Screen>
      {header}
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[ui.primary]} tintColor={ui.primary} />
        }
      >
        {/* ── Résumé ── */}
        <View style={styles.summary}>
          {[
            { label: 'Total',      value: String(s.total) },
            { label: 'Terminées',  value: String(s.completed) },
            { label: 'Réussite',   value: `${s.completionRate}%` },
            { label: 'En attente', value: String(s.pending) },
          ].map((item, i, arr) => (
            <View key={item.label} style={[styles.sumBox, i < arr.length - 1 && styles.sumDivider]}>
              <Text style={styles.sumVal}>{item.value}</Text>
              <Text style={styles.sumLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* ── Erreur ── */}
        {error && <View style={{ marginTop: 16 }}><ErrorBox message={error} onRetry={refresh} /></View>}

        {/* ── État vide ── */}
        {s.total === 0 && !error && (
          <View style={{ marginTop: 20 }}>
            <EmptyState
              icon="bar-chart-outline"
              title="Aucune donnée"
              text="Vos statistiques apparaîtront ici après vos premières réservations."
            />
          </View>
        )}

        {s.total > 0 && (
          <>
            {/* ── Résumé financier ── */}
            <SectionTitle title="Résumé financier" />
            <View style={styles.kpiGrid}>
              <KpiCard icon="cash-outline" label="Total dépensé" value={`${s.totalSpent.toLocaleString('fr-FR')} FCFA`} />
              <KpiCard icon="calculator-outline" label="Moyenne par prestation" value={`${s.avgPerBooking.toLocaleString('fr-FR')} FCFA`} />
              <KpiCard icon="cut-outline" label="Coiffeurs consultés" value={String(s.uniqueHairdressers)} />
              <KpiCard icon="close-circle-outline" label="Annulations" value={String(s.cancelled)} />
            </View>

            {/* ── Type de service ── */}
            <SectionTitle title="Type de service" />
            <Card>
              <ServiceBar label="À domicile" count={s.homeCount}  total={s.total} icon="home-outline" />
              <View style={{ height: 16 }} />
              <ServiceBar label="En salon"   count={s.salonCount} total={s.total} icon="storefront-outline" />
            </Card>

            {/* ── Répartition des statuts ── */}
            {pieData.length > 0 && (
              <>
                <SectionTitle title="Répartition des statuts" />
                <Card style={{ paddingHorizontal: 0, overflow: 'hidden' }}>
                  <PieChart
                    data={pieData}
                    width={SCREEN_W - 40}
                    height={200}
                    chartConfig={{ color: (opacity = 1) => `rgba(0,0,0,${opacity})` }}
                    accessor="population"
                    backgroundColor="transparent"
                    paddingLeft="10"
                    absolute
                  />
                </Card>
              </>
            )}

            {/* ── Services les plus demandés ── */}
            {s.topHairstyles.length > 0 && (
              <>
                <SectionTitle title="Services les plus demandés" />
                <Card>
                  {s.topHairstyles.map((h, i) => (
                    <View key={h.name} style={[styles.hsRow, i > 0 && { marginTop: 14 }]}>
                      <View style={[styles.rankBadge, i === 0 && { backgroundColor: ui.primary }]}>
                        <Text style={[styles.rankText, i === 0 && { color: ui.white }]}>{i + 1}</Text>
                      </View>
                      <Text style={styles.hsName} numberOfLines={1}>{h.name}</Text>
                      <View style={[styles.track, styles.hsTrack]}>
                        <View style={[styles.fill, { width: `${Math.round((h.count / maxHairstyle) * 100)}%` }]} />
                      </View>
                      <Text style={styles.hsCount}>{h.count}</Text>
                    </View>
                  ))}
                </Card>
              </>
            )}

            {/* ── Évolution sur 6 mois ── */}
            <SectionTitle title="Évolution sur 6 mois" />
            <Card>
              <View style={styles.barChart}>
                {s.monthlyData.map((m) => {
                  const fillH = m.count > 0
                    ? Math.max(Math.round((m.count / maxMonthly) * BAR_H), 6)
                    : 0;
                  return (
                    <View key={m.month} style={styles.barCol}>
                      <Text style={styles.barVal}>{m.count > 0 ? m.count : ''}</Text>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { height: fillH }]} />
                      </View>
                      <Text style={styles.barLabel}>{m.month}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 },

  // Résumé
  summary: { flexDirection: 'row', backgroundColor: ui.surface, borderRadius: radius.lg, paddingVertical: 16 },
  sumBox: { flex: 1, alignItems: 'center' },
  sumDivider: { borderRightWidth: 1, borderRightColor: ui.border },
  sumVal: { fontSize: 22, fontWeight: '800', color: ui.ink },
  sumLabel: { ...type.caption, marginTop: 2 },

  // KPI grid
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: (SCREEN_W - 50) / 2 },
  kpiIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: ui.primarySoft, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  kpiValue: { fontSize: 16, fontWeight: '800', color: ui.ink, marginBottom: 2 },
  kpiLabel: { fontSize: 13, color: ui.muted },

  // Barres horizontales
  track: { flex: 1, height: 10, backgroundColor: ui.surface, borderRadius: radius.pill, overflow: 'hidden' },
  fill:  { height: '100%', backgroundColor: ui.primary, borderRadius: radius.pill },
  svcRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  svcLeft:  { flexDirection: 'row', alignItems: 'center', gap: 6, width: 112 },
  svcLabel: { fontSize: 14, fontWeight: '600', color: ui.ink },
  svcCount: { width: 24, fontSize: 14, fontWeight: '700', color: ui.ink, textAlign: 'right' },

  // Top coiffures
  hsRow:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: ui.primarySoft, justifyContent: 'center', alignItems: 'center' },
  rankText:  { fontSize: 12, fontWeight: '800', color: ui.primary },
  hsName:    { flex: 1, fontSize: 14, fontWeight: '600', color: ui.ink },
  hsTrack:   { flex: 0, width: 80, height: 8 },
  hsCount:   { width: 20, fontSize: 14, fontWeight: '700', color: ui.ink, textAlign: 'right' },

  // Histogramme mensuel
  barChart: { flexDirection: 'row', alignItems: 'flex-end', height: BAR_H + 44 },
  barCol:   { flex: 1, alignItems: 'center' },
  barVal:   { fontSize: 12, fontWeight: '700', color: ui.ink, height: 16, textAlign: 'center' },
  barTrack: { height: BAR_H, justifyContent: 'flex-end', width: '60%' },
  barFill:  { width: '100%', backgroundColor: ui.primary, borderRadius: 6 },
  barLabel: { ...type.caption, marginTop: 6 },
});

export default StatisticsScreen;
