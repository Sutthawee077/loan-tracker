import { createRequire } from 'node:module';
import { handleSchedule } from '@vercel/schedules';

const require = createRequire(import.meta.url);
const db = require('../../backend/src/config/db');
const jobController = require('../../backend/src/controllers/job.controller');

export const POST = handleSchedule(async (metadata) => {
  await db.ensureDbReady();
  const claimed = await db.claimScheduleExecution(metadata.executionId, metadata.name);
  if (!claimed) {
    console.log(`[Schedule ${metadata.name}] Duplicate execution skipped: ${metadata.executionId}`);
    return;
  }

  const result = await jobController.executeDailyReminder({ round: 'evening' });
  console.log(
    `[Schedule ${metadata.name}] date=${result.date} sent=${result.sent} skipped=${Boolean(result.skipped)} overdue=${result.overdueCount} today=${result.dueTodayCount} tomorrow=${result.dueTomorrowCount}`
  );
});
