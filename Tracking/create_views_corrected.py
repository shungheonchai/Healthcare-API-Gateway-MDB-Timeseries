"""
Create MongoDB Views for Pre-Aggregated Metrics (CORRECTED VERSION)
Implements MongoDB SME recommendations:
1. Use $dateTrunc to bucket by hour correctly
2. Exclude current hour from baseline (window [-24, -1])
3. Handle null stddev, not just 0
4. Don't round before calculating z-scores
"""

from pymongo import MongoClient
from datetime import datetime, timezone, timedelta
import sys
from config import CONNECTION_STRING, DATABASE_NAME

def create_tracking_views(connection_string, database_name):
    """
    Create materialized views for Tracking collection:
    1. tracking_anomaly_baseline - Corrected anomaly detection with proper bucketing
    """
    
    print("=" * 70)
    print("Creating CORRECTED MongoDB Views for Tracking Collection")
    print("=" * 70)
    print("\nKey corrections:")
    print("  ✓ Use $dateTrunc to bucket by hour")
    print("  ✓ Window [-24, -1] excludes current hour from baseline")
    print("  ✓ Check for null AND 0 stddev")
    print("  ✓ Keep raw values until final rounding")
    print()
    
    client = MongoClient(connection_string)
    db = client[database_name]
    
    # Corrected Anomaly Detection Pipeline
    print("Creating 'tracking_anomaly_baseline' view (corrected)...")

    # Calculate time range: fetch last 30 days for 24h window
    now = datetime.now(timezone.utc)
    match_start = now - timedelta(days=30)

    anomaly_pipeline = [
        # Step 1: Pre-filter with $match (uses indexes, improves performance)
        {
            '$match': {
                'timestamp': { '$gte': match_start }
            }
        },
        # Step 2: Group by hour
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
        # Step 3: Project
        {
            '$project': {
                '_id': 0,
                'timestamp': '$_id.hour',
                'api_endpoint': '$_id.api_endpoint',
                'request_count': 1,
                'avg_latency': 1,  # Keep raw, don't round yet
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
                }
            }
        },
        # Step 4: Calculate rolling window statistics
        {
            '$setWindowFields': {
                'partitionBy': '$api_endpoint',
                'sortBy': { 'timestamp': 1 },
                'output': {
                    # Rolling 24-hour averages (excluding current hour)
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
        # Step 5: Calculate z-scores
        {
            '$addFields': {
                # Calculate z-scores (with null AND 0 protection)
                'latency_zscore': {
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
                'error_rate_zscore': {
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
                'request_count_zscore': {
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
                }
            }
        },
        # Step 6: Determine anomaly and round for display
        {
            '$addFields': {
                # Determine if anomaly
                'is_anomaly': {
                    '$or': [
                        { '$gte': [{ '$abs': '$latency_zscore' }, 3] },
                        { '$gte': [{ '$abs': '$error_rate_zscore' }, 3] },
                        { '$gte': [{ '$abs': '$request_count_zscore' }, 3] }
                    ]
                },
                # NOW round for display
                'avg_latency': { '$round': ['$avg_latency', 2] },
                'error_rate': { '$round': ['$error_rate', 2] },
                'latency_zscore': { '$round': ['$latency_zscore', 2] },
                'error_rate_zscore': { '$round': ['$error_rate_zscore', 2] },
                'request_count_zscore': { '$round': ['$request_count_zscore', 2] }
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
        if 'tracking_anomaly_baseline' in db.list_collection_names():
            print("  Dropping old view...")
            db.tracking_anomaly_baseline.drop()
        
        db.create_collection(
            'tracking_anomaly_baseline',
            viewOn='Tracking',
            pipeline=anomaly_pipeline
        )
        print("✅ 'tracking_anomaly_baseline' view created (CORRECTED)")
        print("   Use this for: Fast anomaly detection with accurate z-scores")
        
    except Exception as e:
        print(f"❌ Error creating anomaly view: {e}")
    
    print("\n" + "=" * 70)
    print("✅ Corrected View Created Successfully!")
    print("=" * 70)
    print("\nQuery examples:")
    print("  db.tracking_anomaly_baseline.find({ is_anomaly: true })")
    print("  db.tracking_anomaly_baseline.find({ latency_zscore: { $gte: 3 } })")
    
    client.close()


if __name__ == "__main__":
    # Configuration loaded from config.py (uses environment variables)
    print("\n⚕️  MongoDB View Creator (CORRECTED VERSION)\n")
    
    create_tracking_views(
        connection_string=CONNECTION_STRING,
        database_name=DATABASE_NAME
    )
    
    print("\n" + "=" * 70)
    print("Next Steps:")
    print("=" * 70)
    print("1. Test: db.tracking_anomaly_baseline.find({ is_anomaly: true }).limit(5)")
    print("2. Backend will automatically use corrected view")
    print("3. Frontend shows accurate z-scores with improved algorithm")
