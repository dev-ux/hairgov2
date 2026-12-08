import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { createSalonWithPhotos, createSalon, getMySalon, updateSalon, CreateSalonData } from '../services/salon.service';
import AddressSelector from './AddressSelector';
import { Screen, Button, TextField, Card, SectionTitle, EmptyState, Loading, Badge } from './kit';
import { ui, radius, type } from '../theme/ui';

// Fonction pour formater les URLs d'images
const formatImageUrl = (url: string) => {
  if (!url) return null;
  
  // Si c'est déjà une URL complète (Cloudinary), la retourner directement
  if (url.startsWith('http')) {
    return url;
  }
  
  // Si c'est un chemin local, ne pas l'afficher
  if (url.startsWith('/uploads/')) {
    console.log('⚠️ URL locale détectée, non affichée:', url);
    return null;
  }
  
  return url;
};

interface Salon {
  id: string;
  hairdresser_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  photos: string[];
  is_validated: boolean;
  created_at: string;
  updated_at: string;
}

export default function BarberSalonTab() {
  const [salon, setSalon] = useState<Salon | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingMode, setEditingMode] = useState(false);
  const [creatingMode, setCreatingMode] = useState(false);
  const [showAddressSelector, setShowAddressSelector] = useState(false);
  const [formData, setFormData] = useState<CreateSalonData>({
    name: '',
    address: '',
    latitude: 5.3600, // Abidjan coordinates
    longitude: -3.9500,
    description: '',
    phone: '',
    email: '',
    business_hours: '',
    photos: []
  });

  // Demander les permissions pour l'appareil photo et la galerie
  useEffect(() => {
    (async () => {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission requise',
          'Autorisez l’accès à vos photos pour ajouter des images de votre salon.'
        );
      }
    })();
  }, []);

  const handleAddPhoto = async () => {
    try {
      // Demander à l'utilisateur de choisir entre la galerie ou l'appareil photo
      Alert.alert(
        'Ajouter une photo',
        'Choisissez la source de la photo.',
        [
          {
            text: 'Galerie',
            onPress: pickImageFromGallery,
          },
          {
            text: 'Appareil photo',
            onPress: pickImageFromCamera,
          },
          {
            text: 'Annuler',
            style: 'cancel',
          },
        ]
      );
    } catch (error) {
      console.error('Erreur lors de l\'ajout de photo:', error);
      Alert.alert('Erreur', 'Impossible d’ajouter cette photo.');
    }
  };

  const pickImageFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const currentPhotos = formData.photos || [];
        const newPhotos = [...currentPhotos, result.assets[0].uri];
        setFormData(prev => ({ ...prev, photos: newPhotos }));
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Erreur', 'Impossible de sélectionner cette photo.');
    }
  };

  const pickImageFromCamera = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (permissionResult.granted === false) {
        Alert.alert('Permission requise', 'Autorisez l’accès à l’appareil photo pour prendre des photos.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const currentPhotos = formData.photos || [];
        const newPhotos = [...currentPhotos, result.assets[0].uri];
        setFormData(prev => ({ ...prev, photos: newPhotos }));
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Erreur', 'Impossible de prendre cette photo.');
    }
  };

  const handleAddressSelect = (city: any) => {
    setFormData(prev => ({
      ...prev,
      address: city.name,
      latitude: city.latitude,
      longitude: city.longitude
    }));
  };

  const addPhotoToSalon = async (photoUri: string) => {
    try {
      if (creatingMode) {
        // Mode création : ajouter au formulaire
        const currentPhotos = formData.photos || [];
        const updatedPhotos = [...currentPhotos, photoUri];
        setFormData({ ...formData, photos: updatedPhotos });
      } else if (salon) {
        // Mode édition : mettre à jour le salon existant
        const currentPhotos = salon.photos || [];
        const updatedPhotos = [...currentPhotos, photoUri];
        const updatedSalon = { ...salon, photos: updatedPhotos };
        setSalon(updatedSalon);
        
        // Mettre à jour sur le backend
        await updateSalon(salon.id, { photos: updatedPhotos });
        Alert.alert('Succès', 'Photo ajoutée.');
      }
    } catch (error) {
      console.error('Erreur lors de l\'ajout de la photo au salon:', error);
      Alert.alert('Erreur', 'Impossible d’ajouter la photo au salon.');
    }
  };

  useEffect(() => {
    fetchSalonInfo();
  }, []);

  const fetchSalonInfo = async () => {
    try {
      setLoading(true);
      const response = await getMySalon();
      
      if (response.success && response.data) {
        setSalon(response.data);
        setFormData({
          name: response.data.name,
          address: response.data.address,
          latitude: response.data.latitude,
          longitude: response.data.longitude,
          description: '',
          phone: '',
          email: '',
          business_hours: '',
          photos: response.data.photos || []
        });
      } else {
        // No salon exists, show creation mode
        setSalon(null);
      }
    } catch (error: any) {
      console.error('Error fetching salon info:', error);
      // If 404 or similar error, it means no salon exists
      if (error.response?.status === 404) {
        setSalon(null);
      } else {
        Alert.alert('Erreur', 'Impossible de charger les informations du salon.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    // Validation
    if (!formData.name.trim()) {
      Alert.alert('Erreur', 'Le nom du salon est obligatoire.');
      return;
    }
    
    if (!formData.address.trim()) {
      Alert.alert('Erreur', 'L’adresse du salon est obligatoire.');
      return;
    }
    
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      Alert.alert('Erreur', 'Veuillez saisir une adresse e-mail valide.');
      return;
    }

    try {
      if (creatingMode) {
        // Create new salon avec photos si disponibles
        const hasPhotos = formData.photos && formData.photos.length > 0;
        const response = hasPhotos 
          ? await createSalonWithPhotos(formData)
          : await createSalon(formData);
          
        if (response.success) {
          setSalon(response.data);
          setCreatingMode(false);
          Alert.alert('Succès', 'Votre salon a été créé.');
        } else {
          Alert.alert('Erreur', response.message || 'Impossible de créer le salon.');
        }
      } else if (salon) {
        // Update existing salon
        const response = await updateSalon(salon.id, formData);
        if (response.success) {
          setSalon(response.data);
          setEditingMode(false);
          Alert.alert('Succès', 'Les informations du salon ont été enregistrées.');
        } else {
          Alert.alert('Erreur', response.message || 'Impossible d’enregistrer les modifications.');
        }
      }
    } catch (error: any) {
      console.error('Error saving salon:', error);
      const errorMessage = error.response?.data?.message || 'Impossible d’enregistrer le salon.';
      Alert.alert('Erreur', errorMessage);
    }
  };

  const handleCancel = () => {
    if (creatingMode) {
      setCreatingMode(false);
      // Reset form data
      setFormData({
        name: '',
        address: '',
        latitude: 5.3600,
        longitude: -3.9500,
        description: '',
        phone: '',
        email: '',
        business_hours: '',
        photos: []
      });
    } else if (salon) {
      setFormData({
        name: salon.name,
        address: salon.address,
        latitude: salon.latitude,
        longitude: salon.longitude,
        description: '',
        phone: '',
        email: '',
        business_hours: '',
        photos: salon.photos || []
      });
      setEditingMode(false);
    }
  };

  const handleCreateSalon = () => {
    setCreatingMode(true);
  };

  const photosStrip = (photos: string[]) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photosRow}>
      {photos.map((photo, index) => {
        const imageUrl = formatImageUrl(photo);
        return imageUrl ? (
          <Image key={index} source={{ uri: imageUrl }} style={styles.photo} />
        ) : null;
      })}
      <TouchableOpacity style={styles.addPhotoButton} onPress={handleAddPhoto} activeOpacity={0.8}>
        <Ionicons name="add" size={28} color={ui.primary} />
        <Text style={styles.addPhotoText}>Ajouter</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  if (loading) {
    return (
      <Screen edges={[]}>
        <Loading full />
      </Screen>
    );
  }

  if (!salon && !creatingMode) {
    return (
      <Screen edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={type.display}>Mon salon</Text>
          <View style={{ marginTop: 24 }}>
            <EmptyState
              icon="storefront-outline"
              title="Aucun salon"
              text="Vous n’avez pas encore enregistré de salon."
              action="Créer mon salon"
              onAction={handleCreateSalon}
            />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  if (creatingMode) {
    const canCreate = !!formData.name && !!formData.address;
    return (
      <Screen edges={['bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={type.display}>Créer mon salon</Text>
            <Text style={[type.secondary, { marginTop: 6 }]}>
              Présentez votre salon aux clients de Scizz.
            </Text>

            <SectionTitle title="Informations du salon" />
            <TextField
              label="Nom du salon *"
              value={formData.name}
              onChangeText={(text) => setFormData(prev => ({ ...prev, name: text }))}
              placeholder="Nom du salon"
            />

            <TextField
              label="Adresse *"
              icon="location-outline"
              value={formData.address}
              onChangeText={(text) => setFormData(prev => ({ ...prev, address: text }))}
              placeholder="Adresse complète du salon"
            />
            <Button
              label="Choisir une ville"
              icon="map-outline"
              variant="soft"
              small
              onPress={() => setShowAddressSelector(true)}
              style={styles.citySelector}
            />

            <TextField
              label="Téléphone"
              icon="call-outline"
              value={formData.phone}
              onChangeText={(text) => setFormData(prev => ({ ...prev, phone: text }))}
              placeholder="Numéro de téléphone"
              keyboardType="phone-pad"
            />

            <TextField
              label="E-mail"
              icon="mail-outline"
              value={formData.email}
              onChangeText={(text) => setFormData(prev => ({ ...prev, email: text }))}
              placeholder="E-mail du salon"
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={styles.textArea}
                value={formData.description}
                onChangeText={(text) => setFormData(prev => ({ ...prev, description: text }))}
                placeholder="Description du salon et prestations proposées"
                placeholderTextColor={ui.placeholder}
                multiline
                numberOfLines={4}
              />
            </View>

            <TextField
              label="Horaires d’ouverture"
              icon="time-outline"
              value={formData.business_hours}
              onChangeText={(text) => setFormData(prev => ({ ...prev, business_hours: text }))}
              placeholder="Ex. : Lun-Ven 9h-18h, Sam 9h-17h"
            />

            <SectionTitle title="Photos du salon" />
            {photosStrip(formData.photos || [])}

            <View style={styles.actions}>
              <Button label="Créer mon salon" onPress={handleSave} disabled={!canCreate} />
              <Button label="Annuler" variant="ghost" onPress={handleCancel} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        <AddressSelector
          visible={showAddressSelector}
          onClose={() => setShowAddressSelector(false)}
          onSelect={handleAddressSelect}
          placeholder="Rechercher une ville en Côte d’Ivoire…"
        />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.titleRow}>
            <Text style={[type.display, { flex: 1 }]}>Mon salon</Text>
            {!editingMode && salon && (
              <Button
                label="Modifier"
                icon="create-outline"
                variant="soft"
                small
                onPress={() => setEditingMode(true)}
                style={{ paddingHorizontal: 16 }}
              />
            )}
          </View>

          {/* Photos du salon */}
          {salon && (
            <>
              <SectionTitle title="Photos du salon" />
              {photosStrip(salon.photos || [])}
            </>
          )}

          {/* Informations du salon */}
          <SectionTitle title="Informations du salon" />
          {editingMode && salon ? (
            <>
              <TextField
                label="Nom du salon"
                value={formData.name}
                onChangeText={(text) => setFormData(prev => ({ ...prev, name: text }))}
                placeholder="Nom du salon"
              />
              <TextField
                label="Adresse"
                icon="location-outline"
                value={formData.address}
                onChangeText={(text) => setFormData(prev => ({ ...prev, address: text }))}
                placeholder="Adresse du salon"
              />
            </>
          ) : (
            <Card>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Nom du salon</Text>
                <Text style={type.body}>{salon?.name}</Text>
              </View>
              <View style={[styles.infoRow, styles.infoBorder]}>
                <Text style={styles.infoLabel}>Adresse</Text>
                <Text style={type.body}>{salon?.address}</Text>
              </View>
              <View style={[styles.infoRow, styles.infoBorder]}>
                <Text style={styles.infoLabel}>Statut de validation</Text>
                {salon && (
                  <Badge
                    label={salon.is_validated ? 'Validé' : 'En attente de validation'}
                    tone={salon.is_validated ? 'success' : 'warning'}
                    icon={salon.is_validated ? 'checkmark-circle' : 'hourglass-outline'}
                  />
                )}
              </View>
              <View style={[styles.infoRow, styles.infoBorder]}>
                <Text style={styles.infoLabel}>Date de création</Text>
                <Text style={type.body}>
                  {salon ? new Date(salon.created_at).toLocaleDateString('fr-FR') : ''}
                </Text>
              </View>
            </Card>
          )}

          {/* Actions */}
          {editingMode && (
            <View style={styles.actions}>
              <Button label="Enregistrer" onPress={handleSave} />
              <Button label="Annuler" variant="ghost" onPress={handleCancel} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photosRow: { gap: 12, paddingRight: 20 },
  photo: { width: 120, height: 120, borderRadius: radius.lg, backgroundColor: ui.surface },
  addPhotoButton: {
    width: 120,
    height: 120,
    borderRadius: radius.lg,
    backgroundColor: ui.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  addPhotoText: { fontSize: 14, fontWeight: '700', color: ui.primary },
  field: { marginBottom: 18 },
  label: { ...type.label, marginBottom: 8 },
  textArea: {
    minHeight: 110,
    borderRadius: radius.lg,
    backgroundColor: ui.surface,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
    fontSize: 16,
    color: ui.ink,
    textAlignVertical: 'top',
  },
  citySelector: { alignSelf: 'flex-start', marginTop: -6, marginBottom: 18, paddingHorizontal: 18 },
  infoRow: { paddingVertical: 12, gap: 6 },
  infoBorder: { borderTopWidth: 1, borderTopColor: ui.border },
  infoLabel: { ...type.caption },
  actions: { marginTop: 28, gap: 12 },
});
