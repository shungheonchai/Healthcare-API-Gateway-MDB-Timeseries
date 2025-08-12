import { ObjectId } from 'mongodb';

export interface RejectedClaim {
  rejectCode: string;
  minute: Date;
  rejectedClaimIds: ObjectId[];
  claimCount: number;
  rejectedClaimCount: number;
  rejectRateByCode: number;
}

export interface RejectedClaimByType {
  minute: Date;
  transactionType: string;
  transctionCount: number;
  rejectedClaimIds: ObjectId[];
  rejectedTransactionCount: number;
  rejectRateByType: number;
}

export interface MetricsResponse {
  rejectedClaims: RejectedClaim[];
  rejectedClaimsByType: RejectedClaimByType[];
}

// Interface for response time historical comparison
export interface ResponseTimeMetrics {
  levelTime: Date;
  transactionType: string;
  transactionCount: number;
  responseTimeAverage: number;
  responseTimeMax: number;
  responseTimeMin: number;
  responseTimeMedian: number;
  responseTimeStdDeviation: number;
  responseTimep99_value: {
    "0": number; // p99
    "1": number; // p95
    "2": number; // p90
  };
  minTransactionTime: Date;
  maxTransactionTime: Date;
  averageTPS: number;
  meta: {
    summaryType: string;
    transactionType: string;
    level: 'minute' | 'hour' | 'day';
  };
  current: boolean;
}
