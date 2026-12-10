// Adresse et moment choisis par le client sur l'accueil (« Rendez-vous près de… »),
// repris par les écrans de réservation (adresse à domicile, premier créneau libre).
import AsyncStorage from '@react-native-async-storage/async-storage';

export type PlaceSource = 'gps' | 'search' | 'commune';

export interface ClientPlace {
  label: string;
  latitude: number;
  longitude: number;
  source: PlaceSource;
  /** Identifiant de la commune (liste des villes) quand le client en a choisi une */
  cityId?: string;
}

/** now : le premier créneau libre est proposé ; later : le client choisit le jour et l'heure */
export type BookingWhen = 'now' | 'later';

const PLACE_KEY = 'clientPlace';
const WHEN_KEY = 'bookingWhen';

export const getClientPlace = async (): Promise<ClientPlace | null> => {
  try {
    const raw = await AsyncStorage.getItem(PLACE_KEY);
    const p = raw ? JSON.parse(raw) : null;
    return p && typeof p.latitude === 'number' && typeof p.longitude === 'number' && p.label ? p : null;
  } catch {
    return null;
  }
};

export const setClientPlace = (place: ClientPlace | null) =>
  (place ? AsyncStorage.setItem(PLACE_KEY, JSON.stringify(place)) : AsyncStorage.removeItem(PLACE_KEY)).catch(() => {});

export const getBookingWhen = async (): Promise<BookingWhen> => {
  try {
    return (await AsyncStorage.getItem(WHEN_KEY)) === 'now' ? 'now' : 'later';
  } catch {
    return 'later';
  }
};

export const setBookingWhen = (when: BookingWhen) => AsyncStorage.setItem(WHEN_KEY, when).catch(() => {});
