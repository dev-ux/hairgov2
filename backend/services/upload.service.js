// services/upload.service.js
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const cloudinary = require('cloudinary').v2;

// Stockage durable des photos : Cloudinary si configuré (CLOUDINARY_URL, ou CLOUDINARY_CLOUD_NAME +
// CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET). Sinon, disque local (effacé à chaque déploiement Render).
const cloudinaryConfigured = () =>
  !!(process.env.CLOUDINARY_URL ||
    (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET));

if (!process.env.CLOUDINARY_URL && cloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Les pièces d'identité ne doivent jamais être publiques : elles restent hors de Cloudinary
const PRIVATE_FOLDERS = new Set(['id_cards']);

const uploadToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `scizz/${folder}`,
        resource_type: 'image',
        // Taille raisonnable pour le mobile, format et qualité optimisés à la livraison
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });

/**
 * Upload un fichier localement
 */
const uploadFile = async (file, folder = 'uploads') => {
  try {
    const fileExtension = path.extname(file.originalname);
    const uploadDir = path.join(__dirname, '../public/uploads');
    
    // Créer le dossier s'il n'existe pas
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    // Gérer les différents formats de fichiers
    let fileBuffer;
    if (file.buffer) {
      // Fichier venant de multer avec buffer
      fileBuffer = file.buffer;
    } else if (file.data) {
      // Fichier venant d'Express file upload
      fileBuffer = file.data;
    } else {
      throw new Error('Format de fichier non supporté');
    }
    
    if (cloudinaryConfigured() && !PRIVATE_FOLDERS.has(folder)) {
      const result = await uploadToCloudinary(fileBuffer, folder);
      console.log(`☁️ Photo envoyée sur Cloudinary: ${result.public_id}`);
      return {
        url: result.secure_url,
        key: result.public_id,
        name: file.originalname,
        size: result.bytes,
        type: file.mimetype
      };
    }

    // Générer un nom de fichier unique
    const fileName = `${folder}-${Date.now()}-${uuidv4()}${fileExtension}`;
    const localPath = path.join(uploadDir, fileName);
    
    // Écrire le fichier localement
    fs.writeFileSync(localPath, fileBuffer);
    
    // Construire l'URL du fichier
    const baseUrl = process.env.NODE_ENV === 'production' 
      ? 'https://hairgov2.onrender.com' 
      : 'http://localhost:10000';
    const fileUrl = `${baseUrl}/uploads/${fileName}`;
    
    console.log(`💾 Fichier uploadé localement: ${fileName}`);
    
    return {
      url: fileUrl,
      key: fileName,
      name: file.originalname,
      size: file.size || fileBuffer.length,
      type: file.mimetype
    };
  } catch (error) {
    console.error('Error uploading file locally:', error);
    throw error;
  }
};

/**
 * Supprimer un fichier localement
 */
const deleteFile = async (fileUrl) => {
  try {
    if (!fileUrl) return;

    // Photo hébergée sur Cloudinary : .../upload/v123/scizz/salons/abc.jpg -> scizz/salons/abc
    if (fileUrl.includes('res.cloudinary.com') && cloudinaryConfigured()) {
      const match = fileUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-z0-9]+$/i);
      if (match) await cloudinary.uploader.destroy(match[1]);
      return true;
    }
    
    // Extraire le nom du fichier de l'URL
    const fileName = fileUrl.split('/').pop();
    if (!fileName) return;
    
    const filePath = path.join(__dirname, '../public/uploads', fileName);
    
    // Supprimer le fichier s'il existe
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`🗑️ Fichier supprimé: ${fileName}`);
    }
    
    return true;
  } catch (error) {
    console.error('Error deleting file locally:', error);
    throw error;
  }
};

/**
 * Upload multiple files
 */
const uploadMultipleFiles = async (files, folder = 'uploads') => {
  const uploadPromises = files.map(file => uploadFile(file, folder));
  return Promise.all(uploadPromises);
};

module.exports = {
  cloudinaryConfigured,
  uploadFile,
  deleteFile,
  uploadMultipleFiles
};