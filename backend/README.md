# HPNS-UI Backend

This is a TypeScript Express backend for the HPNS-UI application. It provides API endpoints that serve data to the React frontend.

## Prerequisites

- Node.js (v18+)
- MongoDB database

## Setup

1. Install dependencies:
   ```bash
   cd backend
   npm install
   ```

2. Create a `.env` file with the following content:
   ```
   PORT=5000
   MONGODB_URI=mongodb+srv://username:password@your-cluster.mongodb.net/
   MONGO_DB_NAME=your_db
   ```

3. Build the TypeScript code:
   ```bash
   npm run build
   ```

4. Start the server:
   ```bash
   npm start
   ```

   For development with auto-reload:
   ```bash
   npm run dev
   ```

## API Endpoints

### GET /api/metrics/rejectsBetweenTimes

Retrieves rejected metrics data between two timestamps.

**Query Parameters:**
- `startTime` (required): ISO date string for the start of the period
- `endTime` (required): ISO date string for the end of the period
- `transactionTypes` (optional): Transaction types to filter by, supported in multiple formats:
  1. As a JSON string array:
     ```
     transactionTypes=["Inbound E1 Response","Inbound B2 Response"]
     ```
  2. As multiple query parameters with the same name:
     ```
     transactionTypes=Inbound E1 Response&transactionTypes=Inbound B2 Response
     ```
  3. As a single string value:
     ```
     transactionTypes=Inbound E1 Response
     ```

  If not provided, defaults to:
  ```
  [
    "Inbound E1 Response",
    "Inbound B2 Response",
    "Inbound N1 Response",
    "Inbound N2 Response",
    "Inbound B1 Response"
  ]
  ```

**Response:**

```json
{
  "rejectedClaims": [
    {
      "rejectCode": "string",
      "minute": "date",
      "rejectedClaimIds": ["array of ObjectIds"],
      "claimCount": "number",
      "rejectedClaimCount": "number",
      "rejectRateByCode": "number"
    }
  ],
  "rejectedClaimsByType": [
    {
      "minute": "date",
      "transactionType": "string",
      "transctionCount": "number",
      "rejectedClaimIds": ["array of ObjectIds"],
      "rejectedTransactionCount": "number",
      "rejectRateByType": "number"
    }
  ]
}
```

## Example API Requests

### Using curl

1. **Basic request with required parameters:**
```bash
curl -X GET "http://localhost:5000/api/metrics/rejectsBetweenTimes?start-date=2025-07-22T14:18:00.000Z&end-date=2025-07-22T14:28:00.000Z"
```

2. **Request with transaction types as a JSON array:**
```bash
curl -X GET "http://localhost:5000/api/metrics/rejectsBetweenTimes?start-date=2025-07-22T14:18:00.000Z&end-date=2025-07-22T14:28:00.000Z&transactionTypes=%5B%22Inbound%20E1%20Response%22%2C%22Inbound%20B2%20Response%22%5D"
```
(Note: The URL-encoded value `%5B%22Inbound%20E1%20Response%22%2C%22Inbound%20B2%20Response%22%5D` is the escaped version of `["Inbound E1 Response","Inbound B2 Response"]`)

3. **Request with multiple transaction type parameters:**
```bash
curl -X GET "http://localhost:5000/api/metrics/rejectsBetweenTimes?start-date=2025-07-22T14:18:00.000Z&end-date=2025-07-22T14:28:00.000Z&transactionTypes=Inbound%20E1%20Response&transactionTypes=Inbound%20B2%20Response"
```

4. **Dynamic request for last 10 minutes (using bash):**
```bash
curl -X GET "http://localhost:5000/api/metrics/rejectsBetweenTimes?start-date=$(date -u -v-10M '+%Y-%m-%dT%H:%M:%S.000Z')&end-date=$(date -u '+%Y-%m-%dT%H:%M:%S.000Z')&transactionTypes=%5B%22Inbound%20E1%20Response%22%2C%22Inbound%20B2%20Response%22%5D"
```

### Using JavaScript/TypeScript and Fetch API

```javascript
// Example using fetch
const fetchMetricsData = async (minutes = 10) => {
  // Calculate start and end time
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - minutes * 60 * 1000);
  
  // Default transaction types
  const transactionTypes = [
    "Inbound E1 Response",
    "Inbound B2 Response",
    "Inbound N1 Response"
  ];
  
  // Build URL with query parameters
  const url = new URL('http://localhost:5000/api/metrics/rejectsBetweenTimes');
  url.searchParams.append('start-date', startTime.toISOString());
  url.searchParams.append('end-date', endTime.toISOString());
  url.searchParams.append('transactionTypes', JSON.stringify(transactionTypes));
  
  const response = await fetch(url);
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  return await response.json();
};
```
