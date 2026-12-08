import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import api from '../../api';
import { ui } from '../../theme/ui';
import { proService } from '../../services/pro.service';

const PROFESSIONS = ['Barbier', 'Coiffeur', 'Coiffeuse', 'Tresseuse', 'Spécialiste locks', 'Coloriste'];

type Hairstyle = { id: string; name: string; category?: string | null; is_active?: boolean };

// Métier, zone d'activité et prestations proposées (PUT /hairdressers/profile)
export default function ProActivityScreen() {
  const navigation = useNavigation<any>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profession, setProfession] = useState('');
  const [address, setAddress] = useState('');
  const [education, setEducation] = useState('');
  const [catalog, setCatalog] = useState<Hairstyle[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const [me, styles] = await Promise.allSettled([
        proService.me(),
        api.get<{ data: { hairstyles: Hairstyle[] } }>('/hairstyles'),
      ]);
      if (me.status === 'fulfilled') {
        const p = me.value.hairdresserProfile;
        setProfession(p?.profession ?? '');
        setAddress(p?.residential_address ?? '');
        setEducation(p?.education_level ?? '');
        setSelected(new Set((p?.hairstyles ?? []).map((h) => h.id)));
      }
      if (styles.status === 'fulfilled') {
        setCatalog((styles.value.data?.data?.hairstyles ?? []).filter((h) => h.is_active !== false));
      }
      setLoading(false);
    })();
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const valid = profession.trim().length >= 2 && address.trim().length >= 5;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await api.put('/hairdressers/profile', {
        profession: profession.trim(),
        residential_address: address.trim(),
        education_level: education.trim() || null,
        hairstyle_ids: Array.from(selected),
      });
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Enregistrement impossible', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={[styles.root, { justifyContent: 'center' }]}><ActivityIndicator color={ui.primary} /></View>;
  }

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Métier</Text>
          <View style={styles.chips}>
            {PROFESSIONS.map((p) => (
              <TouchableOpacity key={p} style={[styles.chip, profession === p && styles.chipActive]} onPress={() => setProfession(p)}>
                <Text style={[styles.chipText, profession === p && styles.chipTextActive]}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Où exercez-vous ?</Text>
          <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Quartier, commune" placeholderTextColor={ui.placeholder} />

          <Text style={styles.label}>Formation (facultatif)</Text>
          <TextInput style={styles.input} value={education} onChangeText={setEducation} placeholder="Ex. CAP coiffure" placeholderTextColor={ui.placeholder} />

          <Text style={styles.label}>Mes prestations</Text>
          <Text style={styles.hint}>Choisissez les coiffures que vous réalisez. Elles apparaissent sur votre page coiffeur.</Text>
          {catalog.length === 0 ? (
            <Text style={styles.hint}>Le catalogue de coiffures n’est pas encore disponible.</Text>
          ) : (
            <View style={styles.chips}>
              {catalog.map((h) => {
                const on = selected.has(h.id);
                return (
                  <TouchableOpacity key={h.id} style={[styles.chip, on && styles.chipActive]} onPress={() => toggle(h.id)}>
                    {on && <Ionicons name="checkmark" size={16} color={ui.white} style={{ marginRight: 4 }} />}
                    <Text style={[styles.chipText, on && styles.chipTextActive]}>{h.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity style={[styles.button, (!valid || saving) && { opacity: 0.5 }]} onPress={save} disabled={!valid || saving}>
            {saving ? <ActivityIndicator color={ui.white} /> : <Text style={styles.buttonText}>Enregistrer</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ui.white },
  content: { padding: 20, paddingBottom: 32 },
  label: { fontSize: 17, fontWeight: '700', color: ui.ink, marginBottom: 10, marginTop: 10 },
  hint: { fontSize: 14, color: ui.muted, marginBottom: 12, lineHeight: 20 },
  input: { height: 54, borderRadius: 27, backgroundColor: ui.surface, paddingHorizontal: 20, fontSize: 16, color: ui.ink, marginBottom: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 42, borderRadius: 21, backgroundColor: ui.surface },
  chipActive: { backgroundColor: ui.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: ui.ink },
  chipTextActive: { color: ui.white },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
  button: { height: 56, borderRadius: 28, backgroundColor: ui.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: ui.white, fontSize: 17, fontWeight: '700' },
});
