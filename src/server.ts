import dotenv from 'dotenv';
// Load environment variables from .env file at the very beginning
dotenv.config();

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import metricsRoutes from './routes/metrics';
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
