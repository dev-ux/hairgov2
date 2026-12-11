import api from '../api';

// Appels de l'espace coiffeur (pro). Réponses du backend : { success, data }.

export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'in_progress' | 'completed' | 'cancelled';

export interface ProBooking {
  id: string;
  client_name: string;
  client_phone: string;
  service_type: 'home' | 'salon';
  client_price: number | string | null;
  service_fee?: number | string | null;
  status: BookingStatus;
  location_address?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  travel_fee?: number | string | null;
  // Coupe offerte par la carte de fidélité : loyalty_value remboursé par Scizz à la fin
  loyalty_reward?: boolean;
  loyalty_value?: number | null;
  estimated_duration?: number | null;
  scheduled_time?: string | null;
  created_at: string;
  hairstyle?: { name: string } | null;
}

export interface HairdresserProfile {
  id: string;
  profession: string;
  residential_address: string;
  education_level?: string | null;
  has_salon: boolean;
  registration_status: 'pending' | 'approved' | 'rejected';
  is_available: boolean;
  balance: number | string;
  average_rating: number | string | null;
  total_jobs: number;
  hairstyles?: { id: string; name: string }[];
}

export interface ProUser {
  id: string;
  full_name: string;
  phone: string;
  email?: string | null;
  profile_photo?: string | null;
  hairdresserProfile?: HairdresserProfile;
}

export interface ProStatistics {
  overview: { total_bookings: number; completed_bookings: number; cancelled_bookings: number; pending_bookings: number; completion_rate: number | string };
  financial: { current_balance: number | string; total_earnings: number | string; average_per_booking: number | string };
  ratings: { average_rating: number | string | null; total_ratings: number };
}

export interface ProRating {
  id: string;
  rating: number;
  comment?: string | null;
  created_at: string;
  client?: { full_name: string; profile_photo?: string | null } | null;
  booking?: { hairstyle?: { name: string } | null } | null;
}

type Envelope<T> = { success: boolean; data: T; message?: string };

/** Prestation de la carte d'un coiffeur : coiffure du catalogue + son prix et sa durée */
export interface ProService {
  id: string;
  hairstyle_id: string;
  price: number;
  duration: number;
  is_active: boolean;
  /** Prestation hors catalogue, créée par le coiffeur */
  is_custom?: boolean;
  hairstyle: { id: string; name: string; category?: string | null; photo?: string | null; description?: string | null; estimated_duration?: number } | null;
}

export interface HomeServiceSettings {
  offered: boolean;
  /** Frais de déplacement en FCFA (quand aucune commune n'est définie) */
  fee: number;
  /** Communes desservies, avec leurs frais de déplacement */
  zones: { id: string; name: string; fee: number }[];
}

export type EntryKind = 'income' | 'expense';

export interface AccountLine {
  id: string;
  /** manual : saisie du coiffeur ; app : rendez-vous terminé ; commission : frais Scizz */
  source: 'manual' | 'app' | 'commission' | 'scizz_refund';
  kind: EntryKind;
  amount: number;
  amount_unknown?: boolean;
  category: string;
  label: string | null;
  payment_method: string | null;
  travel_fee?: number;
  entry_date: string;
  editable: boolean;
}

export interface AccountSummary {
  from: string;
  to: string;
  income: {
    total: number;
    app: { total: number; count: number; unpriced: number };
    manual: { total: number; count: number };
    by_category: { category: string; total: number }[];
  };
  expenses: { total: number; count: number; by_category: { category: string; total: number }[] };
  commissions: { total: number; count: number };
  net: number;
  by_payment_method: { method: string; total: number }[];
  series: { unit: 'day' | 'month'; points: { period: string; income: number; expense: number }[] };
}

export interface AccountEntryInput {
  kind: EntryKind;
  amount: number;
  category: string;
  payment_method: string;
  entry_date: string;
  label?: string | null;
}

export const proService = {
  async me(): Promise<ProUser> {
    const { data } = await api.get<Envelope<{ user: ProUser }>>('/auth/me');
    return data.data.user;
  },

  async statistics(): Promise<ProStatistics> {
    const { data } = await api.get<Envelope<ProStatistics>>('/hairdressers/statistics');
    return data.data;
  },

  async ratings(limit = 10): Promise<{ ratings: ProRating[]; average_rating: number | string | null; total: number }> {
    const { data } = await api.get<Envelope<{ ratings: ProRating[]; average_rating: number | string | null; pagination?: { total_items: number } }>>(
      `/hairdressers/ratings?limit=${limit}`
    );
    return { ratings: data.data.ratings ?? [], average_rating: data.data.average_rating, total: data.data.pagination?.total_items ?? 0 };
  },

  async setAvailability(is_available: boolean, coords?: { latitude: number; longitude: number }) {
    const { data } = await api.put<Envelope<{ is_available: boolean }>>('/hairdressers/availability', { is_available, ...coords });
    return data.data.is_available;
  },

  async updateProfile(body: { full_name?: string; email?: string; profession: string; residential_address: string; education_level?: string | null }) {
    const { data } = await api.put<Envelope<unknown>>('/hairdressers/profile', body);
    return data;
  },

  async pending(): Promise<ProBooking[]> {
    const { data } = await api.get<Envelope<{ bookings: ProBooking[] }>>('/bookings/hairdresser/pending');
    return data?.data?.bookings ?? [];
  },

  /** Réservations filtrées par statut, ex. ['accepted', 'in_progress'] pour l'agenda */
  async bookings(status?: BookingStatus[], limit = 100): Promise<ProBooking[]> {
    const q = status?.length ? `&status=${status.join(',')}` : '';
    const { data } = await api.get<Envelope<{ bookings: ProBooking[] }>>(`/bookings/hairdresser/history?limit=${limit}${q}`);
    const list = data?.data?.bookings ?? [];
    // Double filtrage : un backend sans le paramètre `status` renvoie tous les statuts
    return status?.length ? list.filter((b) => status.includes(b.status)) : list;
  },

  accept: (id: string) => api.put(`/bookings/${id}/accept`),
  reject: (id: string, reason = 'Indisponible') => api.put(`/bookings/${id}/reject`, { reason }),
  start: (id: string) => api.put(`/bookings/${id}/start`),
  complete: (id: string) => api.put(`/bookings/${id}/complete`),

  deleteAccount: () => api.delete('/auth/account'),

  /* Carte des prestations */
  async services(): Promise<ProService[]> {
    return (await this.menu()).services;
  },
  /** Carte complète : prestations et réglage du déplacement à domicile */
  async menu(): Promise<{ services: ProService[]; homeService: HomeServiceSettings }> {
    const { data } = await api.get<Envelope<{ services: ProService[]; home_service?: HomeServiceSettings }>>('/hairdressers/me/services');
    return {
      services: data?.data?.services ?? [],
      homeService: { offered: false, fee: 0, ...data?.data?.home_service, zones: data?.data?.home_service?.zones ?? [] },
    };
  },
  async updateHomeService(body: Partial<HomeServiceSettings>): Promise<HomeServiceSettings> {
    const { data } = await api.put<Envelope<HomeServiceSettings>>('/hairdressers/me/home-service', body);
    return data.data;
  },
  /** hairstyle_id pour une coiffure du catalogue, name pour une prestation hors catalogue */
  async addService(body: { hairstyle_id?: string; name?: string; price: number; duration: number }): Promise<ProService> {
    const { data } = await api.post<Envelope<ProService>>('/hairdressers/me/services', body);
    return data.data;
  },
  async updateService(id: string, body: { price?: number; duration?: number; is_active?: boolean; name?: string }): Promise<ProService> {
    const { data } = await api.put<Envelope<ProService>>(`/hairdressers/me/services/${id}`, body);
    return data.data;
  },
  removeService: (id: string) => api.delete(`/hairdressers/me/services/${id}`),

  /* Comptabilité */
  async accounting(from: string, to: string): Promise<{ summary: AccountSummary; lines: AccountLine[] }> {
    const { data } = await api.get<Envelope<{ summary: AccountSummary; lines: AccountLine[] }>>(
      `/hairdressers/me/accounting?from=${from}&to=${to}`,
    );
    return data.data;
  },
  async addEntry(body: AccountEntryInput): Promise<AccountLine> {
    const { data } = await api.post<Envelope<AccountLine>>('/hairdressers/me/accounting/entries', body);
    return data.data;
  },
  async updateEntry(id: string, body: Partial<AccountEntryInput>): Promise<AccountLine> {
    const { data } = await api.put<Envelope<AccountLine>>(`/hairdressers/me/accounting/entries/${id}`, body);
    return data.data;
  },
  removeEntry: (id: string) => api.delete(`/hairdressers/me/accounting/entries/${id}`),
};

export const toNumber = (v: unknown) => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : 0;
  return Number.isFinite(n) ? n : 0;
};

export const formatFcfa = (v: unknown) => `${Math.round(toNumber(v)).toLocaleString('fr-FR')} FCFA`;

/** Date du rendez-vous : heure prévue si connue, sinon date de la demande */
export const bookingDate = (b: ProBooking) => new Date(b.scheduled_time || b.created_at);

export const firstName = (fullName?: string | null) => (fullName || '').trim().split(/\s+/)[0] || '';
