import { Pool } from 'pg';

import dotenv from 'dotenv';
import { hashPassword } from '../lib/auth';
dotenv.config();

const connectionStr = process.env.DATABASE_URL;
console.log(connectionStr)

if (!connectionStr) {
  throw new Error(
    "Database url not found.",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Initialize database schema with raw SQL
export async function initializeDatabase() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    //creating the tables


    //users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        is_admin BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    //confessions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS confessions (
        confession_id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        is_anonymous BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    //comments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS comments (
        comment_id SERIAL PRIMARY KEY,
        confession_id INT REFERENCES confessions(confession_id) ON DELETE CASCADE,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        comment_text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    //reactions table with proper constraints for confession OR comment reactions
    await client.query(`
      CREATE TABLE IF NOT EXISTS reactions (
        reaction_id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        confession_id INT REFERENCES confessions(confession_id) ON DELETE CASCADE,
        comment_id INT REFERENCES comments(comment_id) ON DELETE CASCADE,
        reaction_type VARCHAR(10) NOT NULL CHECK (reaction_type IN ('like', 'dislike')),
        created_at TIMESTAMP DEFAULT NOW(),
        CHECK (
          (confession_id IS NOT NULL AND comment_id IS NULL) OR
          (confession_id IS NULL AND comment_id IS NOT NULL)
        )
      )
    `);

    //separate unique indexes for confession and comment reactions
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS unique_user_confession_reaction 
      ON reactions (user_id, confession_id) 
      WHERE comment_id IS NULL
    `);

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS unique_user_comment_reaction 
      ON reactions (user_id, comment_id) 
      WHERE confession_id IS NULL
    `);

    //reports table
    await client.query(`
      CREATE TABLE IF NOT EXISTS reports (
        report_id SERIAL PRIMARY KEY,
        reporter_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        confession_id INT REFERENCES confessions(confession_id) ON DELETE SET NULL,
        comment_id INT REFERENCES comments(comment_id) ON DELETE SET NULL,
        reason TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    //admins table
    await client.query(`
      CREATE TABLE IF NOT EXISTS admins (
        admin_id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE UNIQUE,
        role VARCHAR(50) DEFAULT 'moderator',
        assigned_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Seed an admin
    const adminCheck = await client.query("SELECT 1 FROM users WHERE email = 'sakin.cse21@gmail.com'");
    if (adminCheck.rowCount === 0) {
      const adminPassword = await hashPassword('12345678');
      await client.query(
        `INSERT INTO users (name, email, password_hash, is_admin) VALUES ($1, $2, $3, $4)`,
        ['Admin User', 'sakin.cse21@gmail.com', adminPassword, true]
      );
      console.log('Admin created successfully.');
    }

    await client.query('COMMIT');
    console.log('Database schema initialized successfully.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error initializing database:', error);
    throw error;
  } finally {
    client.release();
  }
}
