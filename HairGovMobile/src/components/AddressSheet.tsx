// Feuille « Adresse » de l'accueil client : où (adresse, commune ou position) et quand (maintenant / plus tard).
import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { searchCities, cityLabel } from '../data/ivoryCoastCities';
import { ClientPlace, BookingWhen } from '../services/clientPlace';
import { ui, radius, type } from '../theme/ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Adresse issue du GPS (null si inconnue) */
  gpsLabel: string | null;
  locationGranted: boolean | null;
  locating: boolean;
  /** Demande l'autorisation si besoin, puis renvoie la position actuelle */
  onUseGps: () => Promise<ClientPlace | null>;
  selected: ClientPlace | null;
  onSelect: (place: ClientPlace) => void;
  when: BookingWhen;
  onWhenChange: (when: BookingWhen) => void;
  onOpenMap: () => void;
}

export default function AddressSheet({
  visible, onClose, gpsLabel, locationGranted, locating, onUseGps, selected, onSelect, when, onWhenChange, onOpenMap,
}: Props) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const q = query.trim();
  const communes = useMemo(() => (q ? searchCities(q).slice(0, 6) : []), [q]);

  const close = () => {
    setQuery('');
    onClose();
  };

  const pick = (place: ClientPlace) => {
    onSelect(place);
    close();
  };

  const searchAddress = async () => {
    if (q.length < 3) return;
    setSearching(true);
    try {
      const [hit] = await Location.geocodeAsync(`${q}, Côte d'Ivoire`);
      if (!hit) {
        Alert.alert('Adresse introuvable', 'Précisez le quartier et la commune, ou choisissez une commune dans la liste.');
        return;
      }
      pick({ label: q, latitude: hit.latitude, longitude: hit.longitude, source: 'search' });
    } catch {
      Alert.alert('Recherche impossible', 'Vérifiez votre connexion, ou choisissez une commune dans la liste.');
    } finally {
      setSearching(false);
    }
  };

  const pickGps = async () => {
    const place = await onUseGps();
    if (place) pick(place);
  };

  const gpsSelected = selected?.source === 'gps';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={close} accessibilityLabel="Fermer" />
        <View style={[styles.card, { paddingBottom: 16 + insets.bottom }]}>
          <View style={styles.header}>
            <TouchableOpacity onPress={close} hitSlop={12} accessibilityLabel="Fermer">
              <Ionicons name="close" size={28} color={ui.ink} />
            </TouchableOpacity>
            <Text style={styles.title}>Adresse</Text>
            <View style={{ width: 28 }} />
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Recherche */}
            <View style={styles.search}>
              <Ionicons name="search" size={22} color={ui.ink} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="Ajouter une adresse ou une commune"
                placeholderTextColor={ui.placeholder}
                returnKeyType="search"
                onSubmitEditing={searchAddress}
                autoCorrect={false}
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={20} color={ui.placeholder} />
                </TouchableOpacity>
              ) : null}
            </View>

            {q ? (
              <View style={styles.section}>
                {communes.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.row}
                    onPress={() => pick({ label: cityLabel(c), latitude: c.latitude, longitude: c.longitude, source: 'commune', cityId: c.id })}
                  >
                    <View style={styles.rowIcon}><Ionicons name="location-outline" size={20} color={ui.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={type.body}>{c.name}</Text>
                      <Text style={type.caption}>{c.area === 'Abidjan' ? 'Commune d’Abidjan' : `Région ${c.area}`}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
                {q.length >= 3 && (
                  <TouchableOpacity style={styles.row} onPress={searchAddress} disabled={searching}>
                    <View style={styles.rowIcon}>
                      {searching ? <ActivityIndicator color={ui.primary} /> : <Ionicons name="search" size={20} color={ui.primary} />}
                    </View>
                    <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>Rechercher l’adresse « {q} »</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <>
                {/* Position actuelle */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Position actuelle</Text>
                  <TouchableOpacity style={styles.row} onPress={pickGps} disabled={locating}>
                    <View style={styles.rowIcon}>
                      {locating ? <ActivityIndicator color={ui.primary} /> : <Ionicons name="navigate-outline" size={20} color={ui.primary} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={type.body} numberOfLines={2}>
                        {locationGranted === false
                          ? 'Géolocalisation désactivée'
                          : gpsLabel || (locating ? 'Recherche de votre position…' : 'Position non disponible')}
                      </Text>
                      <Text style={styles.action}>
                        {locationGranted === false ? 'Activer la géolocalisation' : 'Utiliser ma position'}
                      </Text>
                    </View>
                    {gpsSelected && <Ionicons name="checkmark" size={24} color={ui.primary} />}
                  </TouchableOpacity>
                  {selected && !gpsSelected && (
                    <View style={styles.row}>
                      <View style={styles.rowIcon}><Ionicons name="location" size={20} color={ui.primary} /></View>
                      <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>{selected.label}</Text>
                      <Ionicons name="checkmark" size={24} color={ui.primary} />
                    </View>
                  )}
                  <TouchableOpacity style={styles.row} onPress={() => { close(); onOpenMap(); }}>
                    <View style={styles.rowIcon}><Ionicons name="map-outline" size={20} color={ui.primary} /></View>
                    <Text style={[type.body, { flex: 1 }]}>Voir les salons sur la carte</Text>
                    <Ionicons name="chevron-forward" size={20} color={ui.muted} />
                  </TouchableOpacity>
                </View>

                {/* Pour quand ? */}
                <View style={[styles.section, styles.sectionBorder]}>
                  <Text style={styles.sectionTitle}>Pour quand ?</Text>
                  <WhenRow
                    icon="time-outline"
                    title="Dès que possible"
                    text="Le premier créneau libre vous est proposé."
                    active={when === 'now'}
                    onPress={() => onWhenChange('now')}
                  />
                  <WhenRow
                    icon="calendar-outline"
                    title="Plus tard"
                    text="Choisissez le jour et l’heure qui vous conviennent."
                    active={when === 'later'}
                    onPress={() => onWhenChange('later')}
                  />
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const WhenRow = ({ icon, title, text, active, onPress }: {
  icon: keyof typeof Ionicons.glyphMap; title: string; text: string; active: boolean; onPress: () => void;
}) => (
  <TouchableOpacity style={styles.row} onPress={onPress} accessibilityState={{ selected: active }}>
    <View style={styles.rowIcon}><Ionicons name={icon} size={20} color={ui.primary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={type.headline}>{title}</Text>
      <Text style={[type.secondary, { marginTop: 2 }]}>{text}</Text>
    </View>
    {active && <Ionicons name="checkmark" size={24} color={ui.primary} />}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: {
    backgroundColor: ui.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 16,
    maxHeight: '88%',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { ...type.headline, fontSize: 20 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, borderRadius: radius.pill, backgroundColor: ui.surface, paddingHorizontal: 18 },
  searchInput: { flex: 1, fontSize: 16, color: ui.ink },
  section: { paddingTop: 16, paddingBottom: 4 },
  sectionBorder: { borderTopWidth: 1, borderTopColor: ui.border, marginTop: 8 },
  sectionTitle: { ...type.headline, fontSize: 20, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  action: { marginTop: 4, fontSize: 15, fontWeight: '700', color: ui.primary },
});
