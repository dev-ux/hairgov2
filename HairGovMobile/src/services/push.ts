// Notifications push (Expo) : permission, jeton de l'appareil envoyé au serveur,
// affichage quand l'app est ouverte et ouverture du bon écran au toucher.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { createNavigationContainerRef } from '@react-navigation/native';
import api from '../api';

export const navigationRef = createNavigationContainerRef<any>();

// Les notifications restent visibles même quand l'app est au premier plan
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? (Constants as any).easConfig?.projectId;

let registeredToken: string | null = null;
// Les touchers ne naviguent que pour un utilisateur connecté (sinon ils attendent la connexion)
let signedIn = false;
export const setPushSignedIn = (value: boolean) => {
  signedIn = value;
};

type RegisterResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'simulator' | 'no_project' | 'denied' | 'blocked' | 'error'; message?: string };

/** Demande la permission puis envoie le jeton de l'appareil au serveur, avec la raison d'un échec */
const register = async (): Promise<RegisterResult> => {
  try {
    if (!Device.isDevice) return { ok: false, reason: 'simulator' };
    if (!projectId) return { ok: false, reason: 'no_project' };

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Rendez-vous',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted' && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') {
      return { ok: false, reason: permission.canAskAgain ? 'denied' : 'blocked' };
    }

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.put('/auth/update-fcm-token', { fcm_token: token });
    registeredToken = token;
    return { ok: true, token };
  } catch (error) {
    const message = (error as any)?.response?.data?.error?.message ?? (error as Error)?.message;
    console.warn('Notifications push indisponibles :', message);
    return { ok: false, reason: 'error', message };
  }
};

/** Enregistrement silencieux à la connexion */
export const registerForPush = async (): Promise<string | null> => {
  const result = await register();
  return result.ok ? result.token : null;
};

/** À appeler avant la déconnexion : ce téléphone ne reçoit plus les notifications du compte */
export const unregisterPush = async () => {
  if (!registeredToken) return;
  try {
    await api.put('/auth/update-fcm-token', { fcm_token: null });
  } catch {
    // Le serveur réattribue de toute façon le jeton au prochain compte connecté sur ce téléphone
  }
  registeredToken = null;
};

type PushData = { type?: string; booking_id?: string };

/** Ouvre l'écran lié à la notification : demandes pour le coiffeur, rendez-vous pour le client */
const openFromNotification = (data: PushData) => {
  if (!signedIn || !navigationRef.isReady()) return false;
  if (data.type === 'new_booking') {
    navigationRef.navigate('BarberHome', { screen: 'ProRequests' });
    return true;
  }
  if (data.type === 'booking_accepted' || data.type === 'booking_rejected' || data.type === 'rating_request') {
    navigationRef.navigate('Main', { screen: 'Bookings' });
    return true;
  }
  return false;
};

let pending: PushData | null = null;

/** Écoute les touchers sur les notifications ; retourne la fonction de désabonnement */
export const listenToNotificationTaps = () => {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const data = (response?.notification.request.content.data ?? {}) as PushData;
    if (!data.type) return;
    if (!openFromNotification(data)) pending = data;
  };
  // App lancée en touchant une notification
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
};

/** Rejoue un toucher reçu avant que la navigation soit prête ou l'utilisateur connecté */
export const flushPendingNotification = () => {
  if (pending && openFromNotification(pending)) pending = null;
};
