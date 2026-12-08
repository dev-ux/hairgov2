const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth.middleware');
const hairdresserController = require('../controllers/hairdresser.controller');

// Routes publiques
router.get('/', hairdresserController.getAllHairdressers);

// Gestion du profil coiffeur
router.get('/profile', authenticate, hairdresserController.getProfile);
router.put('/profile', authenticate, hairdresserController.updateProfile);
router.put('/availability', authenticate, hairdresserController.updateAvailability);
router.put('/location', authenticate, hairdresserController.updateLocation);

// Gestion du solde et des transactions
router.post('/recharge', authenticate, hairdresserController.requestRecharge);
router.get('/balance/history', authenticate, hairdresserController.getBalanceHistory);

// Statistiques et évaluations
router.get('/statistics', authenticate, hairdresserController.getStatistics);
router.get('/ratings', authenticate, hairdresserController.getRatings);
router.get('/current-job', authenticate, hairdresserController.getCurrentJob);

// Recherche de coiffeurs (pour les clients)
router.get('/search', authenticate, hairdresserController.searchHairdressers);

// Classement des coiffeurs
router.get('/leaderboard', authenticate, hairdresserController.getLeaderboard);

// Détail public d'un coiffeur : en dernier, sinon '/:id' intercepterait
// '/profile', '/statistics', '/ratings'...
router.get('/:id', hairdresserController.getHairdresserDetails);

module.exports = router;
