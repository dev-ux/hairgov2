import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Image, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { API_URL } from '../../config/constants';
import { ui } from '../../theme/ui';
import { useAuth } from '../../contexts/AuthContext';
import { proService } from '../../services/pro.service';

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// Photo, nom et e-mail du coiffeur (PUT /auth/update-profile, multipart)
export default function ProInfoScreen() {
  const navigation = useNavigation<any>();
  const { updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [newPhoto, setNewPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    proService.me()
      .then((u) => {
        setPhoto(u.profile_photo ?? null);
        setFullName(u.full_name ?? '');
        setEmail(u.email ?? '');
        setPhone(u.phone ?? '');
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const pick = async (camera: boolean) => {
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Autorisation requise', camera ? 'Autorisez l’accès à l’appareil photo.' : 'Autorisez l’accès à vos photos.');
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets?.[0]) {
      setNewPhoto(result.assets[0]);
      setPhoto(result.assets[0].uri);
    }
  };

  const choosePhoto = () =>
    Alert.alert('Photo de profil', undefined, [
      { text: 'Prendre une photo', onPress: () => pick(true) },
      { text: 'Choisir dans la galerie', onPress: () => pick(false) },
      { text: 'Annuler', style: 'cancel' },
    ]);

  const valid = fullName.trim().length >= 2 && (email.trim() === '' || isEmail(email.trim()));

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const form = new FormData();
      form.append('full_name', fullName.trim());
      if (email.trim()) form.append('email', email.trim());
      if (newPhoto) {
        form.append('profile_photo', {
          uri: newPhoto.uri,
          type: newPhoto.mimeType ?? 'image/jpeg',
          name: newPhoto.fileName ?? 'profile_photo.jpg',
        } as any);
      }
      const token = await AsyncStorage.getItem('userToken');
      const res = await fetch(`${API_URL}/auth/update-profile`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data?.error?.message || data?.message || 'Enregistrement impossible');
      }
      const updated = data.data?.user ?? data.data ?? {};
      updateUser({ full_name: updated.full_name, email: updated.email, profile_photo: updated.profile_photo });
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
          <TouchableOpacity style={styles.avatarWrap} onPress={choosePhoto} activeOpacity={0.8}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarEmpty]}>
                <Ionicons name="person" size={44} color={ui.primary} />
              </View>
            )}
            <View style={styles.camera}>
              <Ionicons name="camera" size={18} color={ui.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.photoHint}>{photo ? 'Modifier la photo' : 'Ajouter une photo de profil'}</Text>

          <Text style={styles.label}>Nom complet</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Prénom Nom" placeholderTextColor={ui.placeholder} />

          <Text style={styles.label}>E-mail</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="adresse@mail.com"
            placeholderTextColor={ui.placeholder}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Téléphone</Text>
          <View style={[styles.input, styles.readonly]}>
            <Text style={{ fontSize: 16, color: ui.muted }}>{phone}</Text>
            <Ionicons name="lock-closed-outline" size={18} color={ui.muted} />
          </View>
          <Text style={styles.hint}>Votre numéro sert d’identifiant. Pour le changer, contactez Scizz.</Text>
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
  avatarWrap: { alignSelf: 'center', marginTop: 8 },
  avatar: { width: 112, height: 112, borderRadius: 56 },
  avatarEmpty: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  camera: {
    position: 'absolute', right: 2, bottom: 2, width: 34, height: 34, borderRadius: 17, backgroundColor: ui.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: ui.white,
  },
  photoHint: { textAlign: 'center', color: ui.primary, fontWeight: '700', marginTop: 10, marginBottom: 18 },
  label: { fontSize: 16, fontWeight: '700', color: ui.ink, marginBottom: 8, marginTop: 8 },
  input: { height: 54, borderRadius: 27, backgroundColor: ui.surface, paddingHorizontal: 20, fontSize: 16, color: ui.ink, marginBottom: 12 },
  readonly: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hint: { fontSize: 13, color: ui.muted, lineHeight: 19 },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
  button: { height: 56, borderRadius: 28, backgroundColor: ui.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: ui.white, fontSize: 17, fontWeight: '700' },
});
