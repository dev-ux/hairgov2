import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { API_URL } from '../config/constants';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, TextField, ListGroup, ListRow, Badge } from '../components/kit';

// Types
interface EditForm {
  full_name: string;
  email: string;
  phone: string;
}

type RootStackParamList = {
  Settings: undefined;
};

// Constants
const API_BASE_URL = API_URL.replace('/api/v1', '');
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

const UserProfileScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, updateUser } = useAuth();

  // States
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(
    user?.profile_photo || user?.profile_picture || null
  );
  const [editForm, setEditForm] = useState<EditForm>({
    full_name: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || ''
  });

  // Actions
  const handleEditProfile = () => {
    setEditForm({
      full_name: user?.full_name || '',
      email: user?.email || '',
      phone: user?.phone || ''
    });
    setEditModalVisible(true);
  };

  // Image Picker
  const handleImagePicker = () => {
    Alert.alert('Photo de profil', undefined, [
      { text: 'Prendre une photo', onPress: openCamera },
      { text: 'Choisir dans la galerie', onPress: openImageLibrary },
      { text: 'Annuler', style: 'cancel' }
    ]);
  };

  // Image Functions
  const openCamera = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('Autorisation requise', 'Autorisez l’accès à l’appareil photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.[0]) {
      await uploadProfileImage(result.assets[0].uri);
    }
  };

  const openImageLibrary = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('Autorisation requise', 'Autorisez l’accès à vos photos.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.[0]) {
      await uploadProfileImage(result.assets[0].uri);
    }
  };

  // Upload Function
  const uploadProfileImage = async (imageUri: string) => {
    try {
      setLoading(true);

      const formData = new FormData();
      formData.append('profile_photo', {
        uri: imageUri,
        type: 'image/jpeg',
        name: 'profile_photo.jpg',
      } as any);

      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${API_URL}/auth/update-profile`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        const updatedUser = data.data?.user ?? data.data ?? {};
        const serverPhotoUrl = updatedUser.profile_photo ?? imageUri;
        setProfileImage(serverPhotoUrl);
        updateUser(updatedUser);
        Alert.alert('Photo mise à jour', 'Votre photo de profil a bien été enregistrée.');
      } else {
        Alert.alert('Enregistrement impossible', data?.error?.message || data.message || 'Réessayez plus tard.');
      }
    } catch (error) {
      console.error('Erreur upload photo:', error);
      Alert.alert('Enregistrement impossible', 'Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  // Save Profile (PUT /auth/update-profile, multipart, comme ProInfoScreen)
  const formValid =
    editForm.full_name.trim().length >= 2 &&
    (editForm.email.trim() === '' || isEmail(editForm.email.trim()));

  const handleSaveProfile = async () => {
    if (!formValid) {
      Alert.alert('Informations incomplètes', 'Vérifiez votre nom et votre adresse e-mail.');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('full_name', editForm.full_name.trim());
      if (editForm.email.trim()) form.append('email', editForm.email.trim());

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
      setEditModalVisible(false);
      Alert.alert('Profil mis à jour', 'Vos informations ont bien été enregistrées.');
    } catch (e: any) {
      Alert.alert('Enregistrement impossible', e?.message ?? 'Réessayez plus tard.');
    } finally {
      setSaving(false);
    }
  };

  // Utility Functions
  const formatDate = (dateString: string) => {
    if (!dateString) return 'Non renseigné';
    return new Date(dateString).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  const getUserTypeLabel = (userType?: string) => {
    switch (userType) {
      case 'hairdresser': return 'Coiffeur';
      case 'admin': return 'Administrateur';
      case 'guest': return 'Invité';
      default: return 'Client';
    }
  };

  const photoUri = profileImage
    ? (profileImage.startsWith('http') || profileImage.startsWith('file://') ? profileImage : `${API_BASE_URL}${profileImage}`)
    : null;
  const isActive = user?.is_active !== false;

  return (
    <Screen>
      <ScreenHeader
        title="Profil"
        onBack={() => navigation.goBack()}
        right={
          <TouchableOpacity onPress={handleEditProfile} hitSlop={12}>
            <Ionicons name="create-outline" size={24} color={ui.primary} />
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Photo, nom, type de compte */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleImagePicker} disabled={loading} activeOpacity={0.8}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatar} resizeMode="cover" />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Ionicons name="person" size={44} color={ui.primary} />
              </View>
            )}
            <View style={styles.cameraBadge}>
              {loading ? (
                <ActivityIndicator size="small" color={ui.white} />
              ) : (
                <Ionicons name="camera" size={16} color={ui.white} />
              )}
            </View>
          </TouchableOpacity>
          <Text style={styles.name}>{user?.full_name || 'Utilisateur'}</Text>
          <View style={styles.badges}>
            <Badge label={getUserTypeLabel(user?.user_type)} tone="primary" />
            <Badge
              label={isActive ? 'Compte actif' : 'Compte inactif'}
              tone={isActive ? 'success' : 'danger'}
              icon={isActive ? 'checkmark-circle' : 'close-circle'}
            />
          </View>
        </View>

        <ListGroup title="Informations personnelles">
          <ListRow icon="person-outline" label="Nom complet" value={user?.full_name || 'Non renseigné'} />
          <ListRow icon="call-outline" label="Téléphone" value={user?.phone || 'Non renseigné'} />
          <ListRow icon="mail-outline" label="E-mail" value={user?.email || 'Non renseigné'} />
          <ListRow
            icon="checkmark-circle-outline"
            label="Vérification"
            right={<Badge label={user?.is_verified ? 'Vérifié' : 'Non vérifié'} tone={user?.is_verified ? 'success' : 'warning'} />}
          />
          <ListRow icon="calendar-outline" label="Inscription" value={formatDate(user?.created_at || '')} />
          <ListRow icon="time-outline" label="Dernière mise à jour" value={formatDate(user?.updated_at || '')} />
        </ListGroup>

        <Button label="Modifier mes informations" variant="ghost" icon="create-outline" onPress={handleEditProfile} />
      </ScrollView>

      {/* Modification du profil */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setEditModalVisible(false)} hitSlop={12} style={styles.modalHeaderBtn}>
                <Ionicons name="close" size={26} color={ui.ink} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Modifier le profil</Text>
              <View style={styles.modalHeaderBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
              <TextField
                label="Nom complet"
                value={editForm.full_name}
                onChangeText={(text: string) => setEditForm({ ...editForm, full_name: text })}
                placeholder="Prénom Nom"
              />
              <TextField
                label="E-mail"
                value={editForm.email}
                onChangeText={(text: string) => setEditForm({ ...editForm, email: text })}
                placeholder="adresse@mail.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TextField
                label="Téléphone"
                value={editForm.phone}
                editable={false}
                style={{ color: ui.muted }}
                right={<Ionicons name="lock-closed-outline" size={18} color={ui.muted} />}
                hint="Votre numéro sert d’identifiant. Pour le changer, contactez Scizz."
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button label="Enregistrer" onPress={handleSaveProfile} loading={saving} disabled={!formValid} />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 48 },

  header: { alignItems: 'center', marginTop: 8, marginBottom: 24 },
  avatar: { width: 112, height: 112, borderRadius: 56 },
  avatarFallback: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cameraBadge: {
    position: 'absolute', right: 2, bottom: 2, width: 34, height: 34, borderRadius: 17, backgroundColor: ui.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: ui.white,
  },
  name: { ...type.title, marginTop: 14, textAlign: 'center' },
  badges: { flexDirection: 'row', gap: 8, marginTop: 10 },

  modalRoot: { flex: 1, backgroundColor: ui.white },
  modalHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10, minHeight: 44 },
  modalHeaderBtn: { minWidth: 40 },
  modalTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: ui.ink },
  modalContent: { padding: 20, paddingBottom: 32 },
  modalFooter: { paddingHorizontal: 20, paddingVertical: 10 },
});

export default UserProfileScreen;
