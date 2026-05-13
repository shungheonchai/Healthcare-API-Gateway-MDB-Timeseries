"""
Create MongoDB View with Seasonal Anomaly Detection
Accounts for cyclical patterns in healthcare APIs (open enrollment, day-of-week, etc.)

Compares current metrics to TWO baselines:
1. Recent (24-hour) - catches short-term spikes
2. Seasonal (same day-of-week, same hour from past weeks) - accounts for cyclical patterns
"""

from pymongo import MongoClient
from datetime import datetime, timezone, timedelta
import sys
from config import CONNECTION_STRING, DATABASE_NAME

def create_seasonal_anomaly_view(connection_string, database_name):
    """
    Create tracking_anomaly_seasonal view with dual baseline comparison
    """

    print("=" * 70)
    print("Creating Seasonal Anomaly Detection View")
    print("=" * 70)
    print("\nWhy Seasonal Matters:")
    print("  • Healthcare APIs have cyclical patterns")
    print("  • Open enrollment seasons (Oct-Dec, Nov-Jan) see 3-10x traffic")
    print("  • End-of-month processing spikes")
    print("  • Day-of-week patterns (Monday busier than Sunday)")
    print("  • Need to compare 'apples to apples' - same context")
    print()

    client = MongoClient(connection_string, serverSelectionTimeoutMS=60000)
    db = client[database_name]

    # Seasonal Anomaly Detection Pipeline
    print("Creating 'tracking_anomaly_seasonal' view...")

    # Calculate time range: seasonal window needs past 8 weeks of same day/hour
    # Fetch last 90 days (13 weeks) to have enough history
    now = datetime.now(timezone.utc)
    match_start = now - timedelta(days=90)

    seasonal_pipeline = [
        # Step 1: Pre-filter with $match for better performance (uses indexes)
        {
            '$match': {
                'timestamp': { '$gte': match_start }
                # Optional: add api_endpoint filter here if needed
            }
        },
        # Step 2: Bucket by hour with $dateTrunc
        {
            '$group': {
                '_id': {
                    'hour': {
                        '$dateTrunc': {
                            'date': '$timestamp',
                            'unit': 'hour'
                        }
                    },
                    'api_endpoint': '$api_endpoint'
                },
                'request_count': { '$sum': 1 },
                'avg_latency': { '$avg': '$duration_ms' },
                'error_count': { '$sum': { '$cond': ['$error', 1, 0] } }
            }
        },
        # Step 3: Project with day-of-week and hour-of-day
        {
            '$project': {
                '_id': 0,
                'timestamp': '$_id.hour',
                'api_endpoint': '$_id.api_endpoint',
                'request_count': 1,
                'avg_latency': 1,
                'error_rate': {
                    '$cond': [
                        { '$eq': ['$request_count', 0] },
                        0,
                        {
                            '$multiply': [
                                { '$divide': ['$error_count', '$request_count'] },
                                100
                            ]
                        }
                    ]
                },
                # Extract time components for seasonal comparison
                'day_of_week': { '$dayOfWeek': '$_id.hour' },  # 1=Sunday, 7=Saturday
                'hour_of_day': { '$hour': '$_id.hour' }
            }
        },
        # Step 4: Recent baseline (24-hour window, excludes current hour)
        {
            '$setWindowFields': {
                'partitionBy': '$api_endpoint',
                'sortBy': { 'timestamp': 1 },
                'output': {
                    # Recent 24-hour baseline
                    'latency_24h_avg': {
                        '$avg': '$avg_latency',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'latency_24h_stddev': {
                        '$stdDevPop': '$avg_latency',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'error_rate_24h_avg': {
                        '$avg': '$error_rate',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'error_rate_24h_stddev': {
                        '$stdDevPop': '$error_rate',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'request_count_24h_avg': {
                        '$avg': '$request_count',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'request_count_24h_stddev': {
                        '$stdDevPop': '$request_count',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    }
                }
            }
        },
        # Step 5: Seasonal baseline (same day-of-week, same hour, past 8 weeks)
        # Compare Monday 10am to previous Monday 10ams (not all 10ams)
        {
            '$setWindowFields': {
                'partitionBy': {
                    'api_endpoint': '$api_endpoint',
                    'day_of_week': '$day_of_week',
                    'hour_of_day': '$hour_of_day'
                },
                'sortBy': { 'timestamp': 1 },
                'output': {
                    # Seasonal baseline: past 8 occurrences of this day-hour combo
                    # (e.g., past 8 Monday 10ams)
                    'latency_seasonal_avg': {
                        '$avg': '$avg_latency',
                        'window': { 'documents': [-8, -1] }  # Past 8 occurrences
                    },
                    'latency_seasonal_stddev': {
                        '$stdDevPop': '$avg_latency',
                        'window': { 'documents': [-8, -1] }
                    },
                    'error_rate_seasonal_avg': {
                        '$avg': '$error_rate',
                        'window': { 'documents': [-8, -1] }
                    },
                    'error_rate_seasonal_stddev': {
                        '$stdDevPop': '$error_rate',
                        'window': { 'documents': [-8, -1] }
                    },
                    'request_count_seasonal_avg': {
                        '$avg': '$request_count',
                        'window': { 'documents': [-8, -1] }
                    },
                    'request_count_seasonal_stddev': {
                        '$stdDevPop': '$request_count',
                        'window': { 'documents': [-8, -1] }
                    }
                }
            }
        },
        # Step 6: Calculate BOTH z-scores (recent + seasonal)
        {
            '$addFields': {
                # Recent z-scores (24-hour baseline)
                'latency_zscore_recent': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$latency_24h_stddev', 0] },
                                { '$eq': ['$latency_24h_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$avg_latency', '$latency_24h_avg'] },
                                '$latency_24h_stddev'
                            ]
                        }
                    ]
                },
                'error_rate_zscore_recent': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$error_rate_24h_stddev', 0] },
                                { '$eq': ['$error_rate_24h_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$error_rate', '$error_rate_24h_avg'] },
                                '$error_rate_24h_stddev'
                            ]
                        }
                    ]
                },
                'request_count_zscore_recent': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$request_count_24h_stddev', 0] },
                                { '$eq': ['$request_count_24h_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$request_count', '$request_count_24h_avg'] },
                                '$request_count_24h_stddev'
                            ]
                        }
                    ]
                },

                # Seasonal z-scores (same day-of-week, hour-of-day baseline)
                'latency_zscore_seasonal': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$latency_seasonal_stddev', 0] },
                                { '$eq': ['$latency_seasonal_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$avg_latency', '$latency_seasonal_avg'] },
                                '$latency_seasonal_stddev'
                            ]
                        }
                    ]
                },
                'error_rate_zscore_seasonal': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$error_rate_seasonal_stddev', 0] },
                                { '$eq': ['$error_rate_seasonal_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$error_rate', '$error_rate_seasonal_avg'] },
                                '$error_rate_seasonal_stddev'
                            ]
                        }
                    ]
                },
                'request_count_zscore_seasonal': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$request_count_seasonal_stddev', 0] },
                                { '$eq': ['$request_count_seasonal_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$request_count', '$request_count_seasonal_avg'] },
                                '$request_count_seasonal_stddev'
                            ]
                        }
                    ]
                }
            }
        },
        # Step 7: Determine anomaly type (recent, seasonal, or both)
        {
            '$addFields': {
                'is_anomaly_recent': {
                    '$or': [
                        { '$gte': [{ '$abs': '$latency_zscore_recent' }, 3] },
                        { '$gte': [{ '$abs': '$error_rate_zscore_recent' }, 3] },
                        { '$gte': [{ '$abs': '$request_count_zscore_recent' }, 3] }
                    ]
                },
                'is_anomaly_seasonal': {
                    '$or': [
                        { '$gte': [{ '$abs': '$latency_zscore_seasonal' }, 3] },
                        { '$gte': [{ '$abs': '$error_rate_zscore_seasonal' }, 3] },
                        { '$gte': [{ '$abs': '$request_count_zscore_seasonal' }, 3] }
                    ]
                },
                # Overall anomaly if EITHER baseline shows deviation
                'is_anomaly': {
                    '$or': [
                        {
                            '$or': [
                                { '$gte': [{ '$abs': '$latency_zscore_recent' }, 3] },
                                { '$gte': [{ '$abs': '$error_rate_zscore_recent' }, 3] },
                                { '$gte': [{ '$abs': '$request_count_zscore_recent' }, 3] }
                            ]
                        },
                        {
                            '$or': [
                                { '$gte': [{ '$abs': '$latency_zscore_seasonal' }, 3] },
                                { '$gte': [{ '$abs': '$error_rate_zscore_seasonal' }, 3] },
                                { '$gte': [{ '$abs': '$request_count_zscore_seasonal' }, 3] }
                            ]
                        }
                    ]
                },
                # Anomaly classification
                'anomaly_type': {
                    '$switch': {
                        'branches': [
                            {
                                'case': {
                                    '$and': [
                                        {
                                            '$or': [
                                                { '$gte': [{ '$abs': '$latency_zscore_recent' }, 3] },
                                                { '$gte': [{ '$abs': '$error_rate_zscore_recent' }, 3] },
                                                { '$gte': [{ '$abs': '$request_count_zscore_recent' }, 3] }
                                            ]
                                        },
                                        {
                                            '$or': [
                                                { '$gte': [{ '$abs': '$latency_zscore_seasonal' }, 3] },
                                                { '$gte': [{ '$abs': '$error_rate_zscore_seasonal' }, 3] },
                                                { '$gte': [{ '$abs': '$request_count_zscore_seasonal' }, 3] }
                                            ]
                                        }
                                    ]
                                },
                                'then': 'BOTH'  # Anomalous in both contexts - HIGH CONFIDENCE
                            },
                            {
                                'case': {
                                    '$or': [
                                        { '$gte': [{ '$abs': '$latency_zscore_recent' }, 3] },
                                        { '$gte': [{ '$abs': '$error_rate_zscore_recent' }, 3] },
                                        { '$gte': [{ '$abs': '$request_count_zscore_recent' }, 3] }
                                    ]
                                },
                                'then': 'RECENT_ONLY'  # Short-term spike
                            },
                            {
                                'case': {
                                    '$or': [
                                        { '$gte': [{ '$abs': '$latency_zscore_seasonal' }, 3] },
                                        { '$gte': [{ '$abs': '$error_rate_zscore_seasonal' }, 3] },
                                        { '$gte': [{ '$abs': '$request_count_zscore_seasonal' }, 3] }
                                    ]
                                },
                                'then': 'SEASONAL_ONLY'  # Unusual for this day/hour historically
                            }
                        ],
                        'default': 'NORMAL'
                    }
                },
                # Round for display
                'avg_latency': { '$round': ['$avg_latency', 2] },
                'error_rate': { '$round': ['$error_rate', 2] },
                'latency_zscore_recent': { '$round': ['$latency_zscore_recent', 2] },
                'error_rate_zscore_recent': { '$round': ['$error_rate_zscore_recent', 2] },
                'request_count_zscore_recent': { '$round': ['$request_count_zscore_recent', 2] },
                'latency_zscore_seasonal': { '$round': ['$latency_zscore_seasonal', 2] },
                'error_rate_zscore_seasonal': { '$round': ['$error_rate_zscore_seasonal', 2] },
                'request_count_zscore_seasonal': { '$round': ['$request_count_zscore_seasonal', 2] }
            }
        },
        {
            '$sort': {
                'timestamp': -1,
                'api_endpoint': 1
            }
        }
    ]

    try:
        if 'tracking_anomaly_seasonal' in db.list_collection_names():
            print("  Dropping old view...")
            db.tracking_anomaly_seasonal.drop()

        db.create_collection(
            'tracking_anomaly_seasonal',
            viewOn='Tracking',
            pipeline=seasonal_pipeline
        )
        print("✅ 'tracking_anomaly_seasonal' view created")
        print("\nView includes:")
        print("  • Recent z-scores (24-hour baseline)")
        print("  • Seasonal z-scores (same day-of-week, hour from past 8 weeks)")
        print("  • anomaly_type: BOTH, RECENT_ONLY, SEASONAL_ONLY, or NORMAL")
        print("  • is_anomaly_recent, is_anomaly_seasonal flags")

    except Exception as e:
        print(f"❌ Error creating seasonal view: {e}")
        import traceback
        traceback.print_exc()

    print("\n" + "=" * 70)
    print("✅ Seasonal Anomaly Detection View Created!")
    print("=" * 70)
    print("\nQuery examples:")
    print("  # All anomalies")
    print("  db.tracking_anomaly_seasonal.find({ is_anomaly: true })")
    print()
    print("  # High confidence (anomalous in BOTH contexts)")
    print("  db.tracking_anomaly_seasonal.find({ anomaly_type: 'BOTH' })")
    print()
    print("  # Seasonal only (unusual for this day/hour historically)")
    print("  db.tracking_anomaly_seasonal.find({ anomaly_type: 'SEASONAL_ONLY' })")
    print()
    print("  # Recent spikes")
    print("  db.tracking_anomaly_seasonal.find({ anomaly_type: 'RECENT_ONLY' })")

    client.close()


if __name__ == "__main__":
    # Configuration loaded from config.py (uses environment variables)
    print("\n⚕️  Seasonal Anomaly Detection View Creator\n")

    create_seasonal_anomaly_view(
        connection_string=CONNECTION_STRING,
        database_name=DATABASE_NAME
    )

    print("\n" + "=" * 70)
    print("Next Steps:")
    print("=" * 70)
    print("1. Update backend to query 'tracking_anomaly_seasonal' view")
    print("2. Frontend can show both recent and seasonal z-scores")
    print("3. Filter by anomaly_type to prioritize high-confidence anomalies")
