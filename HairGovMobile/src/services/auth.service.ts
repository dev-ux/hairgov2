import AsyncStorage from '@react-native-async-storage/async-storage';

import { Platform } from 'react-native';

// Configuration de l'URL de l'API en fonction de la plateforme
const getApiUrl = () => {
  // Utiliser toujours l'URL de production pour éviter les problèmes de connexion
  return 'https://hairgov2.onrender.com/api/v1';
  
  // Ancienne logique (commentée)
  // if (__DEV__) {
  //   if (Platform.OS === 'android') {
  //     return 'http://10.0.2.2:3001/api/v1'; // Pour émulateur Android (port 3001)
  //   } else if (Platform.OS === 'ios') {
  //     return 'http://localhost:3001/api/v1'; // Pour émulateur iOS
  //   } else {
  //     return 'http://localhost:3001/api/v1'; // Pour développement web
  //   }
  // } else {
  //   return 'https://hairgov2.onrender.com/api/v1'; // Pour la production
  // }
};

const API_URL = getApiUrl();
console.log('URL de l\'API utilisée:', API_URL);

interface LoginData {
  phone: string;
  password: string;
}

interface RegisterClientData {
  full_name: string;
  email?: string; // email optionnel pour les clients
  phone: string;
  password: string;
  email_token?: string; // jeton prouvant que l'e-mail a été vérifié par code
}

interface RegisterHairdresserData extends RegisterClientData {
  profession?: string;
  residential_address?: string;
  date_of_birth?: string;
  id_card_number?: string;
  has_salon?: boolean;
  education_level?: string;
  hairstyle_ids?: string[];
  is_active?: boolean;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const fetchWithRetry = async (url: string, options: RequestInit, retries = 4, delayMs = 5000): Promise<Response> => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, options);
      // Render renvoie 502/503 pendant le réveil du service
      if ((response.status === 502 || response.status === 503) && attempt < retries) {
        console.log(`🔄 Serveur en démarrage (${response.status}), nouvelle tentative ${attempt}/${retries - 1} dans ${delayMs / 1000}s...`);
        await sleep(delayMs);
        continue;
      }
      return response;
    } catch (err: any) {
      const isNetworkError = err?.message === 'Network request failed';
      if (isNetworkError && attempt < retries) {
        console.log(`🔄 Serveur en démarrage, nouvelle tentative ${attempt}/${retries - 1} dans ${delayMs / 1000}s...`);
        await sleep(delayMs);
      } else {
        throw err;
      }
    }
  }
  throw new Error('Network request failed');
};

// Appel JSON public : renvoie data.data ou lève une erreur avec le message du serveur
const postJson = async <T>(path: string, body: unknown): Promise<T> => {
  let response: Response;
  try {
    response = await fetchWithRetry(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion Internet.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw Object.assign(
      new Error(
        data?.error?.message || data?.errors?.[0]?.message || data?.message
          || (response.status === 404 ? 'Ce service n’est pas encore disponible sur le serveur. Réessayez plus tard.'
            : response.status === 502 || response.status === 503 ? 'Le serveur démarre, réessayez dans quelques secondes.'
              : 'Une erreur est survenue. Réessayez.'),
      ),
      { code: data?.error?.code as string | undefined }
    );
  }
  return data.data as T;
};

export const AuthService = {
  /** Envoie un code à 6 chiffres à l'adresse e-mail */
  sendEmailCode(email: string) {
    return postJson<{ verification_id: string; dev_code?: string }>('/auth/email/send-code', { email });
  },

  /** Vérifie le code ; renvoie le jeton à joindre à l'inscription */
  verifyEmailCode(verification_id: string, code: string) {
    return postJson<{ email_token: string; email: string }>('/auth/email/verify-code', { verification_id, code });
  },

  /** Mot de passe oublié : envoie un code à l'adresse e-mail du compte (identifiant = e-mail ou téléphone) */
  requestPasswordReset(identifier: string) {
    return postJson<{ reset_id: string; dev_code?: string }>('/auth/password/forgot', { identifier });
  },

  /** Vérifie le code de réinitialisation ; renvoie le jeton permettant de choisir un nouveau mot de passe */
  verifyPasswordResetCode(reset_id: string, code: string) {
    return postJson<{ reset_token: string }>('/auth/password/verify-code', { reset_id, code });
  },

  /** Enregistre le nouveau mot de passe */
  resetPassword(reset_token: string, password: string) {
    return postJson<unknown>('/auth/password/reset', { reset_token, password });
  },

  // Connexion utilisateur
  async login(phone: string, password: string) {
    try {
      console.log('🔑 Login attempt:', { phone, passwordLength: password.length });

      const response = await fetchWithRetry(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password }),
      });

      const text = await response.text();
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data) {
        if (response.status >= 500 || !data) {
          throw new Error(`Serveur indisponible (${response.status}). Réessayez dans quelques minutes.`);
        }
        throw new Error(data.message || 'Échec de la connexion');
      }

      // Sauvegarder le token et les données utilisateur
      if (data.data?.token) {
        await AsyncStorage.setItem('userToken', data.data.token);
        if (data.data.refreshToken) {
          await AsyncStorage.setItem('refreshToken', data.data.refreshToken);
        }
        if (data.data.user) {
          await AsyncStorage.setItem('userData', JSON.stringify(data.data.user));
        }
      }

      return data;
    } catch (error) {
      console.error('Erreur lors de la connexion:', error);
      throw error;
    }
  },

  // Inscription client
  async registerClient(userData: RegisterClientData) {
    try {
      console.log('Envoi de la requête d\'inscription à:', `${API_URL}/auth/register/client`);
      console.log('Données envoyées:', userData);
      
      let response;
      try {
        response = await fetch(`${API_URL}/auth/register/client`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(userData),
        });
      } catch (fetchError) {
        console.error('Erreur lors de l\'appel à l\'API:', fetchError);
        throw new Error('Impossible de se connecter au serveur. Vérifiez votre connexion Internet.');
      }

      console.log('Réponse du serveur - Status:', response.status);
      
      let data;
      try {
        data = await response.json();
        console.log('Réponse du serveur - Données:', data);
      } catch (jsonError) {
        console.error('Erreur lors de l\'analyse de la réponse JSON:', jsonError);
        throw new Error('Réponse du serveur invalide');
      }

      if (!response.ok) {
        const errorMessage = data?.error?.message || data?.errors?.[0]?.message || data?.message || `Erreur serveur (${response.status})`;
        console.error('Erreur lors de l\'inscription:', errorMessage);
        throw new Error(errorMessage);
      }

      if (!data.success) {
        console.error('Échec de l\'inscription:', data.message || 'Raison inconnue');
        throw new Error(data.message || 'Échec de l\'inscription');
      }

      console.log('Inscription réussie, données reçues:', data);
      return data;
    } catch (error) {
      console.error('Erreur lors de l\'inscription:', error);
      throw error;
    }
  },

  // Inscription coiffeur
  async registerHairdresser(userData: RegisterHairdresserData) {
    try {
      console.log('Envoi de la requête d\'inscription coiffeur à:', `${API_URL}/auth/register/hairdresser`);
      console.log('Données envoyées:', userData);
      
      let response;
      try {
        response = await fetch(`${API_URL}/auth/register/hairdresser`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(userData),
        });
      } catch (fetchError) {
        console.error('Erreur lors de l\'appel à l\'API:', fetchError);
        throw new Error('Impossible de se connecter au serveur. Vérifiez votre connexion Internet.');
      }

      console.log('Réponse du serveur - Status:', response.status);
      
      let data;
      try {
        data = await response.json();
        console.log('Réponse du serveur - Données:', data);
      } catch (jsonError) {
        console.error('Erreur lors de l\'analyse de la réponse JSON:', jsonError);
        throw new Error('Réponse du serveur invalide');
      }

      if (!response.ok) {
        const errorMessage = data?.error?.message || data?.errors?.[0]?.message || data?.message || `Erreur serveur (${response.status})`;
        console.error('Erreur lors de l\'inscription du coiffeur:', errorMessage);
        throw new Error(errorMessage);
      }

      if (!data.success) {
        console.error('Échec de l\'inscription du coiffeur:', data.message || 'Raison inconnue');
        throw new Error(data.message || 'Échec de l\'inscription');
      }

      console.log('Inscription coiffeur réussie, données reçues:', data);
      return data;
    } catch (error) {
      console.error('Erreur lors de l\'inscription du coiffeur:', error);
      throw error;
    }
  },

  // Connexion invité
  async loginAsGuest() {
    try {
      const response = await fetch(`${API_URL}/auth/login/guest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Échec de la connexion invité');
      }

      if (data.data?.token) {
        await AsyncStorage.setItem('userToken', data.data.token);
        if (data.data.user) {
          await AsyncStorage.setItem('userData', JSON.stringify(data.data.user));
        }
      }

      return data;
    } catch (error) {
      console.error('Erreur lors de la connexion invité:', error);
      throw error;
    }
  },

  // Rafraîchir le token
  async refreshToken() {
    try {
      const refreshToken = await AsyncStorage.getItem('refreshToken');
      
      if (!refreshToken) {
        throw new Error('Aucun refresh token disponible');
      }

      const response = await fetch(`${API_URL}/auth/refresh-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${refreshToken}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Échec du rafraîchissement du token');
      }

      if (data.data?.token) {
        await AsyncStorage.setItem('userToken', data.data.token);
        if (data.data.refreshToken) {
          await AsyncStorage.setItem('refreshToken', data.data.refreshToken);
        }
      }

      return data;
    } catch (error) {
      console.error('Erreur lors du rafraîchissement du token:', error);
      throw error;
    }
  },

  // Récupérer les informations de l'utilisateur connecté
  async getCurrentUser(): Promise<any | null> {
    try {
      const token = await AsyncStorage.getItem('userToken');
      
      if (!token) {
        return null;
      }

      const response = await fetch(`${API_URL}/auth/me`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          // Token expiré, on tente de le rafraîchir
          try {
            await this.refreshToken();
            return this.getCurrentUser(); // Rappel récursif après rafraîchissement
          } catch (refreshError) {
            await this.logout();
            return null;
          }
        }
        throw new Error(data.message || 'Erreur lors de la récupération du profil');
      }

      // Mettre à jour les données utilisateur dans le stockage local
      if (data.data) {
        await AsyncStorage.setItem('userData', JSON.stringify(data.data));
      }

      return data.data;
    } catch (error) {
      console.error('Erreur lors de la récupération du profil:', error);
      throw error;
    }
  },

  // Déconnexion
  async logout() {
    try {
      // Supprimer les données d'authentification
      await AsyncStorage.multiRemove(['userToken', 'refreshToken', 'userData']);
      return true;
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
      throw error;
    }
  },

  // Vérifier si l'utilisateur est connecté
  async isAuthenticated() {
    const token = await AsyncStorage.getItem('userToken');
    return !!token;
  },
};

export default AuthService;
