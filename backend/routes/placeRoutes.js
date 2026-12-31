const express = require('express');
const { searchPlaces, describeSpot } = require('../services/geocodingService');
const { inRegion } = require('../utils/pinnedPlace');
const { ValidationError } = require('../errors');

/** Place suggestions while typing, and the name of a spot clicked on the map. */
function createPlaceRoutes() {
  const router = express.Router();

  router.get('/places/search', async (req, res, next) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 80);
      res.json({ status: 'success', results: await searchPlaces(q) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/places/reverse', async (req, res, next) => {
    try {
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      if (!inRegion(lat, lon)) throw new ValidationError('That spot is outside Mumbai, Navi Mumbai and Thane.');
      res.json({ status: 'success', label: await describeSpot(lat, lon) });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createPlaceRoutes;
