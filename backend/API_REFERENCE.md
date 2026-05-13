# Gateway Metrics API Reference

Base URL: `http://localhost:5000/api/gateway-metrics`

## Endpoints

### 1. GET /errorsBetweenTimes

Get error analysis between specified date range.

**Query Parameters:**
- `start-date` (required) - ISO 8601 date string (e.g., `2025-01-15T00:00:00Z`)
- `end-date` (required) - ISO 8601 date string
- `apiEndpoints` (optional) - JSON array string or single endpoint
  - Example: `["api/v1/claims/submit", "/api/v1/claims/status"]`
  - Default: All healthcare gateway endpoints

**Response:**
```json
{
  "errorsByStatusCode": [
    {
      "minute": "2025-01-15T10:30:00.000Z",
      "statusCode": 500,
      "errorType": "DatabaseError",
      "errorTraceIds": ["abc123...", "def456..."],
      "requestCount": 1500,
      "errorCount": 12,
      "errorRateByCode": 0.8
    }
  ],
  "errorsByApiEndpoint": [
    {
      "minute": "2025-01-15T10:30:00.000Z",
      "apiEndpoint": "/api/v1/claims/submit",
      "apiCategory": "CLM",
      "requestCount": 500,
      "errorRequestCount": 25,
      "errorTraceIds": ["abc123...", "def456..."],
      "errorRateByEndpoint": 5.0
    }
  ]
}
```

**Example:**
```bash
curl "http://localhost:5000/api/gateway-metrics/errorsBetweenTimes?start-date=2025-01-15T00:00:00Z&end-date=2025-01-16T00:00:00Z"
```

---

### 2. GET /slowRequests

Get slow API requests exceeding latency threshold.

**Query Parameters:**
- `start-datetime` (required) - ISO 8601 date string
- `end-datetime` (required) - ISO 8601 date string
- `apiEndpoint` (required) - Specific API endpoint to analyze
- `latencyThreshold` (optional) - Minimum duration in ms (default: 500)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "timestamp": "2025-01-15T10:30:45.000Z",
      "api_endpoint": "/api/v1/claims/submit",
      "trace_id": "a1b2c3d4e5f6...",
      "duration_ms": 1250.5,
      "status_code": 200,
      "service_name": "claims-service",
      "error": false
      // ... full document
    }
  ],
  "metadata": {
    "query": {
      "startDate": "2025-01-15T00:00:00.000Z",
      "endDate": "2025-01-16T00:00:00.000Z",
      "apiEndpoint": "/api/v1/claims/submit",
      "latencyThreshold": 500,
      "resultCount": 100
    }
  }
}
```

**Example:**
```bash
curl "http://localhost:5000/api/gateway-metrics/slowRequests?start-datetime=2025-01-15T00:00:00Z&end-datetime=2025-01-16T00:00:00Z&apiEndpoint=/api/v1/claims/submit&latencyThreshold=500"
```

---

### 3. GET /latencyHistoricalCompare

Get latency metrics with historical comparison (1, 2, 3 days ago).

**Query Parameters:**
- `currentStartTime` (required) - ISO 8601 date string
- `currentEndTime` (required) - ISO 8601 date string
- `level` (optional) - Aggregation level: `minute`, `hour`, `day` (default: `minute`)
- `summaryType` (optional) - Summary type identifier (default: `apiLatency`)
- `apiEndpoints` (optional) - JSON array string or single endpoint

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "levelTime": "2025-01-15T10:00:00.000Z",
      "apiEndpoint": "/api/v1/claims/submit",
      "apiCategory": "CLM",
      "requestCount": 1500,
      "latencyAverage": 234.5,
      "latencyMax": 1200,
      "latencyMin": 45,
      "latencyMedian": 180,
      "latencyStdDeviation": 125.3,
      "latencyP99": {
        "0": 950,  // p99
        "1": 750,  // p95
        "2": 600   // p90
      },
      "errorCount": 15,
      "errorRate": 1.0,
      "averageTPS": 25,
      "meta": {
        "summaryType": "apiLatency",
        "apiEndpoint": "/api/v1/claims/submit",
        "apiCategory": "CLM",
        "level": "minute"
      },
      "current": true,
      "minTimestamp": "2025-01-15T10:00:00.000Z",
      "maxTimestamp": "2025-01-15T10:59:59.000Z"
    },
    {
      // Historical data (current: false) from 1/2/3 days ago
      "levelTime": "2025-01-14T10:00:00.000Z",
      "current": false
      // ... same fields
    }
  ],
  "metadata": {
    "query": {
      "currentStartTime": "2025-01-15T00:00:00.000Z",
      "currentEndTime": "2025-01-16T00:00:00.000Z",
      "oneDayAgoStart": "2025-01-14T00:00:00.000Z",
      "oneDayAgoEnd": "2025-01-15T00:00:00.000Z",
      // ... other historical dates
      "level": "minute",
      "summaryType": "apiLatency",
      "apiEndpoints": [...]
    }
  }
}
```

**Example:**
```bash
# Minute-level comparison
curl "http://localhost:5000/api/gateway-metrics/latencyHistoricalCompare?currentStartTime=2025-01-15T10:00:00Z&currentEndTime=2025-01-15T11:00:00Z&level=minute"

# Hour-level comparison
curl "http://localhost:5000/api/gateway-metrics/latencyHistoricalCompare?currentStartTime=2025-01-15T00:00:00Z&currentEndTime=2025-01-16T00:00:00Z&level=hour"

# Day-level comparison
curl "http://localhost:5000/api/gateway-metrics/latencyHistoricalCompare?currentStartTime=2025-01-01T00:00:00Z&currentEndTime=2025-02-01T00:00:00Z&level=day"
```

**Note:** Historical data requires `Tracking_summary_stats` collection to be populated. See implementation guide for setup.

---

### 4. GET /requestsByEndpointAndTraceId

Get specific requests by API endpoint and trace ID.

**Query Parameters:**
- `apiEndpoint` (required) - Specific API endpoint
- `traceId` (required) - OpenTelemetry trace ID
- `start-datetime` (optional) - ISO 8601 date string
- `end-datetime` (optional) - ISO 8601 date string
- `limit` (optional) - Max results to return (default: 20)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "timestamp": "2025-01-15T10:30:45.000Z",
      "api_endpoint": "/api/v1/claims/submit",
      "trace_id": "a1b2c3d4e5f6...",
      "span_id": "1234567890abcdef",
      "parent_span_id": "fedcba0987654321",
      "status_code": 200,
      "duration_ms": 234.5
      // ... full document
    }
  ],
  "metadata": {
    "query": {
      "apiEndpoint": "/api/v1/claims/submit",
      "traceId": "a1b2c3d4e5f6...",
      "startDateTime": "2025-01-15T00:00:00.000Z",
      "endDateTime": "2025-01-16T00:00:00.000Z",
      "limit": 20,
      "resultCount": 5
    }
  }
}
```

**Example:**
```bash
# With date range
curl "http://localhost:5000/api/gateway-metrics/requestsByEndpointAndTraceId?apiEndpoint=/api/v1/claims/submit&traceId=a1b2c3d4e5f6&start-datetime=2025-01-15T00:00:00Z&end-datetime=2025-01-16T00:00:00Z"

# Without date range (searches all data)
curl "http://localhost:5000/api/gateway-metrics/requestsByEndpointAndTraceId?apiEndpoint=/api/v1/claims/submit&traceId=a1b2c3d4e5f6"
```

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error message"
}
```

**Common Status Codes:**
- `400` - Bad Request (missing or invalid parameters)
- `500` - Internal Server Error (database or aggregation errors)

---

## Data Fields Reference

### Healthcare Gateway Document Schema

Key fields used in aggregations:

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | Date | Request timestamp (minute granularity) |
| `api_id` | String | API identifier (e.g., "PAT_001", "CLM_001") |
| `api_endpoint` | String | Full API path (e.g., "/api/v1/claims/submit") |
| `api_category` | String | API category (PAT, CLM, ELG, PRV, PHR, AUT) |
| `trace_id` | String | OpenTelemetry trace ID (32 hex chars) |
| `span_id` | String | Span ID (16 hex chars) |
| `status_code` | Number | HTTP status code (200, 400, 500, etc.) |
| `duration_ms` | Number | Request duration in milliseconds |
| `error` | Boolean | Whether request errored |
| `error_type` | String | Error classification |
| `service_name` | String | Backend service name |
| `region` | String | GCP region (us-east4, us-west2) |

---

## Date Format

All date parameters must be in ISO 8601 format:
- `2025-01-15T00:00:00Z` - UTC timezone
- `2025-01-15T10:30:45.123Z` - With milliseconds
- `2025-01-15T05:00:00-05:00` - With timezone offset

---

## Query Tips

1. **Use appropriate time ranges**: Smaller ranges = faster queries
   - Minute level: Use 1-hour ranges
   - Hour level: Use 1-day ranges
   - Day level: Use 1-month ranges

2. **Filter by specific endpoints**: More efficient than querying all endpoints

3. **Create indexes**: Ensure MongoDB indexes are created (see IMPLEMENTATION_GUIDE.md)

4. **Historical comparison**: Requires `Tracking_summary_stats` collection for best performance

5. **Trace lookup**: Use date ranges when possible to improve query speed
