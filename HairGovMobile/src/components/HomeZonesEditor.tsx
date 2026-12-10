// Communes où le coiffeur se déplace, avec des frais de déplacement par commune.
import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { IVORY_COAST_CITIES, cityLabel, searchCities } from '../data/ivoryCoastCities';
import { Button } from './kit';
import { ui, radius, type } from '../theme/ui';

export interface HomeZone {
  id: string;
  name: string;
  /** Frais de déplacement en FCFA */
  fee: number;
}

interface Props {
  zones: HomeZone[];
  /** Frais proposés pour une commune ajoutée */
  defaultFee: number;
  onChange: (zones: HomeZone[]) => void;
}

const digits = (t: string) => t.replace(/\D/g, '').slice(0, 6);

const ZoneRow = ({ zone, first, onFee, onRemove }: {
  zone: HomeZone; first: boolean; onFee: (fee: number) => void; onRemove: () => void;
}) => {
  const [text, setText] = useState(String(zone.fee));
  const commit = () => {
    const fee = parseInt(text, 10) || 0;
    setText(String(fee));
    if (fee !== zone.fee) onFee(fee);
  };
  return (
    <View style={[styles.zoneRow, !first && styles.zoneBorder]}>
      <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>{zone.name}</Text>
      <View style={styles.feeInput}>
        <TextInput
          style={styles.feeText}
          value={text}
          onChangeText={(t) => setText(digits(t))}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="number-pad"
          returnKeyType="done"
        />
        <Text style={styles.currency}>FCFA</Text>
      </View>
      <TouchableOpacity onPress={onRemove} hitSlop={10} accessibilityLabel={`Retirer ${zone.name}`}>
        <Ionicons name="close-circle" size={22} color={ui.placeholder} />
      </TouchableOpacity>
    </View>
  );
};

export default function HomeZonesEditor({ zones, defaultFee, onChange }: Props) {
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const taken = useMemo(() => new Set(zones.map((z) => z.id)), [zones]);
  const results = useMemo(() => searchCities(query).filter((c) => !taken.has(c.id)), [query, taken]);

  const open = () => {
    setQuery('');
    setSelected(new Set());
    setPicking(true);
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const addSelected = () => {
    const added = IVORY_COAST_CITIES
      .filter((c) => selected.has(c.id))
      .map((c) => ({ id: c.id, name: cityLabel(c), fee: defaultFee }));
    if (added.length) onChange([...zones, ...added]);
    setPicking(false);
  };

  return (
    <View>
      <Text style={styles.title}>Communes desservies</Text>
      {zones.length === 0 ? (
        <Text style={type.secondary}>
          Aucune commune choisie : vos frais s’appliquent partout. Ajoutez vos communes pour fixer un prix pour chacune.
        </Text>
      ) : (
        <View>
          {zones.map((z, i) => (
            <ZoneRow
              key={z.id}
              zone={z}
              first={i === 0}
              onFee={(fee) => onChange(zones.map((x) => (x.id === z.id ? { ...x, fee } : x)))}
              onRemove={() => onChange(zones.filter((x) => x.id !== z.id))}
            />
          ))}
        </View>
      )}
      <Button label="Ajouter des communes" icon="add" variant="soft" small onPress={open} style={{ alignSelf: 'flex-start', marginTop: 12 }} />

      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <SafeAreaView style={styles.sheet} edges={['top', 'bottom']}>
          <View style={styles.sheetHeader}>
            <TouchableOpacity onPress={() => setPicking(false)} hitSlop={10}>
              <Ionicons name="close" size={28} color={ui.ink} />
            </TouchableOpacity>
            <Text style={styles.sheetTitle}>Où vous déplacez-vous ?</Text>
            <View style={{ width: 28 }} />
          </View>
          <View style={styles.search}>
            <Ionicons name="search" size={18} color={ui.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher une commune ou une ville"
              placeholderTextColor={ui.placeholder}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
            {results.map((c, i) => {
              const on = selected.has(c.id);
              return (
                <TouchableOpacity key={c.id} style={[styles.cityRow, i > 0 && styles.zoneBorder]} onPress={() => toggle(c.id)}>
                  <View style={{ flex: 1 }}>
                    <Text style={type.body}>{c.name}</Text>
                    <Text style={type.caption}>{c.area === 'Abidjan' ? 'Commune d’Abidjan' : `Région ${c.area}`}</Text>
                  </View>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? ui.primary : ui.placeholder} />
                </TouchableOpacity>
              );
            })}
            {results.length === 0 && <Text style={[type.secondary, { marginTop: 16 }]}>Aucune commune trouvée.</Text>}
          </ScrollView>
          <View style={styles.footer}>
            <Button
              label={selected.size ? `Ajouter ${selected.size} commune${selected.size > 1 ? 's' : ''}` : 'Choisissez des communes'}
              onPress={addSelected}
              disabled={!selected.size}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...type.label, marginBottom: 8 },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  zoneBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  feeInput: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, width: 130, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 14 },
  feeText: { flex: 1, fontSize: 15, fontWeight: '700', color: ui.ink, textAlign: 'right' },
  currency: { fontSize: 13, fontWeight: '700', color: ui.muted },
  sheet: { flex: 1, backgroundColor: ui.white },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 },
  sheetTitle: { ...type.headline, fontSize: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, marginHorizontal: 20, marginBottom: 8, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 16 },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: ui.border },
});
