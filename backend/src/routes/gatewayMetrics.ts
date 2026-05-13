import express from 'express';
import {
  getErrorsBetweenTimes,
  getSlowRequests,
  getLatencyHistoricalCompare,
  getRequestsByEndpointAndTraceId
} from '../controllers/gatewayMetrics';

const router = express.Router();

// GET /api/gateway-metrics/errorsBetweenTimes
// Returns error rates grouped by status code and API endpoint
router.get('/errorsBetweenTimes', getErrorsBetweenTimes);

// GET /api/gateway-metrics/slowRequests
// Returns slow API requests exceeding latency threshold
router.get('/slowRequests', getSlowRequests);

// GET /api/gateway-metrics/latencyHistoricalCompare
// Returns latency metrics with historical comparison (current vs 1/2/3 days ago)
router.get('/latencyHistoricalCompare', getLatencyHistoricalCompare);

// GET /api/gateway-metrics/requestsByEndpointAndTraceId
// Returns requests filtered by API endpoint and trace ID
router.get('/requestsByEndpointAndTraceId', getRequestsByEndpointAndTraceId);

export default router;
