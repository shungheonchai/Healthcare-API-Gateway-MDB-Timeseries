"""
Create On-Demand Materialized View for Recent-Only (24h) Anomaly Detection
Using MongoDB's $merge to create a materialized view for faster queries

The seasonal view remains a virtual view (not materialized) because its
1-year lookback window would create a very large collection.

Reference: https://www.mongodb.com/docs/manual/core/materialized-views/
"""

from pymongo import MongoClient
from datetime import datetime, timezone
from config import CONNECTION_STRING, DATABASE_NAME

def create_recent_materialized_view(connection_string, database_name):
    """
    Create materialized view for recent-only (24h) anomaly detection
    """

    print("=" * 70)
    print("Creating On-Demand Materialized View - Recent Only (24h)")
    print("=" * 70)
    print("\nBenefits:")
    print("  ✅ Instant query performance (pre-computed)")
    print("  ✅ Can add indexes for additional speedup")
    print("  ✅ Refresh on-demand (run this script again)")
    print("  ✅ Persisted to disk")
    print()
    print("Trade-off:")
    print("  ⚠️  Uses disk storage (seasonal view stays virtual)")
    print()

    client = MongoClient(connection_string, serverSelectionTimeoutMS=60000)
    db = client[database_name]

    # Pipeline for recent-only (24h baseline) anomaly detection
    # Calculate time range: we need data for the window calculation
    # Window is [-24, -1] hours, so fetch last ~30 days to have enough history
    from datetime import timedelta
    now = datetime.now(timezone.utc)
    # Fetch last 30 days of data (enough for 24h window + buffer)
    match_start = now - timedelta(days=30)

    recent_pipeline = [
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
        # Step 3: Project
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
                }
            }
        },
        # Step 4: Recent baseline (configurable window, default 24h, excludes current hour)
        {
            '$setWindowFields': {
                'partitionBy': '$api_endpoint',
                'sortBy': { 'timestamp': 1 },
                'output': {
                    'latency_baseline_avg': {
                        '$avg': '$avg_latency',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'latency_baseline_stddev': {
                        '$stdDevPop': '$avg_latency',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'error_rate_baseline_avg': {
                        '$avg': '$error_rate',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'error_rate_baseline_stddev': {
                        '$stdDevPop': '$error_rate',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'request_count_baseline_avg': {
                        '$avg': '$request_count',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    },
                    'request_count_baseline_stddev': {
                        '$stdDevPop': '$request_count',
                        'window': { 'range': [-24, -1], 'unit': 'hour' }
                    }
                }
            }
        },
        # Step 5: Calculate z-scores with null handling (match corrected view exactly)
        {
            '$addFields': {
                'latency_zscore_baseline': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$latency_baseline_stddev', 0] },
                                { '$eq': ['$latency_baseline_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$avg_latency', '$latency_baseline_avg'] },
                                '$latency_baseline_stddev'
                            ]
                        }
                    ]
                },
                'error_rate_zscore_baseline': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$error_rate_baseline_stddev', 0] },
                                { '$eq': ['$error_rate_baseline_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$error_rate', '$error_rate_baseline_avg'] },
                                '$error_rate_baseline_stddev'
                            ]
                        }
                    ]
                },
                'request_count_zscore_baseline': {
                    '$cond': [
                        {
                            '$or': [
                                { '$eq': ['$request_count_baseline_stddev', 0] },
                                { '$eq': ['$request_count_baseline_stddev', None] }
                            ]
                        },
                        0,
                        {
                            '$divide': [
                                { '$subtract': ['$request_count', '$request_count_baseline_avg'] },
                                '$request_count_baseline_stddev'
                            ]
                        }
                    ]
                }
            }
        },
        # Step 6: Determine anomaly and round for display
        {
            '$addFields': {
                'is_anomaly': {
                    '$or': [
                        { '$gte': [{ '$abs': '$latency_zscore_baseline' }, 3] },
                        { '$gte': [{ '$abs': '$error_rate_zscore_baseline' }, 3] },
                        { '$gte': [{ '$abs': '$request_count_zscore_baseline' }, 3] }
                    ]
                },
                # Round for display
                'avg_latency': { '$round': ['$avg_latency', 2] },
                'error_rate': { '$round': ['$error_rate', 2] },
                'latency_zscore_baseline': { '$round': ['$latency_zscore_baseline', 2] },
                'error_rate_zscore_baseline': { '$round': ['$error_rate_zscore_baseline', 2] },
                'request_count_zscore_baseline': { '$round': ['$request_count_zscore_baseline', 2] },
                # Timestamp for tracking freshness (use MongoDB $$NOW)
                'last_updated': '$$NOW'
            }
        },
        # Step 7: Merge into materialized collection
        {
            '$merge': {
                'into': 'tracking_anomaly_baseline_mat',
                'on': ['timestamp', 'api_endpoint'],  # Unique compound key
                'whenMatched': 'replace',
                'whenNotMatched': 'insert'
            }
        }
    ]

    try:
        print("Preparing target collection for $merge...")

        # Ensure target collection exists and has required unique index
        # MongoDB requires this index to verify uniqueness of "on" fields
        if 'tracking_anomaly_baseline_mat' not in db.list_collection_names():
            print("  Creating target collection...")
            db.create_collection('tracking_anomaly_baseline_mat')

        print("  Creating unique index on [timestamp, api_endpoint]...")
        db.tracking_anomaly_baseline_mat.create_index(
            [('timestamp', 1), ('api_endpoint', 1)],
            unique=True,
            name='unique_timestamp_endpoint'
        )
        print("✅ Target collection prepared")
        print()

        print("Running aggregation pipeline with $merge...")
        print("(This may take a few minutes for large datasets)")
        print()

        # Run the aggregation - $merge will populate the materialized collection
        result = db.Tracking.aggregate(recent_pipeline, allowDiskUse=True)

        # Consume the cursor to execute the pipeline
        list(result)

        print("✅ Materialized collection 'tracking_anomaly_baseline_mat' created/refreshed")
        print()

        # Create indexes on the materialized collection for faster queries
        print("Creating indexes on materialized collection...")

        # Index for time-based queries
        db.tracking_anomaly_baseline_mat.create_index(
            [('timestamp', -1), ('api_endpoint', 1)],
            name='timestamp_endpoint_idx'
        )

        # Index for anomaly filtering
        db.tracking_anomaly_baseline_mat.create_index(
            [('is_anomaly', 1), ('timestamp', -1)],
            name='anomaly_timestamp_idx'
        )

        # Index for endpoint-specific queries
        db.tracking_anomaly_baseline_mat.create_index(
            [('api_endpoint', 1), ('timestamp', -1)],
            name='endpoint_timestamp_idx'
        )

        print("✅ Indexes created:")
        print("  • timestamp_endpoint_idx")
        print("  • anomaly_timestamp_idx")
        print("  • endpoint_timestamp_idx")
        print()

        # Get statistics
        doc_count = db.tracking_anomaly_baseline_mat.count_documents({})
        anomaly_count = db.tracking_anomaly_baseline_mat.count_documents({'is_anomaly': True})

        print("📊 Statistics:")
        print(f"  Total documents: {doc_count:,}")
        print(f"  Anomalies detected: {anomaly_count:,}")

        # Get sample last_updated timestamp
        sample = db.tracking_anomaly_baseline_mat.find_one(
            {},
            {'last_updated': 1, '_id': 0}
        )
        if sample and 'last_updated' in sample:
            print(f"  Last updated: {sample['last_updated']}")

        # Get storage size
        stats = db.command('collStats', 'tracking_anomaly_baseline_mat')
        storage_mb = stats.get('storageSize', 0) / (1024 * 1024)
        print(f"  Storage size: {storage_mb:.2f} MB")

    except Exception as e:
        print(f"❌ Error creating materialized view: {e}")
        import traceback
        traceback.print_exc()
        return False

    print("\n" + "=" * 70)
    print("✅ Materialized View Created Successfully!")
    print("=" * 70)
    print("\nQuery examples:")
    print()
    print("  # All anomalies (instant query)")
    print("  db.tracking_anomaly_baseline_mat.find({ is_anomaly: true })")
    print()
    print("  # High latency z-scores")
    print("  db.tracking_anomaly_baseline_mat.find({ latency_zscore_baseline: { $gte: 3 } })")
    print()
    print("  # Recent anomalies (last hour)")
    print("  db.tracking_anomaly_baseline_mat.find({")
    print("    is_anomaly: true,")
    print("    timestamp: { $gte: new Date(Date.now() - 3600000) }")
    print("  })")
    print()
    print("To refresh the materialized view:")
    print("  • Run this script again (replaces existing data)")
    print("  • Schedule as cron job for automatic refresh")
    print("  • Example: */30 * * * * (every 30 minutes)")
    print()
    print("Note: The seasonal view remains a virtual view (not materialized)")
    print("      to avoid excessive storage from 1-year lookback window.")

    client.close()
    return True


if __name__ == "__main__":
    # Configuration loaded from config.py (uses environment variables)
    print("\n⚡ Recent-Only (24h) Materialized View Creator\n")

    success = create_recent_materialized_view(
        connection_string=CONNECTION_STRING,
        database_name=DATABASE_NAME
    )

    if success:
        print("\n" + "=" * 70)
        print("Next Steps:")
        print("=" * 70)
        print("1. Update backend controller to query 'tracking_anomaly_baseline_mat'")
        print("   instead of the virtual view for recent-only mode")
        print()
        print("2. Keep seasonal view as virtual view (fast enough for demo)")
        print()
        print("3. Set up automated refresh (optional):")
        print("   crontab -e")
        print("   */30 * * * * cd /path/to/Tracking && source venv/bin/activate && python create_recent_materialized_view.py")
        print()
        print("4. Monitor 'last_updated' field to ensure freshness")
