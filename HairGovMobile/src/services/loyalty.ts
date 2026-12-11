// Carte de fidélité : 10 coupes = la suivante offerte (remboursée au coiffeur par Scizz)
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api';

export interface LoyaltyCardData {
  id: string | null;
  hairdresser_id: string;
  goal: number;
  stamps: number;
  remaining: number;
  rewards_available: number;
  total_stamps: number;
  rewards_used: number;
  enabled: boolean;
  hairdresser?: { id: string; full_name: string | null; profile_photo: string | null };
}

export interface LoyaltySettings {
  enabled: boolean;
  goal: number;
  clients: number;
  rewards_pending: number;
}

type Envelope<T> = { success: boolean; data: T };

/** Client connecté (pas invité, pas coiffeur) : seul à avoir des cartes */
export const isSignedInClient = async () => {
  try {
    const [token, raw] = await Promise.all([AsyncStorage.getItem('userToken'), AsyncStorage.getItem('userData')]);
    const user = raw ? JSON.parse(raw) : null;
    return !!token && !!user && user.user_type === 'client';
  } catch {
    return false;
  }
};

/** En-tête d'authentification pour les appels fetch directs (réservation) */
export const authHeader = async (): Promise<Record<string, string>> => {
  const token = await AsyncStorage.getItem('userToken');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const loyaltyService = {
  myCards: async () => (await api.get<Envelope<{ goal: number; cards: LoyaltyCardData[] }>>('/loyalty/cards')).data.data.cards,
  /** Carte chez un coiffeur, ou null si le client n'est pas connecté */
  cardFor: async (hairdresserId: string): Promise<LoyaltyCardData | null> => {
    if (!(await isSignedInClient())) return null;
    try {
      return (await api.get<Envelope<LoyaltyCardData>>(`/loyalty/cards/${hairdresserId}`)).data.data;
    } catch {
      return null;
    }
  },
  settings: async () => (await api.get<Envelope<LoyaltySettings>>('/loyalty/settings')).data.data,
  setEnabled: async (enabled: boolean) => (await api.put<Envelope<LoyaltySettings>>('/loyalty/settings', { enabled })).data.data,
};

export const loyaltyCaption = (card: LoyaltyCardData) => {
  if (card.rewards_available > 0) {
    return card.rewards_available > 1
      ? `${card.rewards_available} coupes offertes à utiliser 🎁`
      : 'Ta prochaine coupe est offerte 🎁';
  }
  if (card.stamps === 0) return `Chaque coupe = 1 tampon. À ${card.goal} tampons, la coupe suivante est offerte.`;
  return `Encore ${card.remaining} coupe${card.remaining > 1 ? 's' : ''} avant ta coupe offerte`;
};
