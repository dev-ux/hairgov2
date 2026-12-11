// services/loyalty.service.js
// Carte de fidélité : une carte par client et par coiffeur.
// - Un tampon par coupe terminée (réservation faite par le client connecté).
// - Au 10e tampon, la carte repart à zéro et le client gagne une coupe offerte.
// - La coupe offerte est réservée au moment de la réservation (prix de la prestation à 0,
//   déplacement dû), rendue si le rendez-vous est refusé ou annulé, et remboursée au coiffeur
//   par Scizz (crédit sur son solde) quand la prestation est terminée.
const { Op } = require('sequelize');
const { LoyaltyCard, LoyaltyEvent, Hairdresser, BalanceTransaction, User, Booking } = require('../models');

const GOAL = 10;
// Une seule coupe tamponnée par client et par coiffeur sur cette durée (anti-abus)
const MIN_HOURS_BETWEEN_STAMPS = 20;

const lockOpts = (transaction) => (transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {});

const findOrCreateCard = async (clientId, hairdresserId, transaction) => {
  const existing = await LoyaltyCard.findOne({ where: { client_id: clientId, hairdresser_id: hairdresserId }, ...lockOpts(transaction) });
  if (existing) return existing;
  try {
    return await LoyaltyCard.create({ client_id: clientId, hairdresser_id: hairdresserId }, { transaction });
  } catch (error) {
    // Créée en parallèle par une autre requête
    if (error.name === 'SequelizeUniqueConstraintError') {
      return LoyaltyCard.findOne({ where: { client_id: clientId, hairdresser_id: hairdresserId }, ...lockOpts(transaction) });
    }
    throw error;
  }
};

const serializeCard = (card, hairdresser) => ({
  id: card ? card.id : null,
  hairdresser_id: card ? card.hairdresser_id : hairdresser?.id,
  goal: GOAL,
  stamps: card ? card.stamps : 0,
  remaining: GOAL - (card ? card.stamps : 0),
  rewards_available: card ? card.rewards_available : 0,
  total_stamps: card ? card.total_stamps : 0,
  rewards_used: card ? card.rewards_used : 0,
  enabled: hairdresser ? hairdresser.loyalty_enabled !== false : true,
  hairdresser: hairdresser
    ? {
        id: hairdresser.id,
        full_name: hairdresser.user?.full_name || null,
        profile_photo: hairdresser.user?.profile_photo || null,
      }
    : undefined,
});

/** Montant payé pour la prestation, hors déplacement */
const paidAmount = (booking) => {
  if (booking.client_price === null || booking.client_price === undefined) return 0;
  return Math.max(0, Math.round(Number(booking.client_price) - (Number(booking.travel_fee) || 0)));
};

/**
 * Coupe terminée : tampon pour une coupe payante réservée par le client connecté,
 * ou remboursement au coiffeur pour une coupe offerte.
 * Retourne { stamped, rewarded, card } ou { refunded, amount } ou { skipped }.
 */
const onBookingCompleted = async (booking, transaction) => {
  if (!booking.client_id || !booking.hairdresser_id) return { skipped: 'no_client' };

  if (booking.loyalty_reward) {
    return refundReward(booking, transaction);
  }

  if (!booking.client_verified) return { skipped: 'unverified' };
  const hairdresser = await Hairdresser.findByPk(booking.hairdresser_id, { attributes: ['id', 'loyalty_enabled'], transaction });
  if (!hairdresser || hairdresser.loyalty_enabled === false) return { skipped: 'disabled' };

  const card = await findOrCreateCard(booking.client_id, booking.hairdresser_id, transaction);
  const already = await LoyaltyEvent.findOne({ where: { booking_id: booking.id, kind: 'visit' }, transaction });
  if (already) return { skipped: 'already' };

  const since = new Date(Date.now() - MIN_HOURS_BETWEEN_STAMPS * 3600 * 1000);
  const recent = await LoyaltyEvent.findOne({
    where: { card_id: card.id, kind: 'visit', created_at: { [Op.gte]: since } },
    transaction,
  });
  if (recent) return { skipped: 'too_soon' };

  await LoyaltyEvent.create(
    { card_id: card.id, booking_id: booking.id, kind: 'visit', stamps_delta: 1, amount: paidAmount(booking) },
    { transaction }
  );
  return addStamps(card, 1, transaction);
};

/** Ajoute des tampons ; chaque 10e tampon donne une coupe offerte */
const addStamps = async (card, count, transaction) => {
  const total = card.stamps + count;
  const rewards = Math.floor(total / GOAL);
  await card.update(
    {
      stamps: total % GOAL,
      rewards_available: card.rewards_available + rewards,
      total_stamps: card.total_stamps + count,
    },
    { transaction }
  );
  return { stamped: count, rewarded: rewards > 0, card };
};

/**
 * Réservation avec la coupe offerte : vérifie qu'une coupe offerte est disponible et la réserve.
 * Le remboursement est plafonné au prix le plus élevé déjà payé sur cette carte.
 */
const reserveReward = async (clientId, hairdresserId, servicePrice, transaction) => {
  const card = await LoyaltyCard.findOne({ where: { client_id: clientId, hairdresser_id: hairdresserId }, ...lockOpts(transaction) });
  if (!card || card.rewards_available < 1) {
    return { error: 'Vous n’avez pas de coupe offerte chez ce coiffeur.' };
  }
  const maxPaid = (await LoyaltyEvent.max('amount', { where: { card_id: card.id, kind: 'visit' }, transaction })) || 0;
  const price = servicePrice === null || servicePrice === undefined ? null : Math.round(Number(servicePrice));
  const value = price === null ? maxPaid : maxPaid > 0 ? Math.min(price, maxPaid) : price;
  await card.update({ rewards_available: card.rewards_available - 1, rewards_used: card.rewards_used + 1 }, { transaction });
  return { card, value: Math.max(0, value || 0) };
};

/** Après création de la réservation : trace de la coupe offerte utilisée */
const recordRewardUse = (card, booking, transaction) =>
  LoyaltyEvent.create(
    { card_id: card.id, booking_id: booking.id, kind: 'reward_used', stamps_delta: 0, amount: booking.loyalty_value },
    { transaction }
  );

/** Rendez-vous refusé ou annulé : la coupe offerte revient sur la carte */
const releaseReward = async (booking, transaction) => {
  if (!booking.loyalty_reward || !booking.client_id) return false;
  const used = await LoyaltyEvent.findOne({ where: { booking_id: booking.id, kind: 'reward_used' }, transaction });
  if (!used) return false;
  const released = await LoyaltyEvent.findOne({ where: { booking_id: booking.id, kind: 'reward_released' }, transaction });
  if (released) return false;
  const card = await LoyaltyCard.findByPk(used.card_id, lockOpts(transaction));
  if (!card) return false;
  await card.update(
    { rewards_available: card.rewards_available + 1, rewards_used: Math.max(0, card.rewards_used - 1) },
    { transaction }
  );
  await LoyaltyEvent.create(
    { card_id: card.id, booking_id: booking.id, kind: 'reward_released', stamps_delta: 0, amount: 0 },
    { transaction }
  );
  return true;
};

/** Coupe offerte terminée : Scizz crédite le coiffeur du montant de la prestation */
const refundReward = async (booking, transaction) => {
  const amount = Math.max(0, Math.round(Number(booking.loyalty_value) || 0));
  if (amount <= 0) return { refunded: false, amount: 0 };
  const done = await BalanceTransaction.findOne({
    where: { booking_id: booking.id, transaction_type: 'bonus' },
    transaction,
  });
  if (done) return { refunded: false, amount: 0 };
  const hairdresser = await Hairdresser.findByPk(booking.hairdresser_id, lockOpts(transaction));
  const before = Number(hairdresser.balance) || 0;
  const after = before + amount;
  await hairdresser.update({ balance: after }, { transaction });
  await BalanceTransaction.create(
    {
      hairdresser_id: hairdresser.id,
      transaction_type: 'bonus',
      amount,
      balance_before: before,
      balance_after: after,
      booking_id: booking.id,
      description: 'Coupe offerte (carte de fidélité) remboursée par Scizz',
      status: 'approved',
    },
    { transaction }
  );
  return { refunded: true, amount };
};

const HAIRDRESSER_INCLUDE = {
  model: Hairdresser,
  as: 'hairdresser',
  attributes: ['id', 'loyalty_enabled'],
  include: [{ model: User, as: 'user', attributes: ['full_name', 'profile_photo'] }],
};

/**
 * Cartes du client, la plus avancée d'abord. Un coiffeur déjà réservé sans tampon encore
 * apparaît avec une carte à 0 (si sa carte de fidélité est active).
 */
const cardsForClient = async (clientId) => {
  const [cards, bookings] = await Promise.all([
    LoyaltyCard.findAll({ where: { client_id: clientId }, include: [HAIRDRESSER_INCLUDE] }),
    Booking.findAll({
      where: { client_id: clientId, hairdresser_id: { [Op.ne]: null } },
      attributes: ['hairdresser_id'],
      include: [HAIRDRESSER_INCLUDE],
    }),
  ]);
  const withCard = new Set(cards.map((c) => c.hairdresser_id));
  const started = new Map();
  bookings.forEach((b) => {
    if (b.hairdresser && b.hairdresser.loyalty_enabled !== false && !withCard.has(b.hairdresser_id)) {
      started.set(b.hairdresser_id, b.hairdresser);
    }
  });
  return [
    ...cards.map((c) => serializeCard(c, c.hairdresser)),
    ...[...started.values()].map((h) => serializeCard(null, h)),
  ].sort((a, b) => b.rewards_available - a.rewards_available || b.stamps - a.stamps);
};

const cardFor = async (clientId, hairdresserId) => {
  const hairdresser = await Hairdresser.findByPk(hairdresserId, {
    attributes: ['id', 'loyalty_enabled'],
    include: [{ model: User, as: 'user', attributes: ['full_name', 'profile_photo'] }],
  });
  if (!hairdresser) return null;
  const card = await LoyaltyCard.findOne({ where: { client_id: clientId, hairdresser_id: hairdresserId } });
  return serializeCard(card, hairdresser);
};

module.exports = {
  GOAL,
  onBookingCompleted,
  addStamps,
  findOrCreateCard,
  reserveReward,
  recordRewardUse,
  releaseReward,
  cardsForClient,
  cardFor,
};
