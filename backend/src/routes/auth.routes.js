const express = require('express');
const authMiddleware = require('../middleware/auth');
const authController = require('../controllers/auth.controller');

const router = express.Router();

router.get('/config', authController.getConfig);
router.post('/verify', authController.verifyPin);
router.get('/session', authMiddleware, authController.getSession);

router.get('/passkeys', authMiddleware, authController.listPasskeys);
router.post('/passkeys/register/options', authMiddleware, authController.getPasskeyRegisterOptions);
router.post('/passkeys/register/verify', authMiddleware, authController.verifyPasskeyRegister);
router.delete('/passkeys/:credentialId', authMiddleware, authController.removePasskey);
router.post('/passkeys/login/options', authController.getPasskeyLoginOptions);
router.post('/passkeys/login/verify', authController.verifyPasskeyLogin);

module.exports = router;
