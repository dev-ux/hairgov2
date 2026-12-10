const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth.middleware');
const hairdresserController = require('../controllers/hairdresser.controller');
const services = require('../controllers/hairdresserService.controller');
const accounting = require('../controllers/accounting.controller');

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

// Carte des prestations (prix et durée) du coiffeur connecté
router.get('/me/services', authenticate, services.listMine);
router.post('/me/services', authenticate, services.createMine);
router.put('/me/services/:serviceId', authenticate, services.updateMine);
router.delete('/me/services/:serviceId', authenticate, services.deleteMine);
router.put('/me/home-service', authenticate, services.updateHomeService);
router.get('/me/accounting', authenticate, accounting.overview);
router.post('/me/accounting/entries', authenticate, accounting.create);
router.put('/me/accounting/entries/:entryId', authenticate, accounting.update);
router.delete('/me/accounting/entries/:entryId', authenticate, accounting.remove);

// Carte publique d'un coiffeur
router.get('/:id/services', services.listPublic);
router.get('/:id/availability', services.availability);

// Détail public d'un coiffeur : en dernier, sinon '/:id' intercepterait
// '/profile', '/statistics', '/ratings'...
router.get('/:id', hairdresserController.getHairdresserDetails);

module.exports = router;
