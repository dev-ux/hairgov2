/** Prix d'une réservation en FCFA ; « Prix à confirmer » si le coiffeur n'a pas publié de tarif. */
export const formatBookingPrice = (value: unknown) => {
  const n = typeof value === 'string' ? parseFloat(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n > 0 ? `${Math.round(n).toLocaleString('fr-FR')} FCFA` : 'Prix à confirmer';
};
