// src/index.ts
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

const PORT = Number(process.env.PORT || 5001);
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://appuser:supersecret@db:5432/appdb';

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

// Helper that retries connecting to the DB
async function waitForDb(retries = 10, delayMs = 2000): Promise<void> {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query('SELECT 1');
      console.log('✅ Postgres is ready');
      return;
    } catch (err) {
      console.log(`Postgres not ready yet (attempt ${i + 1}/${retries}) — retrying in ${delayMs}ms`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('Could not connect to Postgres after multiple attempts');
}

const app = express();
app.use(express.json());

// Root
app.get('/', (_req: Request, res: Response) => {
  res.send('Hello from Docker + Node + TypeScript + Nodemon!');
});

// Health endpoint (useful for docker-compose or k8s)
app.get('/health', async (_req: Request, res: Response) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    res.status(503).json({ status: 'unhealthy', error: String(err) });
  }
});

// Example: list users
app.get('/users', async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query('SELECT id, name, email, created_at FROM users ORDER BY id');
    res.json(rows);
  } catch (err) {
    console.error('GET /users error', err);
    res.status(500).json({ error: 'db error' });
  }
});

// Example: create user
app.post('/users', async (req: Request, res: Response) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'name and email required' });

  try {
    const { rows } = await pool.query(
      'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id, name, email, created_at',
      [name, email]
    );
    res.status(201).json(rows[0]);
  } catch (err: any) {
    console.error('POST /users error', err);
    if (err.code === '23505') {
      // unique_violation
      return res.status(409).json({ error: 'email already exists' });
    }
    res.status(500).json({ error: 'db error' });
  }
});

// Graceful shutdown
async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}, closing server...`);
  try {
    await pool.end();
    console.log('Postgres pool closed');
    process.exit(0);
  } catch (err) {
    console.error('Error during shutdown', err);
    process.exit(1);
  }
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Start server after DB ready
(async function start() {
  try {
    await waitForDb(10, 2000);
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start application:', err);
    process.exit(1);
  }
})();