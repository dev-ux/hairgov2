// Retire des salons les photos enregistrées sur le disque du serveur qui n'existent plus.
// Avant Cloudinary, les photos allaient dans public/uploads, que Render vide à chaque déploiement :
// les adresses restaient en base et l'app affichait des cases vides.
const fs = require('fs');
const path = require('path');

const UPLOADS_DIR = path.join(__dirname, '../public/uploads');

/** Chemin local d'une photo servie par ce serveur (/uploads/...), sinon null */
const localUploadPath = (url) => {
  if (typeof url !== 'string' || url.includes('res.cloudinary.com')) return null;
  const match = url.match(/\/uploads\/([^?#]+)$/);
  if (!match) return null;
  const file = path.normalize(decodeURIComponent(match[1]));
  if (file.startsWith('..') || path.isAbsolute(file)) return null;
  return path.join(UPLOADS_DIR, file);
};

const isLost = (url) => {
  const local = localUploadPath(url);
  return !!local && !fs.existsSync(local);
};

const pruneLostSalonPhotos = async (Salon) => {
  const salons = await Salon.findAll({ attributes: ['id', 'photos'] });
  let removed = 0;
  for (const salon of salons) {
    const photos = Array.isArray(salon.photos) ? salon.photos : [];
    const kept = photos.filter((url) => !isLost(url));
    if (kept.length !== photos.length) {
      removed += photos.length - kept.length;
      await salon.update({ photos: kept });
    }
  }
  if (removed) console.log(`🧹 ${removed} photo(s) de salon introuvable(s) retirée(s)`);
  return removed;
};

module.exports = { pruneLostSalonPhotos, isLost };
