# Collection Architecture: Transaction vs Tracking

**Critical Distinction**: This system uses TWO separate collections with distinct purposes.

## Overview

```
API Gateway Requests
        ↓
┌───────────────────────────┐
│   Transaction Collection  │  ← Raw, detailed gateway logs
│   (Full data, all fields) │     Every request captured
└───────────────────────────┘
        ↓ Extract & Simplify
┌───────────────────────────┐
│   Tracking Collection     │  ← Simplified, skeleton records
│   (Minimal fields only)   │     For historical analysis
└───────────────────────────┘
        ↓ Aggregate
┌───────────────────────────┐
│   Hourly Metrics Views    │  ← Rolled-up statistics
│   (Cost optimization)     │     For anomaly detection
└───────────────────────────┘
```

## Collection Definitions

### 1. Transaction Collection (Source of Truth)

**Purpose**: Complete, detailed record of every API gateway request

**Data Retention**: Raw transaction data as it comes in

**Schema**: Full API gateway log format
```json
{
  "_id": ObjectId("..."),
  "timestamp": ISODate("2026-05-13T10:30:45.123Z"),
  "api_endpoint": "/api/v1/claims/submit",
  "method": "POST",
  "status_code": 200,
  "latency_ms": 145,
  "client_id": "mobile-app-v2.1",
  "user_id": "usr_12345",
  "request_size_bytes": 2048,
  "response_size_bytes": 512,
  "error_message": null,
  "ip_address": "192.168.1.100",
  "user_agent": "HealthApp/2.1 iOS/15.0",
  "auth_token_id": "tok_xyz789",
  "request_id": "req_abc123",
  "headers": { /* full headers */ },
  "query_params": { /* query params */ },
  "geographic_region": "us-east-1"
}
```

**Use Cases**:
- Detailed transaction auditing
- Request/response analysis
- Debugging specific failures
- Compliance and logging
- Full-text search on requests

**Storage**: High storage cost due to full data retention

---

### 2. Tracking Collection (Simplified Historical)

**Purpose**: Lightweight, simplified records for historical trend analysis

**Data Retention**: Skeleton records with minimal fields

**Schema**: Only essential fields for monitoring
```json
{
  "_id": ObjectId("..."),
  "timestamp": ISODate("2026-05-13T10:30:45.000Z"),
  "api_endpoint": "/api/v1/claims/submit",
  "latency_ms": 145,
  "status_code": 200,
  "error_occurred": false
}
```

**Use Cases**:
- Long-term trend analysis
- Anomaly detection
- Performance monitoring
- Cost-effective historical storage

**Storage**: Low storage cost due to minimal fields

**Current Implementation**: 
- Hourly rollup (aggregated by hour to reduce storage)
- **Future Possibility**: Individual transactions with minimal fields

---

## Current Implementation (Hourly Rollup)

**Why Hourly?**
- Cost optimization (4.2M docs → 170K docs)
- Statistical significance (more samples per bucket)
- Sufficient granularity for anomaly detection
- Industry standard (Datadog, New Relic use 1-hour buckets)

**Collection**: `tracking_hourly_metrics`

**Schema**:
```json
{
  "_id": ObjectId("..."),
  "timestamp": ISODate("2026-05-13T10:00:00.000Z"),  // Hour boundary
  "api_endpoint": "/api/v1/claims/submit",
  "request_count": 3420,
  "avg_latency_ms": 145.6,
  "max_latency_ms": 890,
  "min_latency_ms": 45,
  "error_count": 12,
  "error_rate": 0.0035,
  "p50_latency_ms": 120,
  "p95_latency_ms": 350,
  "p99_latency_ms": 650
}
```

---

## Future Implementation (Individual Transactions)

**Tracking Collection** could store individual transactions instead of hourly rollups:

**Benefits**:
- More granular analysis (minute-level, second-level)
- Exact timestamp precision
- Better for real-time alerting
- More flexible querying

**Trade-offs**:
- Higher storage cost than hourly rollup
- Still cheaper than full Transaction collection
- Requires more indexes

**Schema** (future):
```json
{
  "_id": ObjectId("..."),
  "timestamp": ISODate("2026-05-13T10:30:45.123Z"),  // Exact timestamp
  "api_endpoint": "/api/v1/claims/submit",
  "latency_ms": 145,
  "status_code": 200,
  "error_occurred": false
}
```

---

## Data Flow

### Ingestion Pipeline

```
1. API Gateway Request
   ↓
2. Log to Transaction Collection (full data)
   ↓
3. Extract minimal fields
   ↓
4. Insert to Tracking Collection (skeleton)
   ↓
5. Aggregate to Hourly Metrics (current) OR keep individual (future)
   ↓
6. Create Materialized Views for anomaly detection
```

### Code Implementation (Conceptual)

**Data Generator** (should write to both collections):
```python
# Full data to Transaction
transaction_doc = {
    "timestamp": datetime.now(),
    "api_endpoint": endpoint,
    "method": "POST",
    "status_code": 200,
    "latency_ms": 145,
    # ... all fields ...
}
db.Transaction.insert_one(transaction_doc)

# Simplified to Tracking
tracking_doc = {
    "timestamp": transaction_doc["timestamp"],
    "api_endpoint": transaction_doc["api_endpoint"],
    "latency_ms": transaction_doc["latency_ms"],
    "status_code": transaction_doc["status_code"],
    "error_occurred": transaction_doc["status_code"] >= 400
}
db.Tracking.insert_one(tracking_doc)
```

---

## Collection Naming Clarity

| Collection Name | Purpose | Data Volume | Fields | Use Case |
|-----------------|---------|-------------|--------|----------|
| **Transaction** | Full gateway logs | Very High | 15-25 fields | Auditing, debugging, compliance |
| **Tracking** | Simplified historical | High (hourly) or Medium (individual) | 4-5 fields | Monitoring, trends, anomalies |
| `tracking_hourly_metrics` | Aggregated stats | Low | 10-12 fields | Fast anomaly detection |
| `tracking_anomaly_baseline_mat` | Materialized view | Low | 8-10 fields | Real-time dashboards |

---

## Why This Architecture?

### Problem: Storage Costs
- Full API gateway logs = **15-25 fields per request**
- Healthcare APIs = **millions of requests per day**
- Storing everything = **expensive** ($$$)

### Solution: Two-Tier Storage
1. **Transaction**: Full data for auditing (short retention, e.g., 30-90 days)
2. **Tracking**: Minimal data for trends (long retention, e.g., 1-2 years)

### Cost Comparison (Example)
```
Daily Requests: 4.2 million

Transaction (25 fields):
- Doc size: ~2KB
- Daily storage: 8.4 GB
- Monthly: 252 GB

Tracking (5 fields):
- Doc size: ~200 bytes
- Daily storage: 840 MB
- Monthly: 25.2 GB

Savings: 90% storage reduction
```

---

## Current State vs Desired State

### Current State (in codebase)
```python
# Tracking/ scripts write directly to Tracking collection
collection = db.Tracking
collection.insert_one(doc)
```

**Issue**: No Transaction collection in current implementation

### Desired State (proper architecture)
```python
# Write to both collections
db.Transaction.insert_one(full_doc)      # Full data
db.Tracking.insert_one(minimal_doc)      # Skeleton only
```

---

## Documentation Gaps (TO FIX)

The following need clarification:

1. **README.md** - Mentions "Tracking collection" without explaining Transaction
2. **ARCHITECTURE.md** - Doesn't distinguish Transaction vs Tracking
3. **Python scripts** - Only write to Tracking (should write to both, or at least document the distinction)
4. **API controllers** - Read from Tracking (correct) but don't mention Transaction
5. **Data flow diagrams** - Show Tracking as source, not Transaction

---

## Migration Path

### Current (Confusing)
```
Raw Requests → Tracking Collection → Hourly Aggregation → Views
```

### Clarified (Better Documentation)
```
Raw Requests → Tracking Collection (simplified) → Hourly Aggregation → Views
                     ↑
                (Transaction collection would go here in production)
```

### Future (Full Implementation)
```
Raw Requests → Transaction (full) → Tracking (simplified) → Hourly/Individual → Views
```

---

## Recommendations

### Immediate (Documentation)
1. ✅ Add this COLLECTION_ARCHITECTURE.md document
2. ⏳ Update README.md to explain Transaction vs Tracking
3. ⏳ Update ARCHITECTURE.md with collection architecture
4. ⏳ Add comments in Python scripts explaining the simplification
5. ⏳ Update all diagrams to show proper architecture

### Short-term (Implementation)
1. ⏳ Rename Python generator output to make it clear it's simplified
2. ⏳ Add option to write to both Transaction and Tracking
3. ⏳ Document that current implementation skips Transaction for demo purposes

### Long-term (Production)
1. ⏳ Implement full Transaction collection ingestion
2. ⏳ Build ETL pipeline: Transaction → Tracking
3. ⏳ Add retention policies (Transaction: 90 days, Tracking: 2 years)
4. ⏳ Implement archival strategy for old Transaction data

---

## Summary

**Two Collections**:
1. **Transaction** = Full API gateway logs (expensive, short retention)
2. **Tracking** = Simplified skeleton (cheaper, long retention)

**Current Implementation**:
- Only Tracking collection exists (simplified data)
- Hourly rollup for cost optimization
- Works for demo/prototype

**Production Architecture**:
- Transaction collection for full audit trail
- ETL pipeline extracts skeleton to Tracking
- Tracking enables cost-effective long-term analysis

**Key Insight**: 
> Tracking is NOT raw data—it's already a simplified, cost-optimized extraction from what would be the Transaction collection in production.

---

**Status**: ⏳ Documentation in progress  
**Next**: Update all docs/code to reflect this architecture  
**Owner**: Update README, ARCHITECTURE, and code comments
