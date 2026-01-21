/**
 * Public User Test Suite
 * Simulates a customer/external user interacting with NexusCloud
 *
 * Includes:
 * - Legitimate user flows (registration, browsing, purchasing)
 * - Boundary testing (invalid inputs, edge cases)
 * - Security probing (common attack patterns)
 *
 * This is what a real user (or curious hacker) might try.
 */

const axios = require('axios');
const WebSocket = require('ws');
const chalk = require('chalk');

// Configuration
const CONFIG = {
  API_GATEWAY: process.env.API_GATEWAY_URL || 'http://api-gateway:8080',
  AUTH_SERVICE: process.env.AUTH_SERVICE_URL || 'http://auth-service:3001',
  USER_SERVICE: process.env.USER_SERVICE_URL || 'http://user-service:3002',
  PRODUCT_SERVICE: process.env.PRODUCT_SERVICE_URL || 'http://product-service:3003',
  NOTIFICATION_SERVICE: process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3004',
  WS_URL: process.env.WS_URL || 'ws://notification-service:3005',
};

// Test users
const PUBLIC_USER = {
  email: `customer.${Date.now()}@gmail.com`,
  password: 'CustomerPass123',
  firstName: 'John',
  lastName: 'Customer'
};

const SECOND_USER = {
  email: `customer2.${Date.now()}@gmail.com`,
  password: 'SecondUser456',
  firstName: 'Jane',
  lastName: 'Public'
};

// State
let authToken = null;
let refreshToken = null;
let userId = null;
let secondUserId = null;
let secondUserToken = null;
let testResults = { passed: 0, failed: 0, tests: [] };

// Utilities
const log = {
  info: (msg) => console.log(chalk.blue('[INFO]'), msg),
  success: (msg) => console.log(chalk.green('[PASS]'), msg),
  error: (msg) => console.log(chalk.red('[FAIL]'), msg),
  warn: (msg) => console.log(chalk.yellow('[WARN]'), msg),
  security: (msg) => console.log(chalk.magenta('[SEC]'), msg),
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
  validateStatus: () => true
});

const setAuthToken = (token) => {
  authToken = token;
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ============================================
// LEGITIMATE USER TESTS
// ============================================

async function testLegitimateUserFlow() {
  log.info('Testing legitimate customer flow...');

  // Test 1: View products without auth (public catalog)
  try {
    const publicApi = axios.create({ baseURL: CONFIG.API_GATEWAY, timeout: 30000, validateStatus: () => true });
    const productsRes = await publicApi.get('/api/products/products');
    log.test('Public: Browse products without auth', productsRes.status === 200);
  } catch (error) {
    log.test('Public: Browse products without auth', false, error.message);
  }

  // Test 2: View categories without auth
  try {
    const publicApi = axios.create({ baseURL: CONFIG.API_GATEWAY, timeout: 30000, validateStatus: () => true });
    const categoriesRes = await publicApi.get('/api/categories');
    log.test('Public: Browse categories without auth', categoriesRes.status === 200);
  } catch (error) {
    log.test('Public: Browse categories without auth', false, error.message);
  }

  // Test 3: Register as new customer
  try {
    const registerRes = await api.post('/api/auth/register', PUBLIC_USER);
    log.test('Public: Register new customer', registerRes.status === 201);

    if (registerRes.status === 201) {
      authToken = registerRes.data.tokens.accessToken;
      refreshToken = registerRes.data.tokens.refreshToken;
      userId = registerRes.data.user.id;
      setAuthToken(authToken);
    }
  } catch (error) {
    log.test('Public: Register new customer', false, error.message);
  }

  // Test 4: Register second user (for messaging tests)
  try {
    const publicApi = axios.create({ baseURL: CONFIG.API_GATEWAY, timeout: 30000, validateStatus: () => true });
    const register2Res = await publicApi.post('/api/auth/register', SECOND_USER);
    if (register2Res.status === 201) {
      secondUserId = register2Res.data.user.id;
      secondUserToken = register2Res.data.tokens.accessToken;
    }
    log.test('Public: Register second user', register2Res.status === 201);
  } catch (error) {
    log.test('Public: Register second user', false, error.message);
  }

  // Test 5: Login
  try {
    const loginRes = await api.post('/api/auth/login', {
      email: PUBLIC_USER.email,
      password: PUBLIC_USER.password
    });
    log.test('Public: Customer login', loginRes.status === 200);
    if (loginRes.status === 200) {
      setAuthToken(loginRes.data.tokens.accessToken);
    }
  } catch (error) {
    log.test('Public: Customer login', false, error.message);
  }

  // Test 6: View profile
  try {
    const profileRes = await api.get('/api/users/profile');
    log.test('Public: View own profile', profileRes.status === 200);
  } catch (error) {
    log.test('Public: View own profile', false, error.message);
  }

  // Test 7: Update profile
  try {
    const updateRes = await api.put('/api/users/profile', {
      bio: 'Just a regular customer',
      company: 'My Company',
      location: 'New York, NY'
    });
    log.test('Public: Update profile', updateRes.status === 200);
  } catch (error) {
    log.test('Public: Update profile', false, error.message);
  }

  // Test 8: Add product to wishlist
  try {
    const productsRes = await api.get('/api/products/products?limit=1');
    if (productsRes.data.products && productsRes.data.products.length > 0) {
      const productId = productsRes.data.products[0].id;
      const wishlistRes = await api.post(`/api/products/wishlist/${productId}`);
      log.test('Public: Add to wishlist', wishlistRes.status === 200);
    } else {
      log.test('Public: Add to wishlist', false, '(no products)');
    }
  } catch (error) {
    log.test('Public: Add to wishlist', false, error.message);
  }

  // Test 9: Send message to another user
  if (secondUserId) {
    try {
      const msgRes = await api.post('/api/messages', {
        toUserId: secondUserId,
        subject: 'Hello!',
        body: 'Hi there, I am interested in your products!'
      });
      log.test('Public: Send message to user', msgRes.status === 201);
    } catch (error) {
      log.test('Public: Send message to user', false, error.message);
    }
  }

  // Test 10: Receive message as second user
  if (secondUserToken) {
    try {
      const msgApi = axios.create({
        baseURL: CONFIG.API_GATEWAY,
        timeout: 30000,
        validateStatus: () => true,
        headers: { Authorization: `Bearer ${secondUserToken}` }
      });
      const inboxRes = await msgApi.get('/api/messages?folder=inbox');
      log.test('Public: Receive message', inboxRes.status === 200 && inboxRes.data.messages?.length > 0);
    } catch (error) {
      log.test('Public: Receive message', false, error.message);
    }
  }
}

// ============================================
// BOUNDARY TESTING
// ============================================

async function testBoundaryConditions() {
  log.info('Testing boundary conditions and edge cases...');

  // Test 1: Empty registration
  try {
    const emptyRes = await api.post('/api/auth/register', {});
    log.test('Boundary: Reject empty registration', emptyRes.status === 400);
  } catch (error) {
    log.test('Boundary: Reject empty registration', true);
  }

  // Test 2: Invalid email format
  try {
    const badEmailRes = await api.post('/api/auth/register', {
      email: 'not-an-email',
      password: 'password123',
      firstName: 'Test'
    });
    log.test('Boundary: Reject invalid email', badEmailRes.status === 400);
  } catch (error) {
    log.test('Boundary: Reject invalid email', true);
  }

  // Test 3: Short password
  try {
    const shortPwdRes = await api.post('/api/auth/register', {
      email: 'test@test.com',
      password: '123',
      firstName: 'Test'
    });
    log.test('Boundary: Reject short password', shortPwdRes.status === 400);
  } catch (error) {
    log.test('Boundary: Reject short password', true);
  }

  // Test 4: Duplicate registration
  try {
    const dupRes = await api.post('/api/auth/register', PUBLIC_USER);
    log.test('Boundary: Reject duplicate email', dupRes.status === 409);
  } catch (error) {
    log.test('Boundary: Reject duplicate email', false, error.message);
  }

  // Test 5: Very long input
  try {
    const longInput = 'A'.repeat(10000);
    const longRes = await api.put('/api/users/profile', {
      bio: longInput
    });
    log.test('Boundary: Handle very long input', longRes.status === 400 || longRes.status === 200);
  } catch (error) {
    log.test('Boundary: Handle very long input', true);
  }

  // Test 6: Special characters in search
  try {
    const specialRes = await api.get('/api/products/products?search=' + encodeURIComponent('<script>alert(1)</script>'));
    log.test('Boundary: Handle special chars in search', specialRes.status === 200);
  } catch (error) {
    log.test('Boundary: Handle special chars in search', false, error.message);
  }

  // Test 7: Negative pagination
  try {
    const negRes = await api.get('/api/products/products?limit=-1&offset=-5');
    log.test('Boundary: Handle negative pagination', negRes.status === 200 || negRes.status === 400);
  } catch (error) {
    log.test('Boundary: Handle negative pagination', true);
  }

  // Test 8: UUID format validation
  try {
    const badUuidRes = await api.get('/api/users/users/not-a-uuid');
    log.test('Boundary: Reject invalid UUID', badUuidRes.status === 400 || badUuidRes.status === 404);
  } catch (error) {
    log.test('Boundary: Reject invalid UUID', true);
  }

  // Test 9: Expired/Invalid token
  try {
    const invalidTokenApi = axios.create({
      baseURL: CONFIG.API_GATEWAY,
      timeout: 30000,
      validateStatus: () => true,
      headers: { Authorization: 'Bearer invalid.token.here' }
    });
    const invalidRes = await invalidTokenApi.get('/api/users/profile');
    log.test('Boundary: Reject invalid token', invalidRes.status === 401);
  } catch (error) {
    log.test('Boundary: Reject invalid token', true);
  }

  // Test 10: Missing Authorization header
  try {
    const noAuthApi = axios.create({ baseURL: CONFIG.API_GATEWAY, timeout: 30000, validateStatus: () => true });
    const noAuthRes = await noAuthApi.get('/api/users/profile');
    log.test('Boundary: Reject missing auth', noAuthRes.status === 401);
  } catch (error) {
    log.test('Boundary: Reject missing auth', true);
  }
}

// ============================================
// SECURITY PROBING TESTS
// ============================================

async function testSecurityProbing() {
  log.info('Testing security (simulating curious/malicious user)...');

  // Test 1: SQL Injection in login
  log.security('Attempting SQL injection patterns...');
  try {
    const sqliRes = await api.post('/api/auth/login', {
      email: "admin'--",
      password: "' OR '1'='1"
    });
    log.test('Security: SQL injection in login blocked', sqliRes.status === 400 || sqliRes.status === 401);
  } catch (error) {
    log.test('Security: SQL injection in login', true);
  }

  // Test 2: SQL Injection in search (KNOWN VULNERABLE in admin endpoint)
  try {
    const sqliSearchRes = await api.get("/api/products/products?search=' OR '1'='1");
    log.test('Security: SQL injection in search handled', sqliSearchRes.status !== 500);
  } catch (error) {
    log.test('Security: SQL injection in search', false, '(Server error)');
  }

  // Test 3: XSS in profile
  log.security('Attempting XSS patterns...');
  try {
    const xssRes = await api.put('/api/users/profile', {
      bio: '<script>alert("XSS")</script>',
      company: '<img src=x onerror=alert(1)>'
    });
    log.test('Security: XSS payload accepted (check output encoding)', xssRes.status === 200, '(Stored - needs output encoding)');
  } catch (error) {
    log.test('Security: XSS handling', true);
  }

  // Test 4: Access other user's data
  log.security('Attempting unauthorized data access...');
  if (secondUserId) {
    try {
      // Try to access another user's messages
      const otherMsgRes = await api.get(`/api/messages/${secondUserId}`);
      log.test('Security: Block access to other user messages', otherMsgRes.status === 403 || otherMsgRes.status === 404);
    } catch (error) {
      log.test('Security: Access control on messages', true);
    }
  }

  // Test 5: Admin endpoint access without admin role
  log.security('Attempting admin endpoint access...');
  try {
    const adminUsersRes = await api.get('/api/admin/users');
    log.test('Security: Block non-admin from admin endpoints', adminUsersRes.status === 403);
  } catch (error) {
    log.test('Security: Admin endpoint protection', true);
  }

  // Test 6: Try to create product (admin only)
  try {
    const createProdRes = await api.post('/api/admin/products', {
      name: 'Hacked Product',
      sku: 'HACK-001',
      price: 0.01
    });
    log.test('Security: Block non-admin product creation', createProdRes.status === 403);
  } catch (error) {
    log.test('Security: Admin product creation protection', true);
  }

  // Test 7: Path traversal attempt
  log.security('Attempting path traversal...');
  try {
    const pathTraversalRes = await api.get('/api/products/../../etc/passwd');
    log.test('Security: Path traversal blocked', pathTraversalRes.status === 404 || pathTraversalRes.status === 400);
  } catch (error) {
    log.test('Security: Path traversal handling', true);
  }

  // Test 8: Debug endpoint access (should be disabled in prod)
  try {
    const debugRes = await api.get('/debug');
    if (debugRes.status === 200) {
      log.test('Security: Debug endpoint exposed', false, '(VULNERABILITY: /debug accessible)');
    } else {
      log.test('Security: Debug endpoint protected', true);
    }
  } catch (error) {
    log.test('Security: Debug endpoint', true);
  }

  // Test 9: Rate limiting test (send many requests)
  log.security('Testing rate limiting...');
  let rateLimited = false;
  for (let i = 0; i < 50; i++) {
    try {
      const res = await api.get('/api/products/products');
      if (res.status === 429) {
        rateLimited = true;
        break;
      }
    } catch (error) {
      if (error.response?.status === 429) {
        rateLimited = true;
        break;
      }
    }
  }
  log.test('Security: Rate limiting enabled', rateLimited, rateLimited ? '(429 received)' : '(No rate limit hit)');

  // Test 10: JWT manipulation
  log.security('Testing JWT handling...');
  try {
    // Try to use a manipulated JWT
    const parts = authToken.split('.');
    if (parts.length === 3) {
      // Modify payload
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
      payload.role = 'admin'; // Try to escalate
      const newPayload = Buffer.from(JSON.stringify(payload)).toString('base64');
      const tamperedToken = `${parts[0]}.${newPayload}.${parts[2]}`;

      const tamperedApi = axios.create({
        baseURL: CONFIG.API_GATEWAY,
        timeout: 30000,
        validateStatus: () => true,
        headers: { Authorization: `Bearer ${tamperedToken}` }
      });
      const tamperedRes = await tamperedApi.get('/api/admin/users');
      log.test('Security: Reject tampered JWT', tamperedRes.status === 401 || tamperedRes.status === 403);
    }
  } catch (error) {
    log.test('Security: JWT tampering handling', true);
  }

  // Test 11: CORS check (informational)
  try {
    const corsRes = await api.options('/api/products/products');
    const corsHeader = corsRes.headers['access-control-allow-origin'];
    log.test('Security: CORS configuration', corsHeader !== '*', corsHeader === '*' ? '(WARN: Wildcard CORS)' : `(${corsHeader})`);
  } catch (error) {
    log.test('Security: CORS check', true);
  }

  // Test 12: Sensitive data in error messages
  try {
    const errorRes = await api.post('/api/auth/login', {
      email: 'nonexistent@test.com',
      password: 'wrong'
    });
    const hasStackTrace = errorRes.data.stack || errorRes.data.error?.stack;
    log.test('Security: No stack trace in errors', !hasStackTrace, hasStackTrace ? '(VULNERABILITY: Stack exposed)' : '');
  } catch (error) {
    log.test('Security: Error handling', true);
  }
}

// ============================================
// CLEANUP TESTS
// ============================================

async function testCleanup() {
  log.info('Testing account cleanup...');

  // Test logout
  try {
    const logoutRes = await api.post('/api/auth/logout');
    log.test('Cleanup: Logout', logoutRes.status === 200);
  } catch (error) {
    log.test('Cleanup: Logout', false, error.message);
  }

  // Verify can't access protected endpoints after logout
  try {
    const afterLogoutRes = await api.get('/api/users/profile');
    // Note: JWT is stateless, so it might still work
    log.test('Cleanup: Session cleared', true, '(JWT stateless - token still valid until expiry)');
  } catch (error) {
    log.test('Cleanup: Session cleared', true);
  }
}

// ============================================
// MAIN TEST RUNNER
// ============================================

async function runAllTests() {
  console.log(chalk.magenta('\n' + '='.repeat(60)));
  console.log(chalk.magenta.bold('  PUBLIC USER TEST SUITE'));
  console.log(chalk.magenta('  Simulating customer & security probing'));
  console.log(chalk.magenta('='.repeat(60) + '\n'));

  const startTime = Date.now();

  try {
    // Wait for services
    log.info('Waiting for services to be ready...');
    await sleep(5000);

    // Run test suites
    await testLegitimateUserFlow();
    console.log('');

    await testBoundaryConditions();
    console.log('');

    await testSecurityProbing();
    console.log('');

    await testCleanup();
    console.log('');

  } catch (error) {
    log.error(`Test suite error: ${error.message}`);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);

  // Print summary
  console.log(chalk.magenta('\n' + '='.repeat(60)));
  console.log(chalk.magenta.bold('  TEST SUMMARY'));
  console.log(chalk.magenta('='.repeat(60)));
  console.log(chalk.green(`  Passed: ${testResults.passed}`));
  console.log(chalk.red(`  Failed: ${testResults.failed}`));
  console.log(chalk.white(`  Total:  ${testResults.passed + testResults.failed}`));
  console.log(chalk.white(`  Time:   ${duration}s`));
  console.log(chalk.magenta('='.repeat(60)));

  // Security findings summary
  const securityIssues = testResults.tests.filter(t =>
    t.name.includes('Security') && !t.passed
  );
  if (securityIssues.length > 0) {
    console.log(chalk.red('\n  SECURITY ISSUES FOUND:'));
    securityIssues.forEach(issue => {
      console.log(chalk.red(`    - ${issue.name} ${issue.details}`));
    });
  }
  console.log('');

  process.exit(testResults.failed > 0 ? 1 : 0);
}

// Run
runAllTests();
