// routes/loyalty.routes.js — carte de fidélité
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth.middleware');
const { Hairdresser, LoyaltyCard } = require('../models');
const loyalty = require('../services/loyalty.service');

const fail = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });

// Cartes du client connecté
router.get('/cards', authenticate, async (req, res) => {
  try {
    res.json({ success: true, data: { goal: loyalty.GOAL, cards: await loyalty.cardsForClient(req.userId) } });
  } catch (error) {
    console.error('Cartes de fidélité:', error);
    fail(res, 500, 'LOYALTY_ERROR', 'Impossible de charger vos cartes de fidélité.');
  }
});

// Carte du client connecté chez un coiffeur (vide si aucune coupe encore)
router.get('/cards/:hairdresserId', authenticate, async (req, res) => {
  try {
    const card = await loyalty.cardFor(req.userId, req.params.hairdresserId);
    if (!card) return fail(res, 404, 'HAIRDRESSER_NOT_FOUND', 'Coiffeur introuvable.');
    res.json({ success: true, data: card });
  } catch (error) {
    console.error('Carte de fidélité:', error);
    fail(res, 500, 'LOYALTY_ERROR', 'Impossible de charger la carte de fidélité.');
  }
});

const ownHairdresser = (userId) => Hairdresser.findOne({ where: { user_id: userId } });

const settingsOf = async (hairdresser) => {
  const [clients, rewardsPending] = await Promise.all([
    LoyaltyCard.count({ where: { hairdresser_id: hairdresser.id } }),
    LoyaltyCard.sum('rewards_available', { where: { hairdresser_id: hairdresser.id } }),
  ]);
  return { enabled: hairdresser.loyalty_enabled !== false, goal: loyalty.GOAL, clients, rewards_pending: rewardsPending || 0 };
};

// Réglage du coiffeur : carte activée ou non
router.get('/settings', authenticate, async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    res.json({ success: true, data: await settingsOf(hairdresser) });
  } catch (error) {
    console.error('Réglage fidélité:', error);
    fail(res, 500, 'LOYALTY_ERROR', 'Impossible de charger la carte de fidélité.');
  }
});

router.put('/settings', authenticate, async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    if (typeof req.body.enabled !== 'boolean') return fail(res, 400, 'INVALID_VALUE', 'Valeur invalide.');
    await hairdresser.update({ loyalty_enabled: req.body.enabled });
    res.json({ success: true, data: await settingsOf(hairdresser) });
  } catch (error) {
    console.error('Réglage fidélité:', error);
    fail(res, 500, 'LOYALTY_ERROR', 'Enregistrement impossible.');
  }
});

module.exports = router;
