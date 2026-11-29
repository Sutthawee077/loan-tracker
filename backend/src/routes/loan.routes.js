const express = require('express');
const authMiddleware = require('../middleware/auth');
const loanController = require('../controllers/loan.controller');

const router = express.Router();

router.use(authMiddleware);

router.get('/', loanController.listLoans);
router.post('/', loanController.createLoan);
router.post('/demo-reset', loanController.resetDemoData);
router.put('/:id', loanController.updateLoan);
router.patch('/:id/pay', loanController.payLoan);
router.patch('/:id/installments/:installmentNo/toggle', loanController.toggleInstallment);
router.delete('/:id', loanController.deleteLoan);

module.exports = router;
