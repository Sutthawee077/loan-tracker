const express = require('express');
const authMiddleware = require('../middleware/auth');
const authController = require('../controllers/auth.controller');

const router = express.Router();

router.get('/config', authController.getConfig);
router.post('/verify', authController.verifyPin);
router.get('/session', authMiddleware, authController.getSession);

module.exports = router;
