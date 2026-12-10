import { API_URL } from '../../config/constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const createInstance = async (url: string, options: RequestInit = {}) => {
  const token = await AsyncStorage.getItem('userToken');
  console.log('Token from storage:', token ? 'exists' : 'not found');
  
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  // Prevent okhttp cache returning 304 with null body on real devices
  headers.set('Cache-Control', 'no-cache');

  const { headers: _, ...restOptions } = options;

  const fullUrl = `${API_URL}${url}`;

  const response = await fetch(fullUrl, {
    ...restOptions,
    headers,
  });

  if (!response.ok) {
    if (response.status === 502 || response.status === 503) {
      throw new Error('Le serveur démarre, veuillez réessayer dans quelques secondes');
    }
    const error = await response.json().catch(() => ({}));
    // Le statut HTTP est conservé pour que les écrans distinguent un 404 d'une vraie erreur
    throw Object.assign(
      new Error(error?.error?.message || error?.message || 'Une erreur est survenue'),
      { status: response.status, response: { status: response.status, data: error } }
    );
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
};
