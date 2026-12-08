import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { ui } from '../../theme/ui';
import { proService, ProBooking, bookingDate } from '../../services/pro.service';
import { BookingCard, EmptyState, Loading, PillButton, proStyles } from './proUi';

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export default function ProAgendaScreen() {
  const [selected, setSelected] = useState(() => new Date());
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [bookings, setBookings] = useState<ProBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBookings(await proService.bookings(['accepted', 'in_progress', 'completed']));
    } catch {
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i)),
    [weekStart]
  );

  const dayBookings = useMemo(
    () => bookings
      .filter((b) => sameDay(bookingDate(b), selected))
      .sort((a, b) => bookingDate(a).getTime() - bookingDate(b).getTime()),
    [bookings, selected]
  );

  const shiftWeek = (delta: number) => {
    const next = new Date(weekStart);
    next.setDate(next.getDate() + delta * 7);
    setWeekStart(next);
    setSelected(next);
  };

  const goToday = () => {
    const today = new Date();
    setWeekStart(startOfWeek(today));
    setSelected(today);
  };

  const run = async (b: ProBooking, action: 'start' | 'complete') => {
    setBusy(b.id);
    try {
      await (action === 'start' ? proService.start(b.id) : proService.complete(b.id));
      await load();
    } catch (e: any) {
      Alert.alert('Action impossible', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setBusy(null);
    }
  };

  const today = new Date();
  const monthLabel = selected.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={proStyles.screenTitle}>Mon agenda</Text>
          {!sameDay(selected, today) && (
            <TouchableOpacity onPress={goToday} style={styles.todayBtn}>
              <Text style={styles.todayText}>Aujourd’hui</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.monthRow}>
          <TouchableOpacity onPress={() => shiftWeek(-1)} hitSlop={10}>
            <Ionicons name="chevron-back" size={22} color={ui.ink} />
          </TouchableOpacity>
          <Text style={styles.month}>{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}</Text>
          <TouchableOpacity onPress={() => shiftWeek(1)} hitSlop={10}>
            <Ionicons name="chevron-forward" size={22} color={ui.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.week}>
          {days.map((d, i) => {
            const active = sameDay(d, selected);
            const hasBooking = bookings.some((b) => sameDay(bookingDate(b), d));
            return (
              <TouchableOpacity key={i} style={[styles.day, active && styles.dayActive]} onPress={() => setSelected(d)}>
                <Text style={[styles.dayName, active && styles.dayTextActive]}>{DAY_NAMES[i]}</Text>
                <Text style={[styles.dayNum, active && styles.dayTextActive, !active && sameDay(d, today) && { color: ui.primary }]}>
                  {d.getDate()}
                </Text>
                <View style={[styles.dot, hasBooking && { backgroundColor: active ? ui.white : ui.primary }]} />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={ui.primary} />}
      >
        <Text style={styles.dayTitle}>
          {selected.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        {loading ? <Loading /> : dayBookings.length === 0 ? (
          <EmptyState icon="calendar-clear-outline" title="Aucun rendez-vous ce jour" text="Les demandes acceptées s’ajoutent automatiquement à votre agenda." />
        ) : dayBookings.map((b) => (
          <View key={b.id} style={styles.slot}>
            <Text style={styles.slotTime}>
              {bookingDate(b).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </Text>
            <View style={{ flex: 1 }}>
              <BookingCard booking={b}>
                {b.status === 'accepted' && (
                  <View style={styles.actions}>
                    <PillButton label="Démarrer la prestation" onPress={() => run(b, 'start')} loading={busy === b.id} />
                  </View>
                )}
                {b.status === 'in_progress' && (
                  <View style={styles.actions}>
                    <PillButton label="Terminer la prestation" onPress={() => run(b, 'complete')} loading={busy === b.id} />
                  </View>
                )}
              </BookingCard>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  header: { paddingHorizontal: 20, paddingTop: 20, borderBottomWidth: 1, borderBottomColor: ui.border, paddingBottom: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  todayBtn: { backgroundColor: ui.primarySoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  todayText: { color: ui.primary, fontWeight: '700', fontSize: 13 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 12 },
  month: { fontSize: 16, fontWeight: '700', color: ui.ink },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: 44, alignItems: 'center', paddingVertical: 8, borderRadius: 16 },
  dayActive: { backgroundColor: ui.primary },
  dayName: { fontSize: 12, fontWeight: '600', color: ui.muted },
  dayNum: { fontSize: 18, fontWeight: '800', color: ui.ink, marginTop: 4 },
  dayTextActive: { color: ui.white },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 4, backgroundColor: 'transparent' },

  content: { padding: 20, paddingBottom: 40 },
  dayTitle: { fontSize: 18, fontWeight: '800', color: ui.ink, marginBottom: 14, textTransform: 'capitalize' },
  slot: { flexDirection: 'row', gap: 10 },
  slotTime: { width: 46, fontSize: 13, fontWeight: '700', color: ui.muted, paddingTop: 20 },
  actions: { flexDirection: 'row', marginTop: 14 },
});
