import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import api from '../../api';
import { ui } from '../../theme/ui';
import { proService } from '../../services/pro.service';

const PROFESSIONS = ['Barbier', 'Coiffeur', 'Coiffeuse', 'Tresseuse', 'Spécialiste locks', 'Coloriste'];

// Métier et zone d'activité (PUT /hairdressers/profile). Les prestations et tarifs : ProServicesScreen.
export default function ProActivityScreen() {
  const navigation = useNavigation<any>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profession, setProfession] = useState('');
  const [address, setAddress] = useState('');
  const [education, setEducation] = useState('');

  useEffect(() => {
    (async () => {
      const [me] = await Promise.allSettled([proService.me()]);
      if (me.status === 'fulfilled') {
        const p = me.value.hairdresserProfile;
        setProfession(p?.profession ?? '');
        setAddress(p?.residential_address ?? '');
        setEducation(p?.education_level ?? '');
      }
      setLoading(false);
    })();
  }, []);

  const valid = profession.trim().length >= 2 && address.trim().length >= 5;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await api.put('/hairdressers/profile', {
        profession: profession.trim(),
        residential_address: address.trim(),
        education_level: education.trim() || null,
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
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

          <TouchableOpacity style={styles.menuLink} onPress={() => navigation.navigate('ProServices')} activeOpacity={0.85}>
            <Ionicons name="pricetags-outline" size={22} color={ui.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.menuLinkTitle}>Mes prestations et tarifs</Text>
              <Text style={styles.menuLinkText}>Choisissez vos coiffures et fixez leur prix et leur durée.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={ui.muted} />
          </TouchableOpacity>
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
  menuLink: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: ui.primarySoft, borderRadius: 20, padding: 18, marginTop: 10 },
  menuLinkTitle: { fontSize: 16, fontWeight: '700', color: ui.ink },
  menuLinkText: { fontSize: 14, color: ui.muted, marginTop: 2, lineHeight: 19 },
});
