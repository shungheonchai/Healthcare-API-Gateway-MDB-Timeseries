"""
Continuous Data Generator for Demo

IMPORTANT: This generator writes to the "Tracking" collection with SIMPLIFIED data.

Collection Architecture:
- Transaction Collection: Full API gateway logs (15-25 fields) - NOT implemented in demo
- Tracking Collection: Simplified skeleton (4-5 fields) - What this script creates

This script generates SIMPLIFIED tracking records with only:
  - timestamp
  - api_endpoint
  - latency_ms
  - status_code
  - error_occurred

In production, you would:
  1. Write full data to Transaction collection (all gateway log fields)
  2. Extract these 4-5 fields to Tracking collection (for cost-effective long-term storage)

Run this during demos to simulate production traffic and keep anomaly detection active.
"""

from pymongo import MongoClient
from datetime import datetime, timezone, timedelta
import random
import time
import sys
from config import CONNECTION_STRING, DATABASE_NAME

# API endpoints to generate data for
API_ENDPOINTS = [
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
]

# Status codes with realistic distribution
STATUS_CODES = {
    200: 0.85,  # 85% success
    201: 0.05,  # 5% created
    400: 0.04,  # 4% bad request
    401: 0.02,  # 2% unauthorized
    404: 0.02,  # 2% not found
    500: 0.01,  # 1% server error
    503: 0.01   # 1% service unavailable
}

def weighted_choice(choices):
    """Select a random item based on weights"""
    total = sum(choices.values())
    r = random.uniform(0, total)
    cumulative = 0
    for choice, weight in choices.items():
        cumulative += weight
        if r <= cumulative:
            return choice
    return list(choices.keys())[0]

def generate_latency(endpoint, hour, inject_anomaly=False):
    """Generate realistic latency with optional EXTREME anomalies"""
    # Base latency by endpoint type (tighter ranges for more consistent baselines)
    base_latencies = {
        "search": 250,
        "demographics": 180,
        "medical-history": 350,
        "submit": 480,
        "status": 200,
        "adjudication": 400,
        "verify": 140,
        "benefits": 300,
        "credentials": 250,
        "prescriptions": 320,
        "formulary": 280,
        "login": 180,
        "verify-token": 100
    }

    # Determine endpoint type
    endpoint_type = endpoint.split('/')[-1]
    base_latency = base_latencies.get(endpoint_type, 250)

    # Add small variance for natural variation (±10%)
    base_latency *= random.uniform(0.9, 1.1)

    # Time-of-day multiplier (more predictable patterns)
    if 9 <= hour <= 17:
        base_latency *= 1.3  # Business hours consistently higher
    elif 0 <= hour <= 6:
        base_latency *= 0.8  # Night consistently lower

    # Inject EXTREME anomaly if requested (10-20x for guaranteed detection)
    if inject_anomaly:
        anomaly_multiplier = random.uniform(10.0, 20.0)
        base_latency *= anomaly_multiplier

    return round(base_latency, 2)

def generate_documents_for_hour(timestamp, inject_anomalies=False, force_anomaly_endpoints=None):
    """Generate documents for a specific hour with consistent patterns"""
    documents = []
    hour = timestamp.hour
    day_of_week = timestamp.isoweekday()  # 1=Monday, 7=Sunday

    # Determine traffic volume (more consistent for better z-score detection)
    if day_of_week <= 5:  # Weekday
        if 9 <= hour <= 17:
            requests_per_endpoint = 100  # Consistent business hours traffic
        else:
            requests_per_endpoint = 40  # Consistent off-hours traffic
    else:  # Weekend
        requests_per_endpoint = 30  # Consistent weekend traffic

    # Generate documents for each endpoint
    for endpoint in API_ENDPOINTS:
        # Decide if this endpoint should have anomalies
        if force_anomaly_endpoints:
            endpoint_has_anomaly = endpoint in force_anomaly_endpoints
        else:
            endpoint_has_anomaly = inject_anomalies and random.random() < 0.2  # 20% chance

        for _ in range(requests_per_endpoint):
            # Spread requests across the hour
            timestamp_offset = random.randint(0, 3599)  # Random second within hour
            doc_timestamp = timestamp + timedelta(seconds=timestamp_offset)

            status_code = weighted_choice(STATUS_CODES)

            # Generate latency (possibly anomalous)
            latency = generate_latency(endpoint, hour, endpoint_has_anomaly)

            # Error is true for 4xx and 5xx
            is_error = status_code >= 400

            # SIMPLIFIED TRACKING DOCUMENT (only 5-6 fields)
            # In production, Transaction collection would have 15-25 fields:
            #   - trace_id, span_id, user_id, client_id
            #   - request_size_bytes, response_size_bytes
            #   - ip_address, user_agent, geographic_region
            #   - auth_token_id, request_id, headers, query_params
            #   - compliance fields, performance metrics, etc.
            doc = {
                "timestamp": doc_timestamp,
                "api_id": f"req_{random.randint(100000, 999999)}",
                "api_endpoint": endpoint,
                "duration_ms": latency,
                "status_code": status_code,
                "error": is_error
            }

            documents.append(doc)

    return documents

def continuous_generate(connection_string, database_name, interval_minutes=5):
    """
    Continuously generate data at current timestamps

    Args:
        interval_minutes: How often to generate new data (default 5 min)
    """
    print("=" * 70)
    print("Continuous Data Generator for Demo")
    print("=" * 70)
    print(f"\nConfiguration:")
    print(f"  • Interval: {interval_minutes} minutes")
    print(f"  • Endpoints: {len(API_ENDPOINTS)}")
    print(f"  • Anomaly injection: 15% chance per endpoint")
    print()
    print("Press Ctrl+C to stop")
    print("=" * 70)
    print()

    client = MongoClient(connection_string, serverSelectionTimeoutMS=30000)
    db = client[database_name]
    collection = db.Tracking

    iteration = 0

    try:
        while True:
            iteration += 1
            current_time = datetime.now(timezone.utc)

            # Round to current hour
            current_hour = current_time.replace(minute=0, second=0, microsecond=0)

            print(f"[{current_time.strftime('%Y-%m-%d %H:%M:%S')}] Iteration {iteration}")
            print(f"  Generating data for hour: {current_hour.strftime('%Y-%m-%d %H:00')}")

            # Generate documents with 40% chance of anomalies
            inject_anomalies = random.random() < 0.4
            if inject_anomalies:
                # Force anomalies on 2-4 random endpoints
                num_anomaly_endpoints = random.randint(2, 4)
                force_endpoints = random.sample(API_ENDPOINTS, num_anomaly_endpoints)
                documents = generate_documents_for_hour(current_hour, inject_anomalies, force_endpoints)
                print(f"  Generated: {len(documents):,} documents")
                print(f"  Anomalies: YES - Injected in {', '.join([e.split('/')[-1] for e in force_endpoints])}")
            else:
                documents = generate_documents_for_hour(current_hour, inject_anomalies)
                print(f"  Generated: {len(documents):,} documents")
                print(f"  Anomalies: NO")

            # Insert documents
            if documents:
                result = collection.insert_many(documents)
                print(f"  ✅ Inserted: {len(result.inserted_ids):,} documents")

            # Check collection stats
            total_count = collection.estimated_document_count()
            print(f"  Total documents in Tracking: {total_count:,}")

            print()

            # Wait for next iteration
            print(f"  Waiting {interval_minutes} minutes until next generation...")
            print()
            time.sleep(interval_minutes * 60)

    except KeyboardInterrupt:
        print("\n" + "=" * 70)
        print("Stopping continuous generation...")
        print("=" * 70)
        client.close()
        sys.exit(0)
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        client.close()
        sys.exit(1)

def generate_initial_data(connection_string, database_name, days=7):
    """
    Generate initial historical data for NEW environments (empty database).
    Creates statistically significant baseline data for z-score calculations.

    Args:
        days: Number of days of historical data to generate (default: 7 days)
              Minimum 7 days recommended for seasonal patterns
    """
    print("=" * 70)
    print(f"Generate Initial Historical Data ({days} days)")
    print("=" * 70)
    print()
    print("⚠️  This will generate data for a NEW environment.")
    print(f"   Generating {days} days of historical data (~{days * 24} hours)")
    print(f"   This creates statistically significant baseline for anomaly detection.")
    print()

    # Confirm
    response = input(f"Generate {days} days of data? (yes/no): ")
    if response.lower() != 'yes':
        print("Cancelled")
        return

    client = MongoClient(connection_string, serverSelectionTimeoutMS=30000)
    db = client[database_name]
    collection = db.Tracking

    # Check if data already exists
    existing_count = collection.count_documents({})
    if existing_count > 0:
        print(f"\n⚠️  WARNING: Database already has {existing_count:,} documents")
        response = input("Continue anyway? (yes/no): ")
        if response.lower() != 'yes':
            print("Cancelled")
            client.close()
            return

    # Calculate start time (N days ago from now)
    current_time = datetime.now(timezone.utc)
    start_time = current_time - timedelta(days=days)
    start_hour = start_time.replace(minute=0, second=0, microsecond=0)
    current_hour = current_time.replace(minute=0, second=0, microsecond=0)

    print(f"\nGenerating data from {start_hour} to {current_hour}")
    print(f"Start time: {start_hour}")
    print(f"End time: {current_hour}")

    # Generate list of hours to fill
    hours_to_fill = []
    hour = start_hour
    while hour <= current_hour:
        hours_to_fill.append(hour)
        hour += timedelta(hours=1)

    print(f"Total hours to generate: {len(hours_to_fill)}")
    print()

    # Generate and insert data
    total_inserted = 0

    print("Generating data...")
    for i, hour in enumerate(hours_to_fill, 1):
        docs = generate_hour_data(hour)

        if docs:
            result = collection.insert_many(docs)
            inserted_count = len(result.inserted_ids)
            total_inserted += inserted_count

            # Progress update every 12 hours
            if i % 12 == 0:
                print(f"  Generated {i}/{len(hours_to_fill)} hours ({total_inserted:,} documents so far)")

    print()
    print(f"✅ Initial Data Generation Complete!")
    print(f"Total inserted: {total_inserted:,} documents")
    print(f"Time range: {days} days ({len(hours_to_fill)} hours)")
    print()
    print("📊 Statistical Significance:")
    print(f"   - Total data points: {total_inserted:,}")
    print(f"   - Per endpoint: ~{total_inserted // len(API_ENDPOINTS):,} samples")
    print(f"   - Sufficient for z-score baseline: ✅ YES")
    print()
    print("Next steps:")
    print("  1. Run: python create_recent_materialized_view.py")
    print("  2. Start backend: npm run backend")
    print("  3. Start frontend: npm run frontend")
    print("=" * 70)

    client.close()

def backfill_to_now(connection_string, database_name):
    """
    One-time backfill from the latest timestamp in the database to current time
    (Use this for EXISTING databases with data gaps)
    """
    print("=" * 70)
    print("Backfill to Current Time")
    print("=" * 70)
    print()

    client = MongoClient(connection_string, serverSelectionTimeoutMS=30000)
    db = client[database_name]
    collection = db.Tracking

    # Find the latest timestamp
    latest_doc = collection.find_one(sort=[('timestamp', -1)], projection={'timestamp': 1})

    if not latest_doc:
        print("❌ No data found in Tracking collection")
        print()
        print("💡 For NEW environments, use option 1 (Generate Initial Data) instead")
        print()
        client.close()
        return

    latest_timestamp = latest_doc['timestamp']

    # Make latest_timestamp timezone-aware if it isn't already
    if latest_timestamp.tzinfo is None:
        latest_timestamp = latest_timestamp.replace(tzinfo=timezone.utc)

    current_time = datetime.now(timezone.utc)
    current_hour = current_time.replace(minute=0, second=0, microsecond=0)

    print(f"Latest data timestamp: {latest_timestamp}")
    print(f"Current hour: {current_hour}")

    # Calculate hours to backfill
    if latest_timestamp >= current_hour:
        print("✅ Data is already up to date!")
        client.close()
        return

    hours_to_fill = []
    fill_time = latest_timestamp + timedelta(hours=1)
    fill_time = fill_time.replace(minute=0, second=0, microsecond=0)

    while fill_time <= current_hour:
        hours_to_fill.append(fill_time)
        fill_time += timedelta(hours=1)

    print(f"\nHours to backfill: {len(hours_to_fill)}")
    print(f"Estimated documents: {len(hours_to_fill) * len(API_ENDPOINTS) * 60:,}")
    print()

    response = input("Proceed with backfill? (yes/no): ")
    if response.lower() != 'yes':
        print("Cancelled")
        client.close()
        return

    print("\nBackfilling...")
    total_inserted = 0
    anomaly_hours_count = 0

    # Force anomalies in the most recent 3-5 hours for guaranteed detection
    recent_anomaly_hours = set(hours_to_fill[-5:])  # Last 5 hours get anomalies

    for i, hour_timestamp in enumerate(hours_to_fill, 1):
        print(f"  [{i}/{len(hours_to_fill)}] {hour_timestamp.strftime('%Y-%m-%d %H:00')}...", end='')

        # Force anomalies in recent hours, random chance for older hours
        if hour_timestamp in recent_anomaly_hours:
            inject_anomalies = True
            # Pick 2-3 random endpoints to inject anomalies
            num_anomaly_endpoints = random.randint(2, 3)
            force_endpoints = random.sample(API_ENDPOINTS, num_anomaly_endpoints)
            documents = generate_documents_for_hour(hour_timestamp, inject_anomalies, force_endpoints)
            anomaly_hours_count += 1

            # Insert
            result = collection.insert_many(documents)
            total_inserted += len(result.inserted_ids)

            print(f" 🔴 {len(result.inserted_ids):,} docs (ANOMALIES: {', '.join([e.split('/')[-1] for e in force_endpoints])})")
        else:
            inject_anomalies = random.random() < 0.15  # 15% chance for older hours
            documents = generate_documents_for_hour(hour_timestamp, inject_anomalies)

            # Insert
            result = collection.insert_many(documents)
            total_inserted += len(result.inserted_ids)

            marker = " 🔴 ANOMALIES" if inject_anomalies else ""
            print(f" ✅ {len(result.inserted_ids):,} docs{marker}")

    print()
    print("=" * 70)
    print(f"✅ Backfill Complete!")
    print(f"Total inserted: {total_inserted:,} documents")
    print("=" * 70)

    client.close()

if __name__ == "__main__":
    # Configuration loaded from config.py (uses environment variables)
    print("\n📊 Demo Data Generator\n")
    print("Choose mode:")
    print()
    print("1. Generate Initial Data (NEW environments - creates 7 days baseline)")
    print("2. Backfill (EXISTING databases - fill gaps to current time)")
    print("3. Continuous (keep generating data every 5 minutes)")
    print()

    choice = input("Enter choice (1, 2, or 3): ").strip()

    if choice == "1":
        # For new environments - generate initial baseline
        days = input("Days of historical data to generate (default: 7, min: 3): ").strip()
        days = int(days) if days else 7
        if days < 3:
            print("⚠️  Warning: Less than 3 days may not provide sufficient baseline for z-scores")
            response = input("Continue anyway? (yes/no): ")
            if response.lower() != 'yes':
                sys.exit(0)
        generate_initial_data(CONNECTION_STRING, DATABASE_NAME, days=days)
    elif choice == "2":
        # For existing databases - fill to current time
        backfill_to_now(CONNECTION_STRING, DATABASE_NAME)
    elif choice == "3":
        # Continuous generation
        continuous_generate(CONNECTION_STRING, DATABASE_NAME, interval_minutes=5)
    else:
        print("Invalid choice")
        sys.exit(1)
