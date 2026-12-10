const db = require('../../models');
const { Op } = require('sequelize');
const emailService = require('../../services/email.service');

/**
 * Informe le coiffeur par e-mail que son profil vient d'être validé.
 * Envoi en arrière-plan : un échec d'envoi ne doit jamais faire échouer l'action de l'admin.
 */
const notifyHairdresserApproved = (user) => {
  if (!user?.email || !emailService.isConfigured()) return;
  emailService
    .sendHairdresserApproved(user.email, user.full_name)
    .then(() => console.log(`E-mail de validation envoyé au coiffeur ${user.id}`))
    .catch((err) => console.error(`Échec de l'e-mail de validation (coiffeur ${user.id}):`, err.message));
};

/**
 * Informe le coiffeur par e-mail que sa demande d'inscription est refusée.
 * Uniquement pour une demande en attente : la désactivation d'un coiffeur déjà validé n'est pas un refus.
 */
const notifyHairdresserRejected = (user, reason) => {
  if (!user?.email || !emailService.isConfigured()) return;
  emailService
    .sendHairdresserRejected(user.email, user.full_name, reason)
    .then(() => console.log(`E-mail de refus envoyé au coiffeur ${user.id}`))
    .catch((err) => console.error(`Échec de l'e-mail de refus (coiffeur ${user.id}):`, err.message));
};

/**
 * Obtenir un coiffeur par son ID
 */
// Les salons suivent le statut du coiffeur : visibles quand il est approuvé, masqués s'il est refusé.
const syncSalonVisibility = async (hairdresserId, previousStatus, newStatus, transaction) => {
  if (!db.Salon || previousStatus === newStatus) return;
  if (newStatus === 'approved') {
    await db.Salon.update({ is_validated: true }, { where: { hairdresser_id: hairdresserId }, transaction });
  } else if (newStatus === 'rejected') {
    await db.Salon.update({ is_validated: false }, { where: { hairdresser_id: hairdresserId }, transaction });
  }
};

exports.getHairdresserById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const hairdresser = await db.Hairdresser.findByPk(id, {
      include: [{
        model: db.User,
        as: 'user',
        attributes: ['id', 'email', 'full_name', 'phone', 'profile_photo', 'is_active']
      }]
    });

    if (!hairdresser) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coiffeur non trouvé'
        }
      });
    }

    // Récupérer la note moyenne et le nombre de prestations depuis le coiffeur
    let average_rating = 0;
    let total_jobs = 0;
    
    try {
      console.log('🔍 Données du coiffeur:', {
        average_rating: hairdresser.average_rating,
        total_jobs: hairdresser.total_jobs
      });

      // Utiliser les valeurs directement depuis le modèle Hairdresser
      if (hairdresser.average_rating !== null && hairdresser.average_rating !== undefined) {
        average_rating = parseFloat(hairdresser.average_rating);
        console.log('⭐ Note moyenne depuis Hairdresser:', average_rating);
      } else {
        console.log('⚠️ Aucune note trouvée dans Hairdresser');
      }

      if (hairdresser.total_jobs !== null && hairdresser.total_jobs !== undefined) {
        total_jobs = parseInt(hairdresser.total_jobs);
        console.log('💈 Nombre de prestations depuis Hairdresser:', total_jobs);
      } else {
        console.log('⚠️ Aucune prestation trouvée dans Hairdresser');
      }
    } catch (ratingError) {
      console.error('❌ Erreur lors du calcul des statistiques:', ratingError);
      // Continuer sans les stats en cas d'erreur
    }

    res.status(200).json({
      success: true,
      data: {
        id: hairdresser.id,
        user: hairdresser.user,
        profession: hairdresser.profession,
        residential_address: hairdresser.residential_address,
        average_rating,
        total_jobs,
        registration_status: hairdresser.registration_status,
        created_at: hairdresser.created_at,
        id_card_photo: hairdresser.id_card_photo,
        description: hairdresser.description
      }
    });

    console.log('✅ Réponse envoyée - Rating:', average_rating, 'Jobs:', total_jobs);

  } catch (error) {
    console.error('Erreur lors de la récupération du coiffeur:', error);
    
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Une erreur est survenue lors de la récupération du coiffeur',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Valider un coiffeur
 */
exports.validateHairdresser = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  
  try {
    const { id } = req.params; // ID du coiffeur
    const { status = 'approved', rejectionReason = null } = req.body;

    // Vérifier si le coiffeur existe
    const hairdresser = await db.Hairdresser.findByPk(id, { 
      include: [{
        model: db.User,
        as: 'user',
        attributes: ['id', 'email', 'full_name', 'phone']
      }],
      transaction 
    });

    if (!hairdresser) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coiffeur non trouvé'
        }
      });
    }

    const previousStatus = hairdresser.registration_status;

    // Mettre à jour le statut du coiffeur
    await hairdresser.update({
      registration_status: status,
      rejection_reason: status === 'rejected' ? rejectionReason : null,
      is_available: status === 'approved'
    }, { transaction });

    // Si le coiffeur est approuvé, on peut activer son compte utilisateur
    if (status === 'approved') {
      await hairdresser.user.update({ is_active: true }, { transaction });
    }
    await syncSalonVisibility(hairdresser.id, previousStatus, status, transaction);

    await transaction.commit();

    if (status === 'approved' && previousStatus !== 'approved') {
      notifyHairdresserApproved(hairdresser.user);
    } else if (status === 'rejected' && previousStatus === 'pending') {
      notifyHairdresserRejected(hairdresser.user, rejectionReason);
    }
    
    // Préparer la réponse
    const response = {
      id: hairdresser.id,
      user_id: hairdresser.user_id,
      email: hairdresser.user.email,
      full_name: hairdresser.user.full_name,
      phone: hairdresser.user.phone,
      registration_status: status,
      is_available: status === 'approved',
      updated_at: new Date()
    };

    if (status === 'rejected') {
      response.rejection_reason = rejectionReason;
    }

    res.status(200).json({
      success: true,
      data: response
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Erreur lors de la validation du coiffeur:', error);
    
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Une erreur est survenue lors de la validation du coiffeur',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Obtenir la liste des coiffeurs avec filtrage
 */
exports.getHairdressers = async (req, res) => {
  try {
    const { status, search, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;
    
    const whereClause = {};
    
    // Filtre par statut
    if (status) {
      whereClause.registration_status = status;
    }
    
    // Filtre de recherche
    if (search) {
      whereClause['$user.full_name$'] = { [Op.iLike]: `%${search}%` };
    }
    
    const { count, rows } = await db.Hairdresser.findAndCountAll({
      where: whereClause,
      include: [{
        model: db.User,
        as: 'user',
        attributes: ['id', 'email', 'full_name', 'phone', 'profile_photo', 'is_active'],
        where: search ? { full_name: { [Op.iLike]: `%${search}%` } } : {}
      }],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true
    });
    
    res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        totalPages: Math.ceil(count / limit)
      }
    });
    
  } catch (error) {
    console.error('Erreur lors de la récupération des coiffeurs:', error);
    
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Une erreur est survenue lors de la récupération des coiffeurs',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Activer/Désactiver un coiffeur
 */
exports.toggleHairdresserStatus = async (req, res) => {
  console.log('Début de toggleHairdresserStatus avec params:', req.params, 'et body:', req.body);
  const transaction = await db.sequelize.transaction();
  
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    console.log('ID du coiffeur:', id, 'Nouvel état:', is_active);

    if (typeof is_active !== 'boolean') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: 'Le statut doit être un booléen'
        }
      });
    }

    // Trouver le coiffeur par son ID ou par user_id
    console.log('Recherche du coiffeur avec ID:', id);
    let hairdresser = await db.Hairdresser.findByPk(id, {
      include: [{
        model: db.User,
        as: 'user',
        attributes: ['id', 'is_active', 'full_name', 'email']
      }],
      transaction
    });

    // Si non trouvé par PK, chercher par user_id
    if (!hairdresser) {
      hairdresser = await db.Hairdresser.findOne({
        where: { user_id: id },
        include: [{
          model: db.User,
          as: 'user',
          attributes: ['id', 'is_active', 'full_name', 'email']
        }],
        transaction
      });
    }
    
    console.log('Coiffeur trouvé:', hairdresser ? 'Oui' : 'Non');
    if (hairdresser && hairdresser.user) {
      console.log('Utilisateur associé:', hairdresser.user.full_name, 'ID:', hairdresser.user.id, 'Statut actuel:', hairdresser.user.is_active);
    }

    if (!hairdresser) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Coiffeur non trouvé'
        }
      });
    }

    // Mettre à jour le statut de l'utilisateur et du coiffeur
    console.log('Mise à jour du statut is_active à:', is_active);
    
    // Mettre à jour l'utilisateur
    const updatedUser = await hairdresser.user.update({ is_active }, { transaction });
    console.log('Résultat de la mise à jour utilisateur:', updatedUser ? 'Succès' : 'Échec');
    
    // Mettre à jour le statut d'enregistrement du coiffeur
    const previousStatus = hairdresser.registration_status;
    const newStatus = is_active ? 'approved' : 'rejected';
    const updatedHairdresser = await hairdresser.update({ 
      registration_status: newStatus,
      is_available: is_active
    }, { transaction });
    console.log('Résultat de la mise à jour du coiffeur:', updatedHairdresser ? 'Succès' : 'Échec');
    await syncSalonVisibility(hairdresser.id, previousStatus, newStatus, transaction);
    
    // Rafraîchir les instances pour s'assurer que les données sont à jour
    await Promise.all([
      hairdresser.user.reload({ transaction }),
      hairdresser.reload({ transaction })
    ]);
    
    console.log('Statut utilisateur après rechargement:', hairdresser.user.is_active);
    console.log('Statut coiffeur après rechargement:', hairdresser.registration_status);

    await transaction.commit();

    if (newStatus === 'approved' && previousStatus !== 'approved') {
      notifyHairdresserApproved(hairdresser.user);
    } else if (newStatus === 'rejected' && previousStatus === 'pending') {
      notifyHairdresserRejected(hairdresser.user);
    }

    res.status(200).json({
      success: true,
      data: {
        id: hairdresser.id,
        is_active,
        message: `Coiffeur ${is_active ? 'activé' : 'désactivé'} avec succès`
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('Erreur lors de la mise à jour du statut du coiffeur:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Erreur lors de la mise à jour du statut du coiffeur',
        details: error.message
      }
    });
  }
};

/**
 * Mettre à jour les informations d'un coiffeur
 */
exports.updateHairdresser = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  try {
    const { id } = req.params;
    const {
      full_name, email, phone,
      profession, residential_address, description,
      registration_status
    } = req.body;

    let hairdresser = await db.Hairdresser.findByPk(id, {
      include: [{ model: db.User, as: 'user' }],
      transaction
    });

    if (!hairdresser) {
      hairdresser = await db.Hairdresser.findOne({
        where: { user_id: id },
        include: [{ model: db.User, as: 'user' }],
        transaction
      });
    }

    if (!hairdresser) {
      await transaction.rollback();
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Coiffeur non trouvé' } });
    }

    const userUpdates = {};
    if (full_name !== undefined) userUpdates.full_name = full_name;
    if (email !== undefined) userUpdates.email = email;
    if (phone !== undefined) userUpdates.phone = phone;
    if (Object.keys(userUpdates).length > 0) {
      await hairdresser.user.update(userUpdates, { transaction });
    }

    const previousStatus = hairdresser.registration_status;
    const hairdresserUpdates = {};
    if (profession !== undefined) hairdresserUpdates.profession = profession;
    if (residential_address !== undefined) hairdresserUpdates.residential_address = residential_address;
    if (description !== undefined) hairdresserUpdates.description = description;
    if (registration_status !== undefined) hairdresserUpdates.registration_status = registration_status;
    if (Object.keys(hairdresserUpdates).length > 0) {
      await hairdresser.update(hairdresserUpdates, { transaction });
    }
    await syncSalonVisibility(hairdresser.id, previousStatus, hairdresser.registration_status, transaction);

    await transaction.commit();
    await hairdresser.reload({ include: [{ model: db.User, as: 'user' }] });

    if (hairdresser.registration_status === 'approved' && previousStatus !== 'approved') {
      notifyHairdresserApproved(hairdresser.user);
    } else if (hairdresser.registration_status === 'rejected' && previousStatus === 'pending') {
      notifyHairdresserRejected(hairdresser.user, hairdresser.rejection_reason);
    }

    res.status(200).json({ success: true, data: hairdresser });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: error.message } });
  }
};
