// Créneaux disponibles d'un coiffeur.
// Sources : horaires d'ouverture de son salon (ou horaires par défaut), durée de la prestation,
// rendez-vous déjà pris (en attente, acceptés ou en cours).
//
// Fuseau : Abidjan est en UTC+0 toute l'année (pas d'heure d'été). Les heures d'ouverture
// "09:00" sont donc interprétées en UTC. SCHEDULE_UTC_OFFSET_MINUTES permet d'adapter ailleurs.
const { Op } = require('sequelize');
const { Booking, Salon } = require('../models');

const SLOT_STEP_MIN = 30;          // un créneau toutes les 30 minutes
const MIN_LEAD_MIN = 60;           // réservation au plus tôt dans 1 heure
const MAX_DAYS_AHEAD = 60;         // pas de réservation au-delà de 60 jours
const BUSY_STATUSES = ['pending', 'accepted', 'in_progress'];
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // index = getUTCDay()

const OFFSET_MIN = parseInt(process.env.SCHEDULE_UTC_OFFSET_MINUTES || '0', 10) || 0;

// Horaires utilisés tant que le salon n'a pas renseigné les siens
const DEFAULT_HOURS = {
  mon: { open: '09:00', close: '19:00' },
  tue: { open: '09:00', close: '19:00' },
  wed: { open: '09:00', close: '19:00' },
  thu: { open: '09:00', close: '19:00' },
  fri: { open: '09:00', close: '19:00' },
  sat: { open: '09:00', close: '18:00' },
  sun: null,
};

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};
const isValidDay = (d) => d && /^\d{2}:\d{2}$/.test(d.open) && /^\d{2}:\d{2}$/.test(d.close) && toMinutes(d.close) > toMinutes(d.open);

/** Horaires d'ouverture du coiffeur : ceux de son salon, sinon les horaires par défaut. */
const getOpeningHours = async (hairdresserId) => {
  const salon = await Salon.findOne({ where: { hairdresser_id: hairdresserId }, attributes: ['id', 'business_hours'] });
  const hours = salon && salon.business_hours;
  if (hours && typeof hours === 'object' && DAY_KEYS.some((k) => isValidDay(hours[k]))) {
    return { hours, source: 'salon' };
  }
  return { hours: DEFAULT_HOURS, source: 'default' };
};

/** "2026-12-20" -> minuit (heure locale du salon) exprimé en instant UTC */
const localMidnight = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - OFFSET_MIN * 60000);
};

const isDateString = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Rendez-vous qui occupent le coiffeur entre deux instants */
const busyIntervals = async (hairdresserId, from, to, excludeBookingId) => {
  const where = {
    hairdresser_id: hairdresserId,
    status: { [Op.in]: BUSY_STATUSES },
    scheduled_time: { [Op.ne]: null, [Op.lt]: to, [Op.gte]: new Date(from.getTime() - 24 * 3600000) },
  };
  if (excludeBookingId) where.id = { [Op.ne]: excludeBookingId };
  const bookings = await Booking.findAll({ where, attributes: ['id', 'scheduled_time', 'estimated_duration'] });
  return bookings
    .map((b) => {
      const start = new Date(b.scheduled_time).getTime();
      return { start, end: start + (Number(b.estimated_duration) || 60) * 60000 };
    })
    .filter((b) => b.end > from.getTime());
};

const overlaps = (start, end, intervals) => intervals.some((b) => start < b.end && end > b.start);

/**
 * Créneaux d'une journée pour une prestation de `duration` minutes.
 * Renvoie { date, open, close, closed, slots: [{ start, available }] }.
 */
const getDaySlots = async (hairdresserId, dateStr, duration) => {
  const { hours, source } = await getOpeningHours(hairdresserId);
  const midnight = localMidnight(dateStr);
  const dayKey = DAY_KEYS[new Date(midnight.getTime() + OFFSET_MIN * 60000).getUTCDay()];
  const day = hours[dayKey];

  if (!isValidDay(day)) {
    return { date: dateStr, closed: true, hours_source: source, slots: [] };
  }

  const openAt = midnight.getTime() + toMinutes(day.open) * 60000;
  const closeAt = midnight.getTime() + toMinutes(day.close) * 60000;
  const earliest = Date.now() + MIN_LEAD_MIN * 60000;
  const busy = await busyIntervals(hairdresserId, new Date(openAt), new Date(closeAt));

  const slots = [];
  for (let start = openAt; start + duration * 60000 <= closeAt; start += SLOT_STEP_MIN * 60000) {
    const end = start + duration * 60000;
    slots.push({
      start: new Date(start).toISOString(),
      available: start >= earliest && !overlaps(start, end, busy),
    });
  }
  return { date: dateStr, closed: false, open: day.open, close: day.close, hours_source: source, slots };
};

/**
 * Vérifie qu'un rendez-vous peut être pris à cet instant (ouvert, dans le futur, sans chevauchement).
 * Renvoie null si c'est possible, sinon un message d'erreur.
 */
const checkSlot = async (hairdresserId, startIso, duration) => {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return 'Choisissez une date et une heure valides.';
  if (start.getTime() < Date.now() + (MIN_LEAD_MIN - 5) * 60000) {
    return 'Ce créneau est trop proche. Choisissez un horaire au moins une heure à l’avance.';
  }
  if (start.getTime() > Date.now() + MAX_DAYS_AHEAD * 24 * 3600000) {
    return `Les réservations sont possibles jusqu’à ${MAX_DAYS_AHEAD} jours à l’avance.`;
  }

  const { hours } = await getOpeningHours(hairdresserId);
  const local = new Date(start.getTime() + OFFSET_MIN * 60000);
  const day = hours[DAY_KEYS[local.getUTCDay()]];
  const startMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (!isValidDay(day) || startMin < toMinutes(day.open) || startMin + duration > toMinutes(day.close)) {
    return 'Le coiffeur ne travaille pas à cet horaire. Choisissez un autre créneau.';
  }

  const end = start.getTime() + duration * 60000;
  const busy = await busyIntervals(hairdresserId, start, new Date(end));
  if (overlaps(start.getTime(), end, busy)) {
    return 'Ce créneau vient d’être réservé. Choisissez un autre horaire.';
  }
  return null;
};

module.exports = { getDaySlots, checkSlot, getOpeningHours, isDateString, MAX_DAYS_AHEAD, SLOT_STEP_MIN };
