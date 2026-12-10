// routes/auth.routes.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { validateRegister, validateLogin, validateAdminRegister, validateHairdresserRegister } = require('../validators/auth.validator');
const { authenticate, isAdmin } = require('../middleware/auth.middleware');
const emailVerification = require('../controllers/emailVerification.controller');
const passwordReset = require('../controllers/passwordReset.controller');
const { uploadProfilePhoto } = require('../middleware/upload.middleware');

/**
 * @route   POST /api/v1/auth/register/client
 * @desc    Inscription d'un nouveau client
 * @access  Public
 */
router.post('/register/client', validateRegister, authController.registerClient);

/**
 * @route   POST /api/v1/auth/register/hairdresser
 * @desc    Demande d'inscription coiffeur (nécessite validation admin)
 * @access  Public
 */
router.post('/register/hairdresser', validateHairdresserRegister, authController.registerHairdresser);

/**
 * @route   POST /api/v1/auth/email/send-code | verify-code
 * @desc    Vérification de l'adresse e-mail avant inscription (code à 6 chiffres)
 * @access  Public
 */
router.post('/email/send-code', emailVerification.sendCode);
router.post('/email/verify-code', emailVerification.verifyCode);

/**
 * @route   POST /api/v1/auth/login
 * @desc    Connexion utilisateur
 * @access  Public
 */
router.post('/login', validateLogin, authController.login);

/**
 * @route   POST /api/v1/auth/login/guest
 * @desc    Création session invité (client sans compte)
 * @access  Public
 */
router.post('/login/guest', authController.guestLogin);

/**
 * @route   POST /api/v1/auth/refresh-token
 * @desc    Rafraîchir le JWT token
 * @access  Public
 */
router.post('/refresh-token', authController.refreshToken);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Récupérer le profil de l'utilisateur connecté
 * @access  Private
 */
router.get('/me', authenticate, authController.getMe);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Déconnexion utilisateur
 * @access  Private
 */
router.post('/logout', authenticate, authController.logout);

/**
 * @route   POST /api/v1/auth/register/admin
 * @desc    Créer un compte administrateur
 * @access  Private (administrateur connecté uniquement)
 */
router.post('/register/admin', authenticate, isAdmin, validateAdminRegister, authController.registerAdmin);

/**
 * @route   POST /api/v1/auth/verify-phone
 * @desc    Vérifier le numéro de téléphone (OTP)
 * @access  Public
 */
router.post('/verify-phone', authController.verifyPhone);

/**
 * @route   POST /api/v1/auth/resend-otp
 * @desc    Renvoyer le code OTP
 * @access  Public
 */
router.post('/resend-otp', authController.resendOTP);

/**
 * @route   POST /api/v1/auth/forgot-password
 * @desc    Demande de réinitialisation mot de passe
 * @access  Public
 */
/**
 * @route   POST /api/v1/auth/password/forgot | /password/verify-code | /password/reset
 * @desc    Réinitialisation du mot de passe par code envoyé par e-mail
 * @access  Public
 */
router.post('/password/forgot', passwordReset.forgot);
router.post('/password/verify-code', passwordReset.verifyCode);
router.post('/password/reset', passwordReset.reset);

router.post('/forgot-password', authController.forgotPassword);

/**
 * @route   POST /api/v1/auth/reset-password
 * @desc    Réinitialiser le mot de passe
 * @access  Public
 */
router.post('/reset-password', authController.resetPassword);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Obtenir profil utilisateur connecté
 * @access  Private
 */
router.get('/me', authenticate, authController.getMe);

/**
 * @route   PUT /api/v1/auth/update-fcm-token
 * @desc    Mettre à jour le token FCM pour notifications
 * @access  Private
 */
router.put('/update-fcm-token', authenticate, authController.updateFCMToken);

/**
 * @route   PUT /api/v1/auth/update-profile
 * @desc    Mettre à jour le profil utilisateur (photo, infos)
 * @access  Private
 */
router.put('/update-profile', authenticate, uploadProfilePhoto, authController.updateProfile);

/**
 * @route   DELETE /api/v1/auth/account
 * @desc    Supprimer son propre compte
 * @access  Private
 */
router.delete('/account', authenticate, authController.deleteAccount);

module.exports = router;