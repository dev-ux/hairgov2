// services/notification.service.js
// Notifications push via le service Expo (https://exp.host) : l'app enregistre son jeton Expo
// (champ users.fcm_token), le serveur l'appelle. Aucune clé n'est nécessaire côté serveur :
// Expo relaie vers Apple (APNs) et Google (FCM) avec les identifiants du projet EAS.
const { Op } = require('sequelize');
const { User, Notification } = require('../models');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const isExpoToken = (token) =>
  typeof token === 'string' && /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(token);

/**
 * Envoie les messages à Expo (100 au maximum par appel) et oublie les jetons d'appareils
 * désinstallés. Ne lève jamais d'erreur : une notification ne doit pas faire échouer l'action.
 */
const sendToExpo = async (messages) => {
  const tickets = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk),
        signal: AbortSignal.timeout(10000),
      });
      const json = await res.json().catch(() => ({}));
      const data = Array.isArray(json.data) ? json.data : [];
      for (let j = 0; j < chunk.length; j++) {
        const ticket = data[j];
        tickets.push(ticket || { status: 'error', message: `HTTP ${res.status}` });
        if (ticket && ticket.status === 'error') {
          console.warn('Push refusée par Expo:', ticket.message);
          if (ticket.details && ticket.details.error === 'DeviceNotRegistered') {
            await User.update({ fcm_token: null }, { where: { fcm_token: chunk[j].to } }).catch(() => {});
          }
        }
      }
    } catch (error) {
      console.error('Envoi des notifications push impossible:', error.message);
    }
  }
  return tickets;
};

const buildMessage = (token, title, body, data) => ({
  to: token,
  title,
  body,
  data,
  sound: 'default',
  priority: 'high',
  channelId: 'default',
});

/** Enregistre la notification dans l'historique de l'utilisateur, même sans téléphone joignable */
const saveNotification = (userId, title, body, data) =>
  Notification.create({ user_id: userId, title, body, type: data.type || 'general', data, is_read: false })
    .catch((error) => console.error('Enregistrement de la notification impossible:', error.message));

/**
 * Envoyer une notification push à un utilisateur
 */
const sendPushNotification = async (userId, title, body, data = {}) => {
  try {
    if (!userId) return null;
    await saveNotification(userId, title, body, data);
    const user = await User.findByPk(userId, { attributes: ['id', 'fcm_token'] });
    const who = String(userId).slice(0, 8);
    if (!user || !isExpoToken(user.fcm_token)) {
      console.log(`🔕 Push « ${data.type || 'general'} » non envoyée : aucun téléphone enregistré pour l'utilisateur ${who}`);
      return null;
    }
    const [ticket] = await sendToExpo([buildMessage(user.fcm_token, title, body, data)]);
    console.log(`🔔 Push « ${data.type || 'general'} » pour l'utilisateur ${who} : ${ticket ? ticket.status : 'sans réponse'}`);
    return ticket || null;
  } catch (error) {
    console.error('Error sending push notification:', error.message);
    return null;
  }
};

/**
 * Envoyer une notification à plusieurs utilisateurs
 */
const sendBulkPushNotification = async (userIds, title, body, data = {}) => {
  try {
    if (!Array.isArray(userIds) || userIds.length === 0) return [];
    await Promise.all(userIds.map((id) => saveNotification(id, title, body, data)));
    const users = await User.findAll({
      where: { id: userIds, fcm_token: { [Op.ne]: null } },
      attributes: ['id', 'fcm_token'],
    });
    const messages = users
      .filter((u) => isExpoToken(u.fcm_token))
      .map((u) => buildMessage(u.fcm_token, title, body, data));
    return messages.length ? sendToExpo(messages) : [];
  } catch (error) {
    console.error('Error sending bulk push notifications:', error.message);
    return [];
  }
};

/**
 * Marquer une notification comme lue
 */
const markAsRead = async (notificationId, userId) => {
  const notification = await Notification.findOne({
    where: { id: notificationId, user_id: userId }
  });
  if (!notification) {
    throw new Error('Notification non trouvée');
  }
  notification.is_read = true;
  await notification.save();
  return notification;
};

/**
 * Récupérer les notifications d'un utilisateur
 */
const getUserNotifications = async (userId, page = 1, limit = 20) => {
  const offset = (page - 1) * limit;
  const { count, rows } = await Notification.findAndCountAll({
    where: { user_id: userId },
    order: [['sent_at', 'DESC']],
    limit,
    offset
  });
  return {
    notifications: rows,
    pagination: {
      total: count,
      page,
      totalPages: Math.ceil(count / limit)
    }
  };
};

/**
 * Notification de test envoyée à l'utilisateur lui-même, avec un diagnostic lisible :
 * appareil non enregistré, envoi refusé par Expo, ou refus d'Apple / Google (reçu Expo).
 */
const sendTestNotification = async (userId) => {
  const user = await User.findByPk(userId, { attributes: ['id', 'fcm_token'] });
  if (!user || !isExpoToken(user.fcm_token)) {
    return { ok: false, code: 'NO_DEVICE', message: 'Aucun téléphone enregistré pour ce compte.' };
  }
  const [ticket] = await sendToExpo([
    buildMessage(user.fcm_token, 'Notifications activées 🔔', 'Vous recevrez ici vos réservations et leurs réponses.', { type: 'test' }),
  ]);
  if (!ticket || ticket.status !== 'ok') {
    const reason = ticket?.details?.error || ticket?.message || 'Envoi impossible';
    return { ok: false, code: 'SEND_FAILED', message: reason };
  }
  // Le reçu dit si Apple ou Google ont accepté la notification (quelques secondes après l'envoi)
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [ticket.id] }),
        signal: AbortSignal.timeout(10000),
      });
      const receipt = (await res.json())?.data?.[ticket.id];
      if (!receipt) continue;
      if (receipt.status === 'ok') return { ok: true, code: 'DELIVERED', message: 'Notification remise à Apple / Google.' };
      return { ok: false, code: receipt.details?.error || 'DELIVERY_FAILED', message: receipt.message || 'Remise refusée' };
    } catch {
      // On réessaie
    }
  }
  return { ok: true, code: 'SENT', message: 'Notification envoyée, confirmation d’Apple / Google en attente.' };
};

module.exports = {
  sendTestNotification,
  sendPushNotification,
  sendBulkPushNotification,
  markAsRead,
  getUserNotifications,
  isExpoToken,
};
