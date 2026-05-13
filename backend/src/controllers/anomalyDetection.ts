import { Request, Response } from 'express';
import { getDatabase } from '../db/mongo';

// Default API endpoints for monitoring
const DEFAULT_API_ENDPOINTS = [
  "/api/v1/patients/search",
  "/api/v1/patients/demographics",
  "/api/v1/patients/medical-history",
  "/api/v1/claims/submit",
  "/api/v1/claims/status",
  "/api/v1/claims/search",
  "/api/v1/claims/adjudication",
  "/api/v1/eligibility/verify",
  "/api/v1/eligibility/benefits",
  "/api/v1/providers/search",
  "/api/v1/providers/credentials",
  "/api/v1/pharmacy/prescriptions",
  "/api/v1/pharmacy/formulary",
  "/api/v1/auth/login",
  "/api/v1/auth/verify-token"
];

/**
 * Detect anomalies in API metrics using z-score analysis
 * Uses $setWindowFields for rolling window calculations
 * Compares 5-minute windows to historical patterns
 */
export const detectLatencyAnomalies = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const startTime = req.query.startTime as string;
    const endTime = req.query.endTime as string;
    const apiEndpoint = req.query.apiEndpoint as string;
    const zScoreThreshold = req.query.zScoreThreshold ? Number(req.query.zScoreThreshold) : 3;
    const lookbackHours = req.query.lookbackHours ? Number(req.query.lookbackHours) : 24;

    // Validate parameters
    if (!startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'startTime and endTime parameters are required'
      });
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for startTime or endTime'
      });
    }

    // Calculate lookback period for historical context
    const lookbackStartDate = new Date(startDate);
    lookbackStartDate.setHours(lookbackStartDate.getHours() - lookbackHours);

    const db = getDatabase();
    const collection = db.collection('Tracking');

    // Build match condition
    const matchCondition: any = {
      timestamp: {
        $gte: lookbackStartDate,
        $lte: endDate
      }
    };

    if (apiEndpoint) {
      matchCondition.api_endpoint = apiEndpoint;
    }

    // Aggregation pipeline for z-score anomaly detection
    const pipeline = [
      {
        $match: matchCondition
      },
      {
        $sort: {
          api_endpoint: 1,
          timestamp: 1
        }
      },
      {
        $setWindowFields: {
          partitionBy: '$api_endpoint',
          sortBy: { timestamp: 1 },
          output: {
            // Calculate moving average and standard deviation for latency
            avgLatencyMovingAvg: {
              $avg: '$avg_latency',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            },
            avgLatencyStdDev: {
              $stdDevPop: '$avg_latency',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            },
            // Calculate moving average and standard deviation for error rate
            errorRateMovingAvg: {
              $avg: '$error_rate',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            },
            errorRateStdDev: {
              $stdDevPop: '$error_rate',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            },
            // Calculate moving average for request count
            requestCountMovingAvg: {
              $avg: '$request_count',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            },
            requestCountStdDev: {
              $stdDevPop: '$request_count',
              window: {
                range: [-lookbackHours, 0],
                unit: 'hour'
              }
            }
          }
        }
      },
      {
        $addFields: {
          // Calculate z-scores
          latencyZScore: {
            $cond: [
              { $eq: ['$avgLatencyStdDev', 0] },
              0,
              {
                $divide: [
                  { $subtract: ['$avg_latency', '$avgLatencyMovingAvg'] },
                  '$avgLatencyStdDev'
                ]
              }
            ]
          },
          errorRateZScore: {
            $cond: [
              { $eq: ['$errorRateStdDev', 0] },
              0,
              {
                $divide: [
                  { $subtract: ['$error_rate', '$errorRateMovingAvg'] },
                  '$errorRateStdDev'
                ]
              }
            ]
          },
          requestCountZScore: {
            $cond: [
              { $eq: ['$requestCountStdDev', 0] },
              0,
              {
                $divide: [
                  { $subtract: ['$request_count', '$requestCountMovingAvg'] },
                  '$requestCountStdDev'
                ]
              }
            ]
          }
        }
      },
      {
        $addFields: {
          // Determine if this is an anomaly
          isLatencyAnomaly: {
            $gt: [{ $abs: '$latencyZScore' }, zScoreThreshold]
          },
          isErrorRateAnomaly: {
            $gt: [{ $abs: '$errorRateZScore' }, zScoreThreshold]
          },
          isRequestCountAnomaly: {
            $gt: [{ $abs: '$requestCountZScore' }, zScoreThreshold]
          },
          // Flag if in analysis window (not lookback period)
          inAnalysisWindow: {
            $and: [
              { $gte: ['$timestamp', startDate] },
              { $lte: ['$timestamp', endDate] }
            ]
          }
        }
      },
      {
        $addFields: {
          isAnomaly: {
            $or: [
              '$isLatencyAnomaly',
              '$isErrorRateAnomaly',
              '$isRequestCountAnomaly'
            ]
          }
        }
      },
      {
        $match: {
          inAnalysisWindow: true
        }
      },
      {
        $project: {
          _id: 0,
          timestamp: 1,
          api_endpoint: 1,
          api_category: 1,
          request_count: 1,
          avg_latency: 1,
          max_latency: 1,
          min_latency: 1,
          p99_latency: 1,
          error_count: 1,
          error_rate: 1,
          // Historical baselines
          avgLatencyMovingAvg: 1,
          avgLatencyStdDev: 1,
          errorRateMovingAvg: 1,
          errorRateStdDev: 1,
          requestCountMovingAvg: 1,
          requestCountStdDev: 1,
          // Z-scores
          latencyZScore: 1,
          errorRateZScore: 1,
          requestCountZScore: 1,
          // Anomaly flags
          isAnomaly: 1,
          isLatencyAnomaly: 1,
          isErrorRateAnomaly: 1,
          isRequestCountAnomaly: 1,
          // Anomaly details
          anomalyType: {
            $cond: [
              '$isAnomaly',
              {
                $filter: {
                  input: [
                    { $cond: ['$isLatencyAnomaly', 'HIGH_LATENCY', null] },
                    { $cond: ['$isErrorRateAnomaly', 'HIGH_ERROR_RATE', null] },
                    { $cond: ['$isRequestCountAnomaly', 'ABNORMAL_TRAFFIC', null] }
                  ],
                  as: 'type',
                  cond: { $ne: ['$$type', null] }
                }
              },
              []
            ]
          },
          severity: {
            $cond: [
              '$isAnomaly',
              {
                $cond: [
                  {
                    $or: [
                      { $gte: [{ $abs: '$latencyZScore' }, 5] },
                      { $gte: [{ $abs: '$errorRateZScore' }, 5] },
                      { $gte: [{ $abs: '$requestCountZScore' }, 5] }
                    ]
                  },
                  'CRITICAL',
                  {
                    $cond: [
                      {
                        $or: [
                          { $gte: [{ $abs: '$latencyZScore' }, 4] },
                          { $gte: [{ $abs: '$errorRateZScore' }, 4] },
                          { $gte: [{ $abs: '$requestCountZScore' }, 4] }
                        ]
                      },
                      'HIGH',
                      'MEDIUM'
                    ]
                  }
                ]
              },
              'NORMAL'
            ]
          }
        }
      },
      {
        $sort: {
          timestamp: -1,
          latencyZScore: -1
        }
      }
    ];

    // Execute the aggregation
    const result = await collection.aggregate(pipeline).toArray();

    // Separate anomalies from normal data
    const anomalies = result.filter(r => r.isAnomaly);
    const normalData = result.filter(r => !r.isAnomaly);

    // Calculate summary statistics
    const summary = {
      totalDataPoints: result.length,
      anomalyCount: anomalies.length,
      anomalyRate: result.length > 0 ? (anomalies.length / result.length) * 100 : 0,
      criticalAnomalies: anomalies.filter(a => a.severity === 'CRITICAL').length,
      highAnomalies: anomalies.filter(a => a.severity === 'HIGH').length,
      mediumAnomalies: anomalies.filter(a => a.severity === 'MEDIUM').length,
      latencyAnomalies: anomalies.filter(a => a.isLatencyAnomaly).length,
      errorRateAnomalies: anomalies.filter(a => a.isErrorRateAnomaly).length,
      requestCountAnomalies: anomalies.filter(a => a.isRequestCountAnomaly).length
    };

    return res.status(200).json({
      success: true,
      data: {
        anomalies: anomalies,
        normalData: normalData.slice(0, 100), // Limit normal data to first 100 for brevity
        summary: summary
      },
      metadata: {
        query: {
          startTime: startDate,
          endTime: endDate,
          lookbackStartTime: lookbackStartDate,
          apiEndpoint: apiEndpoint || 'all',
          zScoreThreshold: zScoreThreshold,
          lookbackHours: lookbackHours
        }
      }
    });
  } catch (error) {
    console.error('Error in detectLatencyAnomalies:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get the z-score aggregation pipeline definition
 * Returns the MongoDB pipeline used for anomaly detection
 */
export const getAggregationPipeline = async (req: Request, res: Response) => {
  try {
    const lookbackHours = req.query.lookbackHours ? Number(req.query.lookbackHours) : 24;
    const zScoreThreshold = req.query.zScoreThreshold ? Number(req.query.zScoreThreshold) : 3;

    // Calculate match window for filtering (30 days for 24h window calculation)
    const matchStart = new Date();
    matchStart.setDate(matchStart.getDate() - 30);

    // CORRECTED pipeline (implements MongoDB SME recommendations)
    const pipeline = [
      {
        $match: {
          timestamp: { $gte: matchStart }
        }
      },
      {
        $group: {
          _id: {
            hour: {
              $dateTrunc: {
                date: '$timestamp',
                unit: 'hour'
              }
            },
            api_endpoint: '$api_endpoint'
          },
          request_count: { $sum: 1 },
          avg_latency: { $avg: '$duration_ms' },
          error_count: { $sum: { $cond: ['$error', 1, 0] } }
        }
      },
      {
        $project: {
          _id: 0,
          timestamp: '$_id.hour',
          api_endpoint: '$_id.api_endpoint',
          request_count: 1,
          avg_latency: 1,  // Keep raw - don't round yet
          error_rate: {
            $cond: [
              { $eq: ['$request_count', 0] },
              0,
              {
                $multiply: [
                  { $divide: ['$error_count', '$request_count'] },
                  100
                ]
              }
            ]
          }
        }
      },
      {
        $setWindowFields: {
          partitionBy: '$api_endpoint',
          sortBy: { timestamp: 1 },
          output: {
            // Window [-lookbackHours, -1] excludes current hour from baseline
            latency_baseline_avg: {
              $avg: '$avg_latency',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            },
            latency_baseline_stddev: {
              $stdDevPop: '$avg_latency',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            },
            error_rate_baseline_avg: {
              $avg: '$error_rate',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            },
            error_rate_baseline_stddev: {
              $stdDevPop: '$error_rate',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            },
            request_count_baseline_avg: {
              $avg: '$request_count',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            },
            request_count_baseline_stddev: {
              $stdDevPop: '$request_count',
              window: { range: [-lookbackHours, -1], unit: 'hour' }
            }
          }
        }
      },
      {
        $addFields: {
          // Calculate z-scores with null AND 0 protection
          latency_zscore: {
            $cond: [
              {
                $or: [
                  { $eq: ['$latency_baseline_stddev', 0] },
                  { $eq: ['$latency_baseline_stddev', null] }
                ]
              },
              0,
              {
                $divide: [
                  { $subtract: ['$avg_latency', '$latency_baseline_avg'] },
                  '$latency_baseline_stddev'
                ]
              }
            ]
          },
          error_rate_zscore: {
            $cond: [
              {
                $or: [
                  { $eq: ['$error_rate_baseline_stddev', 0] },
                  { $eq: ['$error_rate_baseline_stddev', null] }
                ]
              },
              0,
              {
                $divide: [
                  { $subtract: ['$error_rate', '$error_rate_baseline_avg'] },
                  '$error_rate_baseline_stddev'
                ]
              }
            ]
          },
          request_count_zscore: {
            $cond: [
              {
                $or: [
                  { $eq: ['$request_count_baseline_stddev', 0] },
                  { $eq: ['$request_count_baseline_stddev', null] }
                ]
              },
              0,
              {
                $divide: [
                  { $subtract: ['$request_count', '$request_count_baseline_avg'] },
                  '$request_count_baseline_stddev'
                ]
              }
            ]
          }
        }
      },
      {
        $addFields: {
          is_anomaly: {
            $or: [
              { $gte: [{ $abs: '$latency_zscore' }, zScoreThreshold] },
              { $gte: [{ $abs: '$error_rate_zscore' }, zScoreThreshold] },
              { $gte: [{ $abs: '$request_count_zscore' }, zScoreThreshold] }
            ]
          },
          // NOW round for display (after z-score calculation)
          avg_latency: { $round: ['$avg_latency', 2] },
          error_rate: { $round: ['$error_rate', 2] },
          latency_zscore: { $round: ['$latency_zscore', 2] },
          error_rate_zscore: { $round: ['$error_rate_zscore', 2] },
          request_count_zscore: { $round: ['$request_count_zscore', 2] }
        }
      }
    ];

    return res.status(200).json({
      success: true,
      data: {
        pipeline,
        explanation: {
          description: 'Z-score anomaly detection using MongoDB $setWindowFields (OPTIMIZED VERSION with $match filter)',
          steps: [
            {
              stage: '$match',
              description: `Filter to last 30 days FIRST (before aggregation). Uses timestamp index for 50-80% performance improvement. Match window: ${matchStart.toISOString()} to now.`
            },
            {
              stage: '$group',
              description: 'Use $dateTrunc to bucket by hour correctly (not exact timestamp). Groups individual transactions by hour + endpoint.'
            },
            {
              stage: '$project',
              description: 'Calculate error rate percentage. Keep raw values (no rounding yet) to preserve precision for statistics.'
            },
            {
              stage: '$setWindowFields',
              description: `Calculate rolling ${lookbackHours}-hour averages and standard deviations. Window [${-lookbackHours}, -1] EXCLUDES current hour to strengthen anomaly signal.`
            },
            {
              stage: '$addFields (z-scores)',
              description: 'Calculate z-score = (current_value - rolling_average) / rolling_stddev. Handles both null AND 0 stddev (first hours may have null with prior-only window).'
            },
            {
              stage: '$addFields (anomaly flag + rounding)',
              description: `Flag as anomaly if any z-score >= ${zScoreThreshold}. NOW round values for display after calculations complete.`
            }
          ],
          formula: 'z-score = (current_value - μ) / σ',
          thresholds: {
            zScoreThreshold,
            lookbackHours,
            severity: {
              CRITICAL: '|z| >= 5',
              HIGH: '|z| >= 4',
              MEDIUM: `|z| >= ${zScoreThreshold}`
            }
          }
        }
      }
    });
  } catch (error) {
    console.error('Error in getAggregationPipeline:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get anomaly detection dashboard summary
 * Provides overview of current anomalies across all endpoints
 */
/**
 * Get seasonal anomaly detection dashboard
 * Compares current metrics to BOTH recent (24h) and seasonal baselines
 */
export const getSeasonalAnomalyDashboard = async (req: Request, res: Response) => {
  try {
    const lookbackHours = req.query.lookbackHours ? Number(req.query.lookbackHours) : 1;
    const zScoreThreshold = req.query.zScoreThreshold ? Number(req.query.zScoreThreshold) : 3;

    const endDate = new Date();
    const startDate = new Date();
    startDate.setHours(startDate.getHours() - lookbackHours);

    const db = getDatabase();
    // Query the seasonal anomaly view
    const collection = db.collection('tracking_anomaly_seasonal');

    const pipeline = [
      {
        $match: {
          timestamp: {
            $gte: startDate,
            $lte: endDate
          },
          is_anomaly: true
        }
      },
      {
        $group: {
          _id: '$api_endpoint',
          latestTimestamp: { $max: '$timestamp' },
          avgLatencyZScoreRecent: { $avg: '$latency_zscore_recent' },
          maxLatencyZScoreRecent: { $max: '$latency_zscore_recent' },
          avgLatencyZScoreSeasonal: { $avg: '$latency_zscore_seasonal' },
          maxLatencyZScoreSeasonal: { $max: '$latency_zscore_seasonal' },
          avgErrorRateZScoreRecent: { $avg: '$error_rate_zscore_recent' },
          maxErrorRateZScoreRecent: { $max: '$error_rate_zscore_recent' },
          avgErrorRateZScoreSeasonal: { $avg: '$error_rate_zscore_seasonal' },
          maxErrorRateZScoreSeasonal: { $max: '$error_rate_zscore_seasonal' },
          anomalyCount: { $sum: 1 },
          latestAvgLatency: { $last: '$avg_latency' },
          latestErrorRate: { $last: '$error_rate' },
          // Count by anomaly type
          bothCount: {
            $sum: {
              $cond: [{ $eq: ['$anomaly_type', 'BOTH'] }, 1, 0]
            }
          },
          recentOnlyCount: {
            $sum: {
              $cond: [{ $eq: ['$anomaly_type', 'RECENT_ONLY'] }, 1, 0]
            }
          },
          seasonalOnlyCount: {
            $sum: {
              $cond: [{ $eq: ['$anomaly_type', 'SEASONAL_ONLY'] }, 1, 0]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          api_endpoint: '$_id',
          latestTimestamp: 1,
          avgLatencyZScoreRecent: { $round: ['$avgLatencyZScoreRecent', 2] },
          maxLatencyZScoreRecent: { $round: ['$maxLatencyZScoreRecent', 2] },
          avgLatencyZScoreSeasonal: { $round: ['$avgLatencyZScoreSeasonal', 2] },
          maxLatencyZScoreSeasonal: { $round: ['$maxLatencyZScoreSeasonal', 2] },
          avgErrorRateZScoreRecent: { $round: ['$avgErrorRateZScoreRecent', 2] },
          maxErrorRateZScoreRecent: { $round: ['$maxErrorRateZScoreRecent', 2] },
          avgErrorRateZScoreSeasonal: { $round: ['$avgErrorRateZScoreSeasonal', 2] },
          maxErrorRateZScoreSeasonal: { $round: ['$maxErrorRateZScoreSeasonal', 2] },
          anomalyCount: 1,
          latestAvgLatency: 1,
          latestErrorRate: 1,
          bothCount: 1,
          recentOnlyCount: 1,
          seasonalOnlyCount: 1,
          // Determine primary anomaly type
          primaryAnomalyType: {
            $cond: [
              { $gt: ['$bothCount', 0] },
              'BOTH',
              {
                $cond: [
                  { $gte: ['$recentOnlyCount', '$seasonalOnlyCount'] },
                  'RECENT_ONLY',
                  'SEASONAL_ONLY'
                ]
              }
            ]
          },
          severity: {
            $cond: [
              {
                $or: [
                  { $gte: [{ $abs: '$maxLatencyZScoreRecent' }, 5] },
                  { $gte: [{ $abs: '$maxErrorRateZScoreRecent' }, 5] },
                  { $gte: [{ $abs: '$maxLatencyZScoreSeasonal' }, 5] },
                  { $gte: [{ $abs: '$maxErrorRateZScoreSeasonal' }, 5] }
                ]
              },
              'CRITICAL',
              {
                $cond: [
                  {
                    $or: [
                      { $gte: [{ $abs: '$maxLatencyZScoreRecent' }, 4] },
                      { $gte: [{ $abs: '$maxErrorRateZScoreRecent' }, 4] },
                      { $gte: [{ $abs: '$maxLatencyZScoreSeasonal' }, 4] },
                      { $gte: [{ $abs: '$maxErrorRateZScoreSeasonal' }, 4] }
                    ]
                  },
                  'HIGH',
                  'MEDIUM'
                ]
              }
            ]
          }
        }
      },
      {
        $sort: {
          severity: 1,
          bothCount: -1,  // Prioritize anomalies in both contexts
          maxLatencyZScoreRecent: -1
        }
      }
    ];

    const result = await collection.aggregate(pipeline).toArray();

    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        query: {
          lookbackHours,
          zScoreThreshold,
          startTime: startDate,
          endTime: endDate,
          totalAnomalousEndpoints: result.length
        },
        info: {
          description: 'Seasonal anomaly detection with dual baseline comparison',
          baselines: {
            recent: 'Past 24 hours (excludes current hour)',
            seasonal: 'Same day-of-week, same hour from past 8 weeks'
          },
          anomalyTypes: {
            BOTH: 'Anomalous in both recent AND seasonal context (HIGH CONFIDENCE)',
            RECENT_ONLY: 'Short-term spike (unusual vs past 24h)',
            SEASONAL_ONLY: 'Unusual for this day/hour historically'
          }
        }
      }
    });
  } catch (error) {
    console.error('Error in getSeasonalAnomalyDashboard:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

export const getAnomalyDashboard = async (req: Request, res: Response) => {
  try {
    const lookbackHours = req.query.lookbackHours ? Number(req.query.lookbackHours) : 1;
    const zScoreThreshold = req.query.zScoreThreshold ? Number(req.query.zScoreThreshold) : 3;

    const endDate = new Date();
    const startDate = new Date();
    startDate.setHours(startDate.getHours() - lookbackHours);

    const db = getDatabase();
    // Query the materialized view for faster performance
    const collection = db.collection('tracking_anomaly_baseline_mat');

    // Query the materialized collection which has pre-calculated z-scores
    const pipeline = [
      {
        $match: {
          timestamp: {
            $gte: startDate,
            $lte: endDate
          },
          is_anomaly: true
        }
      },
      {
        $group: {
          _id: '$api_endpoint',
          latestTimestamp: { $max: '$timestamp' },
          avgLatencyZScore: { $avg: '$latency_zscore_baseline' },
          maxLatencyZScore: { $max: '$latency_zscore_baseline' },
          avgErrorRateZScore: { $avg: '$error_rate_zscore_baseline' },
          maxErrorRateZScore: { $max: '$error_rate_zscore_baseline' },
          anomalyCount: { $sum: 1 },
          latestAvgLatency: { $last: '$avg_latency' },
          latestErrorRate: { $last: '$error_rate' }
        }
      },
      {
        $project: {
          _id: 0,
          api_endpoint: '$_id',
          latestTimestamp: 1,
          avgLatencyZScore: { $round: ['$avgLatencyZScore', 2] },
          maxLatencyZScore: { $round: ['$maxLatencyZScore', 2] },
          avgErrorRateZScore: { $round: ['$avgErrorRateZScore', 2] },
          maxErrorRateZScore: { $round: ['$maxErrorRateZScore', 2] },
          anomalyCount: 1,
          latestAvgLatency: 1,
          latestErrorRate: 1,
          severity: {
            $cond: [
              {
                $or: [
                  { $gte: [{ $abs: '$maxLatencyZScore' }, 5] },
                  { $gte: [{ $abs: '$maxErrorRateZScore' }, 5] }
                ]
              },
              'CRITICAL',
              {
                $cond: [
                  {
                    $or: [
                      { $gte: [{ $abs: '$maxLatencyZScore' }, 4] },
                      { $gte: [{ $abs: '$maxErrorRateZScore' }, 4] }
                    ]
                  },
                  'HIGH',
                  'MEDIUM'
                ]
              }
            ]
          }
        }
      },
      {
        $sort: {
          severity: 1,
          maxLatencyZScore: -1
        }
      }
    ];

    const result = await collection.aggregate(pipeline).toArray();

    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        query: {
          lookbackHours,
          zScoreThreshold,
          startTime: startDate,
          endTime: endDate,
          totalAnomalousEndpoints: result.length
        }
      }
    });
  } catch (error) {
    console.error('Error in getAnomalyDashboard:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get individual anomaly data points for a specific endpoint
 * Returns all anomaly occurrences within the lookback window with timestamps and z-scores
 */
export const getEndpointAnomalyPoints = async (req: Request, res: Response) => {
  try {
    const endpoint = req.query.endpoint as string;
    const lookbackHours = req.query.lookbackHours ? Number(req.query.lookbackHours) : 24;
    const zScoreThreshold = req.query.zScoreThreshold ? Number(req.query.zScoreThreshold) : 3;

    if (!endpoint) {
      return res.status(400).json({
        success: false,
        message: 'endpoint parameter is required'
      });
    }

    const endDate = new Date();
    const startDate = new Date();
    startDate.setHours(startDate.getHours() - lookbackHours);

    const db = getDatabase();
    const collection = db.collection('tracking_anomaly_baseline_mat');

    // Query individual anomaly points for this endpoint
    const pipeline = [
      {
        $match: {
          api_endpoint: endpoint,
          timestamp: {
            $gte: startDate,
            $lte: endDate
          },
          is_anomaly: true
        }
      },
      {
        $project: {
          _id: 0,
          timestamp: 1,
          latency_zscore_baseline: { $round: ['$latency_zscore_baseline', 2] },
          error_rate_zscore_baseline: { $round: ['$error_rate_zscore_baseline', 2] },
          request_count_zscore_baseline: { $round: ['$request_count_zscore_baseline', 2] },
          avg_latency: { $round: ['$avg_latency', 2] },
          error_rate: { $round: ['$error_rate', 2] },
          request_count: 1,
          anomaly_type: {
            $cond: [
              {
                $and: [
                  { $gte: [{ $abs: '$latency_zscore_baseline' }, zScoreThreshold] },
                  { $gte: [{ $abs: '$error_rate_zscore_baseline' }, zScoreThreshold] }
                ]
              },
              'BOTH',
              {
                $cond: [
                  { $gte: [{ $abs: '$latency_zscore_baseline' }, zScoreThreshold] },
                  'LATENCY',
                  {
                    $cond: [
                      { $gte: [{ $abs: '$error_rate_zscore_baseline' }, zScoreThreshold] },
                      'ERROR_RATE',
                      'REQUEST_COUNT'
                    ]
                  }
                ]
              }
            ]
          },
          max_zscore: {
            $max: [
              { $abs: '$latency_zscore_baseline' },
              { $abs: '$error_rate_zscore_baseline' },
              { $abs: '$request_count_zscore_baseline' }
            ]
          }
        }
      },
      {
        $sort: {
          timestamp: -1 // Most recent first
        }
      },
      {
        $limit: 100 // Limit to last 100 anomaly points
      }
    ];

    const result = await collection.aggregate(pipeline).toArray();

    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        endpoint,
        lookbackHours,
        zScoreThreshold,
        startTime: startDate,
        endTime: endDate,
        totalPoints: result.length
      }
    });
  } catch (error) {
    console.error('Error in getEndpointAnomalyPoints:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};
