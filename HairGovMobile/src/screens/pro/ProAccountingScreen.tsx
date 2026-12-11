// Comptabilité du coiffeur : bénéfice de la période, recettes (rendez-vous Scizz + hors app),
// dépenses, commissions, évolution, répartition, journal des opérations et saisie.
import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, Alert, Share, Platform,
  KeyboardAvoidingView, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { proService, AccountLine, AccountSummary, EntryKind } from '../../services/pro.service';
import { Button, ErrorBox, Loading } from '../../components/kit';
import { ui, radius, type } from '../../theme/ui';

type IconName = keyof typeof Ionicons.glyphMap;
type Range = 'week' | 'month' | 'year';

const CATEGORIES: Record<EntryKind, { key: string; label: string; icon: IconName }[]> = {
  income: [
    { key: 'service', label: 'Prestation hors app', icon: 'cut-outline' },
    { key: 'product_sale', label: 'Vente de produits', icon: 'bag-handle-outline' },
    { key: 'tip', label: 'Pourboire', icon: 'gift-outline' },
    { key: 'other_income', label: 'Autre recette', icon: 'add-circle-outline' },
  ],
  expense: [
    { key: 'supplies', label: 'Produits et mèches', icon: 'color-palette-outline' },
    { key: 'rent', label: 'Loyer', icon: 'home-outline' },
    { key: 'transport', label: 'Transport', icon: 'bus-outline' },
    { key: 'equipment', label: 'Matériel', icon: 'construct-outline' },
    { key: 'staff', label: 'Aide ou salarié', icon: 'people-outline' },
    { key: 'utilities', label: 'Électricité et eau', icon: 'flash-outline' },
    { key: 'phone', label: 'Téléphone et internet', icon: 'phone-portrait-outline' },
    { key: 'other_expense', label: 'Autre dépense', icon: 'remove-circle-outline' },
  ],
};

const METHODS = [
  { key: 'cash', label: 'Espèces' },
  { key: 'wave', label: 'Wave' },
  { key: 'orange_money', label: 'Orange Money' },
  { key: 'mtn_money', label: 'MTN MoMo' },
  { key: 'moov_money', label: 'Moov Money' },
  { key: 'card', label: 'Carte' },
  { key: 'other', label: 'Autre' },
];

const categoryInfo = (key: string): { label: string; icon: IconName } => {
  if (key === 'commission') return { label: 'Commission Scizz', icon: 'receipt-outline' };
  const all = [...CATEGORIES.income, ...CATEGORIES.expense];
  const found = all.find((c) => c.key === key);
  return found ?? { label: 'Autre', icon: 'ellipse-outline' };
};
const methodLabel = (key?: string | null) => METHODS.find((m) => m.key === key)?.label ?? '';

const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
const signed = (n: number) => `${n < 0 ? '−' : ''}${fcfa(Math.abs(n))}`;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Bornes de la période affichée, décalée de `offset` semaines / mois / années */
const periodOf = (range: Range, offset: number) => {
  const now = new Date();
  if (range === 'week') {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const label = `Du ${monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} au ${sunday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
    return { from: ymd(monday), to: ymd(sunday), label };
  }
  if (range === 'month') {
    const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const label = first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    return { from: ymd(first), to: ymd(last), label: label.charAt(0).toUpperCase() + label.slice(1) };
  }
  const year = now.getFullYear() + offset;
  return { from: `${year}-01-01`, to: `${year}-12-31`, label: String(year) };
};

const dayHeading = (s: string) => {
  const d = parseYmd(s);
  const today = new Date();
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - d.getTime()) / 86400000);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === 1) return 'Hier';
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

type Editor = {
  id?: string;
  kind: EntryKind;
  amount: string;
  category: string;
  payment_method: string;
  entry_date: string;
  label: string;
};

export default function ProAccountingScreen() {
  const [range, setRange] = useState<Range>('month');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ summary: AccountSummary; lines: AccountLine[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDate, setShowDate] = useState(false);

  const period = useMemo(() => periodOf(range, offset), [range, offset]);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await proService.accounting(period.from, period.to));
    } catch (e: any) {
      const status = e?.status ?? e?.response?.status;
      setError(status === 404 ? 'La comptabilité n’est pas encore disponible sur le serveur. Réessayez dans quelques minutes.' : 'Impossible de charger votre comptabilité.');
    } finally {
      setRefreshing(false);
    }
  }, [period.from, period.to]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const changeRange = (r: Range) => {
    setRange(r);
    setOffset(0);
    setData(null);
  };
  const shift = (delta: number) => {
    setOffset((o) => Math.min(0, o + delta));
    setData(null);
  };

  const openNew = (kind: EntryKind) =>
    setEditor({ kind, amount: '', category: CATEGORIES[kind][0].key, payment_method: 'cash', entry_date: ymd(new Date()), label: '' });

  const openEdit = (line: AccountLine) =>
    setEditor({
      id: line.id,
      kind: line.kind,
      amount: String(line.amount),
      category: line.category,
      payment_method: line.payment_method || 'cash',
      entry_date: line.entry_date,
      label: line.label || '',
    });

  const amount = editor ? parseInt(editor.amount, 10) : NaN;
  const canSave = !!editor && Number.isFinite(amount) && amount > 0;

  const save = async () => {
    if (!editor || !canSave) return;
    setSaving(true);
    const body = {
      kind: editor.kind,
      amount,
      category: editor.category,
      payment_method: editor.payment_method,
      entry_date: editor.entry_date,
      label: editor.label.trim() || null,
    };
    try {
      if (editor.id) await proService.updateEntry(editor.id, body);
      else await proService.addEntry(body);
      setEditor(null);
      load();
    } catch (e: any) {
      Alert.alert('Enregistrement impossible', e?.response?.data?.error?.message ?? e?.message ?? 'Réessayez plus tard.');
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editor?.id) return;
    const id = editor.id;
    Alert.alert('Supprimer cette opération ?', undefined, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            await proService.removeEntry(id);
            setEditor(null);
            load();
          } catch (e: any) {
            Alert.alert('Suppression impossible', e?.message ?? 'Réessayez plus tard.');
          }
        },
      },
    ]);
  };

  const share = () => {
    if (!data) return;
    const s = data.summary;
    const lines = [
      `Bilan Scizz – ${period.label}`,
      '',
      `Recettes : ${fcfa(s.income.total)}`,
      `  dont rendez-vous Scizz : ${fcfa(s.income.app.total)} (${s.income.app.count})`,
      `  dont hors app : ${fcfa(s.income.manual.total)} (${s.income.manual.count})`,
      `Dépenses : ${fcfa(s.expenses.total)}`,
      ...s.expenses.by_category.map((c) => `  ${categoryInfo(c.category).label} : ${fcfa(c.total)}`),
      `Commissions Scizz : ${fcfa(s.commissions.total)}`,
      '',
      `Bénéfice net : ${signed(s.net)}`,
    ];
    Share.share({ message: lines.join('\n') }).catch(() => {});
  };

  const groups = useMemo(() => {
    const map = new Map<string, AccountLine[]>();
    (data?.lines ?? []).forEach((l) => map.set(l.entry_date, [...(map.get(l.entry_date) ?? []), l]));
    return [...map.entries()];
  }, [data]);

  const s = data?.summary;
  const maxPoint = Math.max(1, ...(s?.series.points ?? []).map((p) => Math.max(p.income, p.expense)));
  const maxExpense = Math.max(1, ...(s?.expenses.by_category ?? []).map((c) => c.total));

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={ui.primary} />}
      >
        {/* Période */}
        <View style={styles.segment}>
          {(['week', 'month', 'year'] as Range[]).map((r) => (
            <TouchableOpacity key={r} style={[styles.segmentItem, range === r && styles.segmentActive]} onPress={() => changeRange(r)}>
              <Text style={[styles.segmentText, range === r && styles.segmentTextActive]}>
                {r === 'week' ? 'Semaine' : r === 'month' ? 'Mois' : 'Année'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.periodRow}>
          <TouchableOpacity onPress={() => shift(-1)} hitSlop={12} accessibilityLabel="Période précédente">
            <Ionicons name="chevron-back" size={24} color={ui.ink} />
          </TouchableOpacity>
          <Text style={styles.periodLabel}>{period.label}</Text>
          <TouchableOpacity onPress={() => shift(1)} hitSlop={12} disabled={offset === 0} accessibilityLabel="Période suivante">
            <Ionicons name="chevron-forward" size={24} color={offset === 0 ? ui.track : ui.ink} />
          </TouchableOpacity>
        </View>

        {error ? <ErrorBox message={error} onRetry={load} /> : null}

        {!s && !error ? <Loading /> : null}

        {s && (
          <>
            {/* Bénéfice */}
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>Bénéfice net</Text>
              <Text style={[styles.heroValue, s.net < 0 && { color: '#FFB4AB' }]}>{signed(s.net)}</Text>
              <Text style={styles.heroText}>
                {fcfa(s.income.total)} de recettes − {fcfa(s.expenses.total)} de dépenses − {fcfa(s.commissions.total)} de commissions
              </Text>
            </View>

            <View style={styles.tiles}>
              <View style={styles.tile}>
                <View style={[styles.tileIcon, { backgroundColor: ui.successSoft }]}><Ionicons name="arrow-down" size={18} color={ui.success} /></View>
                <Text style={type.caption}>Recettes</Text>
                <Text style={styles.tileValue}>{fcfa(s.income.total)}</Text>
                <Text style={type.caption}>
                  {s.income.app.count} RDV Scizz · {s.income.manual.count} hors app
                </Text>
              </View>
              <View style={styles.tile}>
                <View style={[styles.tileIcon, { backgroundColor: ui.dangerSoft }]}><Ionicons name="arrow-up" size={18} color={ui.danger} /></View>
                <Text style={type.caption}>Dépenses</Text>
                <Text style={styles.tileValue}>{fcfa(s.expenses.total + s.commissions.total)}</Text>
                <Text style={type.caption}>dont {fcfa(s.commissions.total)} de commissions</Text>
              </View>
            </View>
            {s.income.app.unpriced > 0 && (
              <Text style={[type.caption, { marginTop: 8 }]}>
                {s.income.app.unpriced} rendez-vous sans prix enregistré ne sont pas comptés dans les recettes.
              </Text>
            )}

            {/* Évolution */}
            <Text style={styles.sectionTitle}>Évolution</Text>
            <View style={styles.card}>
              <View style={styles.chart}>
                {s.series.points.map((p) => (
                  <View key={p.period} style={styles.chartCol}>
                    <View style={styles.chartBars}>
                      <View style={[styles.bar, { height: `${(p.income / maxPoint) * 100}%`, backgroundColor: ui.primary }]} />
                      <View style={[styles.bar, { height: `${(p.expense / maxPoint) * 100}%`, backgroundColor: ui.secondary }]} />
                    </View>
                  </View>
                ))}
              </View>
              <View style={styles.chartAxis}>
                <Text style={type.caption}>{axisLabel(s.series.points[0]?.period, s.series.unit)}</Text>
                <Text style={type.caption}>{axisLabel(s.series.points[s.series.points.length - 1]?.period, s.series.unit)}</Text>
              </View>
              <View style={styles.legend}>
                <LegendDot color={ui.primary} label="Recettes" />
                <LegendDot color={ui.secondary} label="Dépenses et commissions" />
              </View>
            </View>

            {/* Où va l'argent */}
            {s.expenses.by_category.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Où part votre argent</Text>
                <View style={styles.card}>
                  {s.expenses.by_category.map((c) => (
                    <View key={c.category} style={styles.catRow}>
                      <Ionicons name={categoryInfo(c.category).icon} size={18} color={ui.inkSoft} />
                      <View style={{ flex: 1 }}>
                        <View style={styles.catHead}>
                          <Text style={type.body}>{categoryInfo(c.category).label}</Text>
                          <Text style={styles.catValue}>{fcfa(c.total)}</Text>
                        </View>
                        <View style={styles.catTrack}>
                          <View style={[styles.catFill, { width: `${(c.total / maxExpense) * 100}%` }]} />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* Encaissements par moyen de paiement */}
            {s.by_payment_method.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Encaissé hors app</Text>
                <View style={styles.methods}>
                  {s.by_payment_method.map((m) => (
                    <View key={m.method} style={styles.method}>
                      <Text style={type.caption}>{methodLabel(m.method)}</Text>
                      <Text style={styles.methodValue}>{fcfa(m.total)}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* Journal */}
            <View style={styles.journalHead}>
              <Text style={[styles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>Journal</Text>
              <TouchableOpacity onPress={share} style={styles.shareBtn} hitSlop={8}>
                <Ionicons name="share-outline" size={18} color={ui.primary} />
                <Text style={styles.shareText}>Partager le bilan</Text>
              </TouchableOpacity>
            </View>
            {groups.length === 0 ? (
              <View style={[styles.card, { alignItems: 'center', gap: 6 }]}>
                <Ionicons name="wallet-outline" size={28} color={ui.muted} />
                <Text style={type.headline}>Aucune opération sur cette période</Text>
                <Text style={[type.secondary, { textAlign: 'center' }]}>
                  Vos rendez-vous terminés s’ajoutent tout seuls. Ajoutez vos clients sans rendez-vous et vos dépenses avec les boutons ci-dessous.
                </Text>
              </View>
            ) : (
              groups.map(([date, lines]) => (
                <View key={date} style={{ marginBottom: 14 }}>
                  <Text style={styles.dayHeading}>{dayHeading(date)}</Text>
                  <View style={styles.card}>
                    {lines.map((l, i) => {
                      const info = categoryInfo(l.category);
                      const income = l.kind === 'income';
                      return (
                        <TouchableOpacity
                          key={`${l.source}-${l.id}`}
                          style={[styles.line, i > 0 && styles.lineBorder]}
                          disabled={!l.editable}
                          onPress={() => openEdit(l)}
                        >
                          <View style={[styles.lineIcon, { backgroundColor: income ? ui.successSoft : ui.dangerSoft }]}>
                            <Ionicons name={l.source === 'app' ? 'calendar-outline' : l.source === 'scizz_refund' ? 'gift-outline' : info.icon} size={18} color={income ? ui.success : ui.danger} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={type.headline} numberOfLines={1}>{l.label || info.label}</Text>
                            <Text style={type.caption} numberOfLines={1}>
                              {l.source === 'app'
                                ? `Rendez-vous Scizz${l.travel_fee ? ` · dont ${fcfa(l.travel_fee)} de déplacement` : ''}`
                                : l.source === 'commission'
                                  ? 'Prélevée sur votre solde'
                                  : l.source === 'scizz_refund'
                                  ? 'Carte de fidélité · versé sur votre solde'
                                  : [info.label, methodLabel(l.payment_method)].filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                          <Text style={[styles.lineAmount, { color: income ? ui.success : ui.danger }]}>
                            {l.amount_unknown ? 'Prix ?' : `${income ? '+' : '−'}${fcfa(l.amount)}`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Recette" icon="add" onPress={() => openNew('income')} style={{ flex: 1 }} />
        <Button label="Dépense" icon="remove" variant="soft" onPress={() => openNew('expense')} style={{ flex: 1 }} />
      </View>

      {/* Saisie d'une opération */}
      <Modal visible={!!editor} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditor(null)}>
        {editor && (
          <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <View style={styles.sheetHeader}>
                <TouchableOpacity onPress={() => setEditor(null)} hitSlop={10}>
                  <Ionicons name="close" size={28} color={ui.ink} />
                </TouchableOpacity>
                <Text style={styles.sheetTitle}>
                  {editor.id ? 'Modifier' : editor.kind === 'income' ? 'Nouvelle recette' : 'Nouvelle dépense'}
                </Text>
                <View style={{ width: 28 }} />
              </View>

              <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
                <View style={styles.segment}>
                  {(['income', 'expense'] as EntryKind[]).map((k) => (
                    <TouchableOpacity
                      key={k}
                      style={[styles.segmentItem, editor.kind === k && styles.segmentActive]}
                      onPress={() => setEditor({ ...editor, kind: k, category: k === editor.kind ? editor.category : CATEGORIES[k][0].key })}
                    >
                      <Text style={[styles.segmentText, editor.kind === k && styles.segmentTextActive]}>
                        {k === 'income' ? 'Recette' : 'Dépense'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Montant</Text>
                <View style={styles.amountInput}>
                  <TextInput
                    style={styles.amountText}
                    value={editor.amount}
                    onChangeText={(t) => setEditor({ ...editor, amount: t.replace(/\D/g, '').slice(0, 9) })}
                    placeholder="0"
                    placeholderTextColor={ui.placeholder}
                    keyboardType="number-pad"
                    autoFocus={!editor.id}
                  />
                  <Text style={styles.currency}>FCFA</Text>
                </View>

                <Text style={styles.label}>Catégorie</Text>
                <View style={styles.chips}>
                  {CATEGORIES[editor.kind].map((c) => {
                    const active = editor.category === c.key;
                    return (
                      <TouchableOpacity key={c.key} style={[styles.chip, active && styles.chipActive]} onPress={() => setEditor({ ...editor, category: c.key })}>
                        <Ionicons name={c.icon} size={16} color={active ? ui.white : ui.ink} />
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>{editor.kind === 'income' ? 'Encaissé par' : 'Payé par'}</Text>
                <View style={styles.chips}>
                  {METHODS.map((m) => {
                    const active = editor.payment_method === m.key;
                    return (
                      <TouchableOpacity key={m.key} style={[styles.chip, active && styles.chipActive]} onPress={() => setEditor({ ...editor, payment_method: m.key })}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{m.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>Date</Text>
                {Platform.OS === 'ios' ? (
                  <DateTimePicker
                    value={parseYmd(editor.entry_date)}
                    mode="date"
                    display="compact"
                    maximumDate={new Date()}
                    locale="fr-FR"
                    onChange={(_, d) => d && setEditor({ ...editor, entry_date: ymd(d) })}
                    style={{ alignSelf: 'flex-start' }}
                  />
                ) : (
                  <>
                    <TouchableOpacity style={styles.dateBtn} onPress={() => setShowDate(true)}>
                      <Ionicons name="calendar-outline" size={18} color={ui.ink} />
                      <Text style={type.body}>{dayHeading(editor.entry_date)}</Text>
                    </TouchableOpacity>
                    {showDate && (
                      <DateTimePicker
                        value={parseYmd(editor.entry_date)}
                        mode="date"
                        maximumDate={new Date()}
                        onChange={(_, d) => { setShowDate(false); if (d) setEditor({ ...editor, entry_date: ymd(d) }); }}
                      />
                    )}
                  </>
                )}

                <Text style={styles.label}>Note (facultatif)</Text>
                <TextInput
                  style={styles.noteInput}
                  value={editor.label}
                  onChangeText={(t) => setEditor({ ...editor, label: t.slice(0, 120) })}
                  placeholder={editor.kind === 'income' ? 'Ex. : tresses pour Aminata' : 'Ex. : 3 paquets de mèches'}
                  placeholderTextColor={ui.placeholder}
                />
              </ScrollView>

              <View style={styles.sheetFooter}>
                <Button label="Enregistrer" onPress={save} disabled={!canSave} loading={saving} />
                {editor.id && <Button label="Supprimer" variant="ghost" onPress={remove} style={{ marginTop: 8 }} />}
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const axisLabel = (period: string | undefined, unit: 'day' | 'month') => {
  if (!period) return '';
  if (unit === 'month') {
    const [y, m] = period.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
  }
  return parseYmd(period).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

const LegendDot = ({ color, label }: { color: string; label: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
    <Text style={type.caption}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 32 },

  segment: { flexDirection: 'row', backgroundColor: ui.surface, borderRadius: radius.pill, padding: 4 },
  segmentItem: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: ui.white, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentText: { fontSize: 15, fontWeight: '600', color: ui.muted },
  segmentTextActive: { color: ui.ink, fontWeight: '700' },

  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 16 },
  periodLabel: { ...type.headline, fontSize: 18 },

  hero: { backgroundColor: ui.ink, borderRadius: radius.lg, padding: 22 },
  heroKicker: { fontSize: 13, fontWeight: '700', color: ui.onDarkMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
  heroValue: { fontSize: 36, fontWeight: '800', color: ui.white, marginTop: 6, letterSpacing: -0.5 },
  heroText: { fontSize: 14, lineHeight: 20, color: ui.onDarkMuted, marginTop: 8 },

  tiles: { flexDirection: 'row', gap: 12, marginTop: 12 },
  tile: { flex: 1, backgroundColor: ui.surface, borderRadius: radius.lg, padding: 16, gap: 4 },
  tileIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tileValue: { fontSize: 18, fontWeight: '800', color: ui.ink },

  sectionTitle: { ...type.section, marginTop: 28, marginBottom: 12 },
  card: { backgroundColor: ui.white, borderRadius: radius.lg, borderWidth: 1, borderColor: ui.border, padding: 16 },

  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 2 },
  chartCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', height: '100%', gap: 1 },
  bar: { flex: 1, maxWidth: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3, minHeight: 0 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  legend: { flexDirection: 'row', gap: 16, marginTop: 10, flexWrap: 'wrap' },

  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  catHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  catValue: { fontSize: 15, fontWeight: '700', color: ui.ink },
  catTrack: { height: 6, borderRadius: 3, backgroundColor: ui.surface, marginTop: 6, overflow: 'hidden' },
  catFill: { height: 6, borderRadius: 3, backgroundColor: ui.secondary },

  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  method: { backgroundColor: ui.surface, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, gap: 2, minWidth: '47%', flexGrow: 1 },
  methodValue: { fontSize: 16, fontWeight: '800', color: ui.ink },

  journalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shareText: { fontSize: 14, fontWeight: '700', color: ui.primary },
  dayHeading: { fontSize: 14, fontWeight: '700', color: ui.muted, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lineBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  lineIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  lineAmount: { fontSize: 15, fontWeight: '800' },

  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: ui.border, backgroundColor: ui.white },

  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 },
  sheetTitle: { ...type.headline, fontSize: 18 },
  form: { padding: 20, paddingBottom: 32 },
  label: { ...type.label, marginTop: 22, marginBottom: 10 },
  amountInput: { flexDirection: 'row', alignItems: 'center', height: 64, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 24 },
  amountText: { flex: 1, fontSize: 28, fontWeight: '800', color: ui.ink },
  currency: { fontSize: 16, fontWeight: '700', color: ui.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 20, backgroundColor: ui.surface },
  chipActive: { backgroundColor: ui.primary },
  chipText: { fontSize: 14, fontWeight: '600', color: ui.ink },
  chipTextActive: { color: ui.white },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 18, alignSelf: 'flex-start' },
  noteInput: { height: 52, borderRadius: radius.md, backgroundColor: ui.surface, paddingHorizontal: 16, fontSize: 16, color: ui.ink },
  sheetFooter: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: ui.border },
});
