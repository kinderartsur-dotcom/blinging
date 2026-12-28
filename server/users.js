const express = require('express');
const pool = require('./db');
const authMiddleware = require('./authMiddleware');

const router = express.Router();

// Пошук користувачів за нікнеймом
router.get('/search', authMiddleware, async (req, res) => {
  try {
    const query = req.query.username;

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      return res.status(400).json({
        error: 'Введи щонайменше 2 символи нікнейму'
      });
    }

    const result = await pool.query(
      `SELECT id, username, display_name
       FROM users
       WHERE username ILIKE $1
       AND id != $2
       ORDER BY username
       LIMIT 20`,
      [`%${query.trim()}%`, req.userId]
    );

    res.json({
      users: result.rows.map(user => ({
        id: user.id,
        username: user.username,
        displayName: user.display_name
      }))
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: 'Помилка пошуку користувачів'
    });
  }
});

module.exports = router;
