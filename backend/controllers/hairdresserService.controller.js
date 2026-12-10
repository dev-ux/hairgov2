// Carte des prestations d'un coiffeur : pour chaque coiffure du catalogue, son prix et sa durée.
const { Hairdresser, Hairstyle, HairdresserService } = require('../models');
const availability = require('../services/availability.service');

const MIN_PRICE = 0;
const MAX_PRICE = 1000000;   // FCFA
const MIN_DURATION = 5;      // minutes
const MAX_DURATION = 720;

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, error: { code, message } });

const HAIRSTYLE_ATTRS = ['id', 'name', 'description', 'category', 'photo', 'estimated_duration'];

const serialize = (service) => ({
  id: service.id,
  hairstyle_id: service.hairstyle_id,
  price: service.price,
  duration: service.duration,
  is_active: service.is_active,
  hairstyle: service.hairstyle || null,
});

const parsePrice = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_PRICE && n <= MAX_PRICE ? n : null;
};
const parseDuration = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_DURATION && n <= MAX_DURATION ? n : null;
};

const ownHairdresser = (userId) => Hairdresser.findOne({ where: { user_id: userId } });

/** GET /hairdressers/me/services */
exports.listMine = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const services = await HairdresserService.findAll({
      where: { hairdresser_id: hairdresser.id },
      include: [{ model: Hairstyle, as: 'hairstyle', attributes: HAIRSTYLE_ATTRS }],
      order: [['created_at', 'ASC']],
    });
    res.json({ success: true, data: { services: services.map(serialize) } });
  } catch (error) {
    console.error('List services error:', error);
    fail(res, 500, 'SERVICES_ERROR', 'Impossible de charger vos prestations.');
  }
};

/** POST /hairdressers/me/services { hairstyle_id, price, duration } */
exports.createMine = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');

    const { hairstyle_id } = req.body || {};
    const price = parsePrice(req.body?.price);
    const duration = parseDuration(req.body?.duration);
    if (price === null) return fail(res, 400, 'INVALID_PRICE', 'Indiquez un prix valide en FCFA.');
    if (duration === null) return fail(res, 400, 'INVALID_DURATION', `La durée doit être comprise entre ${MIN_DURATION} et ${MAX_DURATION} minutes.`);

    const hairstyle = hairstyle_id ? await Hairstyle.findByPk(hairstyle_id, { attributes: HAIRSTYLE_ATTRS }) : null;
    if (!hairstyle) return fail(res, 404, 'HAIRSTYLE_NOT_FOUND', 'Coiffure introuvable.');

    const existing = await HairdresserService.findOne({ where: { hairdresser_id: hairdresser.id, hairstyle_id } });
    if (existing) return fail(res, 409, 'SERVICE_EXISTS', 'Cette prestation est déjà dans votre carte.');

    const service = await HairdresserService.create({ hairdresser_id: hairdresser.id, hairstyle_id, price, duration });
    service.hairstyle = hairstyle;
    // Garde la liste « coiffures réalisées » (recherche, page coiffeur) alignée sur la carte
    await hairdresser.addHairstyle(hairstyle).catch((e) => console.error('Sync hairstyles:', e.message));
    res.status(201).json({ success: true, data: serialize(service) });
  } catch (error) {
    console.error('Create service error:', error);
    fail(res, 500, 'SERVICES_ERROR', 'Impossible d’ajouter cette prestation.');
  }
};

/** PUT /hairdressers/me/services/:serviceId { price?, duration?, is_active? } */
exports.updateMine = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');

    const service = await HairdresserService.findOne({
      where: { id: req.params.serviceId, hairdresser_id: hairdresser.id },
      include: [{ model: Hairstyle, as: 'hairstyle', attributes: HAIRSTYLE_ATTRS }],
    });
    if (!service) return fail(res, 404, 'SERVICE_NOT_FOUND', 'Prestation introuvable.');

    const updates = {};
    if (req.body?.price !== undefined) {
      const price = parsePrice(req.body.price);
      if (price === null) return fail(res, 400, 'INVALID_PRICE', 'Indiquez un prix valide en FCFA.');
      updates.price = price;
    }
    if (req.body?.duration !== undefined) {
      const duration = parseDuration(req.body.duration);
      if (duration === null) return fail(res, 400, 'INVALID_DURATION', `La durée doit être comprise entre ${MIN_DURATION} et ${MAX_DURATION} minutes.`);
      updates.duration = duration;
    }
    if (req.body?.is_active !== undefined) updates.is_active = req.body.is_active === true || req.body.is_active === 'true';

    await service.update(updates);
    res.json({ success: true, data: serialize(service) });
  } catch (error) {
    console.error('Update service error:', error);
    fail(res, 500, 'SERVICES_ERROR', 'Impossible de modifier cette prestation.');
  }
};

/** DELETE /hairdressers/me/services/:serviceId */
exports.deleteMine = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const service = await HairdresserService.findOne({ where: { id: req.params.serviceId, hairdresser_id: hairdresser.id } });
    if (!service) return fail(res, 404, 'SERVICE_NOT_FOUND', 'Prestation introuvable.');
    await service.destroy();
    await hairdresser.removeHairstyle(service.hairstyle_id).catch((e) => console.error('Sync hairstyles:', e.message));
    res.json({ success: true });
  } catch (error) {
    console.error('Delete service error:', error);
    fail(res, 500, 'SERVICES_ERROR', 'Impossible de supprimer cette prestation.');
  }
};

/** GET /hairdressers/:id/services : carte publique (prestations actives) d'un coiffeur validé */
exports.listPublic = async (req, res) => {
  try {
    const hairdresser = await Hairdresser.findOne({
      where: { id: req.params.id, registration_status: 'approved' },
      attributes: ['id'],
    });
    if (!hairdresser) return fail(res, 404, 'HAIRDRESSER_NOT_FOUND', 'Coiffeur introuvable.');
    const services = await HairdresserService.findAll({
      where: { hairdresser_id: hairdresser.id, is_active: true },
      include: [{ model: Hairstyle, as: 'hairstyle', attributes: HAIRSTYLE_ATTRS }],
      order: [['price', 'ASC']],
    });
    res.json({ success: true, data: { services: services.map(serialize) } });
  } catch (error) {
    console.error('Public services error:', error);
    fail(res, 500, 'SERVICES_ERROR', 'Impossible de charger les prestations.');
  }
};

/**
 * Prix et durée d'une réservation, calculés côté serveur (le prix envoyé par l'app est ignoré).
 * - Le coiffeur a une carte : la prestation doit y figurer, on applique son prix et sa durée.
 * - Pas de carte : prix du catalogue s'il est renseigné, sinon null (« à confirmer » par le coiffeur).
 * Renvoie { price, duration } ou { error } si la prestation n'est pas proposée.
 */
exports.priceFor = async (hairdresserId, hairstyle) => {
  const catalogPrice = Number(hairstyle.price) > 0 ? Math.round(Number(hairstyle.price)) : null;
  if (!hairdresserId) return { price: catalogPrice, duration: hairstyle.estimated_duration };

  const service = await HairdresserService.findOne({
    where: { hairdresser_id: hairdresserId, hairstyle_id: hairstyle.id, is_active: true },
  });
  if (service) return { price: service.price, duration: service.duration };

  const menuSize = await HairdresserService.count({ where: { hairdresser_id: hairdresserId, is_active: true } });
  if (menuSize > 0) return { error: 'Cette prestation n’est pas proposée par ce coiffeur.' };
  return { price: catalogPrice, duration: hairstyle.estimated_duration };
};

/**
 * GET /hairdressers/:id/availability?date=YYYY-MM-DD&hairstyle_id=...
 * Créneaux d'une journée pour la prestation choisie (durée de la carte du coiffeur).
 */
exports.availability = async (req, res) => {
  try {
    const { date, hairstyle_id } = req.query;
    if (!availability.isDateString(date)) return fail(res, 400, 'INVALID_DATE', 'Date invalide (format AAAA-MM-JJ).');

    const hairdresser = await Hairdresser.findOne({
      where: { id: req.params.id, registration_status: 'approved' },
      attributes: ['id'],
    });
    if (!hairdresser) return fail(res, 404, 'HAIRDRESSER_NOT_FOUND', 'Coiffeur introuvable.');

    let duration = parseDuration(req.query.duration) || 60;
    if (hairstyle_id) {
      const hairstyle = await Hairstyle.findByPk(hairstyle_id);
      if (!hairstyle) return fail(res, 404, 'HAIRSTYLE_NOT_FOUND', 'Coiffure introuvable.');
      const pricing = await exports.priceFor(hairdresser.id, hairstyle);
      if (pricing.error) return fail(res, 400, 'SERVICE_NOT_OFFERED', pricing.error);
      duration = Number(pricing.duration) || duration;
    }

    const day = await availability.getDaySlots(hairdresser.id, date, duration);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { ...day, duration, step: availability.SLOT_STEP_MIN } });
  } catch (error) {
    console.error('Availability error:', error);
    fail(res, 500, 'AVAILABILITY_ERROR', 'Impossible de charger les disponibilités.');
  }
};
