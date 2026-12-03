# Monitoring: health, metrics and logs (T07)

The API (`services/api`) exposes health checks and metrics through Spring Boot Actuator and writes its console
log as structured JSON with a request id. This runbook explains how to read them.

## Endpoints

| Endpoint | Who can read it | What it shows |
| --- | --- | --- |
| `GET /actuator/health` | Anyone | `{"status":"UP"}` with 200, or `{"status":"DOWN"}` with 503 when a check (the database) fails. Never component details. |
| `GET /actuator/health/liveness`, `/actuator/health/readiness` | Anyone | Probes for a container platform (restart when liveness is DOWN, stop sending traffic when readiness is DOWN). |
| `GET /actuator/info` | Anyone | The application name. |
| `GET /actuator/prometheus` | Staff (MODERATOR or SUPER_ADMIN bearer token) or the scraper token | All metrics in the Prometheus text format. |
| `GET /actuator/metrics`, `/actuator/metrics/{name}` | Same as Prometheus | Metric names, and one metric's current value. |

No other actuator endpoint is exposed (`env`, `configprops`, `heapdump`, `loggers` and the rest answer 404), so
configuration and secrets cannot be read through the actuator. Signed out: 401. Signed in without a staff role: 403.

The admin site's dashboard (`/dashboard`) shows the health status and the platform counts for signed-in staff.

### Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `APP_METRICS_TOKEN` | unset | Token a Prometheus scraper sends as `Authorization: Bearer <token>` to read `/actuator/prometheus` and `/actuator/metrics`. At least 32 random characters (shorter values are ignored with a warning). Unset: only signed-in staff can read metrics. Generate one with `openssl rand -hex 32`, keep it in the platform's secret store, never in the repository. |
| `MANAGEMENT_SERVER_PORT` | unset (the API port) | Optional. Serves the actuator on a separate port (Spring Boot relaxed binding of `management.server.port`). If you use it, keep that port on the internal network only, and check with `curl` that `/actuator/prometheus` still refuses a request without a token before relying on it. |

### Prometheus scrape configuration

```yaml
scrape_configs:
  - job_name: ekipa-api
    metrics_path: /actuator/prometheus
    scheme: https
    authorization:
      type: Bearer
      credentials_file: /etc/prometheus/ekipa-metrics-token   # contains APP_METRICS_TOKEN
    static_configs:
      - targets: ["api.ekipa.example"]
```

Every metric carries the tag `application="ekipa-api"`.

### Useful metrics

| Metric | Meaning |
| --- | --- |
| `http_server_requests_seconds_count{uri,status}` | Requests per endpoint and status. A rising share of `status=~"5.."` is the first sign of trouble. |
| `http_server_requests_seconds_sum / _count` | Average response time per endpoint. |
| `hikaricp_connections_active`, `hikaricp_connections_pending` | Database connections in use and waiting. Pending above 0 for minutes means the pool is too small or queries are slow. |
| `jvm_memory_used_bytes{area="heap"}` | Heap in use. |
| `process_uptime_seconds` | Time since the last restart (a drop means the API restarted). |

PROPOSED alerts: 5xx rate above 2% for 5 minutes; `/actuator/health` not UP for 2 minutes; pending database
connections above 0 for 5 minutes; heap above 90% for 10 minutes.

## Logs

Outside the `dev` profile the console log is one JSON object per line (Spring Boot structured logging, Logstash
layout). The `dev` profile keeps readable text. Example of the line written when a request ends:

```json
{"@timestamp":"2026-12-03T23:46:12.72+01:00","@version":"1","message":"request completed","logger_name":"app.ekipa.api.access","thread_name":"http-nio-8080-exec-3","level":"INFO","level_value":20000,"requestId":"69718aa6-e034-46d5-89b8-78e44b025d02","method":"POST","path":"/v1/auth/register","status":201,"durationMs":366}
```

- `requestId` is on every line written while a request runs. It comes from a well-formed incoming `X-Request-Id`
  header (letters, digits, `.`, `_`, `-`, at most 64 characters, so a proxy's id is kept) or is a new UUID, and it is
  sent back in the `X-Request-Id` response header. Ask a person reporting a problem for that header value, or find it
  in the browser's network panel.
- The `request completed` line (logger `app.ekipa.api.access`) has the method, the path **without** the query
  string, the status and the duration in milliseconds.
- An exception the application does not handle is logged once as `"message":"request failed"` at `ERROR` with its
  `stack_trace` and the `requestId`, and its `request completed` line has `"status":500`.
- What is never logged: request and response bodies, headers (so no passwords, access or refresh tokens), query
  strings, and configuration values (database password, SMTP password, FACEIT key, check-in secret, metrics token).
  `MonitoringAndLoggingTest` signs a user in and checks that none of these appear in the log output.

### Reading the logs

```sh
# Everything about one request
docker logs ekipa-api 2>&1 | jq -c 'select(.requestId == "69718aa6-e034-46d5-89b8-78e44b025d02")'

# Server errors in the last lines
docker logs --tail 5000 ekipa-api 2>&1 | jq -c 'select(.message == "request completed" and .status >= 500)'

# Slow requests (over one second)
docker logs --tail 5000 ekipa-api 2>&1 | jq -c 'select(.durationMs != null and .durationMs > 1000) | {path, status, durationMs, requestId}'

# Warnings and errors
docker logs --tail 5000 ekipa-api 2>&1 | jq -c 'select(.level == "WARN" or .level == "ERROR")'
```

Most log platforms (Loki, Elastic, CloudWatch, Datadog) read these JSON lines without extra parsing; search by the
`requestId`, `level`, `status` and `path` fields.

## Where this is tested

- `services/api/src/test/java/app/ekipa/api/observability/MonitoringAndLoggingTest.java`: public health and info,
  staff-only metrics and Prometheus (401/403, scraper token), hidden actuator endpoints, JSON log lines with the
  request id, and no passwords, tokens or secrets in the log output.
- `apps/admin/src/app/dashboard/__tests__/page.test.tsx`: the dashboard shows UP, DOWN (503) and "not answering".
