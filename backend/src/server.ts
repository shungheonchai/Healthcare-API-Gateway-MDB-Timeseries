import dotenv from 'dotenv';
import path from 'path';
// Load environment variables from root .env file
dotenv.config({ path: path.join(__dirname, '../../.env') });

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import metricsRoutes from './routes/metrics';
import gatewayMetricsRoutes from './routes/gatewayMetrics';
import anomalyDetectionRoutes from './routes/anomalyDetection';
import { connectToDatabase } from './db/mongo';

// Server configuration
const PORT = process.env.PORT || 5000;

// Initialize Express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Database connection
connectToDatabase()
  .then(() => {
    console.log('Database connection established');
  })
  .catch((error: Error) => {
    console.error('Database connection error:', error);
    process.exit(1);
  });

// Routes
app.use('/api/metrics', metricsRoutes);
app.use('/api/gateway-metrics', gatewayMetricsRoutes);
app.use('/api/anomaly-detection', anomalyDetectionRoutes);

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
    error: err.message
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
