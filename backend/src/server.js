const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const db = require('./config/db');
const lineService = require('./services/line.service');
const { getTodayBangkok } = require('./utils/date');
const authRoutes = require('./routes/auth.routes');
const loanRoutes = require('./routes/loan.routes');
const jobRoutes = require('./routes/job.routes');

function createApp() {
  const app = express();

  const corsOrigin = (process.env.CORS_ORIGIN || '').trim();
  app.use(
    cors({
      origin: corsOrigin ? corsOrigin.split(',').map((s) => s.trim()) : true,
      credentials: false,
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  const ensureReadyMiddleware = async (req, res, next) => {
    try {
      await db.ensureDbReady();
      return next();
    } catch (err) {
      return next(err);
    }
  };

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      mode: db.isDemoMode() ? 'demo' : 'postgres',
      lineConfigured: lineService.isLineConfigured(),
      timezone: 'Asia/Bangkok',
      today: getTodayBangkok(),
    });
  });

  app.use('/api/auth', ensureReadyMiddleware, authRoutes);
  app.use('/api/loans', ensureReadyMiddleware, loanRoutes);
  app.use('/api/jobs', ensureReadyMiddleware, jobRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'ไม่พบเส้นทาง API ที่ร้องขอ' });
  });

  const isVercelEnv = process.env.VERCEL === '1';
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  const indexHtml = path.join(frontendDist, 'index.html');
  if (!isVercelEnv && fs.existsSync(indexHtml)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res) => {
      res.sendFile(indexHtml);
    });
  } else if (!isVercelEnv) {
    app.get('/', (req, res) => {
      res.json({
        message: 'Loan Tracker API is running. Build frontend or start Vite dev server.',
        mode: db.isDemoMode() ? 'demo' : 'postgres',
      });
    });
  }

  if (!globalThis.__loanTrackerSigtermRegistered) {
    globalThis.__loanTrackerSigtermRegistered = true;
    process.on('SIGTERM', () => {
      db.closePool().catch(() => {});
    });
  }

  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[Server Error]', err);
    }
    res.status(status).json({
      error: err.message || 'เกิดข้อผิดพลาดภายในระบบ',
    });
  });

  return app;
}

async function startServer(portOverride) {
  await db.initDb();
  const app = createApp();
  const port = Number(portOverride || process.env.PORT || 4000);

  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      const modeLabel = db.isDemoMode() ? 'DEMO (JSON)' : 'PostgreSQL';
      const lineLabel = lineService.isLineConfigured() ? 'LIVE LINE OA' : 'LINE Preview Mode';
      console.log(
        `[Loan Tracker] Server listening on http://localhost:${port} | DB: ${modeLabel} | ${lineLabel}`
      );
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Startup Failed]', err);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  startServer,
};
