// controllers/booking.controller.js
const db = require('../models');
const { priceFor, travelFeeFor } = require('./hairdresserService.controller');
const { checkSlot } = require('../services/availability.service');
const { Op, Sequelize } = require('sequelize');

// Récupération des modèles
const User = db.User;
const Hairdresser = db.Hairdresser;
const Hairstyle = db.Hairstyle;
const Rating = db.Rating;
const Booking = db.Booking;
const BalanceTransaction = db.BalanceTransaction;
const sequelize = db.sequelize;
const geolocationService = require('../services/geolocation.service');
const notificationService = require('../services/notification.service');
const loyalty = require('../services/loyalty.service');
const jwt = require('jsonwebtoken');

// Client connecté qui réserve (jeton facultatif sur /bookings/public) : null si absent ou invalide
const requestUserId = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(header.substring(7), process.env.JWT_SECRET).userId || null;
  } catch {
    return null;
  }
};

// Nom du coiffeur pour les notifications du client
const hairdresserName = async (hairdresser) => {
  if (!hairdresser?.user_id) return 'Votre coiffeur';
  const user = await User.findByPk(hairdresser.user_id, { attributes: ['full_name'] }).catch(() => null);
  return user?.full_name || 'Votre coiffeur';
};

// Date lisible pour les notifications (heure d'Abidjan), ex. « mardi 16 déc. à 14h30 »
const formatWhen = (date) => {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const tz = { timeZone: 'Africa/Abidjan' };
  const day = d.toLocaleDateString('fr-FR', { ...tz, weekday: 'long', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('fr-FR', { ...tz, hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  return `${day} à ${time}`;
};

// Récupérer toutes les réservations publiquement (pour développement)
exports.findAllPublic = async (req, res) => {
  try {
    const bookings = await Booking.findAll({
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [
            {
              model: User,
              as: 'user',
              attributes: ['id', 'full_name', 'profile_photo']
            }
          ]
        },
        {
          model: Hairstyle,
          as: 'hairstyle',
          attributes: ['id', 'name', 'description', 'estimated_duration', 'category']
        }
      ],
      order: [['created_at', 'DESC']],
      limit: 50
    });

    // Formater les données pour correspondre à ce que le frontend attend
    const formattedBookings = bookings.map(booking => ({
      id: booking.id,
      client_name: booking.client_name,
      client_phone: booking.client_phone,
      hairdresser: booking.hairdresser ? {
        id: booking.hairdresser.id,
        full_name: booking.hairdresser.user?.full_name || 'Coiffeur inconnu',
        profile_photo: booking.hairdresser.user?.profile_photo
      } : null,
      hairstyle: booking.hairstyle,
      service_type: booking.service_type,
      service_fee: booking.service_fee,
      client_price: booking.client_price,
      status: booking.status,
      location_address: booking.location_address,
      latitude: booking.latitude,
      longitude: booking.longitude,
      estimated_duration: booking.estimated_duration,
      scheduled_time: booking.scheduled_time,
      started_at: booking.started_at,
      completed_at: booking.completed_at,
      cancelled_at: booking.cancelled_at,
      cancellation_reason: booking.cancellation_reason,
      created_at: booking.created_at,
      updated_at: booking.updated_at
    }));

    res.send({
      success: true,
      data: formattedBookings,
      total: bookings.length
    });
  } catch (err) {
    res.status(500).send({
      success: false,
      message: err.message || "Une erreur s'est produite lors de la récupération des réservations."
    });
  }
};

// Créer une réservation publiquement (pour développement)
exports.createBookingPublic = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const {
      client_name,
      client_phone,
      hairstyle_id,
      service_type,
      location_address,
      latitude,
      longitude,
      scheduled_time,
      hairdresser_id: directHairdresserId,
      salon_id,
    } = req.body;
    // Le client connecté fait foi ; sinon l'identifiant envoyé par l'app (sans tampon de fidélité)
    const authUserId = requestUserId(req);
    const client_id = authUserId || req.body.client_id || null;
    const client_verified = !!authUserId;
    const useReward = req.body.use_reward === true || req.body.use_reward === 'true';

    // Vérifier que la coiffure existe
    const hairstyle = await Hairstyle.findByPk(hairstyle_id);
    if (!hairstyle) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'HAIRSTYLE_NOT_FOUND',
          message: 'Coiffure introuvable'
        }
      });
    }

    let hairdresser_id = directHairdresserId || null;

    // Si salon_id est fourni et qu'aucun coiffeur direct n'est spécifié, récupérer le hairdresser_id du salon
    if (!hairdresser_id && salon_id) {
      const { Salon } = require('../models');
      const salon = await Salon.findByPk(salon_id);
      if (salon && salon.hairdresser_id) {
        hairdresser_id = salon.hairdresser_id;
      }
    }

    // Prix et durée fixés par le serveur à partir de la carte du coiffeur (jamais par l'app)
    const pricing = await priceFor(hairdresser_id, hairstyle);
    if (pricing.error) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: { code: 'SERVICE_NOT_OFFERED', message: pricing.error }
      });
    }
    // Prestation à domicile : le coiffeur doit se déplacer et l'adresse doit être précise
    if (service_type !== 'home' && service_type !== 'salon') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SERVICE_TYPE', message: 'Choisissez « En salon » ou « À domicile ».' }
      });
    }
    let travel_fee = 0;
    let homeAddress = location_address;
    if (service_type === 'home') {
      const homeHairdresser = hairdresser_id
        ? await Hairdresser.findByPk(hairdresser_id, { attributes: ['id', 'offers_home_service', 'home_service_fee', 'home_service_zones'] })
        : null;
      if (!homeHairdresser || !homeHairdresser.offers_home_service) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          error: { code: 'HOME_NOT_OFFERED', message: 'Ce coiffeur ne se déplace pas à domicile.' }
        });
      }
      const lat = Number(latitude);
      const lng = Number(longitude);
      if (!String(location_address || '').trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          error: { code: 'ADDRESS_REQUIRED', message: 'Indiquez l’adresse où le coiffeur doit se rendre.' }
        });
      }
      const travel = travelFeeFor(homeHairdresser, req.body.home_zone);
      if (travel.error) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          error: { code: 'ZONE_NOT_SERVED', message: travel.error }
        });
      }
      travel_fee = travel.fee;
      // Commune choisie ajoutée à l'adresse pour le coiffeur
      if (travel.zone && !String(location_address).toLowerCase().includes(travel.zone.name.toLowerCase())) {
        homeAddress = `${String(location_address).trim()} (${travel.zone.name})`;
      }
    }

    // Le créneau doit être libre et dans les horaires du coiffeur
    if (hairdresser_id) {
      const slotError = scheduled_time
        ? await checkSlot(hairdresser_id, scheduled_time, Number(pricing.duration) || 60)
        : 'Choisissez un créneau pour votre rendez-vous.';
      if (slotError) {
        await transaction.rollback();
        return res.status(409).json({
          success: false,
          error: { code: 'SLOT_UNAVAILABLE', message: slotError }
        });
      }
    }

    // Commission de la plateforme, déduite du solde du coiffeur à l'acceptation
    let service_fee = parseFloat(service_type === 'home' ? process.env.HOME_SERVICE_FEE : process.env.RESERVATION_FEE) || 25;
    let client_price = pricing.price == null ? null : Number(pricing.price) + travel_fee;

    // Coupe offerte (carte de fidélité) : prestation gratuite, déplacement dû, pas de commission ;
    // Scizz rembourse le coiffeur quand la prestation est terminée
    let reward = null;
    if (useReward) {
      if (!client_verified || !hairdresser_id) {
        await transaction.rollback();
        return res.status(401).json({
          success: false,
          error: { code: 'LOGIN_REQUIRED', message: 'Connectez-vous pour utiliser votre coupe offerte.' }
        });
      }
      reward = await loyalty.reserveReward(client_id, hairdresser_id, pricing.price, transaction);
      if (reward.error) {
        await transaction.rollback();
        return res.status(400).json({ success: false, error: { code: 'NO_REWARD', message: reward.error } });
      }
      service_fee = 0;
      client_price = travel_fee;
    }

    // Créer la réservation
    const booking = await Booking.create({
      client_name,
      client_phone,
      hairdresser_id, // Utiliser le coiffeur du salon ou null
      hairstyle_id,
      service_type,
      service_fee,
      // Total payé au coiffeur : prestation + déplacement (null si le prix reste à confirmer)
      client_price,
      travel_fee,
      client_verified,
      loyalty_reward: !!reward,
      loyalty_value: reward ? reward.value : 0,
      estimated_duration: pricing.duration,
      scheduled_time,
      location_address: homeAddress,
      latitude,
      longitude,
      status: 'pending',
      client_id
    }, { transaction });
    if (reward) await loyalty.recordRewardUse(reward.card, booking, transaction);

    await transaction.commit();

    // Récupérer la réservation créée avec les associations
    const createdBooking = await Booking.findByPk(booking.id, {
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [
            {
              model: User,
              as: 'user',
              attributes: ['id', 'full_name', 'profile_photo']
            }
          ]
        },
        {
          model: Hairstyle,
          as: 'hairstyle',
          attributes: ['id', 'name', 'description', 'estimated_duration', 'category']
        }
      ]
    });

    // Prévenir le coiffeur de la nouvelle demande
    const hairdresserUserId = createdBooking?.hairdresser?.user?.id;
    if (hairdresserUserId) {
      const when = formatWhen(scheduled_time);
      const place = service_type === 'home' ? 'à domicile' : 'au salon';
      notificationService.sendPushNotification(
        hairdresserUserId,
        'Nouvelle réservation',
        `${client_name || 'Un client'} réserve « ${hairstyle.name} » ${place}${when ? ` ${when}` : ''}.${reward ? ' Coupe offerte (fidélité), remboursée par Scizz.' : ''} Acceptez ou refusez la demande.`,
        { type: 'new_booking', booking_id: booking.id }
      );
    }

    res.status(201).json({
      success: true,
      message: 'Réservation créée avec succès',
      data: createdBooking
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Erreur lors de la création de la réservation:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'BOOKING_CREATION_ERROR',
        message: 'Erreur lors de la création de la réservation'
      }
    });
  }
};

/**
 * Créer une nouvelle réservation
 */
exports.createBooking = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const {
      client_name,
      client_phone,
      hairstyle_id,
      service_type, // 'home' ou 'salon'
      location_address,
      latitude,
      longitude,
      scheduled_time,
      client_id
    } = req.body;

    // Vérifier que la coiffure existe
    const hairstyle = await Hairstyle.findByPk(hairstyle_id);
    if (!hairstyle) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'HAIRSTYLE_NOT_FOUND',
          message: 'Coiffure introuvable'
        }
      });
    }

    // Trouver un coiffeur disponible à proximité
    const nearbyHairdressers = await geolocationService.findNearbyHairdressers(
      latitude,
      longitude,
      5000, // 5km radius
      hairstyle_id
    );

    if (nearbyHairdressers.length === 0) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NO_HAIRDRESSER_AVAILABLE',
          message: 'Aucun coiffeur disponible dans votre zone'
        }
      });
    }

    // Sélectionner le coiffeur le plus proche avec le meilleur rating
    const selectedHairdresser = nearbyHairdressers.sort((a, b) => {
      if (b.average_rating !== a.average_rating) {
        return b.average_rating - a.average_rating;
      }
      return a.distance - b.distance;
    })[0];

    // Vérifier le solde du coiffeur
    const serviceFee = service_type === 'home' ? 
      parseFloat(process.env.HOME_SERVICE_FEE) : 
      parseFloat(process.env.RESERVATION_FEE);

    if (selectedHairdresser.balance < serviceFee) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: 'Solde du coiffeur insuffisant'
        }
      });
    }

    // Créer la réservation
    const booking = await Booking.create({
      client_id: client_id || null,
      client_name,
      client_phone,
      hairdresser_id: selectedHairdresser.id,
      hairstyle_id,
      service_type,
      service_fee: serviceFee,
      location_address,
      latitude,
      longitude,
      estimated_duration: hairstyle.estimated_duration,
      scheduled_time: scheduled_time || new Date(),
      status: 'pending'
    }, { transaction });

    // Marquer le coiffeur comme indisponible
    await Hairdresser.update(
      { 
        is_available: false,
        current_job_id: booking.id 
      },
      { 
        where: { id: selectedHairdresser.id },
        transaction 
      }
    );

    await transaction.commit();

    // Envoyer notification au coiffeur
    await notificationService.sendPushNotification(
      selectedHairdresser.user_id,
      'Nouvelle demande de prestation',
      `${client_name} souhaite un service ${service_type === 'home' ? 'à domicile' : 'en salon'}`,
      {
        type: 'new_booking',
        booking_id: booking.id
      }
    );

    // Récupérer les détails complets
    const bookingDetails = await Booking.findByPk(booking.id, {
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'phone', 'profile_photo']
          }]
        },
        {
          model: Hairstyle,
          as: 'hairstyle'
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Réservation créée avec succès',
      data: {
        booking: bookingDetails,
        hairdresser: {
          id: selectedHairdresser.id,
          full_name: selectedHairdresser.user.full_name,
          phone: selectedHairdresser.user.phone,
          profile_photo: selectedHairdresser.user.profile_photo,
          average_rating: selectedHairdresser.average_rating,
          distance: selectedHairdresser.distance
        }
      }
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Create booking error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'BOOKING_ERROR',
        message: 'Erreur lors de la création de la réservation',
        details: error.message
      }
    });
  }
};

/**
 * Obtenir les coiffeurs disponibles à proximité
 */
exports.getNearbyHairdressers = async (req, res) => {
  try {
    const { latitude, longitude, radius, hairstyle_id } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_LOCATION',
          message: 'Coordonnées GPS requises'
        }
      });
    }

    const searchRadius = radius ? parseInt(radius) : 5000; // 5km par défaut

    const hairdressers = await geolocationService.findNearbyHairdressers(
      parseFloat(latitude),
      parseFloat(longitude),
      searchRadius,
      hairstyle_id
    );

    res.status(200).json({
      success: true,
      data: {
        hairdressers,
        total_count: hairdressers.length
      }
    });

  } catch (error) {
    console.error('Get nearby hairdressers error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SEARCH_ERROR',
        message: 'Erreur lors de la recherche de coiffeurs'
      }
    });
  }
};

/**
 * Accepter une réservation (coiffeur)
 */
exports.acceptBooking = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { id } = req.params;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    // Si la réservation n'a pas de coiffeur assigné, assigner le coiffeur connecté
    if (!booking.hairdresser) {
      const hairdresser = await Hairdresser.findOne({ where: { user_id: req.userId } });
      if (!hairdresser) {
        await transaction.rollback();
        return res.status(403).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Profil coiffeur introuvable' }
        });
      }
      await booking.update({ hairdresser_id: hairdresser.id }, { transaction });
      booking.hairdresser = hairdresser;
    }

    // Vérifier que c'est le bon coiffeur
    if (booking.hairdresser.user_id !== req.userId) {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Non autorisé'
        }
      });
    }

    if (booking.status !== 'pending') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: 'Cette réservation ne peut plus être acceptée'
        }
      });
    }

    // Déduire les frais de service (aucun pour une coupe offerte par la carte de fidélité)
    const newBalance = parseFloat(booking.hairdresser.balance) - parseFloat(booking.service_fee);

    if (parseFloat(booking.service_fee) > 0) {
    await Hairdresser.update(
      { balance: newBalance },
      { 
        where: { id: booking.hairdresser_id },
        transaction 
      }
    );

    // Créer la transaction de déduction
    await BalanceTransaction.create({
      hairdresser_id: booking.hairdresser_id,
      transaction_type: 'deduction',
      amount: -booking.service_fee,
      balance_before: booking.hairdresser.balance,
      balance_after: newBalance,
      booking_id: booking.id,
      description: `Frais de service - ${booking.service_type}`,
      status: 'approved'
    }, { transaction });
    }

    // Mettre à jour la réservation
    await booking.update(
      { status: 'accepted' },
      { transaction }
    );

    await transaction.commit();

    // Notifier le client
    if (booking.client_id) {
      const proName = await hairdresserName(booking.hairdresser);
      const when = formatWhen(booking.scheduled_time);
      await notificationService.sendPushNotification(
        booking.client_id,
        'Rendez-vous confirmé ✅',
        `${proName} a accepté votre rendez-vous${when ? ` du ${when}` : ''}.${booking.service_type === 'home' ? ' Il viendra à votre adresse.' : ''}`,
        {
          type: 'booking_accepted',
          booking_id: booking.id
        }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Réservation acceptée',
      data: {
        booking_id: booking.id,
        status: 'accepted',
        service_fee_deducted: booking.service_fee,
        new_balance: newBalance
      }
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Accept booking error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'ACCEPT_ERROR',
        message: 'Erreur lors de l\'acceptation'
      }
    });
  }
};

/**
 * Rejeter une réservation (coiffeur)
 */
exports.rejectBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    if (booking.hairdresser.user_id !== req.userId) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Non autorisé'
        }
      });
    }

    await sequelize.transaction(async (t) => {
      await booking.update({ status: 'rejected', cancellation_reason: reason }, { transaction: t });
      await loyalty.releaseReward(booking, t);
    });

    // Libérer le coiffeur
    await Hairdresser.update(
      { 
        is_available: true,
        current_job_id: null 
      },
      { where: { id: booking.hairdresser_id } }
    );

    // Notifier le client
    if (booking.client_id) {
      const proName = await hairdresserName(booking.hairdresser);
      const when = formatWhen(booking.scheduled_time);
      await notificationService.sendPushNotification(
        booking.client_id,
        'Rendez-vous refusé',
        `${proName} n'est pas disponible${when ? ` le ${when}` : ''}. Choisissez un autre créneau ou un autre coiffeur dans Scizz.`,
        {
          type: 'booking_rejected',
          booking_id: booking.id
        }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Réservation rejetée'
    });

  } catch (error) {
    console.error('Reject booking error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'REJECT_ERROR',
        message: 'Erreur lors du rejet'
      }
    });
  }
};

/**
 * Démarrer une prestation
 */
exports.startBooking = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking || booking.hairdresser.user_id !== req.userId) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    if (booking.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: 'Cette réservation n\'a pas été acceptée'
        }
      });
    }

    const startedAt = new Date();
    const estimatedEndTime = new Date(startedAt.getTime() + booking.estimated_duration * 60000);

    await booking.update({
      status: 'in_progress',
      started_at: startedAt
    });

    // Notifier le client
    if (booking.client_id) {
      await notificationService.sendPushNotification(
        booking.client_id,
        'Prestation démarrée',
        'Votre coiffeur a commencé la prestation',
        {
          type: 'booking_started',
          booking_id: booking.id
        }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Prestation démarrée',
      data: {
        booking_id: booking.id,
        status: 'in_progress',
        started_at: startedAt,
        estimated_end_time: estimatedEndTime
      }
    });

  } catch (error) {
    console.error('Start booking error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'START_ERROR',
        message: 'Erreur lors du démarrage'
      }
    });
  }
};

/**
 * Terminer une prestation
 */
exports.completeBooking = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { id } = req.params;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking || booking.hairdresser.user_id !== req.userId) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    if (booking.status !== 'in_progress') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_STATUS',
          message: 'Cette prestation n\'est pas en cours'
        }
      });
    }

    const completedAt = new Date();
    const durationMinutes = Math.round((completedAt - booking.started_at) / 60000);

    // Gains : ce que paie le client, plus le remboursement Scizz d'une coupe offerte
    const earnings = Math.round((Number(booking.client_price) || 0) + (booking.loyalty_reward ? Number(booking.loyalty_value) || 0 : 0));

    await booking.update({
      status: 'completed',
      completed_at: completedAt
    }, { transaction });

    // Carte de fidélité : tampon, ou remboursement de la coupe offerte au coiffeur
    const loyaltyResult = await loyalty.onBookingCompleted(booking, transaction);

    // Mettre à jour les stats du coiffeur
    await Hairdresser.update({
      total_jobs: booking.hairdresser.total_jobs + 1,
      total_earnings: parseFloat(booking.hairdresser.total_earnings) + earnings,
      is_available: true,
      current_job_id: null
    }, { 
      where: { id: booking.hairdresser_id },
      transaction 
    });

    await transaction.commit();

    // Notifier le client : carte de fidélité et évaluation
    if (booking.client_id) {
      const proName = await hairdresserName(booking.hairdresser);
      let title = 'Prestation terminée';
      let body = 'N\'oubliez pas d\'évaluer votre coiffeur !';
      if (loyaltyResult.rewarded) {
        title = 'Ta prochaine coupe est offerte 🎉';
        body = `10 tampons chez ${proName} : ta prochaine coupe est offerte. Pense à noter ta prestation !`;
      } else if (loyaltyResult.stamped) {
        const left = loyalty.GOAL - loyaltyResult.card.stamps;
        title = `+1 tampon chez ${proName} ✂️`;
        body = `Tampon ${loyaltyResult.card.stamps}/${loyalty.GOAL} : encore ${left} coupe${left > 1 ? 's' : ''} avant ta coupe offerte. Pense à noter ta prestation !`;
      }
      await notificationService.sendPushNotification(
        booking.client_id,
        title,
        body,
        {
          type: 'rating_request',
          booking_id: booking.id
        }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Prestation terminée',
      data: {
        booking_id: booking.id,
        status: 'completed',
        completed_at: completedAt,
        duration_minutes: durationMinutes,
        earnings
      }
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Complete booking error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'COMPLETE_ERROR',
        message: 'Erreur lors de la finalisation'
      }
    });
  }
};

/**
 * Noter un coiffeur
 */
exports.rateHairdresser = async (req, res) => {
  const fail = (status, code, message) => res.status(status).json({ success: false, error: { code, message } });
  try {
    const { id } = req.params;
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : '';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return fail(400, 'INVALID_RATING', 'Choisissez une note de 1 à 5 étoiles.');
    }

    const booking = await Booking.findByPk(id);
    // Seul le client de la réservation peut la noter
    if (!booking || booking.client_id !== req.userId) {
      return fail(404, 'BOOKING_NOT_FOUND', 'Réservation introuvable');
    }
    if (booking.status !== 'completed') {
      return fail(400, 'BOOKING_NOT_COMPLETED', 'Vous pourrez donner votre avis une fois la prestation terminée.');
    }
    if (!booking.hairdresser_id) {
      return fail(400, 'NO_HAIRDRESSER', 'Aucun coiffeur n’est associé à cette réservation.');
    }
    if (await Rating.findOne({ where: { booking_id: id } })) {
      return fail(409, 'ALREADY_RATED', 'Vous avez déjà donné votre avis sur cette prestation.');
    }

    const result = await sequelize.transaction(async (transaction) => {
      await Rating.create({
        booking_id: id,
        hairdresser_id: booking.hairdresser_id,
        client_id: booking.client_id,
        rating,
        comment: comment || null
      }, { transaction });

      // Moyenne recalculée dans la transaction, avec la nouvelle note
      const stats = await Rating.findOne({
        where: { hairdresser_id: booking.hairdresser_id },
        attributes: [
          [sequelize.fn('AVG', sequelize.col('rating')), 'average'],
          [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        raw: true,
        transaction
      });
      const average = Math.round((parseFloat(stats.average) || rating) * 100) / 100;
      await Hairdresser.update({ average_rating: average }, { where: { id: booking.hairdresser_id }, transaction });
      return { average, count: parseInt(stats.count, 10) || 1 };
    });

    res.status(201).json({
      success: true,
      message: 'Merci, votre avis a été enregistré.',
      data: { rating, comment, new_average: result.average, rating_count: result.count }
    });
  } catch (error) {
    console.error('Rate hairdresser error:', error);
    fail(500, 'RATING_ERROR', 'Impossible d’enregistrer votre avis.');
  }
};

/**
 * Demander une extension de temps
 */
exports.requestExtension = async (req, res) => {
  try {
    const { id } = req.params;
    const { extension_minutes, reason } = req.body;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking || booking.hairdresser.user_id !== req.userId) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    await booking.update({
      extension_requested: true,
      extension_minutes,
      cancellation_reason: reason // Utiliser ce champ pour la raison
    });

    res.status(200).json({
      success: true,
      message: 'Demande d\'extension envoyée à l\'administrateur',
      data: {
        booking_id: booking.id,
        extension_minutes
      }
    });

  } catch (error) {
    console.error('Request extension error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'EXTENSION_ERROR',
        message: 'Erreur lors de la demande d\'extension'
      }
    });
  }
};

/**
 * Historique client
 */
exports.getClientHistory = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const { count, rows } = await Booking.findAndCountAll({
      where: { client_id: req.userId },
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [{
            model: User,
            as: 'user',
            attributes: ['full_name', 'phone', 'profile_photo']
          }]
        },
        {
          model: Hairstyle,
          as: 'hairstyle'
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset
    });

    res.status(200).json({
      success: true,
      data: {
        bookings: rows,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(count / limit),
          total_items: count
        }
      }
    });

  } catch (error) {
    console.error('Get client history error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'HISTORY_ERROR',
        message: 'Erreur lors de la récupération de l\'historique'
      }
    });
  }
};

/**
 * Historique coiffeur
 */
exports.getHairdresserHistory = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (page - 1) * limit;

    const hairdresser = await Hairdresser.findOne({
      where: { user_id: req.userId }
    });

    if (!hairdresser) {
      return res.status(404).json({
        success: false,
        error: { code: 'HAIRDRESSER_NOT_FOUND', message: 'Profil coiffeur introuvable' }
      });
    }

    // ?status=accepted,in_progress pour l'agenda
    const where = { hairdresser_id: hairdresser.id };
    if (status) {
      where.status = { [Op.in]: String(status).split(',').map(x => x.trim()).filter(Boolean) };
    }

    const { count, rows } = await Booking.findAndCountAll({
      where,
      include: [{
        model: Hairstyle,
        as: 'hairstyle'
      }],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset
    });

    res.status(200).json({
      success: true,
      data: {
        bookings: rows,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(count / limit),
          total_items: count
        }
      }
    });

  } catch (error) {
    console.error('Get hairdresser history error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'HISTORY_ERROR',
        message: 'Erreur lors de la récupération de l\'historique'
      }
    });
  }
};

exports.getBookingDetails = async (req, res) => {
  try {
    const { id } = req.params;
    
    const booking = await Booking.findByPk(id, {
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [{
            model: User,
            as: 'user'
          }]
        },
        {
          model: Hairstyle,
          as: 'hairstyle'
        },
        {
          model: User,
          as: 'client'
        }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    res.status(200).json({
      success: true,
      data: { booking }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'FETCH_ERROR',
        message: 'Erreur lors de la récupération'
      }
    });
  }
};

exports.getPendingBookings = async (req, res) => {
  try {
    const hairdresser = await Hairdresser.findOne({
      where: { user_id: req.userId }
    });

    if (!hairdresser) {
      return res.status(200).json({ success: true, data: { bookings: [] } });
    }

    const bookings = await Booking.findAll({
      where: {
        hairdresser_id: hairdresser.id,
        status: 'pending'
      },
      include: [{
        model: Hairstyle,
        as: 'hairstyle'
      }],
      order: [['created_at', 'DESC']]
    });

    res.status(200).json({
      success: true,
      data: { bookings }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'FETCH_ERROR',
        message: 'Erreur lors de la récupération'
      }
    });
  }
};

exports.estimatePrice = async (req, res) => {
  try {
    const { hairstyle_id, service_type } = req.query;

    const hairstyle = await Hairstyle.findByPk(hairstyle_id);
    if (!hairstyle) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'HAIRSTYLE_NOT_FOUND',
          message: 'Coiffure introuvable'
        }
      });
    }

    const serviceFee = service_type === 'home' ? 
      parseFloat(process.env.HOME_SERVICE_FEE) : 
      parseFloat(process.env.RESERVATION_FEE);

    const estimatedPrice = 20000; // Prix de base à définir

    res.status(200).json({
      success: true,
      data: {
        service_fee: serviceFee,
        base_price: estimatedPrice,
        total: estimatedPrice + serviceFee,
        estimated_duration: hairstyle.estimated_duration
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'ESTIMATE_ERROR',
        message: 'Erreur lors de l\'estimation'
      }
    });
  }
};

exports.cancelBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser'
      }]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    // Seuls le client de la réservation et son coiffeur peuvent l'annuler
    const isClient = booking.client_id && booking.client_id === req.userId;
    const isHairdresser = booking.hairdresser && booking.hairdresser.user_id === req.userId;
    if (!isClient && !isHairdresser) {
      return res.status(404).json({
        success: false,
        error: { code: 'BOOKING_NOT_FOUND', message: 'Réservation introuvable' }
      });
    }
    if (['completed', 'cancelled', 'rejected'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Cette réservation ne peut plus être annulée' }
      });
    }

    await sequelize.transaction(async (t) => {
      await booking.update({
        status: 'cancelled',
        cancelled_at: new Date(),
        cancellation_reason: reason
      }, { transaction: t });
      await loyalty.releaseReward(booking, t);
    });

    // Libérer le coiffeur
    await Hairdresser.update(
      { 
        is_available: true,
        current_job_id: null 
      },
      { where: { id: booking.hairdresser_id } }
    );

    res.status(200).json({
      success: true,
      message: 'Réservation annulée'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'CANCEL_ERROR',
        message: 'Erreur lors de l\'annulation'
      }
    });
  }
};

/**
 * Obtenir les réservations du client (actives et passées)
 */
exports.getClientBookings = async (req, res) => {
  try {
    const clientId = req.userId;

    const bookings = await Booking.findAll({
      where: { client_id: clientId },
      include: [
        {
          model: Hairdresser,
          as: 'hairdresser',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'profile_photo']
          }]
        },
        {
          model: Hairstyle,
          as: 'hairstyle',
          attributes: ['id', 'name', 'description', 'estimated_duration', 'category']
        },
        {
          model: Rating,
          as: 'rating',
          attributes: ['id', 'rating', 'comment', 'created_at'],
          required: false
        }
      ],
      order: [['created_at', 'DESC']]
    });

    // has_rating : l'app n'affiche « Donner un avis » que pour les prestations pas encore notées
    const list = bookings.map((b) => {
      const plain = b.get({ plain: true });
      return { ...plain, has_rating: !!plain.rating };
    });

    res.status(200).json({
      success: true,
      data: { bookings: list }
    });

  } catch (error) {
    console.error('❌ Get client bookings error:', error);
    console.error('❌ Error stack:', error.stack);
    res.status(500).json({
      success: false,
      error: {
        code: 'FETCH_ERROR',
        message: 'Erreur lors de la récupération des réservations',
        details: error.message
      }
    });
  }
};

exports.trackHairdresser = async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findByPk(id, {
      include: [{
        model: Hairdresser,
        as: 'hairdresser',
        attributes: ['latitude', 'longitude', 'is_available']
      }]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    res.status(200).json({
      success: true,
      data: {
        hairdresser_location: {
          latitude: booking.hairdresser.latitude,
          longitude: booking.hairdresser.longitude
        },
        booking_status: booking.status
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'TRACK_ERROR',
        message: 'Erreur lors du suivi'
      }
    });
  }
};

// Supprimer une réservation (admin uniquement)
exports.deleteBooking = async (req, res) => {
  try {
    const { id } = req.params;

    // Vérifier si l'utilisateur est un admin
    if (req.userType !== 'admin') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'Accès refusé. Admin uniquement.'
        }
      });
    }

    // Vérifier si la réservation existe
    const booking = await Booking.findByPk(id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'BOOKING_NOT_FOUND',
          message: 'Réservation introuvable'
        }
      });
    }

    // Supprimer la réservation
    await booking.destroy();

    res.status(200).json({
      success: true,
      message: 'Réservation supprimée avec succès'
    });

  } catch (error) {
    console.error('Error deleting booking:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'DELETE_ERROR',
        message: 'Erreur lors de la suppression de la réservation'
      }
    });
  }
};