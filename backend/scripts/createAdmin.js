// Crée ou met à jour un compte administrateur.
// Le mot de passe n'est jamais écrit dans le code : il est lu dans ADMIN_PASSWORD.
//
// Sur Render (onglet Shell du service) :
//   ADMIN_EMAIL=contact@kobinatech.com ADMIN_PASSWORD='VotreMotDePasse' node scripts/createAdmin.js
//
// Variables : ADMIN_EMAIL, ADMIN_PASSWORD (requis), ADMIN_NAME, ADMIN_PHONE (optionnels)
const { sequelize, User } = require('../models');

const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
// Retire les marqueurs de collage du terminal si le mot de passe a été collé
const password = (process.env.ADMIN_PASSWORD || '').replace(/\x1b\[20[01]~/g, '').replace(/[\r\n]+$/, '');
const fullName = process.env.ADMIN_NAME || 'Administrateur Scizz';
// Le téléphone est obligatoire en base : numéro technique par défaut
const phone = process.env.ADMIN_PHONE || '+99900000000001';

const fail = (msg) => {
  console.error(`✖ ${msg}`);
  process.exit(1);
};

async function run() {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('ADMIN_EMAIL manquant ou invalide.');
  if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    fail('ADMIN_PASSWORD doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.');
  }

  await sequelize.authenticate();

  const existing = await User.findOne({
    where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), email),
  });

  if (existing) {
    if (existing.user_type !== 'admin') {
      fail(`Un compte ${existing.user_type} utilise déjà ${email}. Choisissez une autre adresse.`);
    }
    existing.password_hash = password; // haché par le hook beforeUpdate
    existing.is_active = true;
    existing.is_verified = true;
    await existing.save();
    console.log(`✔ Mot de passe de l'administrateur ${email} mis à jour.`);
  } else {
    await User.create({
      full_name: fullName,
      email,
      phone,
      password_hash: password, // haché par le hook beforeCreate
      user_type: 'admin',
      is_active: true,
      is_verified: true,
    });
    console.log(`✔ Administrateur ${email} créé.`);
  }

  await sequelize.close();
  process.exit(0);
}

run().catch((error) => fail(`Erreur : ${error.message}`));
