import express from 'express';
import {
  detectLatencyAnomalies,
  getAnomalyDashboard,
  getSeasonalAnomalyDashboard,
  getAggregationPipeline,
  getEndpointAnomalyPoints
} from '../controllers/anomalyDetection';

const router = express.Router();

// GET /api/anomaly-detection/detect
// Detect anomalies using z-score analysis with $setWindowFields
router.get('/detect', detectLatencyAnomalies);

// GET /api/anomaly-detection/dashboard
// Get anomaly dashboard summary across all endpoints
router.get('/dashboard', getAnomalyDashboard);

// GET /api/anomaly-detection/dashboard-seasonal
// Get seasonal anomaly dashboard (compares to recent + seasonal baselines)
router.get('/dashboard-seasonal', getSeasonalAnomalyDashboard);

// GET /api/anomaly-detection/pipeline
// Get the z-score aggregation pipeline definition
router.get('/pipeline', getAggregationPipeline);

// GET /api/anomaly-detection/endpoint-points
// Get individual anomaly data points for a specific endpoint
router.get('/endpoint-points', getEndpointAnomalyPoints);

export default router;
