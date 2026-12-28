const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { username, email, password, displayName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        error: 'Заповни всі обов’язкові поля'
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
      return res.status(400).json({
        error: 'Ім’я користувача має містити від 3 до 30 символів'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: 'Пароль має містити щонайменше 8 символів'
      });
    }

    if (password.length > 128) {
      return res.status(400).json({
        error: 'Пароль занадто довгий'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash, display_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, display_name`,
      [
        cleanUsername,
        cleanEmail,
        passwordHash,
        displayName?.trim() || cleanUsername
      ]
    );

    res.status(201).json({ user: result.rows[0] });

  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Ім’я користувача або email вже зайняті'
      });
    }

    console.error(error);
    res.status(500).json({ error: 'Помилка сервера' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: 'Введи email і пароль'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [cleanEmail]
    );

    if (!result.rows.length) {
      return res.status(401).json({
        error: 'Неправильний email або пароль'
      });
    }

    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);

    if (!valid) {
      return res.status(401).json({
        error: 'Неправильний email або пароль'
      });
    }

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.display_name
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Помилка сервера' });
  }
});

module.exports = router;
