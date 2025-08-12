import { Request, Response } from 'express';
import { getDatabase } from '../db/mongo';

// Default transaction types
const DEFAULT_TRANSACTION_TYPES = [
  "Inbound E1 Response",
  "Inbound B2 Response",
  "Inbound N1 Response",
  "Inbound N2 Response",
  "Inbound B1 Response"
];

// Valid level values for data aggregation
const VALID_LEVELS = ['minute', 'hour', 'day'];

export const getRejectsBetweenTimes = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const startTime = req.query['start-date'] as string;
    const endTime = req.query['end-date'] as string;
    
    // Handle transaction types in multiple formats
    let transactionTypes: string[] = DEFAULT_TRANSACTION_TYPES;
    
    if (req.query.transactionTypes) {
      // Case 1: JSON string array
      if (typeof req.query.transactionTypes === 'string' && req.query.transactionTypes.startsWith('[')) {
        try {
          transactionTypes = JSON.parse(req.query.transactionTypes);
        } catch (e) {
          console.warn('Failed to parse transactionTypes JSON:', e);
          // Fall back to default if parsing fails
        }
      } 
      // Case 2: Multiple query params or single query param as string
      else {
        transactionTypes = Array.isArray(req.query.transactionTypes)
          ? req.query.transactionTypes as string[]
          : [req.query.transactionTypes as string];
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
    const collection = db.collection('routing-payloads-ts');

    // Build aggregation pipeline
    const pipeline = [
      {
        '$match': {
          'transactionType': {
            '$in': transactionTypes
          }, 
          '$and': [
            {
              'transactionTime': {
                '$gte': startDate
              }
            },
            {
              'transactionTime': {
                '$lte': endDate
              }
            }
          ]
        }
      }, 
      {
        '$facet': {
          'rejectedClaims': [
            {
              '$match': {
                'response.claimStatus': 'R'
              }
            }, 
            {
              '$group': {
                '_id': {
                  'minute': {
                    '$dateTrunc': {
                      'date': '$transactionTime', 
                      'unit': 'minute'
                    }
                  }, 
                  'rejectCode': '$response.rejectCode'
                }, 
                'rejectedClaimIds': {
                  '$lastN': {
                    'n': 5, 
                    'input': '$_id'
                  }
                }, 
                'rejectedClaimCount': {
                  '$sum': 1
                }
              }
            }, 
            {
              '$lookup': {
                'from': 'routing-payloads-ts', 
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
                                  'date': '$transactionTime', 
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
                'as': 'totalClaims'
              }
            }, 
            {
              '$set': {
                'claimCount': {
                  '$arrayElemAt': [
                    '$totalClaims.count', 0
                  ]
                }
              }
            }, 
            {
              '$project': {
                '_id': 0, 
                'minute': '$_id.minute', 
                'rejectCode': '$_id.rejectCode', 
                'rejectedClaimIds': 1, 
                'claimCount': 1, 
                'rejectedClaimCount': 1, 
                'rejectRateByCode': {
                  '$cond': [
                    {
                      '$eq': [
                        '$claimCount', 0
                      ]
                    }, 0, {
                      '$multiply': [
                        {
                          '$divide': [
                            '$rejectedClaimCount', '$claimCount'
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
          'rejectedClaimsByType': [
            {
              '$group': {
                '_id': {
                  'minute': {
                    '$dateTrunc': {
                      'date': '$transactionTime', 
                      'unit': 'minute'
                    }
                  }, 
                  'transactionType': '$headers.type'
                }, 
                'rejectedTransactionCount': {
                  '$sum': {
                    '$cond': [
                      {
                        '$eq': [
                          '$response.claimStatus', 'R'
                        ]
                      }, 1, 0
                    ]
                  }
                }, 
                'transctionCount': {
                  '$sum': 1
                }, 
                'rejectedClaimIds': {
                  '$lastN': {
                    'n': 5, 
                    'input': '$coorelationID'
                  }
                }, 
                'time': {
                  '$first': '$transactionTime'
                }
              }
            }, 
            {
              '$sort': {
                'time': 1, 
                '_id.transactionType': 1
              }
            }, 
            {
              '$project': {
                '_id': 0, 
                'minute': '$_id.minute', 
                'transactionType': '$_id.transactionType', 
                'transctionCount': 1, 
                'rejectedClaimIds': 1, 
                'rejectedTransactionCount': 1, 
                'rejectRateByType': {
                  '$cond': [
                    {
                      '$eq': [
                        '$totalClaims', 0
                      ]
                    }, 0, {
                      '$multiply': [
                        {
                          '$divide': [
                            '$rejectedTransactionCount', '$transctionCount'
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
    console.error('Error in getRejectsBetweenTimes:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

export const getSlowTransactions = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const startDateTime = req.query['start-datetime'] as string;
    const endDateTime = req.query['end-datetime'] as string;
    const transactionType = req.query.transactionType as string;
    const responseTime = req.query.responseTime ? Number(req.query.responseTime) : 490;

    // Validate parameters
    if (!startDateTime || !endDateTime) {
      return res.status(400).json({
        success: false,
        message: 'start-datetime and end-datetime parameters are required'
      });
    }

    if (!transactionType) {
      return res.status(400).json({
        success: false,
        message: 'transactionType parameter is required'
      });
    }

    if (isNaN(responseTime)) {
      return res.status(400).json({
        success: false,
        message: 'responseTime must be a valid number'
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
    const collection = db.collection('routing-payloads-ts');

    const pipeline = [
      {
        '$match': {
          'transactionType': transactionType,
          'transactionTime': {
            '$gte': startDate,
            '$lt': endDate
          },
          'metrics.responseTime': {
            '$gte': responseTime
          }
        }
      },
      {
        '$sort': {
          'transactionTime': -1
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
          transactionType,
          responseTimeThreshold: responseTime,
          resultCount: result.length
        }
      }
    });
  } catch (error) {
    console.error('Error in getSlowTransactions:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

export const getResponseTimeHistoricalCompare = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const currentStartTime = req.query.currentStartTime as string;
    const currentEndTime = req.query.currentEndTime as string;
    const level = req.query.level as string || 'minute'; // Default to 'minute'
    const summaryType = req.query.summaryType as string || 'transactionResponseTime'; // Default to 'transactionResponseTime'
    
    // Handle transaction types in multiple formats
    let transactionTypes: string[] = DEFAULT_TRANSACTION_TYPES;
    
    if (req.query.transactionTypes) {
      // Case 1: JSON string array
      if (typeof req.query.transactionTypes === 'string' && req.query.transactionTypes.startsWith('[')) {
        try {
          transactionTypes = JSON.parse(req.query.transactionTypes);
        } catch (e) {
          console.warn('Failed to parse transactionTypes JSON:', e);
          // Fall back to default if parsing fails
        }
      } 
      // Case 2: Multiple query params or single query param as string
      else {
        transactionTypes = Array.isArray(req.query.transactionTypes)
          ? req.query.transactionTypes as string[]
          : [req.query.transactionTypes as string];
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
    // One day ago
    const oneDayAgoStart = new Date(startDate);
    oneDayAgoStart.setDate(oneDayAgoStart.getDate() - 1);
    const oneDayAgoEnd = new Date(endDate);
    oneDayAgoEnd.setDate(oneDayAgoEnd.getDate() - 1);

    // Two days ago
    const twoDaysAgoStart = new Date(startDate);
    twoDaysAgoStart.setDate(twoDaysAgoStart.getDate() - 2);
    const twoDaysAgoEnd = new Date(endDate);
    twoDaysAgoEnd.setDate(twoDaysAgoEnd.getDate() - 2);

    // Three days ago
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
    const collection = db.collection('routing-payloads-ts');

    // Build aggregation pipeline
    const pipeline = [
      {
        '$match': {
          'transactionType': {
            '$in': transactionTypes
          },
          'transactionTime': {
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
                'date': '$transactionTime', 
                'unit': level
              }
            }, 
            'transactionType': '$transactionType'
          }, 
          'transactionCount': {
            '$sum': 1
          }, 
          'responseTimeAverage': {
            '$avg': '$metrics.responseTime'
          }, 
          'responseTimeMax': {
            '$max': '$metrics.responseTime'
          }, 
          'responseTimeMin': {
            '$min': '$metrics.responseTime'
          }, 
          'responseTimeMedian': {
            '$median': {
              'input': '$metrics.responseTime', 
              'method': 'approximate'
            }
          }, 
          'responseTimeStdDeviation': {
            '$stdDevPop': '$metrics.responseTime'
          }, 
          'responseTimep99_value': {
            '$percentile': {
              'input': '$metrics.responseTime', 
              'p': [
                0.99, 0.95, 0.9
              ], 
              'method': 'approximate'
            }
          }, 
          'minTransactionTime': {
            '$min': '$transactionTime'
          }, 
          'maxTransactionTime': {
            '$max': '$transactionTime'
          }
        }
      }, 
      {
        '$set': {
          'levelTime': '$_id.' + level, 
          'averageTPS': {
            '$ceil': {
              '$divide': [
                '$transactionCount', level === 'minute' ? 60 : level === 'hour' ? 3600 : 86400
              ]
            }
          }, 
          'meta': {
            'summaryType': summaryType, 
            'transactionType': '$_id.transactionType', 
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
          'coll': 'routing-summary-stats', 
          'pipeline': [
            {
              '$match': {
                'meta.summaryType': summaryType, 
                'meta.transactionType': {
                  '$in': transactionTypes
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
    console.log('ResponseTimeHistoricalCompare Pipeline:', JSON.stringify(pipeline, null, 2));
    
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
          transactionTypes
        }
      }
    });
  } catch (error) {
    console.error('Error in getResponseTimeHistoricalCompare:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};

export const getTransactionsByTypeAndCorrelationID = async (req: Request, res: Response) => {
  try {
    // Extract query parameters
    const transactionType = req.query.transactionType as string;
    const correlationID = req.query.correlationID as string;
    const startDateTime = req.query['start-datetime'] as string;
    const endDateTime = req.query['end-datetime'] as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;

    // Build validation checks
    const validationErrors = [];
    
    if (!transactionType) {
      validationErrors.push('transactionType parameter is required');
    }
    
    if (!correlationID) {
      validationErrors.push('correlationID parameter is required');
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
        'transactionTime': {
          '$gte': startDate,
          '$lt': endDate
        }
      };
    }

    const db = getDatabase();
    const collection = db.collection('routing-payloads-ts');

    // Build the match condition
    const matchCondition: any = {
      'transactionType': transactionType,
      'coorelationID': correlationID // Note: Using the actual field name with typo as per the existing code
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
          'transactionTime': -1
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
          transactionType,
          correlationID,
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
    console.error('Error in getTransactionsByTypeAndCorrelationID:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: (error as Error).message
    });
  }
};
