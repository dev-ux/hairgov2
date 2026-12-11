// models/index.js - VERSION RENDER ✅ DEFINITIVE
require('dotenv').config();
const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

// 🔍 Debug Environment
console.log('🔍 Debug - Environment variables:');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('DATABASE_URL:', process.env.DATABASE_URL ? 'SET' : 'NOT SET');

// ✅ SOLUTION DEFINITIVE : Vérification + bypass Render fake URL
let sequelize;

if (process.env.NODE_ENV === 'production') {
  // Render envoie parfois "hairgo-db connectionString" → on utilise les vraies vars DB
  // Retire les espaces et les marqueurs de collage du terminal (ESC[200~ / ESC[201~)
  const dbUrl = (process.env.DATABASE_URL || '').replace(/\x1b\[20[01]~/g, '').trim();
  
  if (dbUrl && !dbUrl.includes('connectionString') && /^postgres(ql)?:\/\//.test(dbUrl)) {
    // URL PostgreSQL valide → Sequelize standard
    sequelize = new Sequelize(dbUrl, {
      dialect: 'postgres',
      dialectOptions: {
        ssl: { 
          require: true, 
          rejectUnauthorized: false 
        }
      },
      logging: false,
      pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
      },
      define: {
        timestamps: true,
        underscored: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
      }
    });
  } else {
    // Render fake URL ou vars manquantes → utilise les vraies vars individuelles
    console.log('🔧 Using individual DB vars (Render fix)');
    sequelize = new Sequelize({
      dialect: 'postgres',
      host: process.env.DB_HOST || process.env.PGHOST,
      port: parseInt(process.env.DB_PORT || process.env.PGPORT || '5432'),
      database: process.env.DB_NAME || process.env.PGDATABASE,
      username: process.env.DB_USER || process.env.PGUSER,
      password: process.env.DB_PASSWORD || process.env.PGPASSWORD,
      dialectOptions: {
        ssl: { 
          require: true, 
          rejectUnauthorized: false 
        }
      },
      logging: false,
      pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
      },
      define: {
        timestamps: true,
        underscored: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
      }
    });
  }
} else {
  // Local SQLite
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: './database.sqlite',
    logging: console.log,
    define: {
      timestamps: true,
      underscored: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    }
  });
}


// Test connexion au démarrage
sequelize.authenticate()
  .then(() => console.log(' Database connected successfully'))
  .catch(err => {
    console.error(' Database connection failed:', err.message);
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  });

// ==========================================
// MODELE USER
// ==========================================
const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  email: {
    type: DataTypes.STRING(255),
    unique: true,
    allowNull: true,
    validate: { isEmail: true }
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: false,
    unique: true,
    validate: { is: /^\+[1-9]\d{1,14}$/ }
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  user_type: {
    type: DataTypes.ENUM('client', 'hairdresser', 'admin'),
    allowNull: false
  },
  full_name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  profile_photo: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  is_verified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  fcm_token: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
  hooks: {
    beforeCreate: async (user) => {
      if (user.password_hash) {
        user.password_hash = await bcrypt.hash(user.password_hash, 10);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password_hash')) {
        user.password_hash = await bcrypt.hash(user.password_hash, 10);
      }
    }
  }
});

User.prototype.validatePassword = async function(password) {
  return await bcrypt.compare(password, this.password_hash);
};

User.prototype.toJSON = function() {
  const values = { ...this.get() };
  delete values.password_hash;
  return values;
};

// ==========================================
// MODELE HAIRDRESSER
// ==========================================
const Hairdresser = sequelize.define('Hairdresser', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true
  },
  profession: DataTypes.STRING(100),
  residential_address: DataTypes.TEXT,
  date_of_birth: DataTypes.DATEONLY,
  id_card_number: DataTypes.STRING(50),
  id_card_photo: DataTypes.STRING(500),
  has_salon: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  education_level: DataTypes.STRING(50),
  registration_status: {
    type: DataTypes.ENUM('pending', 'approved', 'rejected'),
    defaultValue: 'pending'
  },
  balance: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0.00
  },
  total_earnings: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0.00
  },
  average_rating: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 0.00
  },
  total_jobs: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  is_available: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  current_job_id: DataTypes.UUID,
  latitude: DataTypes.DECIMAL(10, 8),
  longitude: DataTypes.DECIMAL(11, 8),
  // Déplacement à domicile : proposé ou non, et frais de déplacement en FCFA
  offers_home_service: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  home_service_fee: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  // Communes desservies et frais de déplacement de chacune : [{ id, name, fee }]
  // Liste vide : les frais home_service_fee s'appliquent partout.
  home_service_zones: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const value = this.getDataValue('home_service_zones');
      if (!value) return [];
      try {
        const list = JSON.parse(value);
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    set(value) {
      this.setDataValue('home_service_zones', Array.isArray(value) && value.length ? JSON.stringify(value) : null);
    }
  },
  // Carte de fidélité (10 tampons = 1 coupe offerte, remboursée par Scizz)
  loyalty_enabled: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'hairdressers',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE HAIRSTYLE
// ==========================================
const Hairstyle = sequelize.define('Hairstyle', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  description: DataTypes.TEXT,
  photo: DataTypes.STRING(500),
  estimated_duration: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  price: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  category: DataTypes.STRING(50),
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  // Prestation hors catalogue créée par un coiffeur : absente du catalogue public
  owner_hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'hairstyles',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE BOOKING
// ==========================================
const Booking = sequelize.define('Booking', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  client_id: DataTypes.UUID,
  client_name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  client_phone: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  hairstyle_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  service_type: {
    type: DataTypes.ENUM('home', 'salon'),
    allowNull: false
  },
  service_fee: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  client_price: DataTypes.DECIMAL(10, 2),
  status: {
    type: DataTypes.ENUM('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled'),
    defaultValue: 'pending'
  },
  location_address: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  latitude: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  longitude: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  estimated_duration: DataTypes.INTEGER,
  // Frais de déplacement inclus dans client_price pour une prestation à domicile
  travel_fee: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  scheduled_time: DataTypes.DATE,
  started_at: DataTypes.DATE,
  completed_at: DataTypes.DATE,
  cancelled_at: DataTypes.DATE,
  cancellation_reason: DataTypes.TEXT,
  extension_requested: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  extension_minutes: DataTypes.INTEGER,
  extension_approved: DataTypes.BOOLEAN,
  // Réservation faite par le client connecté (jeton vérifié) : seule à donner un tampon
  client_verified: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  // Coupe offerte par la carte de fidélité ; loyalty_value = montant remboursé au coiffeur par Scizz
  loyalty_reward: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  loyalty_value: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'bookings',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE RATING
// ==========================================
const Rating = sequelize.define('Rating', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  booking_id: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  client_id: DataTypes.UUID,
  rating: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 1, max: 5 }
  },
  comment: DataTypes.TEXT
}, {
  tableName: 'ratings',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE BALANCE TRANSACTION
// ==========================================
const BalanceTransaction = sequelize.define('BalanceTransaction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  transaction_type: {
    type: DataTypes.ENUM('recharge', 'deduction', 'bonus', 'refund'),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  balance_before: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  balance_after: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  booking_id: DataTypes.UUID,
  description: DataTypes.TEXT,
  approved_by: DataTypes.UUID,
  status: {
    type: DataTypes.ENUM('pending', 'approved', 'rejected'),
    defaultValue: 'pending'
  }
}, {
  tableName: 'balance_transactions',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: false
});

// ==========================================
// MODELE NOTIFICATION
// ==========================================
const Notification = sequelize.define('Notification', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  body: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  type: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  data: {
    type: DataTypes.TEXT,
    defaultValue: '{}',
    get() {
      const value = this.getDataValue('data');
      return value ? JSON.parse(value) : {};
    },
    set(value) {
      this.setDataValue('data', JSON.stringify(value || {}));
    }
  },
  is_read: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  sent_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'notifications',
  timestamps: false
});

// ==========================================
// MODELE COMPLAINT
// ==========================================
const Complaint = sequelize.define('Complaint', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: DataTypes.UUID,
  booking_id: DataTypes.UUID,
  subject: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('open', 'in_progress', 'resolved', 'closed'),
    defaultValue: 'open'
  },
  resolved_by: DataTypes.UUID,
  resolution_notes: DataTypes.TEXT,
  resolved_at: DataTypes.DATE
}, {
  tableName: 'complaints',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE SALON_PHOTO
// ==========================================
const SalonPhoto = sequelize.define('SalonPhoto', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  salon_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'salons',
      key: 'id'
    }
  },
  url: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  is_primary: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  order: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  }
}, {
  tableName: 'salon_photos',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE SALON
// ==========================================
const Salon = sequelize.define('Salon', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'hairdressers',
      key: 'id'
    }
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  latitude: {
    type: DataTypes.DECIMAL(10, 8),
    allowNull: false
  },
  longitude: {
    type: DataTypes.DECIMAL(11, 8),
    allowNull: false
  },
  photos: {
    type: DataTypes.TEXT,
    defaultValue: '[]',
    get() {
      const value = this.getDataValue('photos');
      return value ? JSON.parse(value) : [];
    },
    set(value) {
      this.setDataValue('photos', JSON.stringify(value || []));
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  // Horaires d'ouverture : { mon: { open: '09:00', close: '19:00' } | null, ... }
  business_hours: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const value = this.getDataValue('business_hours');
      if (!value) return null;
      try { return JSON.parse(value); } catch { return null; }
    },
    set(value) {
      if (value === undefined || value === null || value === '') {
        this.setDataValue('business_hours', null);
        return;
      }
      this.setDataValue('business_hours', typeof value === 'string' ? value : JSON.stringify(value));
    }
  },
  is_validated: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'salons',
  timestamps: true,
  underscored: true
});

// ==========================================
// MODELE TREND_HAIRSTYLE
// ==========================================
const TrendHairstyle = sequelize.define('TrendHairstyle', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  hairstyle_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'hairstyles',
      key: 'id'
    },
    onUpdate: 'CASCADE',
    onDelete: 'CASCADE'
  },
  trending_score: {
    type: DataTypes.DECIMAL(3, 2),
    allowNull: false,
    defaultValue: 0.0,
    comment: 'Score de tendance (0.00 à 5.00)'
  },
  category: {
    type: DataTypes.ENUM('Homme', 'Femme', 'Mixte', 'Enfant'),
    allowNull: false,
    defaultValue: 'Mixte'
  },
  difficulty: {
    type: DataTypes.ENUM('facile', 'moyen', 'difficile'),
    allowNull: false,
    defaultValue: 'moyen'
  },
  duration_minutes: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'Durée estimée en minutes'
  },
  price_range: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: 'Gamme de prix (ex: 30-50€)'
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    comment: 'Indique si la tendance est active'
  },
  start_date: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'Date de début de la tendance'
  },
  end_date: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'Date de fin de la tendance'
  },
  added_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
    comment: 'Admin qui a ajouté cette tendance'
  }
}, {
  tableName: 'trend_hairstyles',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

// ==========================================
// PRESTATIONS D'UN COIFFEUR (sa carte : prix et durée par coiffure)
// ==========================================
const HairdresserService = sequelize.define('HairdresserService', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  hairstyle_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  // Prix en FCFA
  price: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  // Durée en minutes
  duration: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'hairdresser_services',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['hairdresser_id', 'hairstyle_id'] }]
});

// ==========================================
// COMPTABILITÉ DU COIFFEUR : recettes hors app et dépenses saisies à la main
// (les rendez-vous terminés et les commissions sont repris automatiquement)
// ==========================================
const AccountEntry = sequelize.define('AccountEntry', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  kind: {
    type: DataTypes.ENUM('income', 'expense'),
    allowNull: false
  },
  // Montant en FCFA, toujours positif
  amount: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  category: {
    type: DataTypes.STRING(40),
    allowNull: false
  },
  label: DataTypes.STRING(120),
  payment_method: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'cash'
  },
  entry_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  }
}, {
  tableName: 'account_entries',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['hairdresser_id', 'entry_date'] }]
});

// ==========================================
// RELATIONS
// ==========================================
User.hasOne(Hairdresser, { foreignKey: 'user_id', as: 'hairdresserProfile' });
Hairdresser.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Hairdresser.belongsToMany(Hairstyle, { 
  through: 'hairdresser_hairstyles', 
  foreignKey: 'hairdresser_id',
  as: 'hairstyles' 
});
Hairstyle.belongsToMany(Hairdresser, { 
  through: 'hairdresser_hairstyles', 
  foreignKey: 'hairstyle_id',
  as: 'hairdressers' 
});

Hairdresser.hasMany(HairdresserService, { foreignKey: 'hairdresser_id', as: 'services' });
Hairdresser.hasMany(AccountEntry, { foreignKey: 'hairdresser_id', as: 'accountEntries' });

// ==========================================
// FIDÉLITÉ : une carte par client et par coiffeur
// ==========================================
const LoyaltyCard = sequelize.define('LoyaltyCard', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  client_id: { type: DataTypes.UUID, allowNull: false },
  hairdresser_id: { type: DataTypes.UUID, allowNull: false },
  // Tampons de la carte en cours (0 à 9)
  stamps: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // Coupes offertes gagnées et pas encore utilisées
  rewards_available: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  total_stamps: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  rewards_used: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
  tableName: 'loyalty_cards',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['client_id', 'hairdresser_id'] }]
});

// Historique de la carte : chaque tampon et chaque coupe offerte, avec sa justification
const LoyaltyEvent = sequelize.define('LoyaltyEvent', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  card_id: { type: DataTypes.UUID, allowNull: false },
  booking_id: { type: DataTypes.UUID, allowNull: true },
  // visit : coupe terminée ; referral : parrainage ; reward_used / reward_released : coupe offerte réservée / rendue
  kind: { type: DataTypes.STRING(20), allowNull: false },
  stamps_delta: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // Prix payé pour la prestation (hors déplacement) : plafond du remboursement de la coupe offerte
  amount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
  tableName: 'loyalty_events',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [{ fields: ['card_id'] }, { unique: true, fields: ['booking_id', 'kind'] }]
});

LoyaltyCard.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
LoyaltyCard.belongsTo(User, { foreignKey: 'client_id', as: 'client' });
LoyaltyCard.hasMany(LoyaltyEvent, { foreignKey: 'card_id', as: 'events' });
LoyaltyEvent.belongsTo(LoyaltyCard, { foreignKey: 'card_id', as: 'card' });
HairdresserService.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
HairdresserService.belongsTo(Hairstyle, { foreignKey: 'hairstyle_id', as: 'hairstyle' });

Booking.belongsTo(User, { foreignKey: 'client_id', as: 'client' });
Booking.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
Booking.belongsTo(Hairstyle, { foreignKey: 'hairstyle_id', as: 'hairstyle' });

Hairdresser.hasMany(Booking, { foreignKey: 'hairdresser_id', as: 'bookings' });
User.hasMany(Booking, { foreignKey: 'client_id', as: 'bookings' });

Rating.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });
Rating.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
Rating.belongsTo(User, { foreignKey: 'client_id', as: 'client' });

Hairdresser.hasMany(Rating, { foreignKey: 'hairdresser_id', as: 'ratings' });
Booking.hasOne(Rating, { foreignKey: 'booking_id', as: 'rating' });

BalanceTransaction.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
BalanceTransaction.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });

Hairdresser.hasMany(BalanceTransaction, { foreignKey: 'hairdresser_id', as: 'transactions' });

Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });

Complaint.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Complaint.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });
User.hasMany(Complaint, { foreignKey: 'user_id', as: 'complaints' });

Salon.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });
Hairdresser.hasOne(Salon, { foreignKey: 'hairdresser_id', as: 'salon' });

// Relations pour TrendHairstyle
TrendHairstyle.belongsTo(Hairstyle, { foreignKey: 'hairstyle_id', as: 'hairstyle' });
Hairstyle.hasMany(TrendHairstyle, { foreignKey: 'hairstyle_id', as: 'trends' });
TrendHairstyle.belongsTo(User, { foreignKey: 'added_by', as: 'addedBy' });
User.hasMany(TrendHairstyle, { foreignKey: 'added_by', as: 'addedTrends' });

// ==========================================
// Modèles de favoris séparés
// ==========================================

// Favoris de coiffeurs
const FavoriteHairdresser = sequelize.define('FavoriteHairdresser', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  client_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  hairdresser_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'hairdressers',
      key: 'id'
    }
  },
  is_favorite: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'favorites_hairdresser',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      unique: true,
      fields: ['client_id', 'hairdresser_id']
    }
  ]
});

// Favoris de salons
const FavoriteSalon = sequelize.define('FavoriteSalon', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  client_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  salon_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'salons',
      key: 'id'
    }
  },
  is_favorite: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'favorites_salon',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      unique: true,
      fields: ['client_id', 'salon_id']
    }
  ]
});

// Favoris de coiffures
const FavoriteHairstyle = sequelize.define('FavoriteHairstyle', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  client_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  hairstyle_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'hairstyles',
      key: 'id'
    }
  },
  is_favorite: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'favorites_hairstyle',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      unique: true,
      fields: ['client_id', 'hairstyle_id']
    }
  ]
});

// Associations pour les favoris de coiffeurs
User.hasMany(FavoriteHairdresser, { foreignKey: 'client_id', as: 'hairdresserFavorites' });
Hairdresser.hasMany(FavoriteHairdresser, { foreignKey: 'hairdresser_id', as: 'favoritedByClients' });
FavoriteHairdresser.belongsTo(User, { foreignKey: 'client_id', as: 'client' });
FavoriteHairdresser.belongsTo(Hairdresser, { foreignKey: 'hairdresser_id', as: 'hairdresser' });

// Associations pour les favoris de salons
User.hasMany(FavoriteSalon, { foreignKey: 'client_id', as: 'salonFavorites' });
Salon.hasMany(FavoriteSalon, { foreignKey: 'salon_id', as: 'favoritedByClients' });
FavoriteSalon.belongsTo(User, { foreignKey: 'client_id', as: 'client' });
FavoriteSalon.belongsTo(Salon, { foreignKey: 'salon_id', as: 'salon' });

// Associations pour les favoris de coiffures
User.hasMany(FavoriteHairstyle, { foreignKey: 'client_id', as: 'hairstyleFavorites' });
Hairstyle.hasMany(FavoriteHairstyle, { foreignKey: 'hairstyle_id', as: 'favoritedByClients' });
FavoriteHairstyle.belongsTo(User, { foreignKey: 'client_id', as: 'client' });
FavoriteHairstyle.belongsTo(Hairstyle, { foreignKey: 'hairstyle_id', as: 'hairstyle' });

// ==========================================
// EXPORTS
// ==========================================
console.log('🔍 Models exportés:', Object.keys({
  sequelize,
  Sequelize,
  User,
  Hairdresser,
  Hairstyle,
  Booking,
  Rating,
  BalanceTransaction,
  Notification,
  Complaint,
  Salon,
  SalonPhoto,
  TrendHairstyle,
  FavoriteHairdresser,
  FavoriteSalon,
  FavoriteHairstyle
}));

module.exports = {
  sequelize,      // ✅ L'UNIQUE instance
  Sequelize,
  User,
  Hairdresser,
  Hairstyle,
  Booking,
  Rating,
  BalanceTransaction,
  Notification,
  Complaint,
  Salon,
  SalonPhoto,
  TrendHairstyle,
  FavoriteHairdresser,
  FavoriteSalon,
  FavoriteHairstyle,
  HairdresserService,
  AccountEntry,
  LoyaltyCard,
  LoyaltyEvent
};
