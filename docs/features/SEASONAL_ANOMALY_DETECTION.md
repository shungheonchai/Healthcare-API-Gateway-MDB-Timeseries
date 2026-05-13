# Seasonal Anomaly Detection for Healthcare APIs

## The Problem: Cyclical Patterns in Healthcare

Healthcare APIs have **strong cyclical patterns** that a simple 24-hour baseline misses:

### 1. **Open Enrollment Seasons**
- **Medicare Open Enrollment:** Oct 15 - Dec 7 (3-10x traffic spike)
- **ACA Open Enrollment:** Nov 1 - Jan 15 (5-20x traffic spike)
- **Employer Open Enrollment:** Oct - Dec (varies by employer)

### 2. **Monthly Patterns**
- **End-of-month processing:** Claims adjudication, eligibility verification surge
- **First-of-month:** New coverage starts, benefit resets
- **Mid-month:** Prescription refills peak

### 3. **Day-of-Week Patterns**
- **Monday:** Highest traffic (weekend claims submitted)
- **Friday:** Second highest (pre-weekend processing)
- **Sunday:** Lowest traffic

### 4. **Time-of-Day Patterns**
- **Business hours (7AM-6PM):** Peak traffic
- **Lunch hours (11AM-1PM):** Provider office surge
- **After-hours (6PM-7AM):** 5-10% of daytime volume

### 5. **Holiday Effects**
- **Pre-holiday:** Surge (get care before holiday)
- **Holiday itself:** 80-90% drop
- **Post-holiday:** Rebound surge

---

## The Solution: Dual Baseline Comparison

Compare current metrics to **TWO baselines**:

### Baseline 1: Recent (24-hour)
- **Window:** Past 24 hours (excluding current hour)
- **Purpose:** Catch short-term spikes, infrastructure issues, sudden bugs
- **Example:** "Latency spiked in the last hour vs yesterday"

### Baseline 2: Seasonal (Same Day-of-Week, Same Hour)
- **Window:** Past 8 occurrences of this day-hour combination
  - E.g., Compare Monday 10am to the previous 8 Monday 10ams
- **Purpose:** Account for cyclical patterns, compare "apples to apples"
- **Example:** "Monday 10am traffic is unusually high compared to previous Monday 10ams"

---

## Why This Matters: Real-World Scenario

### Scenario Without Seasonal Baseline ❌
```
Current: Monday 10am, 50,000 requests
Recent baseline (24h avg): 10,000 requests
Z-score: (50,000 - 10,000) / stddev = +8.5 🚨 CRITICAL ANOMALY!
```
**Problem:** Yesterday was Sunday (low traffic). The "anomaly" is actually normal Monday morning volume.

### Scenario With Seasonal Baseline ✅
```
Current: Monday 10am, 50,000 requests

Recent baseline (24h avg): 10,000 requests
Z-score (recent): +8.5 🚨

Seasonal baseline (past 8 Monday 10ams avg): 48,000 requests  
Z-score (seasonal): +0.4 ✅ NORMAL

Anomaly type: RECENT_ONLY
Interpretation: "High vs yesterday (Sunday), but normal for Monday morning"
```

### True Anomaly Example
```
Current: Monday 10am, 100,000 requests

Recent baseline: 10,000 requests
Z-score (recent): +15 🚨

Seasonal baseline: 48,000 requests
Z-score (seasonal): +10 🚨

Anomaly type: BOTH ⚠️ HIGH CONFIDENCE
Interpretation: "High vs yesterday AND vs previous Monday mornings - investigate!"
```

---

## Implementation Details

### MongoDB Pipeline Features

1. **$dateTrunc** - Bucket by hour correctly
2. **Extract day-of-week and hour-of-day**
   ```javascript
   'day_of_week': { '$dayOfWeek': '$timestamp' },  // 1=Sun, 2=Mon, ..., 7=Sat
   'hour_of_day': { '$hour': '$timestamp' }        // 0-23
   ```

3. **Two $setWindowFields stages**
   - First: Recent baseline (24-hour window, time-based)
   - Second: Seasonal baseline (8-document window, partitioned by day+hour)

4. **Calculate both z-scores**
   - Recent z-score: `(current - recent_avg) / recent_stddev`
   - Seasonal z-score: `(current - seasonal_avg) / seasonal_stddev`

5. **Classify anomaly type**
   - **BOTH:** Anomalous in both contexts → HIGH CONFIDENCE
   - **RECENT_ONLY:** Short-term spike → Investigate recent changes
   - **SEASONAL_ONLY:** Unusual for this day/hour historically → Investigate patterns
   - **NORMAL:** Within expected range for both baselines

---

## Data Requirements

For effective seasonal detection:

### Minimum Data
- **8 weeks** of historical data (to get 8 occurrences of each day-hour combo)
- If you have less, seasonal z-scores will be less reliable (fewer samples)

### Ideal Data
- **1 year** of historical data
  - Captures all seasonal patterns
  - Includes open enrollment cycles
  - Accounts for holiday effects
  - Provides robust statistics

### Your Current Setup
- **Tracking collection:** 400 days retention ✅
- **Hour granularity:** Perfect for this analysis ✅
- **1.2GB data:** Sufficient for seasonal patterns ✅

---

## API Response Format

### Endpoint
```
GET /api/anomaly-detection/dashboard-seasonal
```

### Response
```javascript
{
  "success": true,
  "data": [
    {
      "api_endpoint": "/api/v1/claims/submit",
      "latestTimestamp": "2026-05-11T10:00:00Z",
      
      // Recent z-scores (24h baseline)
      "avgLatencyZScoreRecent": 2.1,
      "maxLatencyZScoreRecent": 4.5,
      "avgErrorRateZScoreRecent": 0.8,
      "maxErrorRateZScoreRecent": 1.2,
      
      // Seasonal z-scores (same day-hour baseline)
      "avgLatencyZScoreSeasonal": 5.2,
      "maxLatencyZScoreSeasonal": 7.8,
      "avgErrorRateZScoreSeasonal": 6.1,
      "maxErrorRateZScoreSeasonal": 8.3,
      
      // Anomaly classification
      "anomalyCount": 15,
      "bothCount": 12,        // High confidence
      "recentOnlyCount": 2,
      "seasonalOnlyCount": 1,
      "primaryAnomalyType": "BOTH",
      
      // Severity
      "severity": "CRITICAL",
      
      // Current metrics
      "latestAvgLatency": 450.5,
      "latestErrorRate": 8.2
    }
  ],
  "metadata": {
    "info": {
      "baselines": {
        "recent": "Past 24 hours (excludes current hour)",
        "seasonal": "Same day-of-week, same hour from past 8 weeks"
      },
      "anomalyTypes": {
        "BOTH": "Anomalous in both recent AND seasonal context (HIGH CONFIDENCE)",
        "RECENT_ONLY": "Short-term spike (unusual vs past 24h)",
        "SEASONAL_ONLY": "Unusual for this day/hour historically"
      }
    }
  }
}
```

---

## Usage Recommendations

### 1. Prioritize by Anomaly Type
```javascript
// Highest priority: BOTH (high confidence)
db.tracking_anomaly_seasonal.find({ 
  anomaly_type: 'BOTH',
  is_anomaly: true 
})

// Medium priority: SEASONAL_ONLY (pattern deviation)
db.tracking_anomaly_seasonal.find({ 
  anomaly_type: 'SEASONAL_ONLY',
  is_anomaly: true 
})

// Lower priority: RECENT_ONLY (may be expected cyclical change)
db.tracking_anomaly_seasonal.find({ 
  anomaly_type: 'RECENT_ONLY',
  is_anomaly: true 
})
```

### 2. Dashboard Display
Show both z-scores side-by-side:
```
| Endpoint              | Recent Z | Seasonal Z | Type          |
|-----------------------|----------|------------|---------------|
| /api/v1/claims/submit | 4.5 🚨   | 7.8 🚨     | BOTH ⚠️       |
| /api/v1/patients/...  | 8.1 🚨   | 0.4 ✅     | RECENT_ONLY   |
```

### 3. Alert Routing
- **BOTH** → Page on-call immediately (high confidence issue)
- **SEASONAL_ONLY** → Slack notification (investigate during business hours)
- **RECENT_ONLY** → Log for review (may be expected pattern change)

---

## Limitations & Caveats

### 1. Cold Start
- First 8 weeks will have sparse seasonal baselines
- Seasonal z-scores less reliable until 8+ occurrences exist

### 2. Rare Events
- One-time major events (e.g., system migration) can skew seasonal baseline
- Consider resetting baselines after known major changes

### 3. Open Enrollment
- Baseline during open enrollment ≠ baseline outside open enrollment
- May need separate seasonal baselines for "enrollment season" vs "normal season"

### 4. Document Window vs Time Window
- Seasonal uses **document window** (past 8 occurrences)
- If data is sparse (gaps), may span longer than 8 weeks
- If data is dense (high volume), may be less than 8 weeks

---

## Future Enhancements

### 1. Multi-Season Baselines
Compare to:
- Same week last year (annual cycle)
- Same day-of-month (monthly cycle)
- Same holiday period

### 2. Adaptive Window Sizing
- Use more historical data during stable periods
- Use less during volatile periods (open enrollment)

### 3. Trend Detection
- Distinguish between anomaly and trend
- E.g., gradual 2% weekly increase vs sudden 50% spike

### 4. Correlation Analysis
- Detect when multiple endpoints anomalous together
- Could indicate system-wide issue vs endpoint-specific

---

## When to Use Each View

### `tracking_anomaly_baseline` (Original)
- **Use for:** Real-time monitoring, simple alerting
- **Best for:** Systems without strong cyclical patterns
- **Pros:** Simple, fast, easy to explain
- **Cons:** False positives on cyclical data

### `tracking_anomaly_seasonal` (New)
- **Use for:** Healthcare, retail, financial APIs with cyclical patterns
- **Best for:** Reducing false positives, pattern-aware monitoring
- **Pros:** Context-aware, high confidence anomalies
- **Cons:** More complex, requires historical data

---

## Setup Instructions

### 1. Create Seasonal View
```bash
cd Tracking
source venv/bin/activate
python create_views_seasonal.py
```

### 2. Test Queries
```bash
# All anomalies
mongosh "..." --eval "db.tracking_anomaly_seasonal.find({is_anomaly:true}).limit(5)"

# High confidence (both contexts)
mongosh "..." --eval "db.tracking_anomaly_seasonal.find({anomaly_type:'BOTH'}).limit(5)"
```

### 3. Update Frontend
- Add toggle: "Recent Only" vs "Seasonal"
- Display both z-scores
- Show anomaly type badge
- Filter by anomaly type

### 4. Backend Endpoint
```bash
# Test seasonal endpoint
curl "http://localhost:5000/api/anomaly-detection/dashboard-seasonal?lookbackHours=1" | jq
```

---

## Summary

**Key Takeaway:** Healthcare APIs need context-aware anomaly detection because "Monday 10am" is fundamentally different from "Sunday 2am". Seasonal baselines prevent false positives and increase confidence in true anomalies.

**Use both baselines:**
- **Recent:** Catches infrastructure issues, bugs, sudden spikes
- **Seasonal:** Filters out expected cyclical patterns

**High confidence anomalies:** Flagged in BOTH contexts - these are your real issues worth investigating immediately.

---

**Created:** May 11, 2026  
**Purpose:** Explain seasonal anomaly detection for healthcare API monitoring  
**Implementation:** MongoDB views + dual z-score calculation
