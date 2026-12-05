const db = require('../config/db');
const loanService = require('../services/loan.service');
const lineService = require('../services/line.service');

async function listLoans(req, res, next) {
  try {
    const { search = '', status = 'ALL' } = req.query;
    const data = await loanService.getPortfolio({ search, status });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

async function createLoan(req, res, next) {
  try {
    const result = await loanService.createLoan(req.body);
    // LINE push on create is opt-in only (default disabled: client wants 2 scheduled summaries only)
    const lineNotification =
      process.env.LINE_NOTIFY_ON_CREATE === 'true'
        ? await lineService.sendLoanCreatedNotification(result.loan)
        : { sent: false, skipped: true, reason: 'disabled' };

    return res.status(201).json({
      ...result,
      lineNotification,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateLoan(req, res, next) {
  try {
    const result = await loanService.editLoan(req.params.id, req.body);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function payLoan(req, res, next) {
  try {
    const paymentType = req.body?.payment_type;
    const result = await loanService.closeLoan(req.params.id, paymentType);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function toggleInstallment(req, res, next) {
  try {
    const result = await loanService.toggleInstallment(
      req.params.id,
      req.params.installmentNo
    );
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function deleteLoan(req, res, next) {
  try {
    const result = await loanService.removeLoan(req.params.id);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function resetDemoData(req, res, next) {
  try {
    if (!db.isDemoMode()) {
      return res.status(403).json({ error: 'สามารถรีเซ็ตข้อมูลได้เฉพาะใน Demo Mode เท่านั้น' });
    }
    db.resetDemoLoans();
    lineService.clearLineLogs();
    const data = await loanService.getPortfolio();
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLoans,
  createLoan,
  updateLoan,
  payLoan,
  toggleInstallment,
  deleteLoan,
  resetDemoData,
};
