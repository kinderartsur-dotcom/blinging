const express = require('express');
const pool = require('./db');
const authMiddleware = require('./authMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Перевірка ID
function validId(id) {
  return typeof id === 'string' && /^[1-9]\d*$/.test(id);
}

// Перевірка участі користувача в чаті
async function isMember(chatId, userId) {
  const result = await pool.query(
    `SELECT 1 FROM chat_members
     WHERE chat_id = $1 AND user_id = $2`,
    [chatId, userId]
  );

  return result.rows.length > 0;
}

// Створення приватного чату
router.post('/', async (req, res) => {
  const otherUserId = String(req.body.userId || '');

  if (!validId(otherUserId) || otherUserId === String(req.userId)) {
    return res.status(400).json({
      error: 'Некоректний користувач'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const pairKey = [String(req.userId), otherUserId]
      .sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1)
      .join(':');

    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [pairKey]
    );

    const existing = await client.query(
      `SELECT c.id
       FROM chats c
       JOIN chat_members cm ON cm.chat_id = c.id
       GROUP BY c.id
       HAVING COUNT(*) = 2
       AND COUNT(*) FILTER (
         WHERE cm.user_id = ANY($1::bigint[])
       ) = 2
       LIMIT 1`,
      [[req.userId, otherUserId]]
    );

    if (existing.rows.length) {
      await client.query('COMMIT');

      return res.json({
        chatId: existing.rows[0].id,
        existing: true
      });
    }

    const userExists = await client.query(
      'SELECT id FROM users WHERE id = $1',
      [otherUserId]
    );

    if (!userExists.rows.length) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        error: 'Користувача не знайдено'
      });
    }

    const chat = await client.query(
      'INSERT INTO chats DEFAULT VALUES RETURNING id'
    );

    const chatId = chat.rows[0].id;

    await client.query(
      `INSERT INTO chat_members (chat_id, user_id)
       VALUES ($1, $2), ($1, $3)`,
      [chatId, req.userId, otherUserId]
    );

    await client.query('COMMIT');

    res.status(201).json({
      chatId,
      existing: false
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);

    res.status(500).json({
      error: 'Не вдалося створити чат'
    });
  } finally {
    client.release();
  }
});

// Список чатів користувача
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         c.id,
         c.created_at,
         (
           SELECT json_build_object(
             'id', u.id,
             'username', u.username,
             'displayName', u.display_name
           )
           FROM chat_members other_member
           JOIN users u ON u.id = other_member.user_id
           WHERE other_member.chat_id = c.id
             AND other_member.user_id != $1
           LIMIT 1
         ) AS other_user,
         (
           SELECT json_build_object(
             'id', m.id,
             'content', m.content,
             'senderId', m.sender_id,
             'createdAt', m.created_at
           )
           FROM messages m
           WHERE m.chat_id = c.id
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT 1
         ) AS last_message
       FROM chats c
       JOIN chat_members cm ON cm.chat_id = c.id
       WHERE cm.user_id = $1
       ORDER BY c.created_at DESC`,
      [req.userId]
    );

    res.json({ chats: result.rows });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'Не вдалося отримати чати'
    });
  }
});

// Історія повідомлень
router.get('/:chatId/messages', async (req, res) => {
  const { chatId } = req.params;

  if (!validId(chatId)) {
    return res.status(400).json({
      error: 'Некоректний ID чату'
    });
  }

  try {
    if (!(await isMember(chatId, req.userId))) {
      return res.status(403).json({
        error: 'Немає доступу до цього чату'
      });
    }

    const result = await pool.query(
      `SELECT * FROM (
         SELECT id, chat_id, sender_id, content, created_at
         FROM messages
         WHERE chat_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 100
       ) recent
       ORDER BY created_at ASC, id ASC`,
      [chatId]
    );

    res.json({ messages: result.rows });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'Не вдалося завантажити повідомлення'
    });
  }
});

// Надсилання повідомлення
router.post('/:chatId/messages', async (req, res) => {
  const { chatId } = req.params;
  const content = req.body.content;

  if (!validId(chatId)) {
    return res.status(400).json({
      error: 'Некоректний ID чату'
    });
  }

  if (typeof content !== 'string' ||
      !content.trim() ||
      content.trim().length > 4000) {
    return res.status(400).json({
      error: 'Повідомлення має містити від 1 до 4000 символів'
    });
  }

  try {
    if (!(await isMember(chatId, req.userId))) {
      return res.status(403).json({
        error: 'Немає доступу до цього чату'
      });
    }

    const result = await pool.query(
      `INSERT INTO messages (chat_id, sender_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, chat_id, sender_id, content, created_at`,
      [chatId, req.userId, content.trim()]
    );

    res.status(201).json({
      message: result.rows[0]
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'Не вдалося надіслати повідомлення'
    });
  }
});

module.exports = router;

