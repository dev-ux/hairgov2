import { useState } from 'react';
import { View, Text, StyleSheet, Switch, TouchableOpacity, Modal, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { ui, radius, type } from '../theme/ui';
import { Button } from './kit';

/** Horaires d'ouverture : un créneau par jour, null = fermé. Heures au format "HH:MM". */
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type DayHours = { open: string; close: string } | null;
export type BusinessHours = Record<DayKey, DayHours>;

export const DAYS: { key: DayKey; label: string; short: string }[] = [
  { key: 'mon', label: 'Lundi', short: 'Lun' },
  { key: 'tue', label: 'Mardi', short: 'Mar' },
  { key: 'wed', label: 'Mercredi', short: 'Mer' },
  { key: 'thu', label: 'Jeudi', short: 'Jeu' },
  { key: 'fri', label: 'Vendredi', short: 'Ven' },
  { key: 'sat', label: 'Samedi', short: 'Sam' },
  { key: 'sun', label: 'Dimanche', short: 'Dim' },
];

export const DEFAULT_HOURS: BusinessHours = {
  mon: { open: '09:00', close: '19:00' },
  tue: { open: '09:00', close: '19:00' },
  wed: { open: '09:00', close: '19:00' },
  thu: { open: '09:00', close: '19:00' },
  fri: { open: '09:00', close: '19:00' },
  sat: { open: '09:00', close: '18:00' },
  sun: null,
};

const isTime = (v: any) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);

/** Lit les horaires renvoyés par l'API (objet ou chaîne JSON) ; null si absents ou illisibles. */
export const parseBusinessHours = (raw: unknown): BusinessHours | null => {
  let value: any = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  const out = {} as BusinessHours;
  for (const { key } of DAYS) {
    const d = value[key];
    out[key] = d && isTime(d.open) && isTime(d.close) ? { open: d.open, close: d.close } : null;
  }
  return out;
};

const display = (hhmm: string) => hhmm.replace(':', 'h');

/** Résumé lisible, ex. ["Lun – Ven : 09h00 – 19h00", "Sam : 09h00 – 18h00", "Dim : fermé"]. */
export const summarizeBusinessHours = (hours: BusinessHours): string[] => {
  const lines: string[] = [];
  let i = 0;
  while (i < DAYS.length) {
    const cur = hours[DAYS[i].key];
    let j = i;
    while (
      j + 1 < DAYS.length &&
      JSON.stringify(hours[DAYS[j + 1].key]) === JSON.stringify(cur)
    ) j++;
    const days = i === j ? DAYS[i].short : `${DAYS[i].short} – ${DAYS[j].short}`;
    lines.push(`${days} : ${cur ? `${display(cur.open)} – ${display(cur.close)}` : 'fermé'}`);
    i = j + 1;
  }
  return lines;
};

const toDate = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const fromDate = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

type Editing = { day: DayKey; field: 'open' | 'close' } | null;

export default function OpeningHoursEditor({
  value,
  onChange,
}: {
  value: BusinessHours;
  onChange: (next: BusinessHours) => void;
}) {
  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState<Date>(new Date());

  const setDay = (day: DayKey, hours: DayHours) => onChange({ ...value, [day]: hours });

  const toggleDay = (day: DayKey, open: boolean) =>
    setDay(day, open ? (value[day] ?? { open: '09:00', close: '19:00' }) : null);

  const startEdit = (day: DayKey, field: 'open' | 'close') => {
    const current = value[day];
    if (!current) return;
    setDraft(toDate(current[field]));
    setEditing({ day, field });
  };

  const applyTime = (time: string, target: NonNullable<Editing>) => {
    const current = value[target.day];
    if (!current) return;
    setDay(target.day, { ...current, [target.field]: time });
  };

  const copyMondayToWeekdays = () => {
    const mon = value.mon;
    onChange({ ...value, tue: mon, wed: mon, thu: mon, fri: mon });
  };

  const invalidDays = DAYS.filter(({ key }) => {
    const d = value[key];
    return d && d.close <= d.open;
  });

  return (
    <View>
      <View style={styles.card}>
        {DAYS.map(({ key, label }, index) => {
          const hours = value[key];
          return (
            <View key={key} style={[styles.row, index > 0 && styles.rowBorder]}>
              <View style={styles.dayCol}>
                <Text style={styles.day}>{label}</Text>
                {!hours && <Text style={styles.closed}>Fermé</Text>}
              </View>
              {hours && (
                <View style={styles.times}>
                  <TouchableOpacity style={styles.time} onPress={() => startEdit(key, 'open')} activeOpacity={0.8}>
                    <Text style={styles.timeText}>{display(hours.open)}</Text>
                  </TouchableOpacity>
                  <Text style={styles.dash}>–</Text>
                  <TouchableOpacity style={styles.time} onPress={() => startEdit(key, 'close')} activeOpacity={0.8}>
                    <Text style={styles.timeText}>{display(hours.close)}</Text>
                  </TouchableOpacity>
                </View>
              )}
              <Switch
                value={!!hours}
                onValueChange={(open) => toggleDay(key, open)}
                trackColor={{ false: ui.track, true: ui.primary }}
                thumbColor={ui.white}
              />
            </View>
          );
        })}
      </View>

      {value.mon && (
        <TouchableOpacity style={styles.copy} onPress={copyMondayToWeekdays} hitSlop={8}>
          <Ionicons name="copy-outline" size={16} color={ui.primary} />
          <Text style={styles.copyText}>Appliquer les horaires du lundi jusqu'au vendredi</Text>
        </TouchableOpacity>
      )}

      {invalidDays.length > 0 && (
        <Text style={styles.warning}>
          L'heure de fermeture doit être après l'heure d'ouverture ({invalidDays.map((d) => d.label).join(', ')}).
        </Text>
      )}

      {/* Android : boîte de dialogue native */}
      {Platform.OS === 'android' && editing && (
        <DateTimePicker
          value={draft}
          mode="time"
          is24Hour
          minuteInterval={5}
          onChange={(event, date) => {
            const target = editing;
            setEditing(null);
            if (event.type === 'set' && date) applyTime(fromDate(date), target);
          }}
        />
      )}

      {/* iOS : roue dans une feuille en bas d'écran */}
      {Platform.OS === 'ios' && (
        <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setEditing(null)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {editing
                ? `${DAYS.find((d) => d.key === editing.day)?.label} · ${editing.field === 'open' ? 'Ouverture' : 'Fermeture'}`
                : ''}
            </Text>
            <DateTimePicker
              value={draft}
              mode="time"
              display="spinner"
              locale="fr-FR"
              minuteInterval={5}
              onChange={(_, date) => date && setDraft(date)}
              style={{ alignSelf: 'stretch' }}
              textColor={ui.ink}
            />
            <Button
              label="Valider"
              onPress={() => {
                if (editing) applyTime(fromDate(draft), editing);
                setEditing(null);
              }}
            />
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: ui.surface, borderRadius: radius.lg, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
  rowBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  dayCol: { flex: 1 },
  day: { ...type.headline },
  closed: { ...type.secondary, marginTop: 2 },
  times: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { backgroundColor: ui.white, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: ui.border },
  timeText: { fontSize: 15, fontWeight: '700', color: ui.ink, fontVariant: ['tabular-nums'] },
  dash: { color: ui.muted, fontWeight: '700' },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, alignSelf: 'flex-start' },
  copyText: { fontSize: 14, fontWeight: '700', color: ui.primary },
  warning: { ...type.secondary, color: ui.danger, marginTop: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: ui.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, gap: 8 },
  sheetTitle: { ...type.headline, textAlign: 'center' },
});
