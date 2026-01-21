/**
 * NexusCloud API Gateway
 * The unified entry point for all services
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const responseTime = require('response-time');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const jwt = require('jsonwebtoken');
const redis = require('redis');

const app = express();
const PORT = process.env.PORT || 8080;

const JWT_SECRET = process.env.JWT_SECRET || 'nexuscloud-super-secret-key-2024';

// Service URLs
const SERVICES = {
  auth: process.env.AUTH_SERVICE_URL || 'http://auth-service:3001',
  user: process.env.USER_SERVICE_URL || 'http://user-service:3002',
  product: process.env.PRODUCT_SERVICE_URL || 'http://product-service:3003',
  notification: process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3004'
};

// Redis client for rate limiting and caching
let redisClient;
(async () => {
  redisClient = redis.createClient({
    url: process.env.REDIS_URL || 'redis://redis:6379'
  });
  redisClient.on('error', (err) => console.log('Redis Client Error', err));
  await redisClient.connect().catch(console.error);
})();

// Middleware
app.use(compression());
app.use(responseTime());
app.use(helmet({
  contentSecurityPolicy: false // Disabled for dev
}));
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID']
}));
app.use(morgan('combined'));

// Rate limiting - basic setup
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // generous limit for dev
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});
app.use(limiter);

// Request ID middleware
app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  res.setHeader('X-Request-ID', req.id);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'api-gateway',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    services: SERVICES
  });
});

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'NexusCloud API',
    version: '1.0.0',
    description: 'Enterprise B2B Platform API',
    docs: '/api/docs',
    endpoints: {
      auth: '/api/auth/*',
      users: '/api/users/*',
      products: '/api/products/*',
      notifications: '/api/notifications/*'
    }
  });
});

// Debug endpoint (useful for troubleshooting)
app.get('/debug', (req, res) => {
  res.json({
    headers: req.headers,
    query: req.query,
    ip: req.ip,
    ips: req.ips,
    protocol: req.protocol,
    hostname: req.hostname,
    path: req.path,
    env: {
      NODE_ENV: process.env.NODE_ENV,
      services: SERVICES
    }
  });
});

// Token validation middleware (optional for some routes)
const validateToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Allow request to pass - let downstream service handle auth
    return next();
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    // Check if token is blacklisted
    if (redisClient?.isReady) {
      const isBlacklisted = await redisClient.get(`blacklist:${token}`);
      if (isBlacklisted) {
        return res.status(401).json({ error: 'Token has been revoked' });
      }
    }

    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
    }
    // Don't block - let downstream handle
    next();
  }
};

app.use(validateToken);

// Proxy options factory
const createProxyOptions = (target, pathRewrite = {}) => ({
  target,
  changeOrigin: true,
  pathRewrite,
  timeout: 30000,
  proxyTimeout: 30000,
  onProxyReq: (proxyReq, req, res) => {
    // Forward request ID
    proxyReq.setHeader('X-Request-ID', req.id);

    // Forward user info if available
    if (req.user) {
      proxyReq.setHeader('X-User-ID', req.user.userId);
      proxyReq.setHeader('X-User-Email', req.user.email);
      proxyReq.setHeader('X-User-Role', req.user.role);
    }

    // Log request
    console.log(`[${req.id}] ${req.method} ${req.originalUrl} -> ${target}`);
  },
  onProxyRes: (proxyRes, req, res) => {
    // Add gateway headers
    proxyRes.headers['X-Gateway'] = 'NexusCloud';
    proxyRes.headers['X-Request-ID'] = req.id;
  },
  onError: (err, req, res) => {
    console.error(`[${req.id}] Proxy error:`, err.message);
    res.status(502).json({
      error: 'Service unavailable',
      message: 'Unable to reach upstream service',
      requestId: req.id
    });
  }
});

// Auth service routes
app.use('/api/auth', createProxyMiddleware(createProxyOptions(SERVICES.auth, {
  '^/api/auth': ''
})));

// User service routes
app.use('/api/users', createProxyMiddleware(createProxyOptions(SERVICES.user, {
  '^/api/users': ''
})));

// Product service routes
app.use('/api/products', createProxyMiddleware(createProxyOptions(SERVICES.product, {
  '^/api/products': ''
})));

// Categories endpoint
app.use('/api/categories', createProxyMiddleware(createProxyOptions(SERVICES.product, {
  '^/api/categories': '/categories'
})));

// Notification service routes
app.use('/api/notifications', createProxyMiddleware(createProxyOptions(SERVICES.notification, {
  '^/api/notifications': '/notifications'
})));

// Messages endpoint
app.use('/api/messages', createProxyMiddleware(createProxyOptions(SERVICES.notification, {
  '^/api/messages': '/messages'
})));

// Admin routes
app.use('/api/admin', (req, res, next) => {
  // Check admin role
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
});

app.use('/api/admin/users', createProxyMiddleware(createProxyOptions(SERVICES.auth, {
  '^/api/admin/users': '/admin/users'
})));

app.use('/api/admin/products', createProxyMiddleware(createProxyOptions(SERVICES.product, {
  '^/api/admin/products': '/admin/products'
})));

// 404 handler
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Endpoint ${req.method} ${req.originalUrl} not found`,
    requestId: req.id
  });
});

// Catch-all for non-API routes
app.use('*', (req, res) => {
  // Redirect to frontend or return 404
  if (req.accepts('html')) {
    res.redirect(process.env.FRONTEND_URL || 'http://localhost:3000');
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(`[${req.id}] Error:`, err);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An error occurred',
    requestId: req.id
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
    ╔═══════════════════════════════════════════════════════════════╗
    ║                   NexusCloud API Gateway                      ║
    ║            Your Unified Entry Point to the Cloud              ║
    ╠═══════════════════════════════════════════════════════════════╣
    ║  Port: ${PORT}                                                   ║
    ║  Environment: ${(process.env.NODE_ENV || 'development').padEnd(42)}║
    ╠═══════════════════════════════════════════════════════════════╣
    ║  Upstream Services:                                           ║
    ║    Auth:         ${SERVICES.auth.padEnd(40)}║
    ║    User:         ${SERVICES.user.padEnd(40)}║
    ║    Product:      ${SERVICES.product.padEnd(40)}║
    ║    Notification: ${SERVICES.notification.padEnd(40)}║
    ╠═══════════════════════════════════════════════════════════════╣
    ║  API Docs: http://localhost:${PORT}/api                          ║
    ╚═══════════════════════════════════════════════════════════════╝
  `);
});

module.exports = app;
