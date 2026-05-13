import { Request, Response } from 'express';
import { getDatabase } from '../db/mongo';

// Default API categories based on your data generator
const DEFAULT_API_CATEGORIES = [
  "PAT", // Patient APIs
  "CLM", // Claims APIs
  "ELG", // Eligibility APIs
  "PRV", // Provider APIs
  "PHR", // Pharmacy APIs
  "AUT"  // Auth APIs
];

// Default API endpoints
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

// Valid level values for data aggregation
const VALID_LEVELS = ['minute', 'hour', 'day'];

/**
 * Get error rates and failed requests between specified times
 * Equivalent to getRejectsBetweenTimes but for HTTP status codes
 */
export const getErrorsBetweenTimes = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const startTime = req.query['start-date'] as string;
    const endTime = req.query['end-date'] as string;

    // Handle API endpoints in multiple formats
    let apiEndpoints: string[] = DEFAULT_API_ENDPOINTS;

    if (req.query.apiEndpoints) {
      if (typeof req.query.apiEndpoints === 'string' && req.query.apiEndpoints.startsWith('[')) {
        try {
          apiEndpoints = JSON.parse(req.query.apiEndpoints);
        } catch (e) {
          console.warn('Failed to parse apiEndpoints JSON:', e);
        }
      } else {
        apiEndpoints = Array.isArray(req.query.apiEndpoints)
          ? req.query.apiEndpoints as string[]
          : [req.query.apiEndpoints as string];
      }
    }

    // Validate parameters
    if (!startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'start-date and end-date parameters are required'
      });
    }

    // Parse dates
    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    // Validate dates
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for start-date or end-date'
      });
    }

    // Get database connection
    const db = getDatabase();
    const collection = db.collection('Tracking');

    // Build aggregation pipeline
    const pipeline = [
      {
        '$match': {
          'api_endpoint': {
            '$in': apiEndpoints
          },
          'timestamp': {
            '$gte': startDate,
            '$lte': endDate
          }
        }
      },
      {
        '$facet': {
          'errorsByStatusCode': [
            {
              '$match': {
                'status_code': { '$gte': 400 }
              }
            },
            {
              '$group': {
                '_id': {
                  'minute': {
                    '$dateTrunc': {
                      'date': '$timestamp',
                      'unit': 'minute'
                    }
                  },
                  'statusCode': '$status_code',
                  'errorType': '$error_type'
                },
                'errorTraceIds': {
                  '$lastN': {
                    'n': 5,
                    'input': '$trace_id'
                  }
                },
                'errorCount': {
                  '$sum': 1
                }
              }
            },
            {
              '$lookup': {
                'from': 'Tracking',
                'let': {
                  'minute': '$_id.minute'
                },
                'pipeline': [
                  {
                    '$match': {
                      '$expr': {
                        '$and': [
                          {
                            '$eq': [
                              {
                                '$dateTrunc': {
                                  'date': '$timestamp',
                                  'unit': 'minute'
                                }
                              }, '$$minute'
                            ]
                          }
                        ]
                      }
                    }
                  },
                  {
                    '$count': 'count'
                  }
                ],
                'as': 'totalRequests'
              }
            },
            {
              '$set': {
                'requestCount': {
                  '$arrayElemAt': [
                    '$totalRequests.count', 0
                  ]
                }
              }
            },
            {
              '$project': {
                '_id': 0,
                'minute': '$_id.minute',
                'statusCode': '$_id.statusCode',
                'errorType': '$_id.errorType',
                'errorTraceIds': 1,
                'requestCount': 1,
                'errorCount': 1,
                'errorRateByCode': {
                  '$cond': [
                    {
                      '$eq': [
                        '$requestCount', 0
                      ]
                    }, 0, {
                      '$multiply': [
                        {
                          '$divide': [
                            '$errorCount', '$requestCount'
                          ]
                        }, 100
                      ]
                    }
                  ]
                }
              }
            },
            {
              '$sort': {
                'minute': 1
              }
            }
          ],
          'errorsByApiEndpoint': [
            {
              '$group': {
                '_id': {
                  'minute': {
                    '$dateTrunc': {
                      'date': '$timestamp',
                      'unit': 'minute'
                    }
                  },
                  'apiEndpoint': '$api_endpoint',
                  'apiCategory': '$api_category'
                },
                'errorRequestCount': {
                  '$sum': {
                    '$cond': [
                      {
                        '$gte': [
                          '$status_code', 400
                        ]
                      }, 1, 0
                    ]
                  }
                },
                'requestCount': {
                  '$sum': 1
                },
                'errorTraceIds': {
                  '$lastN': {
                    'n': 5,
                    'input': '$trace_id'
                  }
                },
                'time': {
                  '$first': '$timestamp'
                }
              }
            },
            {
              '$sort': {
                'time': 1,
                '_id.apiEndpoint': 1
              }
            },
            {
              '$project': {
                '_id': 0,
                'minute': '$_id.minute',
                'apiEndpoint': '$_id.apiEndpoint',
                'apiCategory': '$_id.apiCategory',
                'requestCount': 1,
                'errorTraceIds': 1,
                'errorRequestCount': 1,
                'errorRateByEndpoint': {
                  '$cond': [
                    {
                      '$eq': [
                        '$requestCount', 0
                      ]
                    }, 0, {
                      '$multiply': [
                        {
                          '$divide': [
                            '$errorRequestCount', '$requestCount'
                          ]
                        }, 100
                      ]
                    }
                  ]
                }
              }
            }
          ]
        }
      }
    ];

    // Execute the aggregation
    const result = await collection.aggregate(pipeline).toArray();

    // Send response
    return res.status(200).json(result[0]);
  } catch (error) {
    console.error('Error in getErrorsBetweenTimes:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get slow API requests (high latency)
 * Equivalent to getSlowTransactions but for duration_ms
 */
export const getSlowRequests = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const startDateTime = req.query['start-datetime'] as string;
    const endDateTime = req.query['end-datetime'] as string;
    const apiEndpoint = req.query.apiEndpoint as string;
    const latencyThreshold = req.query.latencyThreshold ? Number(req.query.latencyThreshold) : 500;

    // Validate parameters
    if (!startDateTime || !endDateTime) {
      return res.status(400).json({
        success: false,
        message: 'start-datetime and end-datetime parameters are required'
      });
    }

    if (!apiEndpoint) {
      return res.status(400).json({
        success: false,
        message: 'apiEndpoint parameter is required'
      });
    }

    if (isNaN(latencyThreshold)) {
      return res.status(400).json({
        success: false,
        message: 'latencyThreshold must be a valid number'
      });
    }

    const startDate = new Date(startDateTime);
    const endDate = new Date(endDateTime);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for start-datetime or end-datetime'
      });
    }

    const db = getDatabase();
    const collection = db.collection('Tracking');

    const pipeline = [
      {
        '$match': {
          'api_endpoint': apiEndpoint,
          'timestamp': {
            '$gte': startDate,
            '$lt': endDate
          },
          'duration_ms': {
            '$gte': latencyThreshold
          }
        }
      },
      {
        '$sort': {
          'timestamp': -1
        }
      },
      {
        '$limit': 100
      }
    ];

    const result = await collection.aggregate(pipeline).toArray();

    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        query: {
          startDate,
          endDate,
          apiEndpoint,
          latencyThreshold,
          resultCount: result.length
        }
      }
    });
  } catch (error) {
    console.error('Error in getSlowRequests:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get response time metrics with historical comparison
 * Equivalent to getResponseTimeHistoricalCompare
 */
export const getLatencyHistoricalCompare = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const currentStartTime = req.query.currentStartTime as string;
    const currentEndTime = req.query.currentEndTime as string;
    const level = req.query.level as string || 'minute';
    const summaryType = req.query.summaryType as string || 'apiLatency';

    // Handle API endpoints in multiple formats
    let apiEndpoints: string[] = DEFAULT_API_ENDPOINTS;

    if (req.query.apiEndpoints) {
      if (typeof req.query.apiEndpoints === 'string' && req.query.apiEndpoints.startsWith('[')) {
        try {
          apiEndpoints = JSON.parse(req.query.apiEndpoints);
        } catch (e) {
          console.warn('Failed to parse apiEndpoints JSON:', e);
        }
      } else {
        apiEndpoints = Array.isArray(req.query.apiEndpoints)
          ? req.query.apiEndpoints as string[]
          : [req.query.apiEndpoints as string];
      }
    }

    // Validate parameters
    if (!currentStartTime || !currentEndTime) {
      return res.status(400).json({
        success: false,
        message: 'currentStartTime and currentEndTime parameters are required'
      });
    }

    if (!VALID_LEVELS.includes(level)) {
      return res.status(400).json({
        success: false,
        message: `Invalid level parameter. Must be one of: ${VALID_LEVELS.join(', ')}`
      });
    }

    // Parse dates
    const startDate = new Date(currentStartTime);
    const endDate = new Date(currentEndTime);

    // Calculate historical dates
    const oneDayAgoStart = new Date(startDate);
    oneDayAgoStart.setDate(oneDayAgoStart.getDate() - 1);
    const oneDayAgoEnd = new Date(endDate);
    oneDayAgoEnd.setDate(oneDayAgoEnd.getDate() - 1);

    const twoDaysAgoStart = new Date(startDate);
    twoDaysAgoStart.setDate(twoDaysAgoStart.getDate() - 2);
    const twoDaysAgoEnd = new Date(endDate);
    twoDaysAgoEnd.setDate(twoDaysAgoEnd.getDate() - 2);

    const threeDaysAgoStart = new Date(startDate);
    threeDaysAgoStart.setDate(threeDaysAgoStart.getDate() - 3);
    const threeDaysAgoEnd = new Date(endDate);
    threeDaysAgoEnd.setDate(threeDaysAgoEnd.getDate() - 3);

    // Validate dates
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for currentStartTime or currentEndTime'
      });
    }

    const db = getDatabase();
    const collection = db.collection('Tracking');

    // Build aggregation pipeline
    const pipeline = [
      {
        '$match': {
          'api_endpoint': {
            '$in': apiEndpoints
          },
          'timestamp': {
            '$gte': startDate,
            '$lt': endDate
          }
        }
      },
      {
        '$group': {
          '_id': {
            [level]: {
              '$dateTrunc': {
                'date': '$timestamp',
                'unit': level
              }
            },
            'apiEndpoint': '$api_endpoint',
            'apiCategory': '$api_category'
          },
          'requestCount': {
            '$sum': 1
          },
          'latencyAverage': {
            '$avg': '$duration_ms'
          },
          'latencyMax': {
            '$max': '$duration_ms'
          },
          'latencyMin': {
            '$min': '$duration_ms'
          },
          'latencyMedian': {
            '$median': {
              'input': '$duration_ms',
              'method': 'approximate'
            }
          },
          'latencyStdDeviation': {
            '$stdDevPop': '$duration_ms'
          },
          'latencyP99': {
            '$percentile': {
              'input': '$duration_ms',
              'p': [0.99, 0.95, 0.9],
              'method': 'approximate'
            }
          },
          'errorCount': {
            '$sum': {
              '$cond': [
                { '$gte': ['$status_code', 400] },
                1,
                0
              ]
            }
          },
          'minTimestamp': {
            '$min': '$timestamp'
          },
          'maxTimestamp': {
            '$max': '$timestamp'
          }
        }
      },
      {
        '$set': {
          'levelTime': '$_id.' + level,
          'averageTPS': {
            '$ceil': {
              '$divide': [
                '$requestCount',
                level === 'minute' ? 60 : level === 'hour' ? 3600 : 86400
              ]
            }
          },
          'errorRate': {
            '$cond': [
              { '$eq': ['$requestCount', 0] },
              0,
              {
                '$multiply': [
                  { '$divide': ['$errorCount', '$requestCount'] },
                  100
                ]
              }
            ]
          },
          'meta': {
            'summaryType': summaryType,
            'apiEndpoint': '$_id.apiEndpoint',
            'apiCategory': '$_id.apiCategory',
            'level': level
          },
          'current': true
        }
      },
      {
        '$unset': '_id'
      },
      {
        '$unionWith': {
          'coll': 'Tracking_summary_stats',
          'pipeline': [
            {
              '$match': {
                'meta.summaryType': summaryType,
                'meta.apiEndpoint': {
                  '$in': apiEndpoints
                },
                'meta.level': level,
                '$or': [
                  {
                    'levelTime': {
                      '$gte': new Date(oneDayAgoStart),
                      '$lt': new Date(oneDayAgoEnd)
                    }
                  },
                  {
                    'levelTime': {
                      '$gte': new Date(twoDaysAgoStart),
                      '$lt': new Date(twoDaysAgoEnd)
                    }
                  },
                  {
                    'levelTime': {
                      '$gte': new Date(threeDaysAgoStart),
                      '$lt': new Date(threeDaysAgoEnd)
                    }
                  }
                ]
              }
            },
            {
              '$set': {
                'current': false
              }
            }
          ]
        }
      }
    ];

    // Debug: Print the aggregation pipeline
    console.log('LatencyHistoricalCompare Pipeline:', JSON.stringify(pipeline, null, 2));

    // Execute the aggregation
    const result = await collection.aggregate(pipeline).toArray();

    // Send response
    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        query: {
          currentStartTime: startDate,
          currentEndTime: endDate,
          oneDayAgoStart,
          oneDayAgoEnd,
          twoDaysAgoStart,
          twoDaysAgoEnd,
          threeDaysAgoStart,
          threeDaysAgoEnd,
          level,
          summaryType,
          apiEndpoints
        }
      }
    });
  } catch (error) {
    console.error('Error in getLatencyHistoricalCompare:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

/**
 * Get requests by API endpoint and trace ID
 * Equivalent to getTransactionsByTypeAndCorrelationID
 */
export const getRequestsByEndpointAndTraceId = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const apiEndpoint = req.query.apiEndpoint as string;
    const traceId = req.query.traceId as string;
    const startDateTime = req.query['start-datetime'] as string;
    const endDateTime = req.query['end-datetime'] as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;

    // Build validation checks
    const validationErrors = [];

    if (!apiEndpoint) {
      validationErrors.push('apiEndpoint parameter is required');
    }

    if (!traceId) {
      validationErrors.push('traceId parameter is required');
    }

    // Check if there are validation errors
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation error(s)',
        errors: validationErrors
      });
    }

    // Build the date range filter
    let dateFilter = {};
    if (startDateTime && endDateTime) {
      const startDate = new Date(startDateTime);
      const endDate = new Date(endDateTime);

      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format for start-datetime or end-datetime'
        });
      }

      dateFilter = {
        'timestamp': {
          '$gte': startDate,
          '$lt': endDate
        }
      };
    }

    const db = getDatabase();
    const collection = db.collection('Tracking');

    // Build the match condition
    const matchCondition: any = {
      'api_endpoint': apiEndpoint,
      'trace_id': traceId
    };

    // Add date filter if provided
    if (Object.keys(dateFilter).length > 0) {
      Object.assign(matchCondition, dateFilter);
    }

    const pipeline = [
      {
        '$match': matchCondition
      },
      {
        '$sort': {
          'timestamp': -1
        }
      },
      {
        '$limit': limit
      }
    ];

    const result = await collection.aggregate(pipeline).toArray();

    return res.status(200).json({
      success: true,
      data: result,
      metadata: {
        query: {
          apiEndpoint,
          traceId,
          ...(Object.keys(dateFilter).length > 0 ? {
            startDateTime,
            endDateTime
          } : {}),
          limit,
          resultCount: result.length
        }
      }
    });
  } catch (error) {
    console.error('Error in getRequestsByEndpointAndTraceId:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};
