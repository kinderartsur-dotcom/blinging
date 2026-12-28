require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const pool = require('./db');

const authRouter = require('./auth');
const authMiddleware = require('./authMiddleware');
const usersRouter = require('./users');
const chatsRouter = require('./chats');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.use('/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      ok: true,
      service: 'Blinging API',
      database: 'connected'
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Database unavailable'
    });
  }
});

app.use('/auth', authRouter);
app.use('/users', usersRouter);
app.use('/chats', chatsRouter);

app.get('/protected', authMiddleware, (req, res) => {
  res.json({
    ok: true,
    userId: req.userId
  });
});

const PORT = 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Blinging API запущено на порту ${PORT}`);
});

