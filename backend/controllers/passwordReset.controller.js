// Réinitialisation du mot de passe par code envoyé par e-mail, sans stockage en base.
//   1. POST /auth/password/forgot       { identifier }           -> { reset_id }
//   2. POST /auth/password/verify-code  { reset_id, code }       -> { reset_token }
//   3. POST /auth/password/reset        { reset_token, password }
// Les jetons sont liés au mot de passe actuel : ils deviennent invalides dès qu'il change (usage unique).
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { fn, col, where } = require('sequelize');
const { User } = require('../models');
const emailService = require('../services/email.service');

const CODE_TTL = '15m';
const RESET_TOKEN_TTL = '15m';
const RESEND_DELAY_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

const lastSentAt = new Map(); // identifiant -> timestamp
const attempts = new Map();   // reset_id -> nombre d'essais

const secret = () => process.env.JWT_SECRET;
const hmac = (value) => crypto.createHmac('sha256', secret()).update(value).digest('hex');
// Empreinte du mot de passe actuel : change dès que le mot de passe est modifié
const passwordStamp = (user) => hmac(`pw:${user.password_hash || ''}`).slice(0, 16);

const normalizePhone = (raw) => {
  const t = String(raw).replace(/[\s.-]/g, '');
  if (t.startsWith('+')) return t;
  if (t.startsWith('00')) return `+${t.slice(2)}`;
  return `+225${t}`;
};

const findUser = (identifier) => {
  const value = String(identifier || '').trim();
  if (!value) return null;
  if (value.includes('@')) {
    return User.findOne({ where: where(fn('lower', col('email')), value.toLowerCase()) });
  }
  return User.findOne({ where: { phone: normalizePhone(value) } });
};

const isStrongPassword = (p) =>
  typeof p === 'string' && p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, error: { code, message } });

const GENERIC_SENT = 'Si un compte correspond, un code vient d’être envoyé à l’adresse e-mail associée.';

/** Étape 1 : envoi du code. La réponse est identique que le compte existe ou non. */
exports.forgot = async (req, res) => {
  try {
    const identifier = String(req.body.identifier || req.body.email || req.body.phone || '').trim();
    if (!identifier) return fail(res, 400, 'IDENTIFIER_REQUIRED', 'Saisissez votre e-mail ou votre téléphone.');

    const key = identifier.toLowerCase();
    const last = lastSentAt.get(key);
    if (last && Date.now() - last < RESEND_DELAY_MS) {
      return fail(res, 429, 'TOO_SOON', 'Patientez quelques secondes avant de demander un nouveau code.');
    }

    if (!emailService.isConfigured() && process.env.NODE_ENV === 'production') {
      console.error('Code de réinitialisation non envoyé : envoi d’e-mails non configuré');
      return fail(res, 503, 'EMAIL_NOT_CONFIGURED', 'L’envoi d’e-mails est momentanément indisponible. Réessayez plus tard.');
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const user = await findUser(identifier);
    const canReceive = user && user.email && user.is_active !== false;

    // Compte inconnu ou sans e-mail : jeton factice, aucun code ne pourra être validé
    const payload = canReceive
      ? { purpose: 'pw_code', uid: user.id, h: hmac(`${user.id}:${code}:${passwordStamp(user)}`) }
      : { purpose: 'pw_code', uid: null, h: crypto.randomBytes(32).toString('hex') };
    const reset_id = jwt.sign(payload, secret(), { expiresIn: CODE_TTL });

    const data = { reset_id };
    if (canReceive) {
      if (emailService.isConfigured()) {
        await emailService.sendPasswordResetCode(user.email, code, user.full_name);
      } else {
        console.log(`[DEV] Code de réinitialisation pour ${user.email} : ${code}`);
        data.dev_code = code;
      }
    } else {
      console.log('Demande de réinitialisation pour un identifiant sans compte e-mail');
    }

    lastSentAt.set(key, Date.now());
    res.status(200).json({ success: true, message: GENERIC_SENT, data });
  } catch (error) {
    console.error('Forgot password error:', error);
    fail(res, 500, 'FORGOT_PASSWORD_ERROR', 'Impossible d’envoyer le code pour le moment.');
  }
};

/** Étape 2 : vérification du code. */
exports.verifyCode = async (req, res) => {
  const { reset_id, code } = req.body || {};
  let payload;
  try {
    payload = jwt.verify(String(reset_id || ''), secret());
    if (payload.purpose !== 'pw_code') throw new Error('purpose');
  } catch {
    return fail(res, 400, 'CODE_EXPIRED', 'Ce code a expiré. Demandez-en un nouveau.');
  }

  const tries = (attempts.get(reset_id) || 0) + 1;
  attempts.set(reset_id, tries);
  if (tries > MAX_ATTEMPTS) {
    return fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Trop d’essais. Demandez un nouveau code.');
  }

  const user = payload.uid ? await User.findByPk(payload.uid) : null;
  const expected = Buffer.from(payload.h, 'hex');
  const given = Buffer.from(
    hmac(`${payload.uid}:${String(code || '').trim()}:${user ? passwordStamp(user) : ''}`),
    'hex'
  );
  if (!user || expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return fail(res, 400, 'INVALID_CODE', 'Code incorrect.');
  }

  attempts.delete(reset_id);
  const reset_token = jwt.sign(
    { purpose: 'pw_reset', uid: user.id, ps: passwordStamp(user) },
    secret(),
    { expiresIn: RESET_TOKEN_TTL }
  );
  res.status(200).json({ success: true, data: { reset_token } });
};

/** Étape 3 : nouveau mot de passe. */
exports.reset = async (req, res) => {
  try {
    const { reset_token, password } = req.body || {};
    let payload;
    try {
      payload = jwt.verify(String(reset_token || ''), secret());
      if (payload.purpose !== 'pw_reset') throw new Error('purpose');
    } catch {
      return fail(res, 400, 'RESET_EXPIRED', 'Le délai est dépassé. Recommencez la réinitialisation.');
    }

    if (!isStrongPassword(password)) {
      return fail(res, 400, 'WEAK_PASSWORD', 'Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.');
    }

    const user = await User.findByPk(payload.uid);
    // Jeton déjà utilisé (le mot de passe a changé depuis) ou compte supprimé
    if (!user || passwordStamp(user) !== payload.ps) {
      return fail(res, 400, 'RESET_EXPIRED', 'Ce lien de réinitialisation a déjà été utilisé. Recommencez.');
    }

    user.password_hash = password; // haché par le hook beforeUpdate du modèle
    await user.save();

    res.status(200).json({ success: true, message: 'Votre mot de passe a été modifié. Vous pouvez vous connecter.' });
  } catch (error) {
    console.error('Reset password error:', error);
    fail(res, 500, 'RESET_PASSWORD_ERROR', 'Impossible de modifier le mot de passe pour le moment.');
  }
};

// Nettoyage périodique des compteurs en mémoire
setInterval(() => {
  const limit = Date.now() - 20 * 60 * 1000;
  for (const [k, t] of lastSentAt) if (t < limit) lastSentAt.delete(k);
  if (attempts.size > 10000) attempts.clear();
}, 10 * 60 * 1000).unref();
