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

async function handleLineWebhook(req, res, next) {
  try {
    const channelSecret = (process.env.LINE_CHANNEL_SECRET || '').trim();
    if (channelSecret) {
      const sig = req.headers['x-line-signature'];
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
      if (!lineService.verifyLineSignature(rawBody, sig, channelSecret)) {
        return res.status(401).json({ error: 'Invalid LINE signature' });
      }
    }

    if (process.env.LINE_WEBHOOK_ID_HELPER !== 'true') {
      return res.json({ ok: true, helper: 'disabled' });
    }

    const events = Array.isArray(req.body?.events) ? req.body.events : [];
    for (const event of events) {
      if (
        event &&
        event.type === 'message' &&
        event.message?.type === 'text' &&
        typeof event.message.text === 'string' &&
        event.message.text.trim().toLowerCase() === 'id'
      ) {
        const targetId =
          event.source?.groupId || event.source?.roomId || event.source?.userId;
        if (targetId && event.replyToken) {
          await lineService.replyLineText(
            event.replyToken,
            `LINE_TARGET_ID ของคุณคือ:\n${targetId}`
          );
        }
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  executeDailyReminder,
  triggerDailyReminder,
  triggerDemoDailyReminder,
  listDemoLineLogs,
  handleLineWebhook,
};
