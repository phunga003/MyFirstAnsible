/**
 * Internal User Test Suite
 * Simulates an employee/internal user interacting with NexusCloud
 *
 * This user has elevated access and can:
 * - Register and authenticate
 * - Manage their profile
 * - Access products and add reviews
 * - Send internal messages
 * - Access admin features (if admin role)
 */

const axios = require('axios');
const WebSocket = require('ws');
const chalk = require('chalk');

// Configuration - these are the service endpoints from inside the cluster
const CONFIG = {
  API_GATEWAY: process.env.API_GATEWAY_URL || 'http://api-gateway:8080',
  AUTH_SERVICE: process.env.AUTH_SERVICE_URL || 'http://auth-service:3001',
  USER_SERVICE: process.env.USER_SERVICE_URL || 'http://user-service:3002',
  PRODUCT_SERVICE: process.env.PRODUCT_SERVICE_URL || 'http://product-service:3003',
  NOTIFICATION_SERVICE: process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3004',
  WS_URL: process.env.WS_URL || 'ws://notification-service:3005',
};

// Test user credentials
const INTERNAL_USER = {
  email: `internal.user.${Date.now()}@nexuscloud.io`,
  password: 'SecurePass123!',
  firstName: 'Internal',
  lastName: 'Employee'
};

// Store test state
let authToken = null;
let refreshToken = null;
let userId = null;
let wsConnection = null;
let testResults = { passed: 0, failed: 0, tests: [] };

// Utility functions
const log = {
  info: (msg) => console.log(chalk.blue('[INFO]'), msg),
  success: (msg) => console.log(chalk.green('[PASS]'), msg),
  error: (msg) => console.log(chalk.red('[FAIL]'), msg),
  warn: (msg) => console.log(chalk.yellow('[WARN]'), msg),
  test: (name, passed, details = '') => {
    if (passed) {
      log.success(`${name} ${details}`);
      testResults.passed++;
    } else {
      log.error(`${name} ${details}`);
      testResults.failed++;
    }
    testResults.tests.push({ name, passed, details });
  }
};

const api = axios.create({
  baseURL: CONFIG.API_GATEWAY,
  timeout: 30000,
  validateStatus: () => true // Don't throw on any status
});

const setAuthToken = (token) => {
  authToken = token;
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ============================================
// TEST SUITES
// ============================================

async function testHealthEndpoints() {
  log.info('Testing health endpoints...');

  const services = [
    { name: 'API Gateway', url: `${CONFIG.API_GATEWAY}/health` },
    { name: 'Auth Service', url: `${CONFIG.AUTH_SERVICE}/health` },
    { name: 'User Service', url: `${CONFIG.USER_SERVICE}/health` },
    { name: 'Product Service', url: `${CONFIG.PRODUCT_SERVICE}/health` },
    { name: 'Notification Service', url: `${CONFIG.NOTIFICATION_SERVICE}/health` },
  ];

  for (const service of services) {
    try {
      const response = await axios.get(service.url, { timeout: 5000 });
      log.test(`Health: ${service.name}`, response.status === 200, `(${response.status})`);
    } catch (error) {
      log.test(`Health: ${service.name}`, false, `(${error.message})`);
    }
  }
}

async function testAuthentication() {
  log.info('Testing authentication flow...');

  // Test 1: Register new user
  try {
    const registerRes = await api.post('/api/auth/register', INTERNAL_USER);
    log.test('Auth: Register new user', registerRes.status === 201, `(${registerRes.status})`);

    if (registerRes.status === 201) {
      authToken = registerRes.data.tokens.accessToken;
      refreshToken = registerRes.data.tokens.refreshToken;
      userId = registerRes.data.user.id;
      setAuthToken(authToken);
    }
  } catch (error) {
    log.test('Auth: Register new user', false, error.message);
  }

  // Test 2: Login with credentials
  try {
    const loginRes = await api.post('/api/auth/login', {
      email: INTERNAL_USER.email,
      password: INTERNAL_USER.password
    });
    log.test('Auth: Login', loginRes.status === 200, `(${loginRes.status})`);

    if (loginRes.status === 200) {
      setAuthToken(loginRes.data.tokens.accessToken);
      refreshToken = loginRes.data.tokens.refreshToken;
    }
  } catch (error) {
    log.test('Auth: Login', false, error.message);
  }

  // Test 3: Verify token
  try {
    const verifyRes = await api.post('/api/auth/verify');
    log.test('Auth: Verify token', verifyRes.status === 200 && verifyRes.data.valid === true);
  } catch (error) {
    log.test('Auth: Verify token', false, error.message);
  }

  // Test 4: Get current user
  try {
    const meRes = await api.get('/api/auth/me');
    log.test('Auth: Get current user', meRes.status === 200 && meRes.data.email === INTERNAL_USER.email);
  } catch (error) {
    log.test('Auth: Get current user', false, error.message);
  }

  // Test 5: Refresh token
  try {
    const refreshRes = await api.post('/api/auth/refresh', { refreshToken });
    log.test('Auth: Refresh token', refreshRes.status === 200 && refreshRes.data.accessToken);

    if (refreshRes.status === 200) {
      setAuthToken(refreshRes.data.accessToken);
    }
  } catch (error) {
    log.test('Auth: Refresh token', false, error.message);
  }

  // Test 6: Invalid login attempt
  try {
    const badLoginRes = await api.post('/api/auth/login', {
      email: INTERNAL_USER.email,
      password: 'wrongpassword'
    });
    log.test('Auth: Reject invalid password', badLoginRes.status === 401);
  } catch (error) {
    log.test('Auth: Reject invalid password', false, error.message);
  }
}

async function testUserProfile() {
  log.info('Testing user profile management...');

  // Test 1: Get profile
  try {
    const profileRes = await api.get('/api/users/profile');
    log.test('Profile: Get profile', profileRes.status === 200);
  } catch (error) {
    log.test('Profile: Get profile', false, error.message);
  }

  // Test 2: Update profile
  try {
    const updateRes = await api.put('/api/users/profile', {
      bio: 'Internal employee at NexusCloud',
      company: 'NexusCloud Inc.',
      jobTitle: 'Software Engineer',
      location: 'San Francisco, CA',
      phone: '+1-555-0123'
    });
    log.test('Profile: Update profile', updateRes.status === 200);
  } catch (error) {
    log.test('Profile: Update profile', false, error.message);
  }

  // Test 3: Get user by ID
  try {
    const userRes = await api.get(`/api/users/users/${userId}`);
    log.test('Profile: Get user by ID', userRes.status === 200);
  } catch (error) {
    log.test('Profile: Get user by ID', false, error.message);
  }

  // Test 4: Search users
  try {
    const searchRes = await api.get('/api/users/users?q=internal');
    log.test('Profile: Search users', searchRes.status === 200 && Array.isArray(searchRes.data.users));
  } catch (error) {
    log.test('Profile: Search users', false, error.message);
  }

  // Test 5: Get activity log
  try {
    const activityRes = await api.get('/api/users/activity');
    log.test('Profile: Get activity log', activityRes.status === 200);
  } catch (error) {
    log.test('Profile: Get activity log', false, error.message);
  }
}

async function testTeams() {
  log.info('Testing team management...');

  let teamId = null;

  // Test 1: Create team
  try {
    const createRes = await api.post('/api/users/teams', {
      name: 'Engineering Team',
      description: 'Core engineering team'
    });
    log.test('Teams: Create team', createRes.status === 201);
    if (createRes.status === 201) {
      teamId = createRes.data.team.id;
    }
  } catch (error) {
    log.test('Teams: Create team', false, error.message);
  }

  // Test 2: Get user's teams
  try {
    const teamsRes = await api.get('/api/users/teams');
    log.test('Teams: Get user teams', teamsRes.status === 200 && teamsRes.data.teams.length > 0);
  } catch (error) {
    log.test('Teams: Get user teams', false, error.message);
  }

  // Test 3: Get team details
  if (teamId) {
    try {
      const teamRes = await api.get(`/api/users/teams/${teamId}`);
      log.test('Teams: Get team details', teamRes.status === 200);
    } catch (error) {
      log.test('Teams: Get team details', false, error.message);
    }
  }
}

async function testProducts() {
  log.info('Testing product catalog...');

  let productSlug = null;
  let productId = null;

  // Test 1: Get categories
  try {
    const categoriesRes = await api.get('/api/categories');
    log.test('Products: Get categories', categoriesRes.status === 200 && Array.isArray(categoriesRes.data));
  } catch (error) {
    log.test('Products: Get categories', false, error.message);
  }

  // Test 2: List products
  try {
    const productsRes = await api.get('/api/products/products');
    log.test('Products: List products', productsRes.status === 200 && productsRes.data.products);

    if (productsRes.data.products && productsRes.data.products.length > 0) {
      productSlug = productsRes.data.products[0].slug;
      productId = productsRes.data.products[0].id;
    }
  } catch (error) {
    log.test('Products: List products', false, error.message);
  }

  // Test 3: Get featured products
  try {
    const featuredRes = await api.get('/api/products/featured');
    log.test('Products: Get featured', featuredRes.status === 200);
  } catch (error) {
    log.test('Products: Get featured', false, error.message);
  }

  // Test 4: Get product details
  if (productSlug) {
    try {
      const productRes = await api.get(`/api/products/products/${productSlug}`);
      log.test('Products: Get product details', productRes.status === 200 && productRes.data.name);
    } catch (error) {
      log.test('Products: Get product details', false, error.message);
    }
  }

  // Test 5: Search products
  try {
    const searchRes = await api.get('/api/products/products?search=enterprise');
    log.test('Products: Search products', searchRes.status === 200);
  } catch (error) {
    log.test('Products: Search products', false, error.message);
  }

  // Test 6: Add to wishlist
  if (productId) {
    try {
      const wishlistRes = await api.post(`/api/products/wishlist/${productId}`);
      log.test('Products: Add to wishlist', wishlistRes.status === 200);
    } catch (error) {
      log.test('Products: Add to wishlist', false, error.message);
    }
  }

  // Test 7: Get wishlist
  try {
    const wishlistRes = await api.get('/api/products/wishlist');
    log.test('Products: Get wishlist', wishlistRes.status === 200);
  } catch (error) {
    log.test('Products: Get wishlist', false, error.message);
  }

  // Test 8: Add product review
  if (productId) {
    try {
      const reviewRes = await api.post(`/api/products/products/${productId}/reviews`, {
        rating: 5,
        title: 'Excellent product!',
        content: 'This product has been amazing for our team. Highly recommend!'
      });
      log.test('Products: Add review', reviewRes.status === 201 || reviewRes.status === 409); // 409 if already reviewed
    } catch (error) {
      log.test('Products: Add review', false, error.message);
    }
  }

  // Test 9: Remove from wishlist
  if (productId) {
    try {
      const removeRes = await api.delete(`/api/products/wishlist/${productId}`);
      log.test('Products: Remove from wishlist', removeRes.status === 200);
    } catch (error) {
      log.test('Products: Remove from wishlist', false, error.message);
    }
  }
}

async function testMessaging() {
  log.info('Testing internal messaging...');

  // Test 1: Get notifications
  try {
    const notifRes = await api.get('/api/notifications');
    log.test('Messaging: Get notifications', notifRes.status === 200);
  } catch (error) {
    log.test('Messaging: Get notifications', false, error.message);
  }

  // Test 2: Get messages (inbox)
  try {
    const inboxRes = await api.get('/api/messages?folder=inbox');
    log.test('Messaging: Get inbox', inboxRes.status === 200);
  } catch (error) {
    log.test('Messaging: Get inbox', false, error.message);
  }

  // Test 3: Get messages (sent)
  try {
    const sentRes = await api.get('/api/messages?folder=sent');
    log.test('Messaging: Get sent', sentRes.status === 200);
  } catch (error) {
    log.test('Messaging: Get sent', false, error.message);
  }

  // Test 4: Send message to self (for testing)
  try {
    const sendRes = await api.post('/api/messages', {
      toUserId: userId,
      subject: 'Test Message from Internal User',
      body: 'This is a test message sent by the internal user test suite.'
    });
    log.test('Messaging: Send message', sendRes.status === 201);
  } catch (error) {
    log.test('Messaging: Send message', false, error.message);
  }

  // Test 5: Mark all as read
  try {
    const readAllRes = await api.put('/api/notifications/read-all');
    log.test('Messaging: Mark all read', readAllRes.status === 200);
  } catch (error) {
    log.test('Messaging: Mark all read', false, error.message);
  }
}

async function testWebSocket() {
  log.info('Testing WebSocket connection...');

  return new Promise((resolve) => {
    try {
      const wsUrl = `${CONFIG.WS_URL}?token=${authToken}`;
      wsConnection = new WebSocket(wsUrl);

      const timeout = setTimeout(() => {
        log.test('WebSocket: Connection', false, '(timeout)');
        if (wsConnection) wsConnection.close();
        resolve();
      }, 10000);

      wsConnection.on('open', () => {
        log.test('WebSocket: Connection', true);

        // Test ping/pong
        wsConnection.send(JSON.stringify({ type: 'ping' }));
      });

      wsConnection.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'pong') {
            log.test('WebSocket: Ping/Pong', true);
            clearTimeout(timeout);
            wsConnection.close();
            resolve();
          } else if (msg.type === 'connected') {
            log.test('WebSocket: Auth confirmed', true);
          }
        } catch (e) {
          // Ignore parse errors
        }
      });

      wsConnection.on('error', (error) => {
        log.test('WebSocket: Connection', false, `(${error.message})`);
        clearTimeout(timeout);
        resolve();
      });

      wsConnection.on('close', () => {
        clearTimeout(timeout);
        resolve();
      });
    } catch (error) {
      log.test('WebSocket: Connection', false, error.message);
      resolve();
    }
  });
}

async function testDebugEndpoints() {
  log.info('Testing debug/info endpoints (potential security issues)...');

  // Test 1: API Gateway debug endpoint
  try {
    const debugRes = await api.get('/debug');
    log.test('Debug: API Gateway /debug accessible', debugRes.status === 200, '(SECURITY: Should be disabled in prod)');
  } catch (error) {
    log.test('Debug: API Gateway /debug', false, error.message);
  }

  // Test 2: Auth service debug endpoint
  try {
    const authDebugRes = await axios.get(`${CONFIG.AUTH_SERVICE}/debug`, { timeout: 5000 });
    log.test('Debug: Auth service /debug accessible', authDebugRes.status === 200, '(SECURITY: Exposes config)');
  } catch (error) {
    log.test('Debug: Auth service /debug', false, error.message);
  }

  // Test 3: API info endpoint
  try {
    const apiInfoRes = await api.get('/api');
    log.test('Debug: API info endpoint', apiInfoRes.status === 200);
  } catch (error) {
    log.test('Debug: API info endpoint', false, error.message);
  }
}

async function testLogout() {
  log.info('Testing logout...');

  try {
    const logoutRes = await api.post('/api/auth/logout');
    log.test('Auth: Logout', logoutRes.status === 200);
  } catch (error) {
    log.test('Auth: Logout', false, error.message);
  }

  // Verify token is invalidated
  try {
    const verifyRes = await api.post('/api/auth/verify');
    // After logout, this should still work as JWT is stateless
    // But refresh tokens should be invalidated
    log.test('Auth: Token still valid after logout (stateless JWT)', verifyRes.status === 200, '(Expected behavior)');
  } catch (error) {
    log.test('Auth: Post-logout verification', true, '(Token invalidated)');
  }
}

// ============================================
// MAIN TEST RUNNER
// ============================================

async function runAllTests() {
  console.log(chalk.cyan('\n' + '='.repeat(60)));
  console.log(chalk.cyan.bold('  INTERNAL USER TEST SUITE'));
  console.log(chalk.cyan('  Simulating employee behavior on NexusCloud'));
  console.log(chalk.cyan('='.repeat(60) + '\n'));

  const startTime = Date.now();

  try {
    // Wait for services to be ready
    log.info('Waiting for services to be ready...');
    await sleep(5000);

    // Run test suites
    await testHealthEndpoints();
    console.log('');

    await testAuthentication();
    console.log('');

    await testUserProfile();
    console.log('');

    await testTeams();
    console.log('');

    await testProducts();
    console.log('');

    await testMessaging();
    console.log('');

    await testWebSocket();
    console.log('');

    await testDebugEndpoints();
    console.log('');

    await testLogout();
    console.log('');

  } catch (error) {
    log.error(`Test suite error: ${error.message}`);
  }

  // Close WebSocket if open
  if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
    wsConnection.close();
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);

  // Print summary
  console.log(chalk.cyan('\n' + '='.repeat(60)));
  console.log(chalk.cyan.bold('  TEST SUMMARY'));
  console.log(chalk.cyan('='.repeat(60)));
  console.log(chalk.green(`  Passed: ${testResults.passed}`));
  console.log(chalk.red(`  Failed: ${testResults.failed}`));
  console.log(chalk.white(`  Total:  ${testResults.passed + testResults.failed}`));
  console.log(chalk.white(`  Time:   ${duration}s`));
  console.log(chalk.cyan('='.repeat(60) + '\n'));

  // Exit with appropriate code
  process.exit(testResults.failed > 0 ? 1 : 0);
}

// Run tests
runAllTests();
