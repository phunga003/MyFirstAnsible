/**
 * NexusCloud User Service
 * Complete user profile management
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Pool } = require('pg');
const redis = require('redis');
const jwt = require('jsonwebtoken');
const amqp = require('amqplib');
const { body, validationResult, param, query } = require('express-validator');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3002;

const JWT_SECRET = process.env.JWT_SECRET || 'nexuscloud-super-secret-key-2024';

// Middleware
app.use(helmet());
app.use(cors({ origin: '*' }));
app.use(morgan('combined'));
app.use(express.json());

// File upload config - store avatars
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = '/tmp/uploads/avatars';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${req.userId}-${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) {
      return cb(null, true);
    }
    cb(new Error('Invalid file type'));
  }
});

// Database connection
const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'nexuscloud',
  user: process.env.DB_USER || 'nexus',
  password: process.env.DB_PASSWORD || 'nexus123',
  max: 20,
});

// Redis client
let redisClient;
(async () => {
  redisClient = redis.createClient({
    url: process.env.REDIS_URL || 'redis://redis:6379'
  });
  redisClient.on('error', (err) => console.log('Redis Client Error', err));
  await redisClient.connect().catch(console.error);
})();

// RabbitMQ connection
let rabbitChannel;
(async () => {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://rabbitmq:5672');
    rabbitChannel = await conn.createChannel();
    await rabbitChannel.assertExchange('nexuscloud.events', 'topic', { durable: true });
    console.log('RabbitMQ connected');
  } catch (error) {
    console.log('RabbitMQ connection failed:', error.message);
  }
})();

// Initialize database
async function initDatabase() {
  const createProfilesTable = `
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id UUID PRIMARY KEY,
      bio TEXT,
      company VARCHAR(255),
      job_title VARCHAR(255),
      location VARCHAR(255),
      website VARCHAR(500),
      avatar_url VARCHAR(500),
      phone VARCHAR(50),
      timezone VARCHAR(100) DEFAULT 'UTC',
      language VARCHAR(10) DEFAULT 'en',
      preferences JSONB DEFAULT '{}',
      metadata JSONB DEFAULT '{}',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createTeamsTable = `
    CREATE TABLE IF NOT EXISTS teams (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(255) NOT NULL,
      description TEXT,
      owner_id UUID NOT NULL,
      settings JSONB DEFAULT '{}',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createTeamMembersTable = `
    CREATE TABLE IF NOT EXISTS team_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
      user_id UUID NOT NULL,
      role VARCHAR(50) DEFAULT 'member',
      joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createActivityLogTable = `
    CREATE TABLE IF NOT EXISTS activity_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL,
      action VARCHAR(255) NOT NULL,
      resource_type VARCHAR(100),
      resource_id VARCHAR(255),
      details JSONB,
      ip_address VARCHAR(45),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  try {
    await pool.query(createProfilesTable);
    await pool.query(createTeamsTable);
    await pool.query(createTeamMembersTable);
    await pool.query(createActivityLogTable);
    console.log('Database tables initialized');
  } catch (error) {
    console.error('Database initialization error:', error);
  }
}

// Auth middleware
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    req.userId = decoded.userId;
    req.userEmail = decoded.email;
    req.userRole = decoded.role;

    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Log activity
const logActivity = async (userId, action, resourceType, resourceId, details, ip) => {
  try {
    await pool.query(
      `INSERT INTO activity_log (user_id, action, resource_type, resource_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, action, resourceType, resourceId, JSON.stringify(details), ip]
    );

    // Publish event
    if (rabbitChannel) {
      rabbitChannel.publish(
        'nexuscloud.events',
        'user.activity',
        Buffer.from(JSON.stringify({ userId, action, resourceType, resourceId, timestamp: new Date() }))
      );
    }
  } catch (error) {
    console.error('Activity log error:', error);
  }
};

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'user-service', version: '1.0.0' });
});

// Get user profile
app.get('/profile', authenticate, async (req, res) => {
  try {
    // Check cache first
    if (redisClient?.isReady) {
      const cached = await redisClient.get(`profile:${req.userId}`);
      if (cached) {
        return res.json(JSON.parse(cached));
      }
    }

    const result = await pool.query(
      `SELECT p.*, u.email, u.first_name, u.last_name, u.role, u.created_at as user_created_at
       FROM user_profiles p
       RIGHT JOIN users u ON p.user_id = u.id
       WHERE u.id = $1`,
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const profile = result.rows[0];

    // Cache for 5 minutes
    if (redisClient?.isReady) {
      await redisClient.setEx(`profile:${req.userId}`, 300, JSON.stringify(profile));
    }

    res.json(profile);

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Update user profile
app.put('/profile', authenticate, [
  body('bio').optional().isLength({ max: 1000 }),
  body('company').optional().isLength({ max: 255 }),
  body('jobTitle').optional().isLength({ max: 255 }),
  body('location').optional().isLength({ max: 255 }),
  body('website').optional().isURL(),
  body('phone').optional().isLength({ max: 50 }),
  body('timezone').optional(),
  body('language').optional().isLength({ min: 2, max: 10 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { bio, company, jobTitle, location, website, phone, timezone, language, preferences } = req.body;

    // Upsert profile
    const result = await pool.query(
      `INSERT INTO user_profiles (user_id, bio, company, job_title, location, website, phone, timezone, language, preferences, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET
         bio = COALESCE($2, user_profiles.bio),
         company = COALESCE($3, user_profiles.company),
         job_title = COALESCE($4, user_profiles.job_title),
         location = COALESCE($5, user_profiles.location),
         website = COALESCE($6, user_profiles.website),
         phone = COALESCE($7, user_profiles.phone),
         timezone = COALESCE($8, user_profiles.timezone),
         language = COALESCE($9, user_profiles.language),
         preferences = COALESCE($10, user_profiles.preferences),
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [req.userId, bio, company, jobTitle, location, website, phone, timezone, language, preferences ? JSON.stringify(preferences) : null]
    );

    // Invalidate cache
    if (redisClient?.isReady) {
      await redisClient.del(`profile:${req.userId}`);
    }

    await logActivity(req.userId, 'profile.updated', 'profile', req.userId, { fields: Object.keys(req.body) }, req.ip);

    res.json({ message: 'Profile updated', profile: result.rows[0] });

  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Upload avatar
app.post('/profile/avatar', authenticate, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    await pool.query(
      `UPDATE user_profiles SET avatar_url = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
      [avatarUrl, req.userId]
    );

    // Invalidate cache
    if (redisClient?.isReady) {
      await redisClient.del(`profile:${req.userId}`);
    }

    await logActivity(req.userId, 'avatar.uploaded', 'profile', req.userId, { filename: req.file.filename }, req.ip);

    res.json({ message: 'Avatar uploaded', avatarUrl });

  } catch (error) {
    console.error('Avatar upload error:', error);
    res.status(500).json({ error: 'Failed to upload avatar' });
  }
});

// Get user by ID (public profile)
app.get('/users/:userId', [
  param('userId').isUUID()
], async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.role, u.created_at,
              p.bio, p.company, p.job_title, p.location, p.avatar_url
       FROM users u
       LEFT JOIN user_profiles p ON u.id = p.user_id
       WHERE u.id = $1 AND u.is_active = true`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// Search users
app.get('/users', authenticate, async (req, res) => {
  try {
    const { q, limit = 20, offset = 0 } = req.query;

    let query = `
      SELECT u.id, u.email, u.first_name, u.last_name, u.role,
             p.company, p.job_title, p.avatar_url
      FROM users u
      LEFT JOIN user_profiles p ON u.id = p.user_id
      WHERE u.is_active = true
    `;
    const params = [];

    if (q) {
      // Dynamic search - builds query from user input
      query += ` AND (u.email ILIKE '%' || $1 || '%' OR u.first_name ILIKE '%' || $1 || '%' OR u.last_name ILIKE '%' || $1 || '%')`;
      params.push(q);
    }

    query += ` ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, params);

    res.json({
      users: result.rows,
      pagination: { limit: parseInt(limit), offset: parseInt(offset) }
    });

  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Create team
app.post('/teams', authenticate, [
  body('name').notEmpty().isLength({ max: 255 }),
  body('description').optional().isLength({ max: 1000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description, settings } = req.body;

    const result = await pool.query(
      `INSERT INTO teams (name, description, owner_id, settings)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, description, req.userId, settings ? JSON.stringify(settings) : '{}']
    );

    const team = result.rows[0];

    // Add owner as admin member
    await pool.query(
      `INSERT INTO team_members (team_id, user_id, role)
       VALUES ($1, $2, 'admin')`,
      [team.id, req.userId]
    );

    await logActivity(req.userId, 'team.created', 'team', team.id, { name }, req.ip);

    res.status(201).json({ message: 'Team created', team });

  } catch (error) {
    console.error('Create team error:', error);
    res.status(500).json({ error: 'Failed to create team' });
  }
});

// Get user's teams
app.get('/teams', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, tm.role as member_role,
              (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as member_count
       FROM teams t
       INNER JOIN team_members tm ON t.id = tm.team_id
       WHERE tm.user_id = $1
       ORDER BY t.created_at DESC`,
      [req.userId]
    );

    res.json({ teams: result.rows });

  } catch (error) {
    console.error('Get teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

// Get team details
app.get('/teams/:teamId', authenticate, [
  param('teamId').isUUID()
], async (req, res) => {
  try {
    const { teamId } = req.params;

    // Check membership
    const memberCheck = await pool.query(
      'SELECT role FROM team_members WHERE team_id = $1 AND user_id = $2',
      [teamId, req.userId]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Not a team member' });
    }

    const teamResult = await pool.query('SELECT * FROM teams WHERE id = $1', [teamId]);

    if (teamResult.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const membersResult = await pool.query(
      `SELECT tm.*, u.email, u.first_name, u.last_name, p.avatar_url
       FROM team_members tm
       INNER JOIN users u ON tm.user_id = u.id
       LEFT JOIN user_profiles p ON tm.user_id = p.user_id
       WHERE tm.team_id = $1`,
      [teamId]
    );

    res.json({
      team: teamResult.rows[0],
      members: membersResult.rows,
      userRole: memberCheck.rows[0].role
    });

  } catch (error) {
    console.error('Get team error:', error);
    res.status(500).json({ error: 'Failed to fetch team' });
  }
});

// Add team member
app.post('/teams/:teamId/members', authenticate, [
  param('teamId').isUUID(),
  body('userId').isUUID(),
  body('role').optional().isIn(['member', 'admin'])
], async (req, res) => {
  try {
    const { teamId } = req.params;
    const { userId, role = 'member' } = req.body;

    // Check if requester is admin
    const adminCheck = await pool.query(
      'SELECT role FROM team_members WHERE team_id = $1 AND user_id = $2 AND role = \'admin\'',
      [teamId, req.userId]
    );

    if (adminCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Admin access required' });
    }

    // Add member
    await pool.query(
      `INSERT INTO team_members (team_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [teamId, userId, role]
    );

    await logActivity(req.userId, 'team.member.added', 'team', teamId, { addedUserId: userId, role }, req.ip);

    res.json({ message: 'Member added' });

  } catch (error) {
    console.error('Add team member error:', error);
    res.status(500).json({ error: 'Failed to add member' });
  }
});

// Get activity log
app.get('/activity', authenticate, async (req, res) => {
  try {
    const { limit = 50, offset = 0 } = req.query;

    const result = await pool.query(
      `SELECT * FROM activity_log
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.userId, parseInt(limit), parseInt(offset)]
    );

    res.json({ activities: result.rows });

  } catch (error) {
    console.error('Get activity error:', error);
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

// Start server
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`
    ╔═══════════════════════════════════════════════╗
    ║           NexusCloud User Service             ║
    ║          Profiles. Teams. Activity.           ║
    ╠═══════════════════════════════════════════════╣
    ║  Port: ${PORT}                                   ║
    ╚═══════════════════════════════════════════════╝
  `);
  await initDatabase();
});

module.exports = app;
