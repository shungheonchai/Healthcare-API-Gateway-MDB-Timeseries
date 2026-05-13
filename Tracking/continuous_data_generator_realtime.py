"""
Real-Time Data Generator for Live Demo

IMPORTANT: This generator writes to the "Tracking" collection with SIMPLIFIED data.

Collection Architecture:
- Transaction Collection: Full API gateway logs (15-25 fields) - NOT implemented in demo
- Tracking Collection: Simplified skeleton (4-5 fields) - What this script creates

Generates simplified tracking data every 1-2 seconds with current timestamps.
Perfect for demos with 1-minute lookback windows and live anomaly detection.

See docs/architecture/COLLECTION_ARCHITECTURE.md for full details.
"""

from pymongo import MongoClient
from datetime import datetime, timezone
import random
import time
import sys
import threading
import select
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

# Global flag for manual anomaly injection
inject_anomaly_now = False
anomaly_lock = threading.Lock()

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

def generate_latency(endpoint, inject_anomaly=False):
    """Generate realistic latency with optional EXTREME anomalies"""
    # Base latency by endpoint type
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

    # Time-of-day multiplier
    hour = datetime.now(timezone.utc).hour
    if 9 <= hour <= 17:
        base_latency *= 1.3  # Business hours
    elif 0 <= hour <= 6:
        base_latency *= 0.8  # Night

    # Inject EXTREME anomaly if requested (15-25x for guaranteed detection)
    if inject_anomaly:
        anomaly_multiplier = random.uniform(15.0, 25.0)
        base_latency *= anomaly_multiplier

    return round(base_latency, 2)

def generate_batch(inject_anomalies=False, anomaly_endpoints=None):
    """Generate a small batch of documents with current timestamps"""
    documents = []
    current_time = datetime.now(timezone.utc)

    # Generate 1-2 requests per endpoint per batch
    for endpoint in API_ENDPOINTS:
        num_requests = random.randint(1, 2)

        # Check if this endpoint should have anomalies
        endpoint_has_anomaly = False
        if anomaly_endpoints and endpoint in anomaly_endpoints:
            endpoint_has_anomaly = True
        elif inject_anomalies and random.random() < 0.3:  # 30% chance if general anomaly injection
            endpoint_has_anomaly = True

        for _ in range(num_requests):
            # Small random offset (±500ms) to spread requests
            offset_ms = random.randint(-500, 500)
            doc_timestamp = current_time

            status_code = weighted_choice(STATUS_CODES)
            latency = generate_latency(endpoint, endpoint_has_anomaly)
            is_error = status_code >= 400

            doc = {
                "timestamp": doc_timestamp,
                "api_id": f"req_{random.randint(100000, 999999)}",
                "api_endpoint": endpoint,
                "duration_ms": latency,
                "status_code": status_code,
                "error": is_error
            }

            documents.append(doc)

    return documents, endpoint_has_anomaly

def input_listener():
    """Listen for keyboard input in a separate thread"""
    global inject_anomaly_now

    print("\n💡 Press 'a' + Enter to inject anomaly spike")
    print("   Press 'q' + Enter to quit\n")

    while True:
        try:
            # Check if input is available (non-blocking on Unix)
            if sys.stdin in select.select([sys.stdin], [], [], 0)[0]:
                line = sys.stdin.readline().strip().lower()

                if line == 'a':
                    with anomaly_lock:
                        inject_anomaly_now = True
                    print("\n🔴 ANOMALY SPIKE TRIGGERED! (will inject for next 5-10 seconds)\n")
                elif line == 'q':
                    print("\n⚠️  Stopping generator...\n")
                    sys.exit(0)
        except Exception:
            # On Windows or if stdin unavailable, just skip
            time.sleep(0.5)
            pass

def realtime_generate(connection_string, database_name, interval_seconds=2):
    """
    Continuously generate data at current timestamps with very short intervals

    Args:
        interval_seconds: How often to generate new batch (default 2 seconds)
    """
    print("=" * 70)
    print("🔴 LIVE Real-Time Data Generator for Demo")
    print("=" * 70)
    print(f"\nConfiguration:")
    print(f"  • Interval: {interval_seconds} seconds")
    print(f"  • Batch size: ~15-30 documents per cycle")
    print(f"  • Endpoints: {len(API_ENDPOINTS)}")
    print(f"  • Auto anomaly injection: 10% chance per cycle")
    print()
    print("Commands:")
    print("  • Press 'a' + Enter: Manually inject anomaly spike")
    print("  • Press 'q' + Enter: Quit generator")
    print("  • Press Ctrl+C: Force quit")
    print("=" * 70)
    print()

    client = MongoClient(connection_string, serverSelectionTimeoutMS=30000)
    db = client[database_name]
    collection = db.Tracking

    # Start input listener thread (only on Unix-like systems)
    try:
        if sys.platform != 'win32':
            listener_thread = threading.Thread(target=input_listener, daemon=True)
            listener_thread.start()
    except Exception:
        print("⚠️  Keyboard input not available, use Ctrl+C to stop\n")

    iteration = 0
    anomaly_countdown = 0  # Seconds remaining for anomaly injection

    try:
        while True:
            iteration += 1
            current_time = datetime.now(timezone.utc)

            # Check if manual anomaly was triggered
            global inject_anomaly_now
            with anomaly_lock:
                if inject_anomaly_now:
                    anomaly_countdown = random.randint(5, 10)  # Inject for 5-10 seconds
                    inject_anomaly_now = False

            # Determine if we should inject anomalies this cycle
            if anomaly_countdown > 0:
                inject_anomalies = True
                anomaly_countdown -= interval_seconds
                # Force anomalies on 3-5 specific endpoints
                num_anomaly_endpoints = random.randint(3, 5)
                force_endpoints = random.sample(API_ENDPOINTS, num_anomaly_endpoints)
            else:
                # Random 10% chance for auto anomalies
                inject_anomalies = random.random() < 0.10
                if inject_anomalies:
                    num_anomaly_endpoints = random.randint(2, 3)
                    force_endpoints = random.sample(API_ENDPOINTS, num_anomaly_endpoints)
                else:
                    force_endpoints = None

            # Generate batch
            documents, has_anomalies = generate_batch(inject_anomalies, force_endpoints)

            # Insert documents
            if documents:
                result = collection.insert_many(documents)

                # Status display
                timestamp_str = current_time.strftime('%H:%M:%S')
                status_icon = "🔴" if has_anomalies or (force_endpoints and inject_anomalies) else "✅"

                if force_endpoints and inject_anomalies:
                    anomaly_info = f" - ANOMALIES: {', '.join([e.split('/')[-1] for e in force_endpoints])}"
                    countdown_info = f" ({anomaly_countdown:.0f}s remaining)" if anomaly_countdown > 0 else ""
                    print(f"{status_icon} [{timestamp_str}] Iter {iteration:4d} | {len(documents):2d} docs{anomaly_info}{countdown_info}")
                else:
                    print(f"{status_icon} [{timestamp_str}] Iter {iteration:4d} | {len(documents):2d} docs")

            # Wait for next iteration
            time.sleep(interval_seconds)

    except KeyboardInterrupt:
        print("\n" + "=" * 70)
        print("⚠️  Stopping real-time generation...")
        print("=" * 70)
        client.close()
        sys.exit(0)
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        client.close()
        sys.exit(1)

if __name__ == "__main__":
    # Configuration loaded from config.py (uses environment variables)
    print("\n🔴 Real-Time Demo Data Generator\n")
    print("This generator creates live data with current timestamps")
    print("Perfect for demos with 1-minute lookback windows\n")

    # Get interval from user
    print("Select interval:")
    print("1. Every 1 second (fast, high volume)")
    print("2. Every 2 seconds (recommended for demo)")
    print("3. Every 5 seconds (slower, easier to follow)")
    print()

    choice = input("Enter choice (1-3, default 2): ").strip()

    if choice == "1":
        interval = 1
    elif choice == "3":
        interval = 5
    else:
        interval = 2

    print(f"\n✅ Starting with {interval}-second interval...\n")
    time.sleep(1)

    realtime_generate(CONNECTION_STRING, DATABASE_NAME, interval_seconds=interval)
