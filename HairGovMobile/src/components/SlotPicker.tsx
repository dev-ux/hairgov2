// Choix d'un créneau libre : bande de jours + horaires disponibles calculés par le serveur
// (horaires d'ouverture, durée de la prestation, rendez-vous déjà pris).
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, type ScrollViewInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config/constants';
import { ui, radius, type } from '../theme/ui';

const DAYS_AHEAD = 21;
const AUTO_SEARCH_DAYS = 14; // « Dès que possible » : jours parcourus pour trouver un créneau
const DAY_WIDTH = 70; // largeur d'un jour + espacement

type Slot = { start: string; available: boolean };
type DayResponse = { closed: boolean; open?: string; close?: string; slots: Slot[] };

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** Libellé complet d'un créneau, ex. « samedi 20 décembre à 10:30 » */
export const slotLabel = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${timeLabel(iso)}`;
};

export default function SlotPicker({
  hairdresserId,
  hairstyleId,
  value,
  onChange,
  autoPickEarliest = false,
}: {
  hairdresserId: string;
  hairstyleId: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  /** Sélectionne le premier créneau libre (le client a choisi « Dès que possible ») */
  autoPickEarliest?: boolean;
}) {
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      return {
        key: ymd(d),
        weekday: i === 0 ? 'Auj.' : i === 1 ? 'Dem.' : d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
        day: d.getDate(),
        month: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
      };
    });
  }, []);

  const [date, setDate] = useState(days[0].key);
  const [data, setData] = useState<DayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [autoPicked, setAutoPicked] = useState(false);
  const autoSearch = useRef(autoPickEarliest);
  const stripRef = useRef<ScrollViewInstance>(null);

  // Nouvelle prestation : on repart du premier jour (et on recherche à nouveau le premier créneau)
  useEffect(() => {
    setDate(days[0].key);
    autoSearch.current = autoPickEarliest;
    setAutoPicked(false);
  }, [hairstyleId, days, autoPickEarliest]);

  const chooseDay = (key: string) => {
    autoSearch.current = false;
    setAutoPicked(false);
    setDate(key);
    onChange(null);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${API_URL}/hairdressers/${hairdresserId}/availability?date=${date}&hairstyle_id=${hairstyleId}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) throw new Error(json?.error?.message || 'Impossible de charger les disponibilités.');
        if (!cancelled) setData(json.data);
      })
      .catch((e) => { if (!cancelled) { setData(null); setError(e?.message ?? 'Impossible de charger les disponibilités.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [hairdresserId, hairstyleId, date, reload]);

  const available = (data?.slots ?? []).filter((s) => s.available);

  // « Dès que possible » : premier créneau libre, en passant aux jours suivants si besoin
  useEffect(() => {
    if (!autoSearch.current || loading || error || !data || value) return;
    if (available.length > 0) {
      autoSearch.current = false;
      setAutoPicked(true);
      onChange(available[0].start);
      return;
    }
    const index = days.findIndex((d) => d.key === date);
    if (index >= 0 && index < AUTO_SEARCH_DAYS - 1) {
      setDate(days[index + 1].key);
      stripRef.current?.scrollTo({ x: Math.max(0, (index + 1) * DAY_WIDTH - DAY_WIDTH), animated: true });
    } else {
      autoSearch.current = false;
    }
  }, [data, loading, error, value, available, days, date, onChange]);

  return (
    <View>
      <ScrollView ref={stripRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
        {days.map((d) => {
          const active = d.key === date;
          return (
            <TouchableOpacity
              key={d.key}
              style={[styles.day, active && styles.dayActive]}
              onPress={() => chooseDay(d.key)}
              activeOpacity={0.85}
            >
              <Text style={[styles.dayWeek, active && styles.dayTextActive]}>{d.weekday}</Text>
              <Text style={[styles.dayNum, active && styles.dayTextActive]}>{d.day}</Text>
              <Text style={[styles.dayMonth, active && styles.dayTextActive]}>{d.month}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {autoPicked && value ? (
        <Text style={[type.caption, { marginTop: 10 }]}>Premier créneau libre sélectionné. Vous pouvez en choisir un autre.</Text>
      ) : null}
      <View style={styles.slotsArea}>
        {loading ? (
          <ActivityIndicator color={ui.primary} style={{ marginVertical: 24 }} />
        ) : error ? (
          <TouchableOpacity style={styles.notice} onPress={() => setReload((n) => n + 1)}>
            <Ionicons name="refresh" size={18} color={ui.danger} />
            <Text style={[type.secondary, { color: ui.danger, flex: 1 }]}>{error} Touchez pour réessayer.</Text>
          </TouchableOpacity>
        ) : data?.closed ? (
          <View style={styles.notice}>
            <Ionicons name="moon-outline" size={18} color={ui.muted} />
            <Text style={[type.secondary, { flex: 1 }]}>Fermé ce jour-là. Choisissez un autre jour.</Text>
          </View>
        ) : available.length === 0 ? (
          <View style={styles.notice}>
            <Ionicons name="calendar-outline" size={18} color={ui.muted} />
            <Text style={[type.secondary, { flex: 1 }]}>Plus de créneau libre ce jour-là. Choisissez un autre jour.</Text>
          </View>
        ) : (
          <View style={styles.slots}>
            {available.map((s) => {
              const active = s.start === value;
              return (
                <TouchableOpacity
                  key={s.start}
                  style={[styles.slot, active && styles.slotActive]}
                  onPress={() => { setAutoPicked(false); onChange(active ? null : s.start); }}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.slotText, active && styles.slotTextActive]}>{timeLabel(s.start)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  days: { gap: 8, paddingRight: 20 },
  day: { width: 62, paddingVertical: 10, borderRadius: radius.md, backgroundColor: ui.surface, alignItems: 'center', gap: 2 },
  dayActive: { backgroundColor: ui.primary },
  dayWeek: { fontSize: 13, fontWeight: '600', color: ui.muted, textTransform: 'capitalize' },
  dayNum: { fontSize: 20, fontWeight: '800', color: ui.ink },
  dayMonth: { fontSize: 12, color: ui.muted },
  dayTextActive: { color: ui.white },
  slotsArea: { marginTop: 14, minHeight: 60 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '22%', paddingVertical: 12, borderRadius: radius.sm, backgroundColor: ui.surface, alignItems: 'center' },
  slotActive: { backgroundColor: ui.primary },
  slotText: { fontSize: 15, fontWeight: '700', color: ui.ink, fontVariant: ['tabular-nums'] },
  slotTextActive: { color: ui.white },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ui.surface, borderRadius: radius.md, padding: 16 },
});
