import express, { Request, Response } from 'express';
import { getRejectsBetweenTimes, getResponseTimeHistoricalCompare, getSlowTransactions, getTransactionsByTypeAndCorrelationID } from '../controllers/metrics';

const router = express.Router();

// GET /api/metrics/rejectsBetweenTimes
router.get('/rejectsBetweenTimes', getRejectsBetweenTimes);

// GET /api/metrics/responseTimeHistoricalCompare
router.get('/responseTimeHistoricalCompare', getResponseTimeHistoricalCompare);

// GET /api/metrics/slowTransactions
router.get('/slowTransactions', getSlowTransactions);

// GET /api/metrics/transactionsByTypeAndCorrelationID
router.get('/transactionsByTypeAndCorrelationID', getTransactionsByTypeAndCorrelationID);

export default router;
