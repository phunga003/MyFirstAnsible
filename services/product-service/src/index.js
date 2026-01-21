/**
 * NexusCloud Product Service
 * Enterprise Product Catalog - Built for Scale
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
const slugify = require('slugify');

const app = express();
const PORT = process.env.PORT || 3003;

const JWT_SECRET = process.env.JWT_SECRET || 'nexuscloud-super-secret-key-2024';

// Middleware
app.use(helmet());
app.use(cors({ origin: '*' }));
app.use(morgan('combined'));
app.use(express.json());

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

// Initialize database tables
async function initDatabase() {
  const createCategoriesTable = `
    CREATE TABLE IF NOT EXISTS categories (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(255) NOT NULL,
      slug VARCHAR(255) UNIQUE NOT NULL,
      description TEXT,
      parent_id UUID REFERENCES categories(id),
      image_url VARCHAR(500),
      is_active BOOLEAN DEFAULT true,
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createProductsTable = `
    CREATE TABLE IF NOT EXISTS products (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      sku VARCHAR(100) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      slug VARCHAR(255) UNIQUE NOT NULL,
      description TEXT,
      short_description VARCHAR(500),
      price DECIMAL(10, 2) NOT NULL,
      compare_at_price DECIMAL(10, 2),
      cost_price DECIMAL(10, 2),
      category_id UUID REFERENCES categories(id),
      brand VARCHAR(255),
      vendor VARCHAR(255),
      inventory_quantity INTEGER DEFAULT 0,
      inventory_policy VARCHAR(50) DEFAULT 'deny',
      is_active BOOLEAN DEFAULT true,
      is_featured BOOLEAN DEFAULT false,
      tags TEXT[],
      images JSONB DEFAULT '[]',
      attributes JSONB DEFAULT '{}',
      metadata JSONB DEFAULT '{}',
      seo_title VARCHAR(255),
      seo_description TEXT,
      created_by UUID,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createReviewsTable = `
    CREATE TABLE IF NOT EXISTS product_reviews (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID REFERENCES products(id) ON DELETE CASCADE,
      user_id UUID NOT NULL,
      rating INTEGER CHECK (rating >= 1 AND rating <= 5),
      title VARCHAR(255),
      content TEXT,
      is_verified BOOLEAN DEFAULT false,
      is_approved BOOLEAN DEFAULT true,
      helpful_count INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createWishlistTable = `
    CREATE TABLE IF NOT EXISTS wishlists (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL,
      product_id UUID REFERENCES products(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, product_id)
    );
  `;

  try {
    await pool.query(createCategoriesTable);
    await pool.query(createProductsTable);
    await pool.query(createReviewsTable);
    await pool.query(createWishlistTable);
    console.log('Database tables initialized');
    await seedSampleData();
  } catch (error) {
    console.error('Database initialization error:', error);
  }
}

// Seed sample data
async function seedSampleData() {
  try {
    const categoryCheck = await pool.query('SELECT COUNT(*) FROM categories');
    if (parseInt(categoryCheck.rows[0].count) > 0) return;

    // Categories
    const categories = [
      { name: 'Enterprise Software', slug: 'enterprise-software', description: 'Mission-critical software solutions' },
      { name: 'Cloud Infrastructure', slug: 'cloud-infrastructure', description: 'IaaS and PaaS offerings' },
      { name: 'Developer Tools', slug: 'developer-tools', description: 'Tools that 10x your productivity' },
      { name: 'Security Solutions', slug: 'security-solutions', description: 'Zero-trust security products' },
      { name: 'AI & ML Platform', slug: 'ai-ml-platform', description: 'The future is now' }
    ];

    for (const cat of categories) {
      await pool.query(
        'INSERT INTO categories (name, slug, description) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [cat.name, cat.slug, cat.description]
      );
    }

    // Get category IDs
    const catResult = await pool.query('SELECT id, slug FROM categories');
    const catMap = {};
    catResult.rows.forEach(c => catMap[c.slug] = c.id);

    // Products
    const products = [
      {
        sku: 'NC-ENT-001',
        name: 'NexusCloud Enterprise Suite',
        slug: 'nexuscloud-enterprise-suite',
        description: 'Our flagship enterprise solution. Includes everything you need to transform your business.',
        price: 9999.00,
        compare_at_price: 14999.00,
        category_id: catMap['enterprise-software'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        is_featured: true,
        tags: ['enterprise', 'suite', 'flagship'],
        images: JSON.stringify([{ url: '/images/enterprise-suite.png', alt: 'Enterprise Suite' }])
      },
      {
        sku: 'NC-K8S-001',
        name: 'Kubernetes Management Platform',
        slug: 'kubernetes-management-platform',
        description: 'Deploy, scale, and manage containerized applications with confidence.',
        price: 2499.00,
        category_id: catMap['cloud-infrastructure'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        is_featured: true,
        tags: ['kubernetes', 'containers', 'orchestration']
      },
      {
        sku: 'NC-DEV-001',
        name: 'Developer Productivity Suite',
        slug: 'developer-productivity-suite',
        description: 'AI-powered IDE extensions, code review tools, and CI/CD pipelines.',
        price: 499.00,
        compare_at_price: 799.00,
        category_id: catMap['developer-tools'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        tags: ['developer', 'productivity', 'ai']
      },
      {
        sku: 'NC-SEC-001',
        name: 'Zero Trust Security Platform',
        slug: 'zero-trust-security-platform',
        description: 'Never trust, always verify. Complete security for the modern enterprise.',
        price: 4999.00,
        category_id: catMap['security-solutions'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        is_featured: true,
        tags: ['security', 'zero-trust', 'compliance']
      },
      {
        sku: 'NC-AI-001',
        name: 'AI Model Training Platform',
        slug: 'ai-model-training-platform',
        description: 'Train, deploy, and monitor ML models at scale. GPU clusters included.',
        price: 7999.00,
        category_id: catMap['ai-ml-platform'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        is_featured: true,
        tags: ['ai', 'machine-learning', 'gpu']
      },
      {
        sku: 'NC-API-001',
        name: 'API Gateway Pro',
        slug: 'api-gateway-pro',
        description: 'Rate limiting, authentication, and analytics for your APIs.',
        price: 1299.00,
        category_id: catMap['developer-tools'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        tags: ['api', 'gateway', 'rate-limiting']
      },
      {
        sku: 'NC-OBS-001',
        name: 'Observability Stack',
        slug: 'observability-stack',
        description: 'Metrics, logs, and traces in one platform. Know what\'s happening.',
        price: 1999.00,
        category_id: catMap['cloud-infrastructure'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        tags: ['observability', 'monitoring', 'logs']
      },
      {
        sku: 'NC-IAM-001',
        name: 'Identity & Access Management',
        slug: 'identity-access-management',
        description: 'SSO, MFA, and fine-grained access control for your organization.',
        price: 2999.00,
        category_id: catMap['security-solutions'],
        brand: 'NexusCloud',
        inventory_quantity: 999,
        tags: ['identity', 'sso', 'mfa']
      }
    ];

    for (const prod of products) {
      await pool.query(
        `INSERT INTO products (sku, name, slug, description, price, compare_at_price, category_id, brand, inventory_quantity, is_featured, tags, images)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT DO NOTHING`,
        [prod.sku, prod.name, prod.slug, prod.description, prod.price, prod.compare_at_price || null, prod.category_id, prod.brand, prod.inventory_quantity, prod.is_featured || false, prod.tags || [], prod.images || '[]']
      );
    }

    console.log('Sample data seeded successfully');
  } catch (error) {
    console.error('Seed error:', error);
  }
}

// Auth middleware (optional - some endpoints are public)
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.userId = null;
      return next();
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    next();
  } catch (error) {
    req.userId = null;
    next();
  }
};

const requireAuth = (req, res, next) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
};

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'product-service', version: '1.0.0' });
});

// Get all categories
app.get('/categories', async (req, res) => {
  try {
    // Check cache
    if (redisClient?.isReady) {
      const cached = await redisClient.get('categories:all');
      if (cached) return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      'SELECT * FROM categories WHERE is_active = true ORDER BY sort_order, name'
    );

    // Cache for 10 minutes
    if (redisClient?.isReady) {
      await redisClient.setEx('categories:all', 600, JSON.stringify(result.rows));
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Get category by slug
app.get('/categories/:slug', async (req, res) => {
  try {
    const { slug } = req.params;

    const result = await pool.query(
      'SELECT * FROM categories WHERE slug = $1 AND is_active = true',
      [slug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get category error:', error);
    res.status(500).json({ error: 'Failed to fetch category' });
  }
});

// List products
app.get('/products', authenticate, async (req, res) => {
  try {
    const {
      category,
      search,
      brand,
      minPrice,
      maxPrice,
      featured,
      sortBy = 'created_at',
      sortOrder = 'desc',
      limit = 20,
      offset = 0
    } = req.query;

    // Build dynamic query
    let query = 'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.is_active = true';
    const params = [];
    let paramIndex = 1;

    if (category) {
      query += ` AND c.slug = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }

    if (search) {
      query += ` AND (p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (brand) {
      query += ` AND p.brand = $${paramIndex}`;
      params.push(brand);
      paramIndex++;
    }

    if (minPrice) {
      query += ` AND p.price >= $${paramIndex}`;
      params.push(parseFloat(minPrice));
      paramIndex++;
    }

    if (maxPrice) {
      query += ` AND p.price <= $${paramIndex}`;
      params.push(parseFloat(maxPrice));
      paramIndex++;
    }

    if (featured === 'true') {
      query += ' AND p.is_featured = true';
    }

    // Sorting - allowing user input for column name
    const allowedSort = ['created_at', 'price', 'name', 'inventory_quantity'];
    const sortColumn = allowedSort.includes(sortBy) ? sortBy : 'created_at';
    const order = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY p.${sortColumn} ${order}`;

    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.is_active = true';
    if (category) countQuery += ` AND c.slug = '${category}'`;

    const countResult = await pool.query(countQuery);

    res.json({
      products: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });
  } catch (error) {
    console.error('List products error:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Get product by slug
app.get('/products/:slug', authenticate, async (req, res) => {
  try {
    const { slug } = req.params;

    // Check cache
    const cacheKey = `product:${slug}`;
    if (redisClient?.isReady) {
      const cached = await redisClient.get(cacheKey);
      if (cached) return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.slug = $1 AND p.is_active = true`,
      [slug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = result.rows[0];

    // Get reviews
    const reviewsResult = await pool.query(
      `SELECT r.*, u.first_name, u.last_name
       FROM product_reviews r
       LEFT JOIN users u ON r.user_id = u.id
       WHERE r.product_id = $1 AND r.is_approved = true
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [product.id]
    );

    // Calculate average rating
    const ratingResult = await pool.query(
      'SELECT AVG(rating)::numeric(2,1) as avg_rating, COUNT(*) as review_count FROM product_reviews WHERE product_id = $1 AND is_approved = true',
      [product.id]
    );

    const response = {
      ...product,
      reviews: reviewsResult.rows,
      rating: {
        average: parseFloat(ratingResult.rows[0].avg_rating) || 0,
        count: parseInt(ratingResult.rows[0].review_count)
      }
    };

    // Check if in wishlist
    if (req.userId) {
      const wishlistCheck = await pool.query(
        'SELECT id FROM wishlists WHERE user_id = $1 AND product_id = $2',
        [req.userId, product.id]
      );
      response.inWishlist = wishlistCheck.rows.length > 0;
    }

    // Cache for 5 minutes
    if (redisClient?.isReady) {
      await redisClient.setEx(cacheKey, 300, JSON.stringify(response));
    }

    res.json(response);
  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

// Get featured products
app.get('/featured', async (req, res) => {
  try {
    const cacheKey = 'products:featured';
    if (redisClient?.isReady) {
      const cached = await redisClient.get(cacheKey);
      if (cached) return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      `SELECT p.*, c.name as category_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.is_featured = true AND p.is_active = true
       ORDER BY p.created_at DESC
       LIMIT 8`
    );

    if (redisClient?.isReady) {
      await redisClient.setEx(cacheKey, 300, JSON.stringify(result.rows));
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Get featured error:', error);
    res.status(500).json({ error: 'Failed to fetch featured products' });
  }
});

// Add to wishlist
app.post('/wishlist/:productId', authenticate, requireAuth, async (req, res) => {
  try {
    const { productId } = req.params;

    await pool.query(
      'INSERT INTO wishlists (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.userId, productId]
    );

    // Publish event
    if (rabbitChannel) {
      rabbitChannel.publish(
        'nexuscloud.events',
        'product.wishlist.added',
        Buffer.from(JSON.stringify({ userId: req.userId, productId }))
      );
    }

    res.json({ message: 'Added to wishlist' });
  } catch (error) {
    console.error('Add to wishlist error:', error);
    res.status(500).json({ error: 'Failed to add to wishlist' });
  }
});

// Get wishlist
app.get('/wishlist', authenticate, requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.*, w.created_at as added_at
       FROM wishlists w
       INNER JOIN products p ON w.product_id = p.id
       WHERE w.user_id = $1
       ORDER BY w.created_at DESC`,
      [req.userId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get wishlist error:', error);
    res.status(500).json({ error: 'Failed to fetch wishlist' });
  }
});

// Remove from wishlist
app.delete('/wishlist/:productId', authenticate, requireAuth, async (req, res) => {
  try {
    const { productId } = req.params;

    await pool.query(
      'DELETE FROM wishlists WHERE user_id = $1 AND product_id = $2',
      [req.userId, productId]
    );

    res.json({ message: 'Removed from wishlist' });
  } catch (error) {
    console.error('Remove from wishlist error:', error);
    res.status(500).json({ error: 'Failed to remove from wishlist' });
  }
});

// Add product review
app.post('/products/:productId/reviews', authenticate, requireAuth, [
  body('rating').isInt({ min: 1, max: 5 }),
  body('title').optional().isLength({ max: 255 }),
  body('content').optional().isLength({ max: 2000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { productId } = req.params;
    const { rating, title, content } = req.body;

    // Check if already reviewed
    const existingReview = await pool.query(
      'SELECT id FROM product_reviews WHERE product_id = $1 AND user_id = $2',
      [productId, req.userId]
    );

    if (existingReview.rows.length > 0) {
      return res.status(409).json({ error: 'You have already reviewed this product' });
    }

    const result = await pool.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, title, content)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [productId, req.userId, rating, title, content]
    );

    // Invalidate product cache
    if (redisClient?.isReady) {
      const product = await pool.query('SELECT slug FROM products WHERE id = $1', [productId]);
      if (product.rows.length > 0) {
        await redisClient.del(`product:${product.rows[0].slug}`);
      }
    }

    // Publish event
    if (rabbitChannel) {
      rabbitChannel.publish(
        'nexuscloud.events',
        'product.review.added',
        Buffer.from(JSON.stringify({ productId, userId: req.userId, rating }))
      );
    }

    res.status(201).json({ message: 'Review added', review: result.rows[0] });
  } catch (error) {
    console.error('Add review error:', error);
    res.status(500).json({ error: 'Failed to add review' });
  }
});

// Admin: Create product
app.post('/admin/products', authenticate, requireAuth, [
  body('name').notEmpty().isLength({ max: 255 }),
  body('sku').notEmpty().isLength({ max: 100 }),
  body('price').isFloat({ min: 0 }),
  body('description').optional(),
  body('categoryId').optional().isUUID()
], async (req, res) => {
  try {
    if (req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, sku, price, description, shortDescription, categoryId, brand, inventoryQuantity, tags, images, attributes } = req.body;
    const slug = slugify(name, { lower: true, strict: true });

    const result = await pool.query(
      `INSERT INTO products (sku, name, slug, description, short_description, price, category_id, brand, inventory_quantity, tags, images, attributes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [sku, name, slug, description, shortDescription, price, categoryId, brand, inventoryQuantity || 0, tags || [], JSON.stringify(images || []), JSON.stringify(attributes || {}), req.userId]
    );

    res.status(201).json({ message: 'Product created', product: result.rows[0] });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Failed to create product', details: error.message });
  }
});

// Admin: Update product
app.put('/admin/products/:productId', authenticate, requireAuth, async (req, res) => {
  try {
    if (req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { productId } = req.params;
    const updates = req.body;

    // Build dynamic update query
    const fields = [];
    const values = [];
    let paramIndex = 1;

    const allowedFields = ['name', 'description', 'short_description', 'price', 'compare_at_price', 'category_id', 'brand', 'inventory_quantity', 'is_active', 'is_featured', 'tags', 'images', 'attributes'];

    for (const [key, value] of Object.entries(updates)) {
      const snakeKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
      if (allowedFields.includes(snakeKey)) {
        fields.push(`${snakeKey} = $${paramIndex}`);
        values.push(typeof value === 'object' ? JSON.stringify(value) : value);
        paramIndex++;
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(productId);

    const query = `UPDATE products SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`;
    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Invalidate cache
    if (redisClient?.isReady) {
      await redisClient.del(`product:${result.rows[0].slug}`);
    }

    res.json({ message: 'Product updated', product: result.rows[0] });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ error: 'Failed to update product' });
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
    ║         NexusCloud Product Service            ║
    ║         Catalog. Reviews. Wishlist.           ║
    ╠═══════════════════════════════════════════════╣
    ║  Port: ${PORT}                                   ║
    ╚═══════════════════════════════════════════════╝
  `);
  await initDatabase();
});

module.exports = app;
