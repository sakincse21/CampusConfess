import { Request, Response } from "express";
import { pool } from "../../config/db";
import { generateToken, hashPassword, verifyPassword } from "../../lib/auth";

export const registerUser = async (req:Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    //checking existing user || where condition
    const existingUser = await pool.query(
      `SELECT user_id FROM users WHERE email = $1`,
      [email]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const password_hash = await hashPassword(password);

    //inserting new user into users table || insertion
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash, is_admin) VALUES ($1, $2, $3, $4) RETURNING user_id, name, email, is_admin",
      [name, email, password_hash, false]
    );

    const user = result.rows[0];
    const token = generateToken({
      user_id: user.user_id,
      email: user.email,
      is_admin: user.is_admin,
    });

    res.json({
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        is_admin: user.is_admin,
      },
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const loginUser = async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: 'Missing email or password' });
      }

      //checking if user exist || where condition
      const result = await pool.query(
        'SELECT user_id, name, email, password_hash, is_admin FROM users WHERE email = $1',
        [email]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      const user = result.rows[0];

      const isValid = await verifyPassword(password, user.password_hash);
      if (!isValid) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      const token = generateToken({
        user_id: user.user_id,
        email: user.email,
        is_admin: user.is_admin,
      });

      res.json({
        token,
        user: {
          user_id: user.user_id,
          name: user.name,
          email: user.email,
          is_admin: user.is_admin,
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }