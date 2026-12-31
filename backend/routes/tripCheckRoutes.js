const express = require('express');
const crypto = require('crypto');
const { z } = require('../utils/zod');
const { db } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/authMiddleware');
const { validate } = require('../validators');

const rupees = z.number().int().min(0).max(5000).optional();

const tripCheckSchema = z
  .object({
    trip: z.string().trim().min(3).max(200),
    shownFare: rupees,
    paidFare: rupees,
    shownMinutes: z.number().int().min(0).max(1000).optional(),
    tookMinutes: z.number().int().min(1).max(600).optional()
  })
  .strict()
  .refine((check) => check.paidFare !== undefined || check.tookMinutes !== undefined, {
    message: 'Enter the fare you paid or the time it took.'
  });

/**
 * What students say a trip really cost and took, next to what the app showed.
 * Anyone may send one; no name, email or account is stored with it.
 */
function createTripCheckRoutes() {
  const router = express.Router();

  router.post('/trip-checks', validate({ body: tripCheckSchema }), (req, res, next) => {
    try {
      const { trip, shownFare, paidFare, shownMinutes, tookMinutes } = req.body;
      db.prepare(
        `INSERT INTO trip_checks (id, trip, shown_fare, paid_fare, shown_minutes, took_minutes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        // Map pins never belong here, whatever the sender put in
        trip.replace(/\[[^\]]*\]/g, '').trim(),
        shownFare ?? null,
        paidFare ?? null,
        shownMinutes ?? null,
        tookMinutes ?? null,
        Date.now()
      );
      res.status(201).json({ status: 'success' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/trip-checks', authenticate, requireRole(['admin']), (req, res, next) => {
    try {
      const checks = db.prepare('SELECT * FROM trip_checks ORDER BY created_at DESC LIMIT 500').all();
      res.json({ status: 'success', checks });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createTripCheckRoutes;
