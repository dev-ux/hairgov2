// Vérification d'adresse e-mail par code à 6 chiffres, sans stockage en base :
// le code (haché) voyage dans un jeton signé, valable 10 minutes.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { fn, col, where } = require('sequelize');
const { User } = require('../models');
const emailService = require('../services/email.service');

const CODE_TTL = '10m';
const EMAIL_TOKEN_TTL = '1h';
const RESEND_DELAY_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

const lastSentAt = new Map();   // email -> timestamp
const attempts = new Map();     // verification_id -> nombre d'essais

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hashCode = (email, code) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${code}`).digest('hex');

const emailTaken = (email) =>
  User.findOne({ where: where(fn('lower', col('email')), email), attributes: ['id'] });

/** POST /auth/email/send-code { email } -> { verification_id } */
exports.sendCode = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!isEmail(email)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_EMAIL', message: 'Adresse e-mail invalide' } });
    }
    if (await emailTaken(email)) {
      return res.status(409).json({ success: false, error: { code: 'EMAIL_EXISTS', message: 'Un compte existe déjà avec cette adresse e-mail' } });
    }
    const last = lastSentAt.get(email);
    if (last && Date.now() - last < RESEND_DELAY_MS) {
      return res.status(429).json({ success: false, error: { code: 'TOO_SOON', message: 'Patientez quelques secondes avant de demander un nouveau code' } });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const verification_id = jwt.sign(
      { purpose: 'email_code', email, h: hashCode(email, code) },
      process.env.JWT_SECRET,
      { expiresIn: CODE_TTL }
    );

    const data = { verification_id };
    if (emailService.isConfigured()) {
      await emailService.sendVerificationCode(email, code);
    } else if (process.env.NODE_ENV === 'production') {
      console.error('Code e-mail non envoyé : SMTP non configuré (SMTP_HOST, SMTP_USER, SMTP_PASS)');
      return res.status(503).json({ success: false, error: { code: 'EMAIL_NOT_CONFIGURED', message: 'L’envoi d’e-mails est momentanément indisponible. Réessayez plus tard.' } });
    } else {
      console.log(`[DEV] Code de vérification pour ${email} : ${code}`);
      data.dev_code = code;
    }

    lastSentAt.set(email, Date.now());
    res.status(200).json({ success: true, message: 'Code envoyé', data });
  } catch (error) {
    console.error('Send email code error:', error);
    res.status(500).json({ success: false, error: { code: 'SEND_CODE_ERROR', message: 'Impossible d’envoyer le code pour le moment' } });
  }
};

/** POST /auth/email/verify-code { verification_id, code } -> { email_token } */
exports.verifyCode = async (req, res) => {
  const { verification_id, code } = req.body || {};
  let payload;
  try {
    payload = jwt.verify(String(verification_id || ''), process.env.JWT_SECRET);
    if (payload.purpose !== 'email_code') throw new Error('purpose');
  } catch {
    return res.status(400).json({ success: false, error: { code: 'CODE_EXPIRED', message: 'Ce code a expiré. Demandez-en un nouveau.' } });
  }

  const tries = (attempts.get(verification_id) || 0) + 1;
  attempts.set(verification_id, tries);
  if (tries > MAX_ATTEMPTS) {
    return res.status(429).json({ success: false, error: { code: 'TOO_MANY_ATTEMPTS', message: 'Trop d’essais. Demandez un nouveau code.' } });
  }

  const expected = Buffer.from(payload.h, 'hex');
  const given = Buffer.from(hashCode(payload.email, String(code || '').trim()), 'hex');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_CODE', message: 'Code incorrect' } });
  }

  attempts.delete(verification_id);
  const email_token = jwt.sign({ purpose: 'email_verified', email: payload.email }, process.env.JWT_SECRET, { expiresIn: EMAIL_TOKEN_TTL });
  res.status(200).json({ success: true, data: { email_token, email: payload.email } });
};

/**
 * Contrôle d'un email_token reçu à l'inscription.
 * Retourne l'e-mail vérifié, null si aucun jeton, ou lève une erreur si le jeton est invalide.
 */
exports.checkEmailToken = (token, email) => {
  if (!token) return null;
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (payload.purpose !== 'email_verified' || payload.email !== normalizeEmail(email)) {
    throw new Error('EMAIL_TOKEN_MISMATCH');
  }
  return payload.email;
};

// Nettoyage périodique des compteurs en mémoire
setInterval(() => {
  const limit = Date.now() - 15 * 60 * 1000;
  for (const [k, t] of lastSentAt) if (t < limit) lastSentAt.delete(k);
  if (attempts.size > 10000) attempts.clear();
}, 10 * 60 * 1000).unref();

exports.normalizeEmail = normalizeEmail;
exports.emailTaken = emailTaken;
