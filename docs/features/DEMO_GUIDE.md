# Healthcare Gateway Monitoring - Demo Guide

## 🎯 What This Demo Shows

This project demonstrates **real-time anomaly detection** for healthcare API gateways using:
- **MongoDB Time Series Collections** with materialized views
- **Z-score statistical analysis** using `$setWindowFields`
- **Two-tier data architecture** (detailed + aggregated)
- **React dashboard** with interactive pipeline visualization

---

## 📊 Architecture Highlights

### Data Collections

**1. Transactions Collection** (7GB demo data)
- Detailed API transaction logs
- Minute-granularity timestamps
- ~1KB documents with full OpenTelemetry trace data
- 15 healthcare API endpoints (patients, claims, eligibility, pharmacy, etc.)
- Business hours traffic patterns (7AM-6PM peak)

**2. Tracking Collection** (1GB demo data)
- Individual transactions at hour granularity
- ~250 byte minimal documents
- Same flexibility as Transactions, just coarser granularity
- 400-day retention for long-term trend analysis

**3. MongoDB Materialized Views** (Virtual)
- `tracking_hourly_metrics` - Pre-aggregated hourly summaries
- `tracking_daily_metrics` - Pre-aggregated daily summaries
- `tracking_anomaly_baseline` - Z-score calculations with 24-hour rolling windows

### Key Innovation: Option A Architecture

Instead of pre-aggregating and storing summary statistics (Option B), we:
1. Store individual transactions at hour granularity
2. Use MongoDB views to aggregate on-demand
3. Get full query flexibility without storage bloat
4. Enable MongoDB's native view optimization

**Benefits:**
- Can create new views without regenerating data
- Flexible querying patterns
- Smaller storage footprint than minute-granularity
- Native MongoDB caching of view results

---

## 🔬 Anomaly Detection Algorithm

### Z-Score Formula
```
z-score = (current_value - rolling_mean) / rolling_stddev
```

Where:
- **current_value** = metric at current hour
- **rolling_mean** = average over past 24 hours
- **rolling_stddev** = standard deviation over past 24 hours

### Calculated For Each Endpoint:
1. **Latency** (duration_ms)
2. **Error Rate** (percentage)
3. **Request Count** (volume)

### Severity Classification
- **CRITICAL**: |z-score| ≥ 5 (5+ standard deviations from normal)
- **HIGH**: |z-score| ≥ 4 (4+ standard deviations)
- **MEDIUM**: |z-score| ≥ 3 (3+ standard deviations)
- **NORMAL**: |z-score| < 3

### MongoDB Implementation
Uses `$setWindowFields` to calculate rolling statistics:
```javascript
{
  $setWindowFields: {
    partitionBy: '$api_endpoint',
    sortBy: { timestamp: 1 },
    output: {
      latency_24h_avg: {
        $avg: '$avg_latency',
        window: { range: [-24, 0], unit: 'hour' }
      },
      latency_24h_stddev: {
        $stdDevPop: '$avg_latency',
        window: { range: [-24, 0], unit: 'hour' }
      }
    }
  }
}
```

**Why this works:**
- Native window functions in MongoDB 5.0+
- No need for external processing
- Real-time calculations on read
- Scales to millions of documents

---

## 🖥️ Frontend Dashboard Features

### Main View
- **Anomaly Summary Cards** - Count of Critical/High/Medium anomalies
- **Real-time Table** - Shows all anomalous endpoints with:
  - Severity badge (color-coded)
  - API endpoint path
  - Z-scores for latency and error rate
  - Latest metrics (latency ms, error %)
  - Timestamp of latest anomaly

### Interactive Controls
- **Lookback Hours** - Select 1, 3, 6, 12, or 24 hours
- **Z-Score Threshold** - Adjust sensitivity (2.0, 3.0, 4.0, 5.0)
- **Auto-refresh** - Updates every 30 seconds
- **Manual Refresh** - Force update

### Pipeline Viewer (Key Feature!)
Click **"Show Aggregation Pipeline"** button to see:
1. **Formula explanation** with mathematical notation
2. **Threshold configuration** (lookback window, severity levels)
3. **Step-by-step breakdown** of the MongoDB pipeline stages
4. **Full JSON pipeline** - Copy-pasteable MongoDB aggregation code

**Why this matters:**
- Transparency into how anomalies are detected
- Educational tool for learning MongoDB aggregation
- Debugging and tuning the algorithm
- Documentation for compliance/auditing

---

## 🚀 Running the Demo

### Prerequisites
- MongoDB Atlas cluster (already configured)
- Node.js 16+
- Python 3.9+ with venv

### Step 1: Generate Data (One-time, ~10 minutes)
```bash
cd Tracking
source venv/bin/activate

# Generate 7GB of Transactions (minute granularity)
python transactions_generator.py 7

# Generate 1GB of Tracking (hour granularity)
python tracking_generator.py 1

# Create MongoDB views
python create_views.py

deactivate
```

### Step 2: Start Services
```bash
# From project root
npm start

# Starts both services:
# - Backend API on http://localhost:5000
# - Frontend UI on http://localhost:3000 (auto-opens in browser)
```

### Step 3: Explore the Dashboard
1. **View current anomalies** in the main table
2. **Adjust parameters** (lookback hours, z-score threshold)
3. **Click "Show Aggregation Pipeline"** to see the MongoDB code
4. **Watch auto-refresh** as new data is queried every 30 seconds

---

## 📈 Demo Scenarios

### Scenario 1: Normal Operations
- Set lookback to 24 hours, threshold to 3.0
- Should see few or no anomalies (synthetic data is mostly normal)
- Shows baseline z-scores near 0

### Scenario 2: Sensitive Detection
- Lower threshold to 2.0 (95% confidence)
- More anomalies appear (smaller deviations flagged)
- Good for catching subtle issues early

### Scenario 3: Critical Only
- Raise threshold to 5.0
- Only severe outliers shown
- Good for alerting/paging scenarios

### Scenario 4: Recent Issues
- Set lookback to 1 hour
- Focus on very recent anomalies
- Fast incident response

---

## 🎓 Key Learning Points

### 1. MongoDB Time Series Collections
- Optimized storage with bucketing
- Automatic downsampling possible
- Native time-based queries

### 2. Materialized Views vs Pre-Aggregation
- Views aggregate on-read (Option A)
- Pre-aggregation writes summaries (Option B)
- Trade-off: compute vs storage

### 3. Window Functions in MongoDB
- `$setWindowFields` enables SQL-like analytics
- Rolling averages, standard deviations
- Partitioning by dimensions (e.g., endpoint)

### 4. Statistical Anomaly Detection
- Z-score = deviation from historical norm
- No machine learning needed for simple cases
- Easy to explain and tune

### 5. React + TypeScript Best Practices
- Type-safe API responses
- Component composition
- State management with hooks
- CSS modules for styling

---

## 🔧 API Testing (Without Frontend)

### Get Current Anomalies
```bash
curl "http://localhost:5000/api/anomaly-detection/dashboard?lookbackHours=1&zScoreThreshold=3" | jq
```

### Get Pipeline Definition
```bash
curl "http://localhost:5000/api/anomaly-detection/pipeline?zScoreThreshold=3" | jq
```

### Detect Anomalies in Time Range
```bash
curl "http://localhost:5000/api/anomaly-detection/detect?startTime=2026-05-11T00:00:00Z&endTime=2026-05-11T23:59:59Z&lookbackHours=24&zScoreThreshold=3" | jq
```

### Query Materialized Views Directly (mongosh)
```javascript
// Hourly metrics
db.tracking_hourly_metrics.find({ api_endpoint: '/api/v1/claims/submit' }).limit(10)

// Daily trends
db.tracking_daily_metrics.find().sort({ date: -1 }).limit(10)

// Current anomalies
db.tracking_anomaly_baseline.find({ is_anomaly: true }).sort({ timestamp: -1 })
```

---

## 📝 Code Highlights

### Backend: Z-Score Calculation (TypeScript)
**File:** `backend/src/controllers/anomalyDetection.ts`

Key sections:
- `getAnomalyDashboard()` - Queries `tracking_anomaly_baseline` view
- `getAggregationPipeline()` - Returns pipeline JSON for frontend
- `detectLatencyAnomalies()` - Full anomaly detection with time ranges

### Frontend: Dashboard Component (React)
**File:** `system-monitor/src/AnomalyDashboard.tsx`

Features:
- `fetchAnomalies()` - REST API calls with error handling
- `fetchPipeline()` - Lazy-load pipeline on button click
- `getSeverityColor()` - Dynamic styling based on severity
- Modal overlay for pipeline viewer

### Python: Data Generation
**File:** `Tracking/tracking_generator.py`

Generates realistic healthcare API traffic:
- 15 different endpoint types
- Business hours weighting (7AM-6PM peak)
- Realistic latency distributions per endpoint
- Error rate patterns
- Hour-granularity timestamps

### Python: View Creation
**File:** `Tracking/create_views.py`

Creates 3 MongoDB views:
- Aggregation pipelines with `$group`, `$setWindowFields`, `$addFields`
- Z-score calculations
- Anomaly flagging logic

---

## 💡 Extension Ideas

### 1. Real-Time Alerting
- Add webhook/Slack integration
- Alert on CRITICAL severity
- Rate limiting to avoid alert fatigue

### 2. Historical Trend Charts
- Use Chart.js or Recharts
- Plot z-scores over time
- Show distribution of anomalies

### 3. Root Cause Analysis
- Link to Transactions collection for drill-down
- Show trace IDs for anomalous requests
- Correlate with deployment/infrastructure events

### 4. Multi-Metric Correlation
- Detect when latency AND error rate spike together
- More sophisticated than single-metric z-scores
- Could use multivariate statistical methods

### 5. Automated Remediation
- Trigger auto-scaling on traffic anomalies
- Circuit breaker on error rate spikes
- Integration with Kubernetes HPA

---

## 🎯 Demo Talking Points

When showing this to stakeholders:

1. **"This is production-ready anomaly detection with zero ML complexity"**
   - Statistical methods, not black-box models
   - Explainable: "latency is 4.5 standard deviations above normal"

2. **"MongoDB views give us flexibility without storage bloat"**
   - Can create new aggregations without regenerating data
   - Option A architecture (individual txns) vs Option B (pre-aggregated)

3. **"The pipeline viewer makes the algorithm transparent"**
   - Click button, see exact MongoDB code
   - Auditable, debuggable, educational

4. **"Business hours patterns are baked into synthetic data"**
   - Realistic 7AM-6PM weekday peaks
   - Weekend low-volume patterns
   - Mimics real healthcare API usage

5. **"Two-tier architecture: detailed + aggregated"**
   - Transactions: debugging, compliance (100 days)
   - Tracking: trending, anomaly detection (400 days)
   - Balance cost vs utility

---

## 🐛 Troubleshooting

### Backend won't start
```bash
cd backend
npm install
npm run dev
```
Check MongoDB connection string in `backend/src/db/mongo.ts`

### Frontend won't load
```bash
cd system-monitor
npm install
npm start
```
Check backend is running on port 5000

### No anomalies showing
- Synthetic data is mostly normal (by design)
- Lower z-score threshold to 2.0
- Check MongoDB has data: `db.Tracking.countDocuments()`

### Views not found
```bash
cd Tracking
source venv/bin/activate
python create_views.py
```

---

## 📚 References

- [MongoDB Time Series Collections](https://www.mongodb.com/docs/manual/core/timeseries-collections/)
- [MongoDB $setWindowFields](https://www.mongodb.com/docs/manual/reference/operator/aggregation/setWindowFields/)
- [Z-Score for Anomaly Detection](https://en.wikipedia.org/wiki/Standard_score)
- [React Hooks Documentation](https://react.dev/reference/react/hooks)
- [TypeScript Best Practices](https://www.typescriptlang.org/docs/handbook/declaration-files/do-s-and-don-ts.html)

---

**Built with:** MongoDB Atlas, Node.js, Express, TypeScript, React, Python, PyMongo

**Author:** Healthcare Gateway Monitoring Team  
**Date:** May 11, 2026
