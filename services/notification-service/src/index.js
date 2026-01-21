/**
 * NexusCloud Notification Service
 * Real-time notifications, email, and internal messaging
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Pool } = require('pg');
const redis = require('redis');
const jwt = require('jsonwebtoken');
const amqp = require('amqplib');
const nodemailer = require('nodemailer');
const Handlebars = require('handlebars');
const WebSocket = require('ws');
const http = require('http');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3004;
const WS_PORT = process.env.WS_PORT || 3005;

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

// Email transporter (mock SMTP for dev)
const emailTransporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'mailhog',
  port: process.env.SMTP_PORT || 1025,
  secure: false,
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  } : undefined
});

// Email templates
const emailTemplates = {
  welcome: Handlebars.compile(`
    <h1>Welcome to NexusCloud, {{firstName}}!</h1>
    <p>Thanks for joining the future of enterprise software.</p>
    <p>Get started by exploring our <a href="{{dashboardUrl}}">dashboard</a>.</p>
    <p>- The NexusCloud Team</p>
  `),
  passwordReset: Handlebars.compile(`
    <h1>Password Reset Request</h1>
    <p>Hi {{firstName}},</p>
    <p>Click <a href="{{resetUrl}}">here</a> to reset your password.</p>
    <p>This link expires in 1 hour.</p>
    <p>If you didn't request this, please ignore this email.</p>
  `),
  notification: Handlebars.compile(`
    <h1>{{title}}</h1>
    <p>{{message}}</p>
    <p><a href="{{actionUrl}}">{{actionText}}</a></p>
  `)
};

// WebSocket server for real-time notifications
const wss = new WebSocket.Server({ port: WS_PORT });
const wsClients = new Map(); // userId -> WebSocket[]

wss.on('connection', (ws, req) => {
  // Extract token from query string
  const url = new URL(req.url, `http://localhost:${WS_PORT}`);
  const token = url.searchParams.get('token');

  if (!token) {
    ws.close(4001, 'Authentication required');
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId;

    // Store connection
    if (!wsClients.has(userId)) {
      wsClients.set(userId, []);
    }
    wsClients.get(userId).push(ws);

    console.log(`WebSocket connected: user ${userId}`);

    ws.on('close', () => {
      const connections = wsClients.get(userId);
      if (connections) {
        const index = connections.indexOf(ws);
        if (index > -1) connections.splice(index, 1);
        if (connections.length === 0) wsClients.delete(userId);
      }
      console.log(`WebSocket disconnected: user ${userId}`);
    });

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message);
        // Handle ping/pong for keepalive
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch (e) {
        console.error('WebSocket message error:', e);
      }
    });

    // Send connection confirmation
    ws.send(JSON.stringify({ type: 'connected', userId }));

  } catch (error) {
    ws.close(4002, 'Invalid token');
  }
});

// RabbitMQ consumer for events
let rabbitChannel;
(async () => {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://rabbitmq:5672');
    rabbitChannel = await conn.createChannel();

    // Create exchange and queues
    await rabbitChannel.assertExchange('nexuscloud.events', 'topic', { durable: true });
    const q = await rabbitChannel.assertQueue('notifications', { durable: true });

    // Bind to relevant events
    await rabbitChannel.bindQueue(q.queue, 'nexuscloud.events', 'user.*');
    await rabbitChannel.bindQueue(q.queue, 'nexuscloud.events', 'product.*');
    await rabbitChannel.bindQueue(q.queue, 'nexuscloud.events', 'order.*');

    // Consume events
    rabbitChannel.consume(q.queue, async (msg) => {
      if (msg) {
        try {
          const event = JSON.parse(msg.content.toString());
          const routingKey = msg.fields.routingKey;
          console.log(`Received event: ${routingKey}`, event);

          await processEvent(routingKey, event);
          rabbitChannel.ack(msg);
        } catch (error) {
          console.error('Event processing error:', error);
          rabbitChannel.nack(msg, false, false);
        }
      }
    });

    console.log('RabbitMQ consumer connected');
  } catch (error) {
    console.log('RabbitMQ connection failed:', error.message);
  }
})();

// Process incoming events
async function processEvent(routingKey, event) {
  switch (routingKey) {
    case 'user.registered':
      await sendWelcomeEmail(event.userId, event.email, event.firstName);
      break;
    case 'user.activity':
      // Could trigger notifications for certain activities
      break;
    case 'product.review.added':
      // Notify product owner
      break;
    default:
      console.log(`Unhandled event: ${routingKey}`);
  }
}

// Initialize database
async function initDatabase() {
  const createNotificationsTable = `
    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL,
      type VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT,
      data JSONB DEFAULT '{}',
      is_read BOOLEAN DEFAULT false,
      read_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createMessagesTable = `
    CREATE TABLE IF NOT EXISTS messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      from_user_id UUID NOT NULL,
      to_user_id UUID NOT NULL,
      subject VARCHAR(255),
      body TEXT NOT NULL,
      is_read BOOLEAN DEFAULT false,
      read_at TIMESTAMP,
      parent_id UUID REFERENCES messages(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createEmailLogsTable = `
    CREATE TABLE IF NOT EXISTS email_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      to_email VARCHAR(255) NOT NULL,
      from_email VARCHAR(255),
      subject VARCHAR(255),
      template VARCHAR(100),
      status VARCHAR(50),
      error_message TEXT,
      sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  try {
    await pool.query(createNotificationsTable);
    await pool.query(createMessagesTable);
    await pool.query(createEmailLogsTable);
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

// Send push notification to user
async function sendPushNotification(userId, notification) {
  const connections = wsClients.get(userId);
  if (connections && connections.length > 0) {
    const message = JSON.stringify({
      type: 'notification',
      data: notification
    });
    connections.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
    return true;
  }
  return false;
}

// Send welcome email
async function sendWelcomeEmail(userId, email, firstName) {
  try {
    const html = emailTemplates.welcome({
      firstName: firstName || 'User',
      dashboardUrl: 'http://localhost:3000/dashboard'
    });

    await emailTransporter.sendMail({
      from: '"NexusCloud" <noreply@nexuscloud.io>',
      to: email,
      subject: 'Welcome to NexusCloud!',
      html
    });

    await pool.query(
      'INSERT INTO email_logs (to_email, from_email, subject, template, status) VALUES ($1, $2, $3, $4, $5)',
      [email, 'noreply@nexuscloud.io', 'Welcome to NexusCloud!', 'welcome', 'sent']
    );

    console.log(`Welcome email sent to ${email}`);
  } catch (error) {
    console.error('Failed to send welcome email:', error);
    await pool.query(
      'INSERT INTO email_logs (to_email, subject, template, status, error_message) VALUES ($1, $2, $3, $4, $5)',
      [email, 'Welcome to NexusCloud!', 'welcome', 'failed', error.message]
    );
  }
}

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'notification-service',
    version: '1.0.0',
    wsConnections: wsClients.size
  });
});

// Get user notifications
app.get('/notifications', authenticate, async (req, res) => {
  try {
    const { limit = 50, offset = 0, unreadOnly } = req.query;

    let query = 'SELECT * FROM notifications WHERE user_id = $1';
    const params = [req.userId];

    if (unreadOnly === 'true') {
      query += ' AND is_read = false';
    }

    query += ' ORDER BY created_at DESC LIMIT $2 OFFSET $3';
    params.push(parseInt(limit), parseInt(offset));

    const result = await pool.query(query, params);

    // Get unread count
    const unreadResult = await pool.query(
      'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.userId]
    );

    res.json({
      notifications: result.rows,
      unreadCount: parseInt(unreadResult.rows[0].count)
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Mark notification as read
app.put('/notifications/:notificationId/read', authenticate, async (req, res) => {
  try {
    const { notificationId } = req.params;

    await pool.query(
      'UPDATE notifications SET is_read = true, read_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2',
      [notificationId, req.userId]
    );

    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Mark all notifications as read
app.put('/notifications/read-all', authenticate, async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET is_read = true, read_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND is_read = false',
      [req.userId]
    );

    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark all read error:', error);
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
});

// Create notification (internal use)
app.post('/notifications', authenticate, async (req, res) => {
  try {
    const { userId, type, title, message, data } = req.body;

    // Only admins can create notifications for other users
    if (userId !== req.userId && req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Cannot create notifications for other users' });
    }

    const result = await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, data)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [userId, type, title, message, JSON.stringify(data || {})]
    );

    const notification = result.rows[0];

    // Send push notification
    await sendPushNotification(userId, notification);

    res.status(201).json({ message: 'Notification created', notification });
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ error: 'Failed to create notification' });
  }
});

// Get messages (inbox)
app.get('/messages', authenticate, async (req, res) => {
  try {
    const { folder = 'inbox', limit = 50, offset = 0 } = req.query;

    let query;
    if (folder === 'inbox') {
      query = `
        SELECT m.*, u.email as from_email, u.first_name as from_first_name, u.last_name as from_last_name
        FROM messages m
        LEFT JOIN users u ON m.from_user_id = u.id
        WHERE m.to_user_id = $1
        ORDER BY m.created_at DESC
        LIMIT $2 OFFSET $3
      `;
    } else {
      query = `
        SELECT m.*, u.email as to_email, u.first_name as to_first_name, u.last_name as to_last_name
        FROM messages m
        LEFT JOIN users u ON m.to_user_id = u.id
        WHERE m.from_user_id = $1
        ORDER BY m.created_at DESC
        LIMIT $2 OFFSET $3
      `;
    }

    const result = await pool.query(query, [req.userId, parseInt(limit), parseInt(offset)]);

    res.json({ messages: result.rows });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Get single message
app.get('/messages/:messageId', authenticate, async (req, res) => {
  try {
    const { messageId } = req.params;

    const result = await pool.query(
      `SELECT m.*,
              fu.email as from_email, fu.first_name as from_first_name, fu.last_name as from_last_name,
              tu.email as to_email, tu.first_name as to_first_name, tu.last_name as to_last_name
       FROM messages m
       LEFT JOIN users fu ON m.from_user_id = fu.id
       LEFT JOIN users tu ON m.to_user_id = tu.id
       WHERE m.id = $1 AND (m.to_user_id = $2 OR m.from_user_id = $2)`,
      [messageId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const message = result.rows[0];

    // Mark as read if recipient
    if (message.to_user_id === req.userId && !message.is_read) {
      await pool.query(
        'UPDATE messages SET is_read = true, read_at = CURRENT_TIMESTAMP WHERE id = $1',
        [messageId]
      );
    }

    // Get thread if this is a reply
    let thread = [];
    if (message.parent_id) {
      const threadResult = await pool.query(
        `SELECT m.*, u.email as from_email, u.first_name as from_first_name
         FROM messages m
         LEFT JOIN users u ON m.from_user_id = u.id
         WHERE m.id = $1 OR m.parent_id = $1
         ORDER BY m.created_at ASC`,
        [message.parent_id]
      );
      thread = threadResult.rows;
    }

    res.json({ message, thread });
  } catch (error) {
    console.error('Get message error:', error);
    res.status(500).json({ error: 'Failed to fetch message' });
  }
});

// Send message
app.post('/messages', authenticate, async (req, res) => {
  try {
    const { toUserId, subject, body, parentId } = req.body;

    if (!toUserId || !body) {
      return res.status(400).json({ error: 'Recipient and body are required' });
    }

    // Check if recipient exists
    const userCheck = await pool.query('SELECT id FROM users WHERE id = $1', [toUserId]);
    if (userCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Recipient not found' });
    }

    const result = await pool.query(
      `INSERT INTO messages (from_user_id, to_user_id, subject, body, parent_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.userId, toUserId, subject, body, parentId]
    );

    const message = result.rows[0];

    // Create notification for recipient
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, data)
       VALUES ($1, 'message', 'New message', $2, $3)`,
      [toUserId, `You have a new message${subject ? `: ${subject}` : ''}`, JSON.stringify({ messageId: message.id })]
    );

    // Send push notification
    await sendPushNotification(toUserId, {
      type: 'message',
      title: 'New message',
      message: subject || 'You have a new message'
    });

    res.status(201).json({ message: 'Message sent', data: message });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Send email (admin or system)
app.post('/email', authenticate, async (req, res) => {
  try {
    if (req.userRole !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { to, subject, template, data } = req.body;

    let html;
    if (template && emailTemplates[template]) {
      html = emailTemplates[template](data || {});
    } else if (req.body.html) {
      html = req.body.html;
    } else {
      return res.status(400).json({ error: 'Template or HTML content required' });
    }

    await emailTransporter.sendMail({
      from: '"NexusCloud" <noreply@nexuscloud.io>',
      to,
      subject,
      html
    });

    await pool.query(
      'INSERT INTO email_logs (to_email, from_email, subject, template, status) VALUES ($1, $2, $3, $4, $5)',
      [to, 'noreply@nexuscloud.io', subject, template || 'custom', 'sent']
    );

    res.json({ message: 'Email sent' });
  } catch (error) {
    console.error('Send email error:', error);
    res.status(500).json({ error: 'Failed to send email', details: error.message });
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
    ║       NexusCloud Notification Service         ║
    ║       Email. Messages. Real-time.             ║
    ╠═══════════════════════════════════════════════╣
    ║  HTTP Port: ${PORT}                              ║
    ║  WebSocket Port: ${WS_PORT}                         ║
    ╚═══════════════════════════════════════════════╝
  `);
  await initDatabase();
});

module.exports = { app, server, wss };
