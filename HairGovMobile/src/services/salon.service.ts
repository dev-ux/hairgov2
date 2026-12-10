import api from '../api';
import { API_URL } from '../config/constants';
import { sendMultipart, imagePart, apiErrorMessage } from './upload';
import type { BusinessHours } from '../components/OpeningHoursEditor';

export interface Salon {
  id: string;
  hairdresser_id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  photos: string[];
  description?: string | null;
  phone?: string | null;
  email?: string | null;
  business_hours?: BusinessHours | string | null;
  is_validated: boolean;
  created_at: string;
  updated_at: string;
}

export interface SalonResponse {
  success: boolean;
  data: Salon;
  message?: string;
}

export interface CreateSalonData {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  description?: string;
  phone?: string;
  email?: string;
  business_hours?: BusinessHours | null;
  photos?: string[];
}

// Créer un nouveau salon avec photos
export const createSalonWithPhotos = async (salonData: CreateSalonData): Promise<SalonResponse> => {
  const formData = new FormData();
  formData.append('name', salonData.name);
  formData.append('address', salonData.address);
  formData.append('latitude', String(salonData.latitude));
  formData.append('longitude', String(salonData.longitude));
  if (salonData.description) formData.append('description', salonData.description);
  if (salonData.phone) formData.append('phone', salonData.phone);
  if (salonData.email) formData.append('email', salonData.email);
  if (salonData.business_hours) formData.append('business_hours', JSON.stringify(salonData.business_hours));

  (salonData.photos || []).forEach((uri, index) => {
    if (/^(file|ph|assets-library):/.test(uri)) {
      formData.append('photos', imagePart(uri, `photo-${index}.jpg`));
    } else {
      formData.append('photoUrls', uri);
    }
  });

  const res = await sendMultipart<SalonResponse>(`${API_URL}/salons`, formData, 'POST');
  if (!res.ok || !res.data?.success) {
    throw new Error(apiErrorMessage(res, 'Impossible de créer le salon.'));
  }
  return res.data;
};

// Créer un nouveau salon (version simple sans photos)
export const createSalon = async (salonData: CreateSalonData): Promise<SalonResponse> => {
  try {
    console.log('Creating salon with data:', salonData);
    const response = await api.post<SalonResponse>('/salons', salonData);
    console.log('Salon creation response:', response);
    return response.data;
  } catch (error) {
    console.error('Error creating salon:', error);
    throw error;
  }
};

// Récupérer les informations du salon du coiffeur connecté
export const getMySalon = async (): Promise<SalonResponse> => {
  try {
    console.log('Fetching my salon...');
    const response = await api.get<SalonResponse>('/salons/my-salon');
    console.log('My salon response:', response);
    return response.data;
  } catch (error) {
    console.error('Error fetching my salon:', error);
    throw error;
  }
};

// Mettre à jour les informations du salon (multipart si de nouvelles photos locales sont jointes)
export const updateSalon = async (salonId: string, salonData: Partial<CreateSalonData>): Promise<SalonResponse> => {
  const isLocal = (uri: string) => /^(file|ph|assets-library):/.test(uri);
  const photos = salonData.photos;

  if (photos && photos.some(isLocal)) {
    const formData = new FormData();
    Object.entries(salonData).forEach(([key, value]) => {
      if (key === 'photos' || value === undefined || value === null) return;
      formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    });
    photos.forEach((uri, index) => {
      formData.append('photos', isLocal(uri) ? imagePart(uri, `photo-${index}.jpg`) : uri);
    });
    const res = await sendMultipart<SalonResponse>(`${API_URL}/salons/${salonId}`, formData, 'PUT');
    if (!res.ok || !res.data?.success) {
      throw new Error(apiErrorMessage(res, 'Impossible d’enregistrer le salon.'));
    }
    return res.data;
  }

  const response = await api.put<SalonResponse>(`/salons/${salonId}`, salonData);
  return response.data;
};

// Supprimer un salon
export const deleteSalon = async (salonId: string): Promise<{ success: boolean }> => {
  try {
    const response = await api.delete<{ success: boolean }>(`/salons/${salonId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting salon:', error);
    throw error;
  }
};
