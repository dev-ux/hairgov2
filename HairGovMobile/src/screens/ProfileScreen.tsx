import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { AppImage } from '../components/AppImage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { GuestPrompt, useIsGuest } from '../components/GuestPrompt';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { sendMultipart, imagePart, apiErrorMessage } from '../services/upload';
import { useAuth } from '../contexts/AuthContext';
import { testNotifications } from '../services/push';
import { API_URL } from '../config/constants';
import { ui, type } from '../theme/ui';
import { Screen, ScreenHeader, Button, TextField, ListGroup, ListRow } from '../components/kit';

const API_BASE_URL = API_URL.replace('/api/v1', '');

type RootStackParamList = {
  Settings: undefined;
  Login: undefined;
  Favorites: undefined;
  LoyaltyCards: undefined;
  Statistics: undefined;
  Bookings: undefined;
  Payments: undefined;
  Logout: undefined;
};

const getProfileImageUrl = (profilePhoto?: string, profilePicture?: string): string | null => {
  const photo = profilePhoto || profilePicture;
  if (!photo) return null;
  if (photo.startsWith('http')) return photo;
  if (photo.startsWith('file://')) return null;
  if (photo.startsWith('/')) return `${API_BASE_URL}${photo}`;
  // nom de fichier seul ex: "photos-uuid.jpg"
  return `${API_BASE_URL}/uploads/photos/${photo}`;
};

const ProfileScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  const isGuest = useIsGuest();
  const { user, updateUser, logout } = useAuth();

  const [editModal, setEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [testingPush, setTestingPush] = useState(false);
  const runPushTest = async () => {
    if (testingPush) return;
    setTestingPush(true);
    try {
      await testNotifications();
    } finally {
      setTestingPush(false);
    }
  };

  // Edit form state
  const [editName, setEditName] = useState(user?.full_name || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [editPhoto, setEditPhoto] = useState<string | null>(null);

  const openEditModal = () => {
    setEditName(user?.full_name || '');
    setEditEmail(user?.email || '');
    setEditPhone(user?.phone || '');
    setEditPhoto(null);
    setEditModal(true);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Autorisation requise', 'Autorisez l’accès à vos photos pour changer votre photo de profil.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setEditPhoto(result.assets[0].uri);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Autorisation requise', 'Autorisez l’accès à l’appareil photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setEditPhoto(result.assets[0].uri);
    }
  };

  const handlePhotoOptions = () => {
    Alert.alert('Photo de profil', undefined, [
      { text: 'Prendre une photo', onPress: takePhoto },
      { text: 'Choisir dans la galerie', onPress: pickImage },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };

  const handleSave = async () => {
    if (!editName.trim()) {
      Alert.alert('Nom requis', 'Veuillez indiquer votre nom complet.');
      return;
    }
    try {
      setSaving(true);
      const formData = new FormData();
      formData.append('full_name', editName.trim());
      if (editEmail.trim()) formData.append('email', editEmail.trim());
      if (editPhone.trim()) formData.append('phone', editPhone.trim());

      if (editPhoto) {
        formData.append('profile_photo', imagePart(editPhoto, 'profile_photo.jpg'));
      }

      const res = await sendMultipart(`${API_URL}/auth/update-profile`, formData, 'PUT');
      const data = res.data;

      if (res.ok && data.success) {
        updateUser(data.data?.user ?? data.data ?? { full_name: editName, email: editEmail, phone: editPhone });
        setPhotoVersion(v => v + 1);
        setEditModal(false);
        Alert.alert('Profil mis à jour', 'Vos informations ont bien été enregistrées.');
      } else {
        Alert.alert('Enregistrement impossible', apiErrorMessage(res, 'Réessayez plus tard.'));
      }
    } catch (e: any) {
      Alert.alert('Enregistrement impossible', e?.message || 'Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch { /* on quitte quand même */ }
    await AsyncStorage.multiRemove(['userToken', 'refreshToken', 'userData']).catch(() => {});
    navigation.reset({ index: 0, routes: [{ name: 'Welcome' as any }] });
  };

  // Suppression du compte (exigée par l'App Store)
  const confirmDelete = () =>
    Alert.alert(
      'Supprimer mon compte',
      'Vos informations personnelles seront effacées et vous ne pourrez plus vous connecter. Cette action est définitive.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('userToken');
              const res = await fetch(`${API_URL}/auth/account`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) throw new Error();
              await handleLogout();
            } catch {
              Alert.alert('Suppression impossible', 'Réessayez dans un instant ou contactez Scizz.');
            }
          },
        },
      ]
    );

  const handleMenuPress = (screen: string) => {
    if (screen === 'Logout') {
      Alert.alert('Se déconnecter', 'Voulez-vous vous déconnecter ?', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Se déconnecter', style: 'destructive', onPress: handleLogout },
      ]);
    } else {
      navigation.navigate(screen as any);
    }
  };

  const profileImageUrl = getProfileImageUrl(user?.profile_photo, user?.profile_picture);
  const profileImageUrlCacheBusted = profileImageUrl ? `${profileImageUrl}?v=${photoVersion}` : null;
  const currentPhotoUri = editPhoto || profileImageUrl;
  const initials = (user?.full_name || '?').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  if (isGuest) {
    return (
      <GuestPrompt
        icon="person-outline"
        title="Votre compte Scizz"
        message="Connectez-vous pour gérer votre profil, vos favoris et vos informations."
      />
    );
  }

  const isTab = route.name === 'Account';

  return (
    <Screen>
      {!isTab && <ScreenHeader title="Mon profil" onBack={() => navigation.goBack()} />}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isTab && <Text style={[type.display, styles.pageTitle]}>Compte</Text>}

        {/* En-tête : photo, nom, téléphone */}
        <View style={styles.header}>
          <TouchableOpacity onPress={openEditModal} activeOpacity={0.8}>
            {profileImageUrlCacheBusted ? (
              <AppImage uri={profileImageUrlCacheBusted} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.initials}>{initials}</Text>
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={16} color={ui.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.name}>{user?.full_name || 'Utilisateur'}</Text>
          {user?.phone ? <Text style={styles.meta}>{user.phone}</Text> : null}
          {user?.email ? <Text style={styles.meta}>{user.email}</Text> : null}
        </View>

        <ListGroup title="Informations de compte">
          <ListRow icon="person-outline" label="Modifier mon profil" onPress={openEditModal} />
          <ListRow icon="settings-outline" label="Paramètres" onPress={() => handleMenuPress('Settings')} />
        </ListGroup>

        <ListGroup title="Mon activité">
          <ListRow icon="gift-outline" label="Mes cartes de fidélité" onPress={() => navigation.navigate('LoyaltyCards')} />
          <ListRow icon="heart-outline" label="Favoris" onPress={() => handleMenuPress('Favorites')} />
          <ListRow icon="stats-chart-outline" label="Statistiques" onPress={() => handleMenuPress('Statistics')} />
        </ListGroup>

        <ListGroup title="Notifications">
          <ListRow
            icon="notifications-outline"
            label={testingPush ? 'Envoi en cours…' : 'Tester les notifications'}
            onPress={runPushTest}
          />
        </ListGroup>

        <ListGroup title="Compte">
          <ListRow icon="log-out-outline" label="Se déconnecter" onPress={() => handleMenuPress('Logout')} />
          <ListRow icon="trash-outline" label="Supprimer mon compte" onPress={confirmDelete} danger />
        </ListGroup>
      </ScrollView>

      {/* Modification du profil */}
      <Modal visible={editModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditModal(false)}>
        <SafeAreaView style={styles.modalRoot} edges={['top', 'bottom']}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setEditModal(false)} hitSlop={12} style={styles.modalHeaderBtn}>
                <Ionicons name="close" size={26} color={ui.ink} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Modifier le profil</Text>
              <View style={styles.modalHeaderBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <TouchableOpacity style={styles.photoPicker} onPress={handlePhotoOptions} activeOpacity={0.8}>
                {currentPhotoUri ? (
                  <AppImage uri={currentPhotoUri} style={styles.photoPreview} />
                ) : (
                  <View style={[styles.photoPreview, styles.avatarFallback]}>
                    <Ionicons name="person" size={44} color={ui.primary} />
                  </View>
                )}
                <View style={styles.cameraBadge}>
                  <Ionicons name="camera" size={16} color={ui.white} />
                </View>
              </TouchableOpacity>
              <Text style={styles.photoHint}>{currentPhotoUri ? 'Modifier la photo' : 'Ajouter une photo de profil'}</Text>

              <TextField
                label="Nom complet"
                icon="person-outline"
                value={editName}
                onChangeText={setEditName}
                placeholder="Prénom Nom"
              />
              <TextField
                label="E-mail"
                icon="mail-outline"
                value={editEmail}
                onChangeText={setEditEmail}
                placeholder="adresse@mail.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TextField
                label="Téléphone"
                icon="call-outline"
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="+225 XX XX XX XX XX"
                keyboardType="phone-pad"
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button label="Enregistrer" onPress={handleSave} loading={saving} />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 48 },
  pageTitle: { marginTop: 12, marginBottom: 8 },

  header: { alignItems: 'center', marginTop: 8, marginBottom: 24 },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarFallback: { backgroundColor: ui.primarySoft, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 32, fontWeight: '800', color: ui.primary },
  cameraBadge: {
    position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: ui.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: ui.white,
  },
  name: { ...type.title, marginTop: 14, textAlign: 'center' },
  meta: { ...type.secondary, marginTop: 4 },

  modalRoot: { flex: 1, backgroundColor: ui.white },
  modalHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10, minHeight: 44 },
  modalHeaderBtn: { minWidth: 40 },
  modalTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: ui.ink },
  modalContent: { padding: 20, paddingBottom: 32 },
  photoPicker: { alignSelf: 'center', marginTop: 4 },
  photoPreview: { width: 112, height: 112, borderRadius: 56 },
  photoHint: { textAlign: 'center', color: ui.primary, fontWeight: '700', marginTop: 10, marginBottom: 18 },
  modalFooter: { paddingHorizontal: 20, paddingVertical: 10 },
});

export default ProfileScreen;
