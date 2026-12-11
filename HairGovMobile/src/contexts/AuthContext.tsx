import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../services/auth.service';
import { registerForPush, unregisterPush, setPushSignedIn, flushPendingNotification } from '../services/push';

interface User {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  user_type: 'client' | 'hairdresser' | 'admin' | 'guest';
  profile_photo?: string;
  profile_picture?: string;
  is_active?: boolean;
  is_verified?: boolean;
  created_at?: string;
  updated_at?: string;
  // Ajoutez d'autres champs utilisateur si nécessaire
}

interface AuthContextData {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  login: (phone: string, password: string) => Promise<boolean>;
  registerClient: (userData: any, navigation?: any) => Promise<boolean>;
  registerHairdresser: (userData: any) => Promise<boolean>;
  loginAsGuest: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
  clearError: () => void;
  getCurrentUser: () => User | null;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialisation sans charger automatiquement l'utilisateur
  useEffect(() => {
    const initialize = async () => {
      try {
        // Vérifier si l'utilisateur est connecté sans le charger automatiquement
        const token = await AsyncStorage.getItem('userToken');
        console.log('Application initialisée. Connexion automatique désactivée.');
      } catch (error) {
        console.error('Erreur lors de l\'initialisation:', error);
      } finally {
        setIsLoading(false);
        setIsInitialized(true);
      }
    };

    initialize();
  }, []);

  // Notifications push : jeton enregistré pour chaque compte connecté (pas les invités)
  const pushUserId = user && user.user_type !== 'guest' ? user.id : null;
  useEffect(() => {
    setPushSignedIn(!!pushUserId);
    if (!pushUserId) return;
    registerForPush();
    // Laisser l'écran d'accueil du compte s'afficher avant d'ouvrir la notification touchée
    const timer = setTimeout(flushPendingNotification, 600);
    return () => clearTimeout(timer);
  }, [pushUserId]);

  const login = async (phone: string, password: string) => {
    try {
      console.log('Tentative de connexion avec:', { phone });
      setIsLoading(true);
      setError(null);
      
      const response = await AuthService.login(phone, password);
      console.log('Réponse de l\'API:', response);
      
      if (response && response.data && response.data.user) {
        // Mettre à jour l'état de l'utilisateur
        const userData = response.data.user;
        setUser(userData);
        
        // Sauvegarder les données utilisateur dans le stockage local
        await AsyncStorage.setItem('userData', JSON.stringify(userData));
        if (response.data.token) {
          await AsyncStorage.setItem('userToken', response.data.token);
        }
        
        console.log('Connexion réussie:', userData);
        
        // Retourner true pour indiquer que la connexion a réussi
        return true;
      } else {
        console.warn('Réponse API invalide:', response);
        throw new Error('Réponse invalide du serveur');
      }
    } catch (error: any) {
      console.error('Erreur lors de la connexion:', error);
      
      // Gérer différents types d'erreurs
      let errorMessage = 'Une erreur est survenue lors de la connexion';
      
      if (error.response) {
        // Erreur HTTP
        if (error.response.status === 401) {
          errorMessage = 'Identifiant ou mot de passe incorrect';
        } else if (error.response.status === 400) {
          errorMessage = 'Données invalides';
        } else if (error.response.status >= 500) {
          errorMessage = 'Erreur serveur, veuillez réessayer';
        }
      } else if (error.request) {
        // Erreur réseau
        errorMessage = 'Erreur de connexion, vérifiez votre internet';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // Fonction pour générer un code OTP de test (uniquement en développement)
  const generateTestOtp = (phone: string) => {
    if (!__DEV__) return;
    
    // Générer un code OTP à 6 chiffres
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    console.log(`\n=================================`);
    console.log(`CODE OTP POUR ${phone}: ${otp}`);
    console.log(`(Ceci est un code de test en mode développement)`);
    console.log(`=================================\n`);
    return otp;
  };

  const registerClient = async (userData: any, navigation?: any): Promise<boolean> => {
    try {
      console.log('Début de l\'inscription avec les données:', userData);
      setIsLoading(true);
      setError(null);
      
      const response = await AuthService.registerClient(userData);
      console.log('Réponse du service d\'inscription:', response);
      
      // Si l'inscription est réussie et qu'on a la navigation, on redirige vers la vérification OTP
      if (response.success && navigation) {
        console.log('Inscription réussie, redirection vers la vérification OTP');
        
        // En mode développement, afficher le code OTP dans la console
        if (__DEV__ && userData.phone) {
          generateTestOtp(userData.phone);
        }
        
        // Sauvegarder le token et les informations utilisateur dans le stockage local
        if (response.data?.token && response.data?.user) {
          await AsyncStorage.setItem('userToken', response.data.token);
          await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
          
          // Mettre à jour l'état de l'utilisateur
          setUser(response.data.user);
        }
        
        console.log('Un code de vérification a été envoyé à votre numéro de téléphone');
      } else {
        console.log('Échec de l\'inscription ou navigation non disponible');
        const errorMessage = response?.message || 'Échec de l\'inscription';
        setError(errorMessage);
      }
      
      return response.success;
    } catch (error: any) {
      console.error('Erreur lors de l\'inscription du client:', error);
      const errorMessage = error.message || 'Une erreur est survenue lors de l\'inscription';
      setError(errorMessage);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const registerHairdresser = async (userData: any): Promise<boolean> => {
    try {
      console.log('Début de l\'inscription coiffeur avec les données:', userData);
      setIsLoading(true);
      setError(null);
      const response = await AuthService.registerHairdresser(userData);
      console.log('Réponse du service d\'inscription coiffeur:', response);
      
      // Si l'inscription est réussie, sauvegarder les tokens et les données utilisateur
      if (response.success && response.data) {
        console.log('Inscription coiffeur réussie');
        
        // En mode développement, afficher le code OTP dans la console
        if (__DEV__ && userData.phone && response.data.otp_sent) {
          generateTestOtp(userData.phone);
        }
        
        // Sauvegarder le token et les informations utilisateur dans le stockage local
        if (response.data.token && response.data.user_id) {
          await AsyncStorage.setItem('userToken', response.data.token);
          if (response.data.refreshToken) {
            await AsyncStorage.setItem('refreshToken', response.data.refreshToken);
          }
          
          // Créer un objet utilisateur minimal pour le stockage
          const userToStore = {
            id: response.data.user_id,
            full_name: '', // Sera rempli plus tard lors de la récupération du profil
            email: '', // Sera rempli plus tard lors de la récupération du profil  
            phone: userData.phone, // Utiliser le téléphone de la requête
            user_type: 'hairdresser' as const,
            registration_status: response.data.registration_status,
            is_active: response.data.is_active
          };
          
          await AsyncStorage.setItem('userData', JSON.stringify(userToStore));
          setUser(userToStore);
        }
        
        console.log('Un code de vérification a été envoyé à votre numéro de téléphone');
      } else {
        console.log('Échec de l\'inscription du coiffeur');
        const errorMessage = response?.message || 'Échec de l\'inscription';
        setError(errorMessage);
      }
      
      return response.success;
    } catch (error: any) {
      console.error('Erreur lors de l\'inscription du coiffeur:', error);
      const errorMessage = error.message || 'Une erreur est survenue lors de l\'inscription';
      setError(errorMessage);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const loginAsGuest = async (): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await AuthService.loginAsGuest();
      if (response.data?.user) {
        setUser(response.data.user);
        await AsyncStorage.setItem('userToken', response.data.token);
        await AsyncStorage.setItem('userData', JSON.stringify(response.data.user));
        return true;
      }
      return false;
    } catch (error: any) {
      console.error('Erreur lors de la connexion en tant qu\'invité:', error);
      const errorMessage = error.message || 'Une erreur est survenue lors de la connexion en tant qu\'invité';
      setError(errorMessage);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      setIsLoading(true);
      await unregisterPush();
      await AuthService.logout();
      setUser(null);
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const updateUser = (userData: Partial<User>) => {
    if (user) {
      setUser({ ...user, ...userData });
      // Mettre à jour également dans le stockage local
      AsyncStorage.setItem('userData', JSON.stringify({ ...user, ...userData }));
    }
  };

  const clearError = () => setError(null);

  const getCurrentUser = useCallback(() => user, [user]);

  const value = {
    user,
    isLoading: isLoading && !isInitialized,
    isAuthenticated: !!user,
    error,
    login,
    registerClient,
    registerHairdresser,
    loginAsGuest,
    logout,
    updateUser,
    clearError,
    getCurrentUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
