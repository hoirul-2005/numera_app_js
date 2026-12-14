const mysql = require('mysql2/promise');
const { timingSafeEqual } = require('node:crypto');

const TABLE = `quiz_results`;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_RESULTS_PER_REQUEST = 1000;

class ValidationError extends Error {}

function respond(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(body);
}

function getAdminKey() {
  return process.env.NUMERA_ADMIN_KEY || '';
}

function authorized(req) {
  const expected = getAdminKey();
  const provided = req.headers['x-admin-key'];
  if (!expected || typeof provided !== 'string') return false;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string') throw new ValidationError(`Nilai ${field} tidak valid.`);
  const text = value.trim();
  if (!text || [...text].length > maxLength) throw new ValidationError(`Nilai ${field} tidak valid.`);
  return text;
}

function positiveInteger(value, field, max) {
  const number = typeof value === 'number' ? value
    : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number < 0 || number > max) {
    throw new ValidationError(`Nilai ${field} di luar batas atau tidak valid.`);
  }
  return number;
}

function normalizeResult(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new ValidationError('Format hasil tidak valid.');
  }
  const clientId = requiredText(entry.id, 'id', 100);
  const userId = requiredText(entry.userId ?? 'guest', 'userId', 100);
  const username = requiredText(entry.username ?? 'tanpa-akun', 'username', 80);
  const name = requiredText(entry.name ?? username, 'name', 100);
  const rawType = typeof entry.type === 'string' ? entry.type.trim().toLowerCase() : '';
  const type = rawType === 'evaluasi' ? 'Evaluasi'
    : rawType === 'latihan' || rawType === 'ayo berlatih' ? 'Latihan' : '';
  if (!type) throw new ValidationError('Jenis hasil tidak valid.');

  const correct = positiveInteger(entry.correct, 'correct', 100);
  const total = positiveInteger(entry.total, 'total', 100);
  const score = positiveInteger(entry.score, 'score', 100);
  const passingScore = positiveInteger(entry.kkm ?? 75, 'kkm', 100);
  const completedAt = positiveInteger(entry.t, 't', 9999999999999);
  const status = requiredText(entry.status ?? (score >= passingScore ? 'Tuntas' : 'Belum Tuntas'), 'status', 20);
  if (total === 0 || correct > total || score !== Math.round((correct / total) * 100)) {
    throw new ValidationError('Nilai hasil tidak konsisten.');
  }
  if (!['Tuntas', 'Belum Tuntas'].includes(status)
      || (Object.hasOwn(entry, 'kkm') && status !== (score >= passingScore ? 'Tuntas' : 'Belum Tuntas'))) {
    throw new ValidationError('Status hasil tidak konsisten.');
  }

  return [clientId, userId, username, name, type, correct, total, score, passingScore, status, completedAt];
}

function databaseConfig() {
  const required = ['MYSQL_HOST', 'MYSQL_DATABASE', 'MYSQL_USER'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Konfigurasi MySQL belum lengkap (${missing.join(', ')}).`);
  const port = positiveInteger(process.env.MYSQL_PORT || '3306', 'MYSQL_PORT', 65535);
  if (port === 0) throw new Error('MYSQL_PORT harus lebih besar dari 0.');
  return {
    host: process.env.MYSQL_HOST,
    port,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    ssl: process.env.MYSQL_SSL === 'true'
      ? (process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA } : {})
      : undefined,
    waitForConnections: true,
    connectionLimit: 2,
    queueLimit: 0,
    enableKeepAlive: true
  };
}

function getPool() {
  if (!globalThis.numeraMysqlPool) globalThis.numeraMysqlPool = mysql.createPool(databaseConfig());
  return globalThis.numeraMysqlPool;
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_BODY_BYTES) throw Object.assign(new Error('Ukuran data terlalu besar.'), { status: 413 });
      try { return JSON.parse(req.body.toString('utf8')); }
      catch { throw Object.assign(new Error('Format JSON tidak valid.'), { status: 400 }); }
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body) > MAX_BODY_BYTES) throw Object.assign(new Error('Ukuran data terlalu besar.'), { status: 413 });
      try { return JSON.parse(req.body); }
      catch { throw Object.assign(new Error('Format JSON tidak valid.'), { status: 400 }); }
    }
    return req.body;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Ukuran data terlalu besar.'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Format JSON tidak valid.'), { status: 400 }); }
}

module.exports = async function handler(req, res) {
  const method = req.method || 'GET';
  const contentLength = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return respond(res, 413, { error: 'Ukuran data terlalu besar.' });
  }
  if (!['GET', 'POST', 'DELETE'].includes(method)) {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return respond(res, 405, { error: 'Metode tidak diizinkan.' });
  }
  if ((method === 'GET' || method === 'DELETE') && !authorized(req)) {
    return respond(res, getAdminKey() ? 401 : 503, {
      error: getAdminKey() ? 'Kunci admin server tidak valid.' : 'Kunci admin server belum dikonfigurasi.'
    });
  }
  if (method === 'POST' && String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return respond(res, 415, { error: 'Kirim data dengan format JSON.' });
  }

  try {
    const pool = getPool();
    if (method === 'GET') {
      const [rows] = await pool.query(
        `SELECT client_id, user_id, username, student_name, result_type, correct_count,
                total_count, score, passing_score, result_status, completed_at
         FROM ${TABLE} ORDER BY completed_at DESC LIMIT 10000`
      );
      const results = rows.map((row) => ({
        id: row.client_id,
        userId: row.user_id,
        username: row.username,
        name: row.student_name,
        type: row.result_type,
        correct: Number(row.correct_count),
        total: Number(row.total_count),
        score: Number(row.score),
        kkm: Number(row.passing_score),
        status: row.result_status,
        t: Number(row.completed_at),
        _shared: true
      }));
      return respond(res, 200, { results });
    }

    if (method === 'DELETE') {
      const clientId = requiredText(req.query?.id, 'id', 100);
      const [result] = await pool.execute('DELETE FROM quiz_results WHERE client_id = ?', [clientId]);
      return respond(res, 200, { deleted: result.affectedRows > 0 });
    }

    const payload = await readJsonBody(req);
    const entries = Array.isArray(payload) ? payload : payload?.results;
    if (!Array.isArray(entries) || entries.length < 1 || entries.length > MAX_RESULTS_PER_REQUEST) {
      return respond(res, 400, { error: 'Daftar hasil tidak valid.' });
    }
    const normalized = entries.map(normalizeResult);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const sql = `INSERT INTO quiz_results
        (client_id, user_id, username, student_name, result_type, correct_count,
         total_count, score, passing_score, result_status, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), username = VALUES(username),
        student_name = VALUES(student_name), result_type = VALUES(result_type),
        correct_count = VALUES(correct_count), total_count = VALUES(total_count),
        score = VALUES(score), passing_score = VALUES(passing_score),
        result_status = VALUES(result_status), completed_at = VALUES(completed_at)`;
      for (const result of normalized) await connection.execute(sql, result);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return respond(res, 200, { saved: normalized.length });
  } catch (error) {
    if (error instanceof ValidationError || error.status) {
      return respond(res, error.status || 400, { error: error.message });
    }
    console.error('NUMERA Vercel results API:', error);
    return respond(res, 503, { error: 'Server nilai belum siap. Periksa environment variables dan skema database.' });
  }
};
