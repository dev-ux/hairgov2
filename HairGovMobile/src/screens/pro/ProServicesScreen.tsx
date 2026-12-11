// Carte des prestations du coiffeur : pour chaque coiffure, son prix et sa durée.
// Ce sont ces prix que les clients voient et paient (le serveur les applique à la réservation).
import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, TextInput, Alert, Switch,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../api';
import { proService, ProService, HomeServiceSettings, formatFcfa } from '../../services/pro.service';
import { Button, Card, EmptyState, ErrorBox, Loading } from '../../components/kit';
import HomeZonesEditor from '../../components/HomeZonesEditor';
import { LoyaltySettings, loyaltyService } from '../../services/loyalty';
import { ui, radius, type } from '../../theme/ui';

type Hairstyle = { id: string; name: string; category?: string | null; estimated_duration?: number; is_active?: boolean };

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360];

const formatDuration = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// customName non null : prestation hors catalogue, nommée par le coiffeur
type Editor =
  | { mode: 'add'; hairstyle: Hairstyle | null; customName: string | null; price: string; duration: number }
  | { mode: 'edit'; service: ProService; name: string; price: string; duration: number };

export default function ProServicesScreen() {
  const [services, setServices] = useState<ProService[] | null>(null);
  const [catalog, setCatalog] = useState<Hairstyle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [home, setHome] = useState<HomeServiceSettings>({ offered: false, fee: 0, zones: [] });
  const [feeText, setFeeText] = useState('0');
  // Carte de fidélité : activée par défaut, coupe offerte remboursée par Scizz
  const [loyalty, setLoyalty] = useState<LoyaltySettings | null>(null);
  useFocusEffect(useCallback(() => { loyaltyService.settings().then(setLoyalty).catch(() => {}); }, []));
  const toggleLoyalty = async (enabled: boolean) => {
    const previous = loyalty;
    if (previous) setLoyalty({ ...previous, enabled });
    try {
      setLoyalty(await loyaltyService.setEnabled(enabled));
    } catch {
      setLoyalty(previous);
      Alert.alert('Enregistrement impossible', 'Vérifiez votre connexion et réessayez.');
    }
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const [menu, styles] = await Promise.all([
        proService.menu(),
        api.get<{ data: { hairstyles: Hairstyle[] } }>('/hairstyles'),
      ]);
      setServices(menu.services);
      setHome(menu.homeService);
      setFeeText(String(menu.homeService.fee));
      setCatalog((styles.data?.data?.hairstyles ?? []).filter((h) => h.is_active !== false));
    } catch (e: any) {
      const status = e?.status ?? e?.response?.status;
      setError(
        status === 404
          ? "Les tarifs ne sont pas encore disponibles sur le serveur. Réessayez dans quelques minutes."
          : status === 502 || status === 503
            ? 'Le serveur redémarre. Réessayez dans un instant.'
            : 'Impossible de charger vos prestations. Vérifiez votre connexion.',
      );
      setServices((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const taken = useMemo(() => new Set((services ?? []).map((s) => s.hairstyle_id)), [services]);
  const available = useMemo(() => {
    const q = normalize(query.trim());
    return catalog
      .filter((h) => !taken.has(h.id))
      .filter((h) => !q || normalize(`${h.name} ${h.category ?? ''}`).includes(q));
  }, [catalog, taken, query]);

  const exactMatch = useMemo(() => {
    const q = normalize(query.trim());
    return !!q && catalog.some((h) => normalize(h.name) === q);
  }, [catalog, query]);

  const openAdd = () => {
    setQuery('');
    setEditor({ mode: 'add', hairstyle: null, customName: null, price: '', duration: 60 });
  };

  const openEdit = (service: ProService) =>
    setEditor({ mode: 'edit', service, name: service.hairstyle?.name ?? '', price: String(service.price), duration: service.duration });

  const price = editor ? parseInt(editor.price.replace(/\D/g, ''), 10) : NaN;
  const nameOk = (n: string | null) => !!n && n.trim().length >= 2;
  const canSave =
    !!editor &&
    Number.isFinite(price) &&
    price >= 0 &&
    (editor.mode === 'edit'
      ? !editor.service.is_custom || nameOk(editor.name)
      : !!editor.hairstyle || nameOk(editor.customName));

  const saveHome = async (next: Partial<HomeServiceSettings>) => {
    const previous = home;
    setHome({ ...home, ...next });
    try {
      const saved = await proService.updateHomeService(next);
      setHome({ ...saved, zones: saved.zones ?? [] });
      setFeeText(String(saved.fee));
    } catch (e: any) {
      setHome(previous);
      setFeeText(String(previous.fee));
      Alert.alert('Enregistrement impossible', e?.message ?? 'Réessayez plus tard.');
    }
  };

  const commitFee = () => {
    const fee = parseInt(feeText.replace(/\D/g, ''), 10) || 0;
    if (fee !== home.fee) saveHome({ fee });
    else setFeeText(String(home.fee));
  };

  const save = async () => {
    if (!editor || !canSave) return;
    setSaving(true);
    try {
      if (editor.mode === 'add') {
        const created = await proService.addService(
          editor.hairstyle
            ? { hairstyle_id: editor.hairstyle.id, price, duration: editor.duration }
            : { name: (editor.customName ?? '').trim(), price, duration: editor.duration },
        );
        setServices((prev) => [...(prev ?? []), created]);
      } else if (editor.mode === 'edit') {
        const updated = await proService.updateService(editor.service.id, {
          price,
          duration: editor.duration,
          ...(editor.service.is_custom ? { name: editor.name.trim() } : {}),
        });
        setServices((prev) => (prev ?? []).map((s) => (s.id === updated.id ? updated : s)));
      }
      setEditor(null);
    } catch (e: any) {
      Alert.alert('Enregistrement impossible', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: ProService, is_active: boolean) => {
    setServices((prev) => (prev ?? []).map((s) => (s.id === service.id ? { ...s, is_active } : s)));
    try {
      await proService.updateService(service.id, { is_active });
    } catch (e: any) {
      setServices((prev) => (prev ?? []).map((s) => (s.id === service.id ? { ...s, is_active: !is_active } : s)));
      Alert.alert('Modification impossible', e?.message ?? 'Réessayez plus tard.');
    }
  };

  const remove = (service: ProService) =>
    Alert.alert('Retirer cette prestation ?', service.hairstyle?.name ?? '', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          try {
            await proService.removeService(service.id);
            setServices((prev) => (prev ?? []).filter((s) => s.id !== service.id));
            setEditor(null);
          } catch (e: any) {
            Alert.alert('Suppression impossible', e?.message ?? 'Réessayez plus tard.');
          }
        },
      },
    ]);

  if (services === null) return <Loading full />;

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Text style={type.secondary}>
          Fixez le prix et la durée de chaque prestation. Ce sont ces prix que vos clients voient au moment de réserver.
        </Text>

        {error ? <View style={{ marginTop: 16 }}><ErrorBox message={error} onRetry={load} /></View> : null}

        {!error && (
          <Card style={styles.homeCard}>
            <View style={styles.row}>
              <View style={styles.homeIcon}><Ionicons name="home-outline" size={20} color={ui.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={type.headline}>Je me déplace à domicile</Text>
                <Text style={[type.secondary, { marginTop: 2 }]}>
                  {home.offered ? 'Les clients peuvent vous réserver chez eux.' : 'Activez pour recevoir des demandes à domicile.'}
                </Text>
              </View>
              <Switch
                value={home.offered}
                onValueChange={(offered) => saveHome({ offered })}
                trackColor={{ false: ui.track, true: ui.primary }}
                thumbColor={ui.white}
              />
            </View>
            {home.offered && (
              <View style={styles.zones}>
                <HomeZonesEditor
                  zones={home.zones}
                  defaultFee={home.fee}
                  onChange={(zones) => saveHome({ zones })}
                />
              </View>
            )}
            {home.offered && home.zones.length === 0 && (
              <View style={styles.feeRow}>
                <Text style={[type.body, { flex: 1 }]}>Frais de déplacement</Text>
                <View style={styles.feeInput}>
                  <TextInput
                    style={styles.feeText}
                    value={feeText}
                    onChangeText={(t) => setFeeText(t.replace(/\D/g, '').slice(0, 6))}
                    onBlur={commitFee}
                    onSubmitEditing={commitFee}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    placeholder="0"
                    placeholderTextColor={ui.placeholder}
                  />
                  <Text style={styles.currency}>FCFA</Text>
                </View>
              </View>
            )}
          </Card>
        )}

        {!error && loyalty && (
          <Card style={styles.homeCard}>
            <View style={styles.row}>
              <View style={styles.homeIcon}><Ionicons name="gift-outline" size={20} color={ui.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={type.headline}>Carte de fidélité</Text>
                <Text style={[type.secondary, { marginTop: 2 }]}>
                  {loyalty.enabled
                    ? `Chaque coupe = 1 tampon. Au ${loyalty.goal}e, la coupe suivante est offerte au client et remboursée par Scizz.`
                    : 'En pause : vos clients ne gagnent plus de tampons chez vous.'}
                </Text>
              </View>
              <Switch
                value={loyalty.enabled}
                onValueChange={toggleLoyalty}
                trackColor={{ false: ui.track, true: ui.primary }}
                thumbColor={ui.white}
              />
            </View>
            {loyalty.clients > 0 && (
              <Text style={[type.caption, { marginTop: 12 }]}>
                {loyalty.clients} client{loyalty.clients > 1 ? 's' : ''} avec une carte
                {loyalty.rewards_pending > 0 ? ` · ${loyalty.rewards_pending} coupe${loyalty.rewards_pending > 1 ? 's' : ''} offerte${loyalty.rewards_pending > 1 ? 's' : ''} à venir` : ''}
              </Text>
            )}
          </Card>
        )}

        {error && services.length === 0 ? null : services.length === 0 ? (
          <View style={{ marginTop: 24 }}>
            <EmptyState
              icon="pricetags-outline"
              title="Votre carte est vide"
              text="Ajoutez vos prestations pour que les clients puissent réserver avec vos prix."
              action="Ajouter une prestation"
              onAction={openAdd}
            />
          </View>
        ) : (
          <View style={{ gap: 10, marginTop: 20 }}>
            {services.map((s) => (
              <Card key={s.id} style={[styles.row, !s.is_active && { opacity: 0.55 }]} onPress={() => openEdit(s)}>
                <View style={{ flex: 1 }}>
                  <Text style={type.headline}>{s.hairstyle?.name ?? 'Prestation'}</Text>
                  <Text style={[type.secondary, { marginTop: 2 }]}>
                    {formatDuration(s.duration)}{s.is_custom ? ' · personnalisée' : ''}{s.is_active ? '' : ' · masquée'}
                  </Text>
                </View>
                <Text style={styles.price}>{formatFcfa(s.price)}</Text>
                <Switch
                  value={s.is_active}
                  onValueChange={(v) => toggleActive(s, v)}
                  trackColor={{ false: ui.track, true: ui.primary }}
                  thumbColor={ui.white}
                />
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {services.length > 0 && (
        <View style={styles.footer}>
          <Button label="Ajouter une prestation" icon="add" onPress={openAdd} />
        </View>
      )}

      <Modal visible={!!editor} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditor(null)}>
        {editor && (
          <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <View style={styles.sheetHeader}>
                <TouchableOpacity onPress={() => setEditor(null)} hitSlop={10}>
                  <Ionicons name="close" size={28} color={ui.ink} />
                </TouchableOpacity>
                <Text style={styles.sheetTitle}>{editor.mode === 'add' ? 'Nouvelle prestation' : 'Modifier la prestation'}</Text>
                <View style={{ width: 28 }} />
              </View>

              <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                {/* Choix de la coiffure */}
                <Text style={styles.label}>Prestation</Text>
                {editor.mode === 'edit' ? (
                  editor.service.is_custom ? (
                    <TextInput
                      style={styles.nameInput}
                      value={editor.name}
                      onChangeText={(t) => setEditor({ ...editor, name: t.slice(0, 80) })}
                      placeholder="Nom de la prestation"
                      placeholderTextColor={ui.placeholder}
                    />
                  ) : (
                    <View style={styles.selected}><Text style={type.headline}>{editor.service.hairstyle?.name}</Text></View>
                  )
                ) : editor.customName !== null ? (
                  <>
                    <TextInput
                      style={styles.nameInput}
                      value={editor.customName}
                      onChangeText={(t) => setEditor({ ...editor, customName: t.slice(0, 80) })}
                      placeholder="Ex. Nattes collées avec perles"
                      placeholderTextColor={ui.placeholder}
                      autoFocus={!editor.customName}
                    />
                    <TouchableOpacity onPress={() => setEditor({ ...editor, customName: null })} hitSlop={8}>
                      <Text style={[styles.change, { marginTop: 10 }]}>Choisir dans le catalogue</Text>
                    </TouchableOpacity>
                  </>
                ) : editor.hairstyle ? (
                  <TouchableOpacity style={styles.selected} onPress={() => setEditor({ ...editor, hairstyle: null })}>
                    <Text style={[type.headline, { flex: 1 }]}>{editor.hairstyle.name}</Text>
                    <Text style={styles.change}>Changer</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <View style={styles.search}>
                      <Ionicons name="search" size={18} color={ui.muted} />
                      <TextInput
                        style={styles.searchInput}
                        placeholder="Rechercher une coiffure"
                        placeholderTextColor={ui.placeholder}
                        value={query}
                        onChangeText={setQuery}
                        autoCorrect={false}
                      />
                    </View>
                    {!exactMatch && (
                      <TouchableOpacity
                        style={styles.customRow}
                        onPress={() => setEditor({ ...editor, customName: query.trim() })}
                      >
                        <Ionicons name="create-outline" size={20} color={ui.primary} />
                        <Text style={[styles.change, { flex: 1 }]} numberOfLines={1}>
                          {query.trim() ? `Créer « ${query.trim()} »` : 'Prestation hors catalogue'}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color={ui.primary} />
                      </TouchableOpacity>
                    )}
                    {available.length === 0 ? (
                      <Text style={[type.secondary, { marginTop: 12 }]}>
                        {catalog.length === 0 ? 'Le catalogue de coiffures est vide.' : 'Aucune coiffure du catalogue ne correspond.'}
                      </Text>
                    ) : (
                      <View style={styles.list}>
                        {available.map((h, i) => (
                          <TouchableOpacity
                            key={h.id}
                            style={[styles.listItem, i > 0 && styles.listBorder]}
                            onPress={() => setEditor({ ...editor, hairstyle: h, duration: h.estimated_duration && h.estimated_duration > 0 ? h.estimated_duration : editor.duration })}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={type.body}>{h.name}</Text>
                              {h.category ? <Text style={type.caption}>{h.category}</Text> : null}
                            </View>
                            <Ionicons name="add-circle-outline" size={22} color={ui.primary} />
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </>
                )}

                {(editor.mode === 'edit' || editor.hairstyle || editor.customName !== null) && (
                  <>
                    <Text style={styles.label}>Prix</Text>
                    <View style={styles.priceInput}>
                      <TextInput
                        style={styles.priceText}
                        value={editor.price}
                        onChangeText={(t) => setEditor({ ...editor, price: t.replace(/\D/g, '').slice(0, 7) })}
                        placeholder="0"
                        placeholderTextColor={ui.placeholder}
                        keyboardType="number-pad"
                        autoFocus={editor.mode === 'add' && !!editor.hairstyle}
                      />
                      <Text style={styles.currency}>FCFA</Text>
                    </View>

                    <Text style={styles.label}>Durée</Text>
                    <View style={styles.chips}>
                      {Array.from(new Set([...DURATIONS, editor.duration])).sort((a, b) => a - b).map((d) => (
                        <TouchableOpacity
                          key={d}
                          style={[styles.chip, editor.duration === d && styles.chipActive]}
                          onPress={() => setEditor({ ...editor, duration: d })}
                        >
                          <Text style={[styles.chipText, editor.duration === d && styles.chipTextActive]}>{formatDuration(d)}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
              </ScrollView>

              <View style={styles.footer}>
                <Button label="Enregistrer" onPress={save} disabled={!canSave} loading={saving} />
                {editor.mode === 'edit' && (
                  <Button label="Retirer de ma carte" variant="ghost" onPress={() => remove(editor.service)} style={{ marginTop: 8 }} />
                )}
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  price: { fontSize: 15, fontWeight: '800', color: ui.ink },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: ui.border, backgroundColor: ui.white },

  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 },
  sheetTitle: { ...type.headline, fontSize: 18 },
  label: { ...type.label, marginTop: 20, marginBottom: 10 },
  selected: { flexDirection: 'row', alignItems: 'center', backgroundColor: ui.primarySoft, borderRadius: radius.md, padding: 16 },
  change: { fontSize: 14, fontWeight: '700', color: ui.primary },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 16 },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink },
  nameInput: { height: 52, borderRadius: radius.md, backgroundColor: ui.surface, paddingHorizontal: 16, fontSize: 16, fontWeight: '600', color: ui.ink },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: radius.md, backgroundColor: ui.primarySoft },
  homeCard: { marginTop: 20 },
  zones: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: ui.border },
  homeIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: ui.border },
  feeInput: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, minWidth: 130, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 16 },
  feeText: { flex: 1, fontSize: 16, fontWeight: '700', color: ui.ink, textAlign: 'right' },
  list: { marginTop: 8 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  listBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  priceInput: { flexDirection: 'row', alignItems: 'center', height: 60, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 24 },
  priceText: { flex: 1, fontSize: 24, fontWeight: '800', color: ui.ink },
  currency: { fontSize: 16, fontWeight: '700', color: ui.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { paddingHorizontal: 16, height: 42, borderRadius: 21, backgroundColor: ui.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: ui.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: ui.ink },
  chipTextActive: { color: ui.white },
});
