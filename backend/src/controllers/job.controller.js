const db = require('../config/db');
const loanService = require('../services/loan.service');
const lineService = require('../services/line.service');

async function executeDailyReminder({ round = 'morning' } = {}) {
  const normalizedRound = round === 'evening' ? 'evening' : 'morning';
  const candidates = await loanService.getDailyReminderCandidates();
  const result = await lineService.sendDailyReminderNotification({
    ...candidates,
    round: normalizedRound,
  });
  return {
    timezone: 'Asia/Bangkok',
    date: candidates.date,
    tomorrow: candidates.tomorrow,
    ...result,
  };
}

async function triggerDailyReminder(req, res, next) {
  try {
    const round = req.body?.round || req.query?.round || 'morning';
    const result = await executeDailyReminder({ round });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function triggerDemoDailyReminder(req, res, next) {
  try {
    if (!db.isDemoMode()) {
      return res.status(403).json({ error: 'ฟีเจอร์จำลองเปิดใช้งานเฉพาะใน Demo Mode' });
    }
    const round = req.body?.round || req.query?.round || 'morning';
    const result = await executeDailyReminder({ round });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

function listDemoLineLogs(req, res) {
  if (!db.isDemoMode()) {
    return res.status(403).json({ error: 'ฟีเจอร์ดูบันทึกจำลองเปิดใช้งานเฉพาะใน Demo Mode' });
  }
  return res.json({
    lineConfigured: lineService.isLineConfigured(),
    logs: lineService.getLineLogs(),
  });
}

module.exports = {
  executeDailyReminder,
  triggerDailyReminder,
  triggerDemoDailyReminder,
  listDemoLineLogs,
};
