# Year-over-Year Comparison Implementation Guide

## Goal
Add a third baseline to detect if anomalies are **history repeating itself** (e.g., last year's open enrollment).

---

## Current State (Dual Baseline)

```
Recent (24h):    Compare Monday 10am to past 24 hours
Seasonal (8w):   Compare Monday 10am to past 8 Monday 10ams
```

**Missing:** Compare to **same time last year**

---

## Proposed State (Triple Baseline)

```
Recent (24h):    Compare Monday 10am to past 24 hours
Seasonal (8w):   Compare Monday 10am to past 8 Monday 10ams
Year-over-Year:  Compare May 12, 2026 10am to May 12, 2025 10am ✨
```

---

## Implementation Steps

### Step 1: Extract Week-of-Year Field

**File:** `Tracking/create_views_seasonal.py`

**Location:** In the `$project` stage (around line 67-89)

```python
{
    '$project': {
        '_id': 0,
        'timestamp': '$_id.hour',
        'api_endpoint': '$_id.api_endpoint',
        'request_count': 1,
        'avg_latency': 1,
        'error_rate': { ... },
        'day_of_week': { '$dayOfWeek': '$_id.hour' },
        'hour_of_day': { '$hour': '$_id.hour' },
        # ADD THIS:
        'week_of_year': { '$week': '$_id.hour' },  # 1-53 (week number in year)
        'year': { '$year': '$_id.hour' }            # 2025, 2026, etc.
    }
}
```

### Step 2: Add Year-over-Year Baseline Stage

**Location:** After Step 5 (seasonal baseline), around line 164

```python
# Step 6: Year-over-year baseline (same week last year, ± 1 week tolerance)
{
    '$setWindowFields': {
        'partitionBy': {
            'api_endpoint': '$api_endpoint',
            'day_of_week': '$day_of_week',      # Same day (Monday)
            'hour_of_day': '$hour_of_day',      # Same hour (10am)
            'week_of_year_approx': {            # Same week (±1 tolerance)
                '$subtract': [
                    '$week_of_year',
                    { '$mod': ['$week_of_year', 3] }  # Group into 3-week buckets
                ]
            }
        },
        'sortBy': { 'timestamp': 1 },
        'output': {
            # Year-over-year baseline: Look back ~52 weeks
            # Use documents window to get past years' same week
            'latency_yoy_avg': {
                '$avg': '$avg_latency',
                'window': { 'documents': [-4, -2] }  # Past 2-4 occurrences (years)
            },
            'latency_yoy_stddev': {
                '$stdDevPop': '$avg_latency',
                'window': { 'documents': [-4, -2] }
            },
            'error_rate_yoy_avg': {
                '$avg': '$error_rate',
                'window': { 'documents': [-4, -2] }
            },
            'error_rate_yoy_stddev': {
                '$stdDevPop': '$error_rate',
                'window': { 'documents': [-4, -2] }
            },
            'request_count_yoy_avg': {
                '$avg': '$request_count',
                'window': { 'documents': [-4, -2] }
            },
            'request_count_yoy_stddev': {
                '$stdDevPop': '$request_count',
                'window': { 'documents': [-4, -2] }
            }
        }
    }
}
```

### Step 3: Calculate Year-over-Year Z-Scores

**Location:** In the z-score calculation stage (around line 166-274)

```python
{
    '$addFields': {
        # ... existing recent and seasonal z-scores ...
        
        # ADD: Year-over-year z-scores
        'latency_zscore_yoy': {
            '$cond': [
                {
                    '$or': [
                        { '$eq': ['$latency_yoy_stddev', 0] },
                        { '$eq': ['$latency_yoy_stddev', None] }
                    ]
                },
                0,
                {
                    '$divide': [
                        { '$subtract': ['$avg_latency', '$latency_yoy_avg'] },
                        '$latency_yoy_stddev'
                    ]
                }
            ]
        },
        'error_rate_zscore_yoy': {
            '$cond': [
                {
                    '$or': [
                        { '$eq': ['$error_rate_yoy_stddev', 0] },
                        { '$eq': ['$error_rate_yoy_stddev', None] }
                    ]
                },
                0,
                {
                    '$divide': [
                        { '$subtract': ['$error_rate', '$error_rate_yoy_avg'] },
                        '$error_rate_yoy_stddev'
                    ]
                }
            ]
        },
        'request_count_zscore_yoy': {
            '$cond': [
                {
                    '$or': [
                        { '$eq': ['$request_count_yoy_stddev', 0] },
                        { '$eq': ['$request_count_yoy_stddev', None] }
                    ]
                },
                0,
                {
                    '$divide': [
                        { '$subtract': ['$request_count', '$request_count_yoy_avg'] },
                        '$request_count_yoy_stddev'
                    ]
                }
            ]
        }
    }
}
```

### Step 4: Update Anomaly Classification

**Location:** In the anomaly type logic (around line 275-357)

```python
{
    '$addFields': {
        'is_anomaly_recent': { ... },      # Existing
        'is_anomaly_seasonal': { ... },    # Existing
        
        # ADD: Year-over-year anomaly flag
        'is_anomaly_yoy': {
            '$or': [
                { '$gte': [{ '$abs': '$latency_zscore_yoy' }, 3] },
                { '$gte': [{ '$abs': '$error_rate_zscore_yoy' }, 3] },
                { '$gte': [{ '$abs': '$request_count_zscore_yoy' }, 3] }
            ]
        },
        
        # Overall anomaly: ANY baseline shows deviation
        'is_anomaly': {
            '$or': [
                '$is_anomaly_recent',
                '$is_anomaly_seasonal',
                '$is_anomaly_yoy'
            ]
        },
        
        # Enhanced classification (5 types now)
        'anomaly_type': {
            '$switch': {
                'branches': [
                    # ALL THREE BASELINES (highest confidence)
                    {
                        'case': {
                            '$and': [
                                '$is_anomaly_recent',
                                '$is_anomaly_seasonal',
                                '$is_anomaly_yoy'
                            ]
                        },
                        'then': 'ALL_BASELINES'  # NEW: Truly unprecedented
                    },
                    # RECENT + SEASONAL, but YoY normal (expected annual event)
                    {
                        'case': {
                            '$and': [
                                '$is_anomaly_recent',
                                '$is_anomaly_seasonal',
                                { '$not': '$is_anomaly_yoy' }
                            ]
                        },
                        'then': 'EXPECTED_ANNUAL'  # NEW: Happened last year too
                    },
                    # BOTH recent and seasonal (original logic)
                    {
                        'case': {
                            '$and': [
                                '$is_anomaly_recent',
                                '$is_anomaly_seasonal'
                            ]
                        },
                        'then': 'BOTH'  # Existing
                    },
                    # YoY only (new pattern emerging)
                    {
                        'case': '$is_anomaly_yoy',
                        'then': 'YOY_ONLY'  # NEW: Unusual vs last year
                    },
                    # Recent only
                    {
                        'case': '$is_anomaly_recent',
                        'then': 'RECENT_ONLY'  # Existing
                    },
                    # Seasonal only
                    {
                        'case': '$is_anomaly_seasonal',
                        'then': 'SEASONAL_ONLY'  # Existing
                    }
                ],
                'default': 'NORMAL'
            }
        },
        
        # Round YoY z-scores for display
        'latency_zscore_yoy': { '$round': ['$latency_zscore_yoy', 2] },
        'error_rate_zscore_yoy': { '$round': ['$error_rate_zscore_yoy', 2] },
        'request_count_zscore_yoy': { '$round': ['$request_count_zscore_yoy', 2] }
    }
}
```

---

## Data Requirements

### Tracking Collection Retention

**Current:** 30-90 days  
**Required:** **365+ days** (1 year minimum)

**Storage estimate:**
- 15 endpoints × 24 hours/day × 365 days = 131,400 hourly aggregates
- ~50 KB per aggregate = **~6.5 GB** for 1 year

### Index Update

```javascript
// Add compound index for year-over-year queries
db.Tracking.createIndex({ 
    api_endpoint: 1, 
    day_of_week: 1, 
    hour_of_day: 1, 
    week_of_year: 1,
    timestamp: -1 
});
```

---

## Frontend Updates

### Update TypeScript Interfaces

**File:** `system-monitor/src/AnomalyDashboard.tsx`

```typescript
interface SeasonalAnomalyData {
  api_endpoint: string;
  latestTimestamp: string;
  
  // Existing
  avgLatencyZScoreRecent: number;
  maxLatencyZScoreRecent: number;
  avgLatencyZScoreSeasonal: number;
  maxLatencyZScoreSeasonal: number;
  
  // ADD: Year-over-year fields
  avgLatencyZScoreYoY: number;
  maxLatencyZScoreYoY: number;
  avgErrorRateZScoreYoY: number;
  maxErrorRateZScoreYoY: number;
  
  anomalyCount: number;
  bothCount: number;
  recentOnlyCount: number;
  seasonalOnlyCount: number;
  yoyOnlyCount: number;           // NEW
  expectedAnnualCount: number;    // NEW
  
  primaryAnomalyType: 'ALL_BASELINES' | 'EXPECTED_ANNUAL' | 'BOTH' | 'RECENT_ONLY' | 'SEASONAL_ONLY' | 'YOY_ONLY' | 'NORMAL';
  
  // ... rest
}
```

### Add YoY Column to Table

**Location:** Table header (around line 770)

```typescript
<th>Latency Z-Scores (Recent / Seasonal / YoY)</th>
<th>Error Rate Z-Scores (Recent / Seasonal / YoY)</th>
```

### Display YoY Z-Scores

**Location:** Table body (around line 820)

```typescript
<td>
  <span className={anomaly.maxLatencyZScoreRecent > zScoreThreshold ? 'anomaly-value' : ''}>
    {anomaly.maxLatencyZScoreRecent.toFixed(2)}
  </span>
  {' / '}
  <span className={anomaly.maxLatencyZScoreSeasonal > zScoreThreshold ? 'anomaly-value' : ''}>
    {anomaly.maxLatencyZScoreSeasonal.toFixed(2)}
  </span>
  {' / '}
  <span className={anomaly.maxLatencyZScoreYoY > zScoreThreshold ? 'anomaly-value' : ''}>
    {anomaly.maxLatencyZScoreYoY.toFixed(2)}
  </span>
</td>
```

### Add Badge for EXPECTED_ANNUAL

**Location:** Anomaly type display (around line 795)

```typescript
const getAnomalyTypeBadge = (type: string) => {
  switch (type) {
    case 'ALL_BASELINES':
      return <span className="badge critical">All Baselines ⚠️</span>;
    case 'EXPECTED_ANNUAL':
      return <span className="badge seasonal">Expected Annual 🔁</span>;
    case 'BOTH':
      return <span className="badge high">Both</span>;
    case 'YOY_ONLY':
      return <span className="badge info">Year-over-Year Only</span>;
    // ... rest
  }
};
```

---

## Testing

### Generate Test Data

**Option 1: Backfill 1 year**

```bash
cd Tracking
python continuous_data_generator.py
# Choose: 1 (Backfill)
# Modify to generate 365 days instead of 30
```

**Option 2: Inject historical data**

```python
# Add to data generator
import random
from datetime import datetime, timedelta

# Generate data for May 2025 (last year)
last_year = datetime(2025, 5, 1)
for day in range(31):
    for hour in range(24):
        timestamp = last_year + timedelta(days=day, hours=hour)
        # Generate similar patterns to 2026
        # Add ~10% variance for realism
        traffic = base_traffic * (1 + random.uniform(-0.1, 0.1))
```

### Verification Queries

```javascript
// Check year-over-year fields exist
db.tracking_anomaly_seasonal.findOne({}, {
  latency_zscore_yoy: 1,
  error_rate_zscore_yoy: 1,
  anomaly_type: 1
})

// Find EXPECTED_ANNUAL anomalies
db.tracking_anomaly_seasonal.find({
  anomaly_type: 'EXPECTED_ANNUAL'
}).limit(5)

// Compare counts
db.tracking_anomaly_seasonal.aggregate([
  { $group: { _id: '$anomaly_type', count: { $sum: 1 } } }
])
```

---

## Expected Results

### Before YoY (Current)
```json
{
  "timestamp": "2026-11-15T10:00:00Z",  // Open enrollment
  "avg_latency": 450,
  "latency_zscore_recent": 8.5,     // 🔴 ANOMALY
  "latency_zscore_seasonal": 7.2,   // 🔴 ANOMALY
  "anomaly_type": "BOTH"            // High confidence alert
}
```
**Issue:** False positive - this happens every November!

### After YoY (Enhanced)
```json
{
  "timestamp": "2026-11-15T10:00:00Z",  // Open enrollment
  "avg_latency": 450,
  "latency_zscore_recent": 8.5,     // 🔴 ANOMALY vs recent
  "latency_zscore_seasonal": 7.2,   // 🔴 ANOMALY vs weekly
  "latency_zscore_yoy": 1.2,        // ✅ NORMAL vs last year
  "anomaly_type": "EXPECTED_ANNUAL" // Expected event, not incident
}
```
**Fix:** System recognizes this as expected annual pattern!

---

## Rollout Plan

### Phase 1: Backend (1-2 hours)
1. ✅ Update `create_views_seasonal.py` with steps 1-4 above
2. ✅ Recreate view: `python create_views_seasonal.py`
3. ✅ Verify fields exist in MongoDB

### Phase 2: API (30 minutes)
1. ✅ Update `backend/src/controllers/anomalyDetection.ts`
2. ✅ Add YoY fields to `getSeasonalAnomalyDashboard` response
3. ✅ Test endpoint: `curl http://localhost:5000/api/anomaly-detection/dashboard?lookbackHours=1`

### Phase 3: Frontend (1 hour)
1. ✅ Update TypeScript interfaces
2. ✅ Add YoY column to table
3. ✅ Update expandable row to show YoY explanation
4. ✅ Add badge for EXPECTED_ANNUAL type

### Phase 4: Testing (1 hour)
1. ✅ Generate 1 year of backfill data
2. ✅ Inject known seasonal pattern (Nov 2025 + Nov 2026)
3. ✅ Verify EXPECTED_ANNUAL classification appears
4. ✅ Test edge cases (no YoY data, first year)

**Total effort:** ~4-5 hours

---

## Demo Script with YoY

### Slide 1: Problem Statement
> "Healthcare APIs have predictable annual patterns - open enrollment, flu season, end-of-quarter claims. Traditional anomaly detection flags these as incidents. We need to distinguish between true incidents and history repeating itself."

### Slide 2: Show BOTH Anomaly (Without YoY Context)
```
Nov 15, 2026 10am
Recent z-score:   8.5 🔴
Seasonal z-score: 7.2 🔴
Classification:   BOTH (high confidence)

Question: Is this a real incident?
```

### Slide 3: Add YoY Context
```
Nov 15, 2026 10am
Recent z-score:   8.5 🔴
Seasonal z-score: 7.2 🔴
YoY z-score:      1.2 ✅  ← NORMAL vs last year!

Classification:   EXPECTED_ANNUAL
Conclusion:       This is open enrollment, not an incident
```

### Slide 4: Show True Incident
```
Aug 20, 2026 3pm (random Tuesday)
Recent z-score:   12.0 🔴
Seasonal z-score: 10.5 🔴
YoY z-score:      11.8 🔴  ← ALSO anomalous!

Classification:   ALL_BASELINES
Conclusion:       TRUE INCIDENT - investigate immediately
```

---

**Status:** Ready to implement  
**Effort:** 4-5 hours  
**Impact:** Significantly reduces false positives for known annual events
