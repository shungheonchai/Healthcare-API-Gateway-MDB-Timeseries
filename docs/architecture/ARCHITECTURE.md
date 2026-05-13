# Architecture Documentation

> **Important**: This system uses a **two-collection architecture**. See [COLLECTION_ARCHITECTURE.md](COLLECTION_ARCHITECTURE.md) for detailed explanation of Transaction vs Tracking collections.

## System Overview

Healthcare Gateway Monitoring with two-collection architecture optimized for:
- **Transaction Collection**: Full API gateway logs with all fields (expensive, short retention)
- **Tracking Collection**: Simplified skeleton records with minimal fields (cheap, long retention)

**Key Distinction**: 
- Transaction = Raw, detailed gateway logs (source of truth)
- Tracking = Simplified extraction for historical analysis (cost-optimized)

---

## Collection Design

### 1. Transactions Collection (Detailed)

```javascript
Database: HPNS
Collection: Transactions
Type: Time Series (minute granularity)
Retention: 100 days
Size: 100GB (~100M documents)
```

**Schema (~1KB per document):**
```javascript
{
  timestamp: Date,              // Minute granularity
  api_id: string,               // "PAT_001", "CLM_001", etc.
  api_endpoint: string,         // "/api/v1/claims/submit"
  api_category: string,         // "PAT", "CLM", "ELG", etc.
  trace_id: string,             // OpenTelemetry trace ID
  span_id: string,
  status_code: number,          // HTTP status
  duration_ms: number,          // Request latency
  error: boolean,
  error_type: string,
  
  // Plus 30+ additional fields:
  // - Compliance: HIPAA audit, PHI classification
  // - Performance: CPU, memory, DB query time
  // - Security: Auth method, MFA, risk score
  // - Business: Cost center, SLA, workflow ID
}
```

**Indexes (auto-created):**
- `timestamp_api_id_idx`
- `api_endpoint_timestamp_idx`
- `trace_id_idx`
- `status_code_timestamp_idx`

**Use Cases:**
- Trace lookup for debugging
- Detailed error analysis
- Compliance auditing (HIPAA)
- Root cause analysis

---

### 2. Tracking Collection (Aggregated)

```javascript
Database: HPNS
Collection: Tracking
Type: Time Series (hour granularity)
Retention: 400 days
Size: ~35MB (~144K documents)
```

**Schema (~250 bytes per document):**
```javascript
{
  timestamp: Date,              // Hour granularity
  api_endpoint: string,         // Aggregated per endpoint
  api_category: string,
  
  // Request metrics
  request_count: number,
  
  // Latency metrics
  avg_latency: number,
  min_latency: number,
  max_latency: number,
  p50_latency: number,
  p95_latency: number,
  p99_latency: number,
  
  // Error metrics
  error_count: number,
  error_rate: number,           // Percentage
  
  // Status breakdown
  status_2xx: number,
  status_4xx: number,
  status_5xx: number
}
```

**Indexes (auto-created):**
- `timestamp_api_endpoint_idx`
- `api_endpoint_timestamp_idx`
- `api_category_timestamp_idx`

**Use Cases:**
- Z-score anomaly detection
- Long-term trend analysis
- Capacity planning
- Performance SLAs

---

## Data Flow

```
1. API Requests (Production)
   ↓
2. Transactions Collection
   • Minute granularity
   • Full detail (~1KB)
   • 100-day retention
   ↓
3. Hourly Aggregation Job
   • Reads from Transactions
   • Computes latency percentiles
   • Calculates error rates
   ↓
4. Tracking Collection
   • Hour granularity
   • Minimal metrics (~250 bytes)
   • 400-day retention
   ↓
5. Anomaly Detection Pipeline
   • $setWindowFields for rolling stats
   • Z-score calculation
   • Severity classification
```

---

## Anomaly Detection Algorithm

### Z-Score Analysis with $setWindowFields

**Step 1: Calculate Rolling Baseline**
```javascript
$setWindowFields: {
  partitionBy: '$api_endpoint',
  sortBy: { timestamp: 1 },
  output: {
    avgLatencyMovingAvg: {
      $avg: '$avg_latency',
      window: {
        range: [-24, 0],      // 24-hour lookback
        unit: 'hour'
      }
    },
    avgLatencyStdDev: {
      $stdDevPop: '$avg_latency',
      window: {
        range: [-24, 0],
        unit: 'hour'
      }
    }
  }
}
```

**Step 2: Calculate Z-Score**
```javascript
latencyZScore = (current_latency - rolling_mean) / rolling_std_dev
```

**Step 3: Classify Anomaly**
```javascript
if |z-score| >= 5  → CRITICAL
if |z-score| >= 4  → HIGH
if |z-score| >= 3  → MEDIUM
if |z-score| < 3   → NORMAL
```

**Anomaly Types Detected:**
- `HIGH_LATENCY` - Slow API responses
- `HIGH_ERROR_RATE` - Increased failures
- `ABNORMAL_TRAFFIC` - Request volume spikes/drops

---

## API Architecture

### Anomaly Detection Endpoints

**1. Detect Anomalies**
```
GET /api/anomaly-detection/detect

Query Parameters:
  - startTime: ISO 8601 date (analysis window start)
  - endTime: ISO 8601 date (analysis window end)
  - apiEndpoint: (optional) Filter by specific endpoint
  - zScoreThreshold: (optional, default: 3)
  - lookbackHours: (optional, default: 24) Baseline window

Response:
{
  success: true,
  data: {
    anomalies: [
      {
        timestamp: "2026-05-11T10:00:00Z",
        api_endpoint: "/api/v1/claims/submit",
        avg_latency: 1250.5,
        avgLatencyMovingAvg: 450.2,
        latencyZScore: 5.2,
        isAnomaly: true,
        severity: "CRITICAL",
        anomalyType: ["HIGH_LATENCY"]
      }
    ],
    summary: {
      totalDataPoints: 100,
      anomalyCount: 5,
      anomalyRate: 5.0,
      criticalAnomalies: 1
    }
  }
}
```

**2. Anomaly Dashboard**
```
GET /api/anomaly-detection/dashboard

Query Parameters:
  - lookbackHours: (optional, default: 1)
  - zScoreThreshold: (optional, default: 3)

Response:
{
  success: true,
  data: [
    {
      api_endpoint: "/api/v1/claims/submit",
      latestTimestamp: "2026-05-11T10:00:00Z",
      maxLatencyZScore: 5.2,
      anomalyCount: 3,
      severity: "CRITICAL"
    }
  ]
}
```

### Gateway Metrics Endpoints

See `backend/API_REFERENCE.md` for complete documentation of:
- `GET /api/gateway-metrics/errorsBetweenTimes`
- `GET /api/gateway-metrics/slowRequests`
- `GET /api/gateway-metrics/latencyHistoricalCompare`
- `GET /api/gateway-metrics/requestsByEndpointAndTraceId`

---

## Data Generation

### transactions_generator.py

**Purpose**: Generate detailed transaction logs

**Parameters:**
```bash
python transactions_generator.py <size_in_gb>

Example:
python transactions_generator.py 100  # 100GB
```

**What it does:**
1. Creates `HPNS.Transactions` time series collection
2. Generates ~100M documents over 100 days
3. Business hours traffic patterns (7AM-6PM peak)
4. Realistic latencies per endpoint type
5. Auto-creates 4 indexes

**Date Range**: 100 days backward from today

---

### tracking_aggregator.py

**Purpose**: Aggregate Transactions → Tracking

**Parameters:**
```bash
python tracking_aggregator.py <days_to_aggregate>

Example:
python tracking_aggregator.py 400  # 400 days
```

**What it does:**
1. Creates `HPNS.Tracking` time series collection (hour granularity)
2. Reads from Transactions, aggregates hourly per endpoint
3. Computes latency percentiles (p50, p95, p99)
4. Calculates error rates and status code breakdown
5. Backfills missing days with synthetic historical data
6. Auto-creates 3 indexes

**Date Range**: 400 days backward from today
- Days 1-300: Backfilled (synthetic patterns)
- Days 301-400: Aggregated from Transactions

---

## Storage Optimization

### Before (Single Collection)
```
Collection: Tracking
Retention: 365 days
Granularity: Minute
Doc Size: 1KB
Total: ~500GB
```

### After (Two Collections)
```
Transactions:
  Retention: 100 days
  Granularity: Minute
  Doc Size: 1KB
  Total: ~150GB

Tracking:
  Retention: 400 days
  Granularity: Hour
  Doc Size: 250 bytes
  Total: ~35MB

Combined: ~150GB (70% reduction!)
```

**Benefits:**
- 70% storage reduction
- Faster anomaly detection queries (smaller Tracking collection)
- 400-day baseline vs 365 days
- Detailed data when needed (Transactions)
- Compliance audit trail preserved

---

## Scheduled Jobs (Future)

### Hourly Aggregation Job

**Purpose**: Keep Tracking up-to-date

**Frequency**: Every hour

**Pseudo-code:**
```javascript
// Run this every hour via cron/scheduler
db.Transactions.aggregate([
  {
    $match: {
      timestamp: {
        $gte: lastHourStart,
        $lt: currentHourStart
      }
    }
  },
  {
    $group: {
      _id: {
        hour: { $dateTrunc: { date: '$timestamp', unit: 'hour' } },
        endpoint: '$api_endpoint'
      },
      request_count: { $sum: 1 },
      avg_latency: { $avg: '$duration_ms' },
      p99_latency: { $percentile: { input: '$duration_ms', p: [0.99] } },
      error_count: { $sum: { $cond: [{ $gte: ['$status_code', 400] }, 1, 0] } }
    }
  },
  {
    $merge: {
      into: 'Tracking',
      whenMatched: 'replace',
      whenNotMatched: 'insert'
    }
  }
])
```

### TTL for Transactions

**Purpose**: Auto-delete old data after 100 days

```javascript
db.Transactions.createIndex(
  { "timestamp": 1 },
  { expireAfterSeconds: 8640000 }  // 100 days in seconds
)
```

---

## Performance Considerations

### Query Optimization

**Anomaly Detection Queries (Tracking):**
- Small dataset (~144K docs vs 100M)
- Hour granularity reduces computation
- $setWindowFields uses indexes efficiently
- Response time: <1 second

**Detailed Queries (Transactions):**
- Use for specific trace lookup only
- Always filter by timestamp + endpoint
- Leverage compound indexes
- Response time: <5 seconds

### Index Strategy

**Transactions:**
- Compound indexes for time + metadata filtering
- Trace ID index for exact lookups

**Tracking:**
- Optimized for time series queries
- Endpoint-based partitioning

---

## Comparison with Original Implementation

| Feature | hpns-ui (Original) | This Implementation |
|---------|-------------------|---------------------|
| Collection | routing-payloads-ts | Transactions + Tracking |
| Retention | 365 days | 100 + 400 days |
| Storage | ~500GB | ~150GB (70% less) |
| Granularity | Minute only | Minute + Hour |
| Anomaly Detection | Basic | Z-score with $setWindowFields |
| Metrics | Transaction-focused | API gateway-focused |

---

## Security & Compliance

### HIPAA Compliance
- All PHI data captured in Transactions
- Audit trail with timestamps
- Encryption in transit (TLS)
- Encryption at rest (MongoDB Atlas)

### Data Retention
- Transactions: 100 days (operational)
- Tracking: 400 days (analytics)
- TTL indexes for automatic cleanup

---

## Scaling Considerations

### Horizontal Scaling
- MongoDB sharding by `api_endpoint`
- Aggregation jobs can run in parallel

### Vertical Scaling
- Transactions: M30+ cluster for bulk inserts
- Tracking: M10 sufficient for queries

### Cost Optimization
- Time series compression (5-10x reduction)
- Separate hot/cold storage tiers
- Archive old Transactions to S3/Glacier

---

## Next Steps

1. **Frontend Dashboard**
   - Real-time anomaly alerts
   - Historical trend charts
   - Drilldown to Transactions

2. **Alerting**
   - Webhook/Slack for CRITICAL anomalies
   - Email digest for HIGH anomalies

3. **ML Enhancement**
   - Prophet for seasonality detection
   - LSTM for predictive anomalies

4. **Additional Metrics**
   - Regional analysis
   - Service-level breakdown
   - Business unit metrics
