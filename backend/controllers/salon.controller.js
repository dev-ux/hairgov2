const db = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const uploadService = require('../services/upload.service');

// Champs qu'un coiffeur peut renseigner sur son salon
const SALON_FIELDS = ['name', 'address', 'latitude', 'longitude', 'description', 'phone', 'email', 'business_hours', 'photos'];

// business_hours arrive en JSON (chaîne) depuis un formulaire multipart
const parseHours = (value) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return null; }
};

const toList = (value) => {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [value];
  } catch {
    return [value];
  }
};

// Enregistre les photos envoyées (multipart) et renvoie leurs URL
const storeUploadedPhotos = async (req) => {
  const files = (req.files && req.files.photos) || [];
  const urls = [];
  for (const file of files) {
    const uploaded = await uploadService.uploadFile(file, 'salons');
    urls.push(uploaded.url);
  }
  return urls;
};

// Coiffeur du compte connecté, s'il n'est pas refusé (une demande en attente peut préparer son salon)
const findOwnHairdresser = (userId, transaction) =>
  db.Hairdresser.findOne({
    where: { user_id: userId, registration_status: { [Op.ne]: 'rejected' } },
    transaction
  });

// Récupérer les modèles
const Notification = db.notification;
const User = db.users;  // Assurez-vous que c'est le bon nom de modèle (peut être 'user' ou 'users')

/**
 * Obtenir la liste de tous les salons
 */
exports.getAllSalons = async (req, res) => {
  try {
    const { page = 1, limit = 10, search } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {
      is_validated: true // Ne retourner que les salons validés
    };

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { address: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const { count, rows: salons } = await db.Salon.findAndCountAll({
      where: whereClause,
      distinct: true,
      include: [
        {
          model: db.Hairdresser,
          as: 'hairdresser',
          required: true,
          where: { registration_status: 'approved' },
          include: [
            {
              model: db.User,
              as: 'user',
              attributes: ['id', 'full_name', 'profile_photo']
            },
            {
              model: db.Rating,
              as: 'ratings',
              attributes: ['rating']
            }
          ]
        }
      ],
      limit: parseInt(limit),
      offset: offset,
      order: [['created_at', 'DESC']]
    });

    // Calculer la note moyenne pour chaque salon
    const formattedSalons = salons.map(salon => {
      const ratings = salon.hairdresser?.ratings || [];
      const avgRating = ratings.length > 0 
        ? ratings.reduce((acc, curr) => acc + curr.rating, 0) / ratings.length 
        : 0;
      
      const hairdresser = salon.hairdresser?.user || {};

      return {
        id: salon.id,
        name: salon.name,
        address: salon.address,
        latitude: salon.latitude,
        longitude: salon.longitude,
        description: salon.description,
        phone: salon.phone,
        email: salon.email,
        photos: salon.photos,
        status: salon.status,
        average_rating: parseFloat(avgRating.toFixed(1)),
        hairdresser: {
          id: hairdresser.id,
          full_name: hairdresser.full_name,
          profile_photo: hairdresser.profile_photo
        },
        created_at: salon.created_at,
        updated_at: salon.updated_at
      };
    });

    res.status(200).json({
      success: true,
      data: formattedSalons,
      pagination: {
        total: count,
        page: parseInt(page),
        total_pages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching salons:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Erreur lors de la récupération des salons',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};


/**
 * Créer un nouveau salon
 */
exports.createSalon = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  
  try {
    const { 
      name, 
      address, 
      latitude, 
      longitude, 
      description, 
      phone, 
      email, 
      business_hours
    } = req.body;

    if (!name || !address || latitude === undefined || longitude === undefined) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Le nom, l’adresse et la position du salon sont obligatoires.' }
      });
    }

    // Vérifier que le compte est bien un coiffeur (non refusé)
    const hairdresser = await findOwnHairdresser(req.user.id, transaction);

    if (!hairdresser) {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Seul un coiffeur peut créer un salon.'
        }
      });
    }

    const existingSalon = await db.Salon.findOne({ where: { hairdresser_id: hairdresser.id }, transaction });
    if (existingSalon) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        error: { code: 'SALON_EXISTS', message: 'Vous avez déjà un salon enregistré.' }
      });
    }

    const photos = [...toList(req.body.photoUrls), ...toList(req.body.photos), ...(await storeUploadedPhotos(req))]
      .filter((p) => typeof p === 'string' && /^https?:\/\//.test(p));
    
    const hairdresserId = hairdresser.id;  // Utiliser l'ID du hairdresser trouvé

    // Vérifier si le coiffeur a déjà un salon
    // const existingSalon = await db.Salon.findOne({
    //   where: { hairdresser_id: req.user.id },
    //   transaction
    // });

    // if (existingSalon) {
    //   await transaction.rollback();
    //   return res.status(400).json({
    //     success: false,
    //     error: {
    //       code: 'SALON_EXISTS',
    //       message: 'Vous avez déjà un salon enregistré'
    //     }
    //   });
    // }

    // Créer le salon
    const salon = await db.Salon.create({
      hairdresser_id: hairdresserId,  // Utiliser l'ID du hairdresser validé
      name,
      address,
      latitude,
      longitude,
      description,
      phone,
      email,
      business_hours: parseHours(business_hours),
      photos,
      // Activé par défaut : le salon apparaît dès que le profil du coiffeur est approuvé
      // (les listes publiques n'affichent que les coiffeurs approuvés).
      is_validated: true
    }, { transaction });

    // Créer une notification pour tous les utilisateurs
    try {
      console.log('Début de la création des notifications...');
      
      // Récupérer tous les utilisateurs actifs sauf celui qui a créé le salon
      console.log('Recherche des utilisateurs actifs...');
      const users = await db.User.findAll({
        attributes: ['id'],
        where: {
          is_active: true,
          id: { [Op.ne]: req.user.id }
        },
        raw: true
      });

      console.log(`Nombre d'utilisateurs trouvés: ${users.length}`);
      
      if (users.length > 0) {
        const notifications = users.map(user => ({
          user_id: user.id,
          title: 'Nouveau salon ajouté',
          body: `Un nouveau salon "${name}" a été ajouté à proximité de chez vous.`,  // Utiliser body au lieu de message
          type: 'new_salon',
          metadata: JSON.stringify({
            salon_id: salon.id,
            salon_name: name,
            address: address
          }),
          is_read: false,
          created_at: new Date(),
          updated_at: new Date()
        }));

        console.log(`Prêt à créer ${notifications.length} notifications`);
        
        // Créer les notifications en une seule requête
        if (notifications.length > 0) {
          console.log('Tentative de création de', notifications.length, 'notifications');
          
          // Essayer différentes variantes du nom du modèle
          const notificationModel = db.notifications || db.Notification || db.notification;
          if (!notificationModel) {
            throw new Error('Modèle de notification non trouvé dans db');
          }
          
          try {
            // Hors transaction : un échec des notifications ne doit pas annuler la création du salon
            await notificationModel.bulkCreate(notifications);
            console.log(`${notifications.length} notifications créées`);
          } catch (bulkCreateError) {
            console.error('Erreur lors du bulkCreate:', bulkCreateError);
            throw bulkCreateError;
          }
        } else {
          console.log('Aucune notification à créer');
        }
      } else {
        console.log('Aucun utilisateur trouvé pour envoyer des notifications');
      }
    } catch (notificationError) {
      console.error('Erreur lors de la création des notifications:', notificationError);
      console.error('Détails de l\'erreur:', {
        message: notificationError.message,
        stack: notificationError.stack,
        name: notificationError.name,
        // Ajouter des informations supplémentaires pour le débogage
        modelNames: Object.keys(db),
        notificationModel: db.notifications ? 'Existe' : 'Non défini',
        notificationModelKeys: db.notifications ? Object.keys(db.notifications) : []
      });
      // Les notifications sont secondaires : on poursuit la création du salon
    }

    // Mettre à jour le statut has_salon du coiffeur
    await hairdresser.update({ has_salon: true }, { transaction });

    await transaction.commit();
    
    res.status(201).json({
      success: true,
      message: hairdresser.registration_status === 'approved'
        ? 'Salon créé : il est visible par les clients.'
        : 'Salon créé : il sera visible dès que votre profil sera validé.',
      data: salon
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Create salon error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_CREATION_ERROR',
        message: 'Erreur lors de la création du salon',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Obtenir les détails d'un salon
 */
exports.getSalon = async (req, res) => {
  try {
    const { id } = req.params;

    // Récupérer le salon
    const salon = await db.Salon.findByPk(id);

    if (!salon) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Salon non trouvé'
        }
      });
    }

    const salonData = salon.get({ plain: true });

    // Récupérer les informations du coiffeur manuellement
    let hairdresser = null;
    if (salonData.hairdresser_id) {
      try {
        const hairdresserRecord = await db.Hairdresser.findByPk(salonData.hairdresser_id, {
          include: [
            {
              model: db.User,
              as: 'user',
              attributes: ['id', 'full_name', 'email', 'phone']
            }
          ]
        });

        if (hairdresserRecord && hairdresserRecord.user) {
          const hairdresserData = hairdresserRecord.get({ plain: true });
          const user = hairdresserData.user;
          
          hairdresser = {
            id: hairdresserData.id,
            full_name: user.full_name,
            // Garder la compatibilité avec l'ancien format
            first_name: user.full_name ? user.full_name.split(' ')[0] : '',
            last_name: user.full_name ? user.full_name.split(' ').slice(1).join(' ') : '',
            email: user.email,
            phone: user.phone,
            profile_photo: hairdresserData.id_card_photo || null
          };
        }
      } catch (hairdresserError) {
        console.error('Erreur lors de la récupération du coiffeur:', hairdresserError);
        // Ne pas échouer toute la requête si le coiffeur n'est pas trouvé
      }
    }

    // Ajouter les informations du coiffeur si trouvées
    if (hairdresser) {
      salonData.hairdresser = hairdresser;
    }

    // S'assurer que photos est toujours un tableau
    if (!Array.isArray(salonData.photos)) {
      try {
        salonData.photos = JSON.parse(salonData.photos || '[]');
      } catch (e) {
        salonData.photos = [];
      }
    }

    const response = {
      success: true,
      data: salonData
    };

    // Désactiver le cache HTTP pour éviter les 304 sur les détails de salon
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });

    res.json(response);

  } catch (error) {
    console.error('Erreur lors de la récupération du salon:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_FETCH_ERROR',
        message: 'Erreur lors de la récupération du salon',
        // En développement, on peut inclure plus de détails
        ...(process.env.NODE_ENV !== 'production' && {
          details: error.message
        })
      }
    });
  }
};

/**
 * Mettre à jour un salon
 */
exports.updateSalon = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  
  try {
    const { id } = req.params;
    // Un coiffeur ne modifie que les champs de présentation (jamais is_validated ni hairdresser_id)
    const isAdminUser = req.user.user_type === 'admin';
    const updateData = {};
    for (const [key, value] of Object.entries(req.body || {})) {
      if (isAdminUser || SALON_FIELDS.includes(key)) updateData[key] = value;
    }
    if (updateData.business_hours !== undefined) updateData.business_hours = parseHours(updateData.business_hours);
    const uploadedPhotos = await storeUploadedPhotos(req);
    if (updateData.photos !== undefined || uploadedPhotos.length) {
      updateData.photos = [...toList(updateData.photos), ...uploadedPhotos]
        .filter((p) => typeof p === 'string' && /^https?:\/\//.test(p));
    }

    let salon;
    
    // Si l'utilisateur est un admin, il peut modifier n'importe quel salon
    if (req.user.user_type === 'admin') {
      salon = await db.Salon.findOne({
        where: { id },
        include: [{
          model: db.Hairdresser,
          as: 'hairdresser',
          include: [{
            model: db.User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'phone']
          }]
        }],
        transaction
      });
    } else {
      // Pour les coiffeurs, vérifier si le coiffeur existe et est approuvé
      const hairdresser = await findOwnHairdresser(req.user.id, transaction);

      if (!hairdresser) {
        await transaction.rollback();
        return res.status(403).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Coiffeur non trouvé ou non approuvé'
          }
        });
      }

      // Vérifier si le salon existe et appartient au coiffeur
      salon = await db.Salon.findOne({
        where: { 
          id,
          hairdresser_id: hairdresser.id  // Utiliser l'ID du hairdresser trouvé
        },
        include: [{
          model: db.Hairdresser,
          as: 'hairdresser',
          include: [{
            model: db.User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'phone']
          }]
        }],
        transaction
      });
    }

    if (!salon) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Salon non trouvé ou accès non autorisé'
        }
      });
    }

    // Mettre à jour le salon
    await salon.update(updateData, { transaction });
    
    // Si le salon est mis à jour après rejet, réinitialiser le statut de validation
    if (updateData.is_validated === undefined && salon.is_validated === false) {
      await salon.update({ is_validated: null }, { transaction });
    }

    await transaction.commit();
    
    res.json({
      success: true,
      message: 'Salon mis à jour avec succès',
      data: salon
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Update salon error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_UPDATE_ERROR',
        message: 'Erreur lors de la mise à jour du salon',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Supprimer un salon
 */
exports.deleteSalon = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  
  try {
    const { id } = req.params;

    // Vérifier si le coiffeur existe et est approuvé
    const hairdresser = await db.Hairdresser.findOne({
      where: { 
        user_id: req.user.id,
        registration_status: 'approved'
      },
      transaction
    });

    if (!hairdresser) {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Coiffeur non trouvé ou non approuvé'
        }
      });
    }

    // Vérifier si le salon existe et appartient au coiffeur
    const salon = await db.Salon.findOne({
      where: { 
        id,
        hairdresser_id: hairdresser.id  // Utiliser l'ID du hairdresser trouvé
      },
      transaction
    });

    if (!salon) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Salon non trouvé ou accès non autorisé'
        }
      });
    }

    // Mettre à jour le statut has_salon du coiffeur
    await db.Hairdresser.update(
      { has_salon: false },
      { 
        where: { id: req.user.id },
        transaction 
      }
    );

    // Supprimer le salon
    await salon.destroy({ transaction });
    await transaction.commit();
    
    res.json({
      success: true,
      message: 'Salon supprimé avec succès'
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Delete salon error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_DELETE_ERROR',
        message: 'Erreur lors de la suppression du salon'
      }
    });
  }
};

/**
 * Rechercher des salons à proximité
 */
exports.searchSalons = async (req, res) => {
  try {
    const { 
      latitude, 
      longitude, 
      radius = 10, // en kilomètres
      page = 1, 
      limit = 10,
      search,
      min_rating
    } = req.query;

    const offset = (page - 1) * limit;
    const whereClause = {
      is_validated: true
    };

    // Filtre par recherche textuelle
    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { address: { [Op.iLike]: `%${search}%` } }
      ];
    }

    // Filtre par note minimale
    if (min_rating) {
      whereClause['$hairdresser.average_rating$'] = {
        [Op.gte]: parseFloat(min_rating)
      };
    }

    // Requête de base
    const queryOptions = {
      where: whereClause,
      include: [
        {
          model: db.Hairdresser,
          as: 'hairdresser',
          attributes: ['id', 'user_id', 'average_rating', 'total_jobs'],
          where: {
            is_available: true,
            registration_status: 'approved'
          },
          include: [
            {
              model: db.User,
              as: 'user',
              attributes: ['full_name']
            }
          ],
          required: true
        }
      ],
      order: [],
      limit: parseInt(limit),
      offset: parseInt(offset),
      subQuery: false
    };

    // Si des coordonnées sont fournies, trier par distance
    if (latitude && longitude) {
      const point = {
        type: 'Point',
        coordinates: [parseFloat(longitude), parseFloat(latitude)],
        crs: { type: 'name', properties: { name: 'EPSG:4326' } }
      };

      // Ajouter la condition de distance
      queryOptions.where.location = db.Sequelize.fn(
        'ST_DWithin',
        db.Sequelize.col('location'),
        db.Sequelize.fn('ST_SetSRID', db.Sequelize.fn('ST_MakePoint', point.coordinates[0], point.coordinates[1]), 4326),
        radius / 111.12 // Conversion approximative des degrés en kilomètres
      );

      // Trier par distance
      queryOptions.order.push([
        db.Sequelize.fn(
          'ST_Distance',
          db.Sequelize.col('location'),
          db.Sequelize.fn('ST_SetSRID', db.Sequelize.fn('ST_MakePoint', point.coordinates[0], point.coordinates[1]), 4326)
        )
      ]);
    } else {
      // Trier par note moyenne par défaut
      queryOptions.order.push([
        { model: db.Hairdresser, as: 'hairdresser' },
        'average_rating',
        'DESC'
      ]);
    }

    const { count, rows: salons } = await db.Salon.findAndCountAll(queryOptions);

    res.json({
      success: true,
      data: salons,
      pagination: {
        total: count,
        page: parseInt(page),
        total_pages: Math.ceil(count / limit)
      }
    });

  } catch (error) {
    console.error('Search salons error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_SEARCH_ERROR',
        message: 'Erreur lors de la recherche des salons',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Valider un salon (admin)
 */
exports.validateSalon = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  
  try {
    const { id } = req.params;
    const { is_validated, rejection_reason } = req.body;

    // Vérifier si l'utilisateur est un administrateur
    if (req.user.user_type !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Accès refusé. Réservé aux administrateurs.'
        }
      });
    }

    // Vérifier si le salon existe
    const salon = await db.Salon.findByPk(id, {
      include: [
        {
          model: db.Hairdresser,
          as: 'hairdresser',
          transaction
        }
      ],
      transaction
    });

    if (!salon) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Salon non trouvé'
        }
      });
    }

    // Mettre à jour le statut de validation
    await salon.update({ 
      is_validated,
      rejection_reason: !is_validated ? rejection_reason : null
    }, { transaction });

    // Si le salon est validé, mettre à jour le statut du coiffeur
    if (is_validated && salon.hairdresser) {
      await salon.hairdresser.update({ has_salon: true }, { transaction });
    }

    await transaction.commit();
    
    // TODO: Envoyer une notification au coiffeur

    res.json({
      success: true,
      message: `Salon ${is_validated ? 'validé' : 'rejeté'} avec succès`,
      data: salon
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Validate salon error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SALON_VALIDATION_ERROR',
        message: `Erreur lors de la ${req.body.is_validated ? 'validation' : 'rejet'} du salon`,
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      }
    });
  }
};

/**
 * Obtenir le salon du coiffeur connecté
 */
exports.getMySalon = async (req, res) => {
  try {
    const hairdresser = await db.Hairdresser.findOne({
      where: { user_id: req.user.id },
      include: [
        {
          model: db.Salon,
          as: 'salon'
        }
      ]
    });

    if (!hairdresser) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'HAIRDRESSER_NOT_FOUND',
          message: 'Coiffeur non trouvé'
        }
      });
    }

    if (!hairdresser.salon) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'SALON_NOT_FOUND',
          message: 'Aucun salon trouvé pour ce coiffeur'
        }
      });
    }

    res.json({
      success: true,
      data: hairdresser.salon
    });

  } catch (error) {
    console.error('Get my salon error:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Erreur lors de la récupération du salon'
      }
    });
  }
};
