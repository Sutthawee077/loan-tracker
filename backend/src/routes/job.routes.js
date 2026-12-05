const express = require('express');
const authMiddleware = require('../middleware/auth');
const cronAuthMiddleware = require('../middleware/cronAuth');
const jobController = require('../controllers/job.controller');

const router = express.Router();

router.post('/daily-reminder', cronAuthMiddleware, jobController.triggerDailyReminder);
router.post('/demo-daily-reminder', authMiddleware, jobController.triggerDemoDailyReminder);
router.get('/demo-line-logs', authMiddleware, jobController.listDemoLineLogs);
router.post('/line-webhook', jobController.handleLineWebhook);

module.exports = router;
