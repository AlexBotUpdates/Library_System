'use strict';

const reportService = require('../services/reportService');

async function getSummary(req, res, next) {
  try {
    const data = await reportService.getSummaryMetrics();
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getInventory(req, res, next) {
  try {
    const { branchId, limit, offset } = req.query;
    const data = await reportService.getInventoryReport({ branchId, limit, offset });
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getOverdue(req, res, next) {
  try {
    const data = await reportService.getOverdueReport();
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getReturns(req, res, next) {
  try {
    const data = await reportService.getReturnsReport();
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getFinancials(req, res, next) {
  try {
    const data = await reportService.getFinancialReport();
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getBranchCounts(req, res, next) {
  try {
    const data = await reportService.getBranchCounts();
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSummary,
  getInventory,
  getOverdue,
  getReturns,
  getFinancials,
  getBranchCounts,
};
