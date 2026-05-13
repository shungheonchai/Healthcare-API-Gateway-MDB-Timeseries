import { ObjectId } from 'mongodb';

export interface ErrorByStatusCode {
  minute: Date;
  statusCode: number;
  errorType: string;
  errorTraceIds: string[];
  requestCount: number;
  errorCount: number;
  errorRateByCode: number;
}

export interface ErrorByApiEndpoint {
  minute: Date;
  apiEndpoint: string;
  apiCategory: string;
  requestCount: number;
  errorTraceIds: string[];
  errorRequestCount: number;
  errorRateByEndpoint: number;
}

export interface ErrorMetricsResponse {
  errorsByStatusCode: ErrorByStatusCode[];
  errorsByApiEndpoint: ErrorByApiEndpoint[];
}

export interface LatencyMetrics {
  levelTime: Date;
  apiEndpoint: string;
  apiCategory: string;
  requestCount: number;
  latencyAverage: number;
  latencyMax: number;
  latencyMin: number;
  latencyMedian: number;
  latencyStdDeviation: number;
  latencyP99: {
    "0": number; // p99
    "1": number; // p95
    "2": number; // p90
  };
  errorCount: number;
  errorRate: number;
  minTimestamp: Date;
  maxTimestamp: Date;
  averageTPS: number;
  meta: {
    summaryType: string;
    apiEndpoint: string;
    apiCategory: string;
    level: 'minute' | 'hour' | 'day';
  };
  current: boolean;
}

export interface HealthcareGatewayDocument {
  timestamp: Date;
  api_id: string;
  api_endpoint: string;
  api_category: string;
  trace_id: string;
  span_id: string;
  parent_span_id?: string;
  root_span_id: string;
  http_method: string;
  status_code: number;
  user_agent: string;
  content_type: string;
  accept_encoding: string;
  duration_ms: number;
  request_size_bytes: number;
  response_size_bytes: number;
  total_cpu_time_ms: number;
  database_query_time_ms: number;
  service_name: string;
  service_version: string;
  region: string;
  instance_id: string;
  load_balancer_name: string;
  client_ip: string;
  user_id?: string;
  session_id: string;
  organization_id: string;
  facility_npi: string;
  resource_attributes: {
    host_name: string;
    container_id: string;
    k8s_pod: string;
    k8s_namespace: string;
    k8s_deployment: string;
    cloud_provider: string;
    cloud_region: string;
    availability_zone: string;
  };
  error: boolean;
  error_type?: string;
  error_message?: string;
  error_code?: string;
  tags: {
    environment: string;
    compliance_level: string;
    api_version: string;
    service_tier: string;
    data_sensitivity: string;
    monitoring_enabled: boolean;
  };
  compliance_data: {
    hipaa_audit_id: string;
    encryption_key_id: string;
    phi_classification: string;
    data_retention_policy: string;
    consent_record_id: string;
  };
  performance_metrics: {
    cpu_usage_percent: number;
    memory_usage_mb: number;
    db_connection_pool: number;
    cache_hit_ratio: number;
    network_latency_ms: number;
    disk_io_ops: number;
    thread_pool_size: number;
  };
  security_context: {
    auth_method: string;
    token_expiry: number;
    mfa_enabled: boolean;
    ip_whitelist_match: boolean;
    risk_score: number;
    geo_location: {
      country: string;
      state: string;
      city: string;
    };
  };
  business_context: {
    business_unit: string;
    cost_center: string;
    service_tier: string;
    sla_requirement: string;
    data_classification: string;
    workflow_id: string;
  };
  error_context: {
    stack_trace_hash: string;
    error_category: string;
    retry_count: number;
    circuit_breaker_state: string;
    fallback_triggered: boolean;
  };
}
