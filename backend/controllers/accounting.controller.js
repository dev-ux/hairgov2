// Comptabilité du coiffeur sur une période :
// - recettes des rendez-vous terminés via l'app (automatique),
// - commissions Scizz prélevées sur le solde (automatique),
// - recettes hors app et dépenses saisies par le coiffeur.
const { Op } = require('sequelize');
const { Hairdresser, Booking, Hairstyle, BalanceTransaction, AccountEntry } = require('../models');

const INCOME_CATEGORIES = ['service', 'product_sale', 'tip', 'other_income'];
const EXPENSE_CATEGORIES = ['supplies', 'rent', 'transport', 'equipment', 'staff', 'utilities', 'phone', 'other_expense'];
const PAYMENT_METHODS = ['cash', 'wave', 'orange_money', 'mtn_money', 'moov_money', 'card', 'other'];
const MAX_AMOUNT = 100000000; // FCFA
const MAX_RANGE_DAYS = 400;

const fail = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return ymd(d);
};

const ownHairdresser = (userId) => Hairdresser.findOne({ where: { user_id: userId }, attributes: ['id'] });

/** Période demandée (from / to inclus) ; par défaut le mois en cours */
const parsePeriod = (query) => {
  const today = ymd(Date.now());
  const from = isDate(query.from) ? query.from : `${today.slice(0, 7)}-01`;
  const to = isDate(query.to) ? query.to : today;
  if (to < from) return { error: 'La date de fin doit être après la date de début.' };
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
  if (days > MAX_RANGE_DAYS) return { error: `Période trop longue (${MAX_RANGE_DAYS} jours au maximum).` };
  return { from, to, days, start: new Date(`${from}T00:00:00Z`), end: new Date(`${addDays(to, 1)}T00:00:00Z`) };
};

const serializeEntry = (e) => ({
  id: e.id,
  source: 'manual',
  kind: e.kind,
  amount: e.amount,
  category: e.category,
  label: e.label || null,
  payment_method: e.payment_method,
  entry_date: e.entry_date,
  editable: true,
});

/** Toutes les lignes de la période : saisies, rendez-vous terminés, commissions */
const collectLines = async (hairdresserId, period) => {
  const [entries, bookings, deductions, refunds] = await Promise.all([
    AccountEntry.findAll({
      where: { hairdresser_id: hairdresserId, entry_date: { [Op.between]: [period.from, period.to] } },
    }),
    Booking.findAll({
      where: {
        hairdresser_id: hairdresserId,
        status: 'completed',
        [Op.or]: [
          { completed_at: { [Op.gte]: period.start, [Op.lt]: period.end } },
          { completed_at: null, scheduled_time: { [Op.gte]: period.start, [Op.lt]: period.end } },
        ],
      },
      attributes: ['id', 'client_name', 'client_price', 'travel_fee', 'service_type', 'completed_at', 'scheduled_time', 'updated_at', 'loyalty_reward'],
      include: [{ model: Hairstyle, as: 'hairstyle', attributes: ['name'] }],
    }),
    BalanceTransaction.findAll({
      where: {
        hairdresser_id: hairdresserId,
        transaction_type: 'deduction',
        created_at: { [Op.gte]: period.start, [Op.lt]: period.end },
      },
      attributes: ['id', 'amount', 'description', 'created_at'],
    }),
    // Coupes offertes par la carte de fidélité, remboursées par Scizz sur le solde
    BalanceTransaction.findAll({
      where: {
        hairdresser_id: hairdresserId,
        transaction_type: 'bonus',
        created_at: { [Op.gte]: period.start, [Op.lt]: period.end },
      },
      attributes: ['id', 'amount', 'description', 'created_at'],
    }),
  ]);

  const lines = [
    ...entries.map(serializeEntry),
    ...bookings.map((b) => {
      const known = b.client_price !== null && b.client_price !== undefined;
      return {
        id: b.id,
        source: 'app',
        kind: 'income',
        amount: known ? Math.round(Number(b.client_price)) : 0,
        amount_unknown: !known,
        category: 'service',
        label: [b.hairstyle?.name, b.client_name, b.loyalty_reward ? 'coupe offerte' : null].filter(Boolean).join(' · ') || 'Rendez-vous Scizz',
        loyalty_reward: !!b.loyalty_reward,
        payment_method: null,
        travel_fee: Math.round(Number(b.travel_fee) || 0),
        service_type: b.service_type,
        entry_date: ymd(b.completed_at || b.scheduled_time || b.updated_at),
        editable: false,
      };
    }),
    ...deductions.map((t) => ({
      id: t.id,
      source: 'commission',
      kind: 'expense',
      amount: Math.round(Math.abs(Number(t.amount) || 0)),
      category: 'commission',
      label: 'Commission Scizz',
      payment_method: null,
      entry_date: ymd(t.created_at),
      editable: false,
    })),
    ...refunds.map((t) => ({
      id: t.id,
      source: 'scizz_refund',
      kind: 'income',
      amount: Math.round(Math.abs(Number(t.amount) || 0)),
      category: 'service',
      label: 'Coupe offerte remboursée par Scizz',
      payment_method: null,
      entry_date: ymd(t.created_at),
      editable: false,
    })),
  ];

  return lines.sort((a, b) => (a.entry_date < b.entry_date ? 1 : a.entry_date > b.entry_date ? -1 : 0));
};

const sumBy = (list, keyFn) => {
  const map = new Map();
  list.forEach((l) => map.set(keyFn(l), (map.get(keyFn(l)) || 0) + l.amount));
  return [...map.entries()].map(([key, total]) => ({ key, total })).sort((a, b) => b.total - a.total);
};

const summarize = (lines, period) => {
  const incomes = lines.filter((l) => l.kind === 'income');
  const expenses = lines.filter((l) => l.kind === 'expense' && l.source !== 'commission');
  const commissions = lines.filter((l) => l.source === 'commission');
  const total = (list) => list.reduce((s, l) => s + l.amount, 0);
  const app = incomes.filter((l) => l.source === 'app');
  const manual = incomes.filter((l) => l.source === 'manual');

  // Évolution : par jour jusqu'à 62 jours, par mois au-delà
  const byMonth = period.days > 62;
  const bucket = (date) => (byMonth ? date.slice(0, 7) : date);
  const series = new Map();
  if (byMonth) {
    for (let d = period.from.slice(0, 7); d <= period.to.slice(0, 7);) {
      series.set(d, { period: d, income: 0, expense: 0 });
      const [y, m] = d.split('-').map(Number);
      d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    }
  } else {
    for (let d = period.from; d <= period.to; d = addDays(d, 1)) series.set(d, { period: d, income: 0, expense: 0 });
  }
  lines.forEach((l) => {
    const point = series.get(bucket(l.entry_date));
    if (point) point[l.kind === 'income' ? 'income' : 'expense'] += l.amount;
  });

  const incomeTotal = total(incomes);
  const expenseTotal = total(expenses);
  const commissionTotal = total(commissions);
  return {
    from: period.from,
    to: period.to,
    income: {
      total: incomeTotal,
      // Rendez-vous Scizz, remboursements des coupes offertes compris (comptés dans le total, pas dans le nombre)
      app: {
        total: total(app) + total(incomes.filter((l) => l.source === 'scizz_refund')),
        count: app.length,
        unpriced: app.filter((l) => l.amount_unknown).length,
      },
      manual: { total: total(manual), count: manual.length },
      by_category: sumBy(incomes, (l) => l.category).map(({ key, total: t }) => ({ category: key, total: t })),
    },
    expenses: {
      total: expenseTotal,
      count: expenses.length,
      by_category: sumBy(expenses, (l) => l.category).map(({ key, total: t }) => ({ category: key, total: t })),
    },
    commissions: { total: commissionTotal, count: commissions.length },
    net: incomeTotal - expenseTotal - commissionTotal,
    by_payment_method: sumBy(manual, (l) => l.payment_method).map(({ key, total: t }) => ({ method: key, total: t })),
    series: { unit: byMonth ? 'month' : 'day', points: [...series.values()] },
  };
};

/** GET /hairdressers/me/accounting?from=YYYY-MM-DD&to=YYYY-MM-DD */
exports.overview = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const period = parsePeriod(req.query);
    if (period.error) return fail(res, 400, 'INVALID_PERIOD', period.error);
    const lines = await collectLines(hairdresser.id, period);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { summary: summarize(lines, period), lines } });
  } catch (error) {
    console.error('Accounting overview error:', error);
    fail(res, 500, 'ACCOUNTING_ERROR', 'Impossible de charger votre comptabilité.');
  }
};

/** Valide une saisie ; renvoie { values } ou { error } */
const parseEntry = (body, partial = false) => {
  const values = {};
  if (!partial || body.kind !== undefined) {
    if (body.kind !== 'income' && body.kind !== 'expense') return { error: 'Choisissez « Recette » ou « Dépense ».' };
    values.kind = body.kind;
  }
  if (!partial || body.amount !== undefined) {
    const amount = Number(body.amount);
    if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) return { error: 'Indiquez un montant valide en FCFA.' };
    values.amount = amount;
  }
  if (!partial || body.category !== undefined) {
    const allowed = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
    if (!allowed.includes(body.category)) return { error: 'Catégorie invalide.' };
    values.category = body.category;
  }
  if (!partial || body.payment_method !== undefined) {
    const method = body.payment_method ?? 'cash';
    if (!PAYMENT_METHODS.includes(method)) return { error: 'Moyen de paiement invalide.' };
    values.payment_method = method;
  }
  if (!partial || body.entry_date !== undefined) {
    const date = body.entry_date ?? ymd(Date.now());
    if (!isDate(date)) return { error: 'Date invalide.' };
    if (date > addDays(ymd(Date.now()), 1)) return { error: 'La date ne peut pas être dans le futur.' };
    values.entry_date = date;
  }
  if (body.label !== undefined) {
    values.label = typeof body.label === 'string' ? body.label.replace(/\s+/g, ' ').trim().slice(0, 120) || null : null;
  }
  return { values };
};

const categoryMatchesKind = (kind, category) =>
  kind === 'income' ? INCOME_CATEGORIES.includes(category) : EXPENSE_CATEGORIES.includes(category);

/** POST /hairdressers/me/accounting/entries */
exports.create = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const parsed = parseEntry(req.body || {});
    if (parsed.error) return fail(res, 400, 'INVALID_ENTRY', parsed.error);
    if (!categoryMatchesKind(parsed.values.kind, parsed.values.category)) {
      return fail(res, 400, 'INVALID_ENTRY', 'Cette catégorie ne correspond pas au type choisi.');
    }
    const entry = await AccountEntry.create({ ...parsed.values, hairdresser_id: hairdresser.id });
    res.status(201).json({ success: true, data: serializeEntry(entry) });
  } catch (error) {
    console.error('Accounting create error:', error);
    fail(res, 500, 'ACCOUNTING_ERROR', 'Impossible d’enregistrer cette opération.');
  }
};

/** PUT /hairdressers/me/accounting/entries/:entryId */
exports.update = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const entry = await AccountEntry.findOne({ where: { id: req.params.entryId, hairdresser_id: hairdresser.id } });
    if (!entry) return fail(res, 404, 'ENTRY_NOT_FOUND', 'Opération introuvable.');
    const parsed = parseEntry(req.body || {}, true);
    if (parsed.error) return fail(res, 400, 'INVALID_ENTRY', parsed.error);
    const kind = parsed.values.kind ?? entry.kind;
    const category = parsed.values.category ?? entry.category;
    if (!categoryMatchesKind(kind, category)) {
      return fail(res, 400, 'INVALID_ENTRY', 'Cette catégorie ne correspond pas au type choisi.');
    }
    await entry.update(parsed.values);
    res.json({ success: true, data: serializeEntry(entry) });
  } catch (error) {
    console.error('Accounting update error:', error);
    fail(res, 500, 'ACCOUNTING_ERROR', 'Impossible de modifier cette opération.');
  }
};

/** DELETE /hairdressers/me/accounting/entries/:entryId */
exports.remove = async (req, res) => {
  try {
    const hairdresser = await ownHairdresser(req.userId);
    if (!hairdresser) return fail(res, 403, 'NOT_HAIRDRESSER', 'Réservé aux coiffeurs.');
    const deleted = await AccountEntry.destroy({ where: { id: req.params.entryId, hairdresser_id: hairdresser.id } });
    if (!deleted) return fail(res, 404, 'ENTRY_NOT_FOUND', 'Opération introuvable.');
    res.json({ success: true });
  } catch (error) {
    console.error('Accounting delete error:', error);
    fail(res, 500, 'ACCOUNTING_ERROR', 'Impossible de supprimer cette opération.');
  }
};
