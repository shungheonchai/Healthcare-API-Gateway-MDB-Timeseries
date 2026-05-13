# MongoDB Aggregation Pipeline Corrections

## Summary of Changes (Per MongoDB SME Recommendations)

The z-score anomaly detection pipeline has been corrected based on expert recommendations. All changes have been implemented in the backend controller (`backend/src/controllers/anomalyDetection.ts`).

---

## 1. ✅ Use $dateTrunc to Bucket by Hour Correctly

### ❌ Before (INCORRECT):
```javascript
{
  $group: {
    _id: {
      hour: '$timestamp',  // Groups by exact timestamp!
      api_endpoint: '$api_endpoint'
    }
  }
}
```
**Problem:** Groups by exact timestamp, creating 1 group per event instead of per hour.

### ✅ After (CORRECT):
```javascript
{
  $group: {
    _id: {
      hour: {
        $dateTrunc: {
          date: '$timestamp',
          unit: 'hour'
        }
      },
      api_endpoint: '$api_endpoint'
    }
  }
}
```
**Fix:** Properly buckets all events within the same hour together.

---

## 2. ✅ Exclude Current Hour from Baseline

### ❌ Before (INCORRECT):
```javascript
{
  $setWindowFields: {
    output: {
      latency_24h_avg: {
        $avg: '$avg_latency',
        window: { range: [-24, 0], unit: 'hour' }  // Includes current point!
      }
    }
  }
}
```
**Problem:** Window `[-24, 0]` includes the current hour in the mean/stddev used to score itself, weakening the anomaly signal.

### ✅ After (CORRECT):
```javascript
{
  $setWindowFields: {
    output: {
      latency_24h_avg: {
        $avg: '$avg_latency',
        window: { range: [-24, -1], unit: 'hour' }  // Excludes current hour
      }
    }
  }
}
```
**Fix:** Window `[-24, -1]` only uses the previous 24 hours, strengthening anomaly detection.

---

## 3. ✅ Handle null AND 0 Standard Deviation

### ❌ Before (INCORRECT):
```javascript
{
  $addFields: {
    latency_zscore: {
      $cond: [
        { $eq: ['$latency_24h_stddev', 0] },  // Only checks 0!
        0,
        {
          $divide: [
            { $subtract: ['$avg_latency', '$latency_24h_avg'] },
            '$latency_24h_stddev'
          ]
        }
      ]
    }
  }
}
```
**Problem:** With prior-only window `[-24, -1]`, early hours may have `null` stddev. Only checking for `0` causes division by null errors.

### ✅ After (CORRECT):
```javascript
{
  $addFields: {
    latency_zscore: {
      $cond: [
        {
          $or: [
            { $eq: ['$latency_24h_stddev', 0] },
            { $eq: ['$latency_24h_stddev', null] }
          ]
        },
        0,
        {
          $divide: [
            { $subtract: ['$avg_latency', '$latency_24h_avg'] },
            '$latency_24h_stddev'
          ]
        }
      ]
    }
  }
}
```
**Fix:** Checks for both `null` and `0`, preventing errors on first 24 hours of data.

---

## 4. ✅ Don't Round Before Calculating Z-Scores

### ❌ Before (INCORRECT):
```javascript
{
  $project: {
    avg_latency: { $round: ['$avg_latency', 2] },  // Rounds too early!
    error_rate: {
      $round: [
        // ... calculation ...
        2
      ]
    }
  }
},
{
  $setWindowFields: {
    // Uses rounded values for statistics
  }
}
```
**Problem:** Rounding before calculating mean/stddev throws away precision and distorts statistics.

### ✅ After (CORRECT):
```javascript
{
  $project: {
    avg_latency: 1,  // Keep raw value
    error_rate: {
      // ... calculation (no rounding) ...
    }
  }
},
{
  $setWindowFields: {
    // Uses raw values for accurate statistics
  }
},
{
  $addFields: {
    latency_zscore: { /* ... */ },
    // Round AFTER z-score calculation
    avg_latency: { $round: ['$avg_latency', 2] },
    error_rate: { $round: ['$error_rate', 2] }
  }
}
```
**Fix:** Keeps raw precision through calculations, only rounds in final stage for display.

---

## Statistical Note: $stdDevPop vs $stdDevSamp

**Current:** Using `$stdDevPop` (population standard deviation)

**Reasoning:** The rolling 24-hour window IS the full population we care about for anomaly detection. We're not sampling to infer about a larger population.

**MongoDB Guidance:**
- Use `$stdDevPop` when the data represents the entire population
- Use `$stdDevSamp` when the data is a sample used to generalize

**Decision:** Keep `$stdDevPop` ✅

---

## Complete Corrected Pipeline

```javascript
[
  {
    "$group": {
      "_id": {
        "hour": {
          "$dateTrunc": {
            "date": "$timestamp",
            "unit": "hour"
          }
        },
        "api_endpoint": "$api_endpoint"
      },
      "request_count": { "$sum": 1 },
      "avg_latency": { "$avg": "$duration_ms" },
      "error_count": {
        "$sum": {
          "$cond": ["$error", 1, 0]
        }
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "timestamp": "$_id.hour",
      "api_endpoint": "$_id.api_endpoint",
      "request_count": 1,
      "avg_latency": 1,  // Keep raw
      "error_rate": {
        "$cond": [
          { "$eq": ["$request_count", 0] },
          0,
          {
            "$multiply": [
              { "$divide": ["$error_count", "$request_count"] },
              100
            ]
          }
        ]
      }
    }
  },
  {
    "$setWindowFields": {
      "partitionBy": "$api_endpoint",
      "sortBy": { "timestamp": 1 },
      "output": {
        "latency_24h_avg": {
          "$avg": "$avg_latency",
          "window": { "range": [-24, -1], "unit": "hour" }
        },
        "latency_24h_stddev": {
          "$stdDevPop": "$avg_latency",
          "window": { "range": [-24, -1], "unit": "hour" }
        },
        "error_rate_24h_avg": {
          "$avg": "$error_rate",
          "window": { "range": [-24, -1], "unit": "hour" }
        },
        "error_rate_24h_stddev": {
          "$stdDevPop": "$error_rate",
          "window": { "range": [-24, -1], "unit": "hour" }
        },
        "request_count_24h_avg": {
          "$avg": "$request_count",
          "window": { "range": [-24, -1], "unit": "hour" }
        },
        "request_count_24h_stddev": {
          "$stdDevPop": "$request_count",
          "window": { "range": [-24, -1], "unit": "hour" }
        }
      }
    }
  },
  {
    "$addFields": {
      "latency_zscore": {
        "$cond": [
          {
            "$or": [
              { "$eq": ["$latency_24h_stddev", 0] },
              { "$eq": ["$latency_24h_stddev", null] }
            ]
          },
          0,
          {
            "$divide": [
              { "$subtract": ["$avg_latency", "$latency_24h_avg"] },
              "$latency_24h_stddev"
            ]
          }
        ]
      },
      "error_rate_zscore": {
        "$cond": [
          {
            "$or": [
              { "$eq": ["$error_rate_24h_stddev", 0] },
              { "$eq": ["$error_rate_24h_stddev", null] }
            ]
          },
          0,
          {
            "$divide": [
              { "$subtract": ["$error_rate", "$error_rate_24h_avg"] },
              "$error_rate_24h_stddev"
            ]
          }
        ]
      },
      "request_count_zscore": {
        "$cond": [
          {
            "$or": [
              { "$eq": ["$request_count_24h_stddev", 0] },
              { "$eq": ["$request_count_24h_stddev", null] }
            ]
          },
          0,
          {
            "$divide": [
              { "$subtract": ["$request_count", "$request_count_24h_avg"] },
              "$request_count_24h_stddev"
            ]
          }
        ]
      }
    }
  },
  {
    "$addFields": {
      "is_anomaly": {
        "$or": [
          { "$gte": [{ "$abs": "$latency_zscore" }, 3] },
          { "$gte": [{ "$abs": "$error_rate_zscore" }, 3] },
          { "$gte": [{ "$abs": "$request_count_zscore" }, 3] }
        ]
      },
      // Round AFTER calculations
      "avg_latency": { "$round": ["$avg_latency", 2] },
      "error_rate": { "$round": ["$error_rate", 2] },
      "latency_zscore": { "$round": ["$latency_zscore", 2] },
      "error_rate_zscore": { "$round": ["$error_rate_zscore", 2] },
      "request_count_zscore": { "$round": ["$request_count_zscore", 2] }
    }
  }
]
```

---

## Impact on Results

### Before Corrections:
- Anomalies included weak signals (current hour in its own baseline)
- Potentially incorrect grouping (by exact timestamp instead of hour)
- Errors on early hours (null stddev not handled)
- Slightly reduced precision (premature rounding)

### After Corrections:
- **Stronger anomaly signals** - current hour excluded from baseline
- **Correct hourly bucketing** - all events in same hour grouped properly
- **No errors on sparse data** - handles null stddev gracefully
- **More accurate statistics** - full precision preserved through calculations

---

## Implementation Status

- ✅ **Backend controller updated** - `backend/src/controllers/anomalyDetection.ts`
- ✅ **Pipeline endpoint updated** - `/api/anomaly-detection/pipeline` returns corrected version
- ✅ **Frontend displays corrected pipeline** - "Show Pipeline" button shows fixed version
- ⏳ **MongoDB view recreation** - Network timeout; can be recreated when connection stable

## To Apply View Changes

When MongoDB connection is stable:

```bash
cd Tracking
source venv/bin/activate
python create_views_corrected.py
```

Or manually via mongosh:
```javascript
use HPNS
db.tracking_anomaly_baseline.drop()
db.createView(
  "tracking_anomaly_baseline",
  "Tracking",
  [ /* paste corrected pipeline above */ ]
)
```

---

## Credits

Corrections based on recommendations from MongoDB SME review.

**Date:** May 11, 2026  
**Status:** Backend corrected ✅ | View pending recreation ⏳
