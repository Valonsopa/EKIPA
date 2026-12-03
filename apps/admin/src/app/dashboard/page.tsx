"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminFrame, formatTime, useAdminSession } from "@/components/admin-shell";
import { type Dashboard, DASHBOARD_COUNTS, isDashboard } from "@/lib/operations";

type Health = "UP" | "DOWN" | "UNREACHABLE" | null;

/** The dashboard (T07): the API's health and the counts that need attention. */
export default function DashboardPage() {
  const session = useAdminSession();
  const { text, locale, load } = session;
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [health, setHealth] = useState<Health>(null);
  const [error, setError] = useState("");

  const loadHealth = useCallback(async () => {
    try {
      // The API answers 503 with {"status":"DOWN"} when a check fails: that is a result, not an error.
      const response = await fetch("/api/admin/health", { cache: "no-store" });
      const body: unknown = await response.json().catch(() => null);
      const status = body && typeof body === "object" && "status" in body ? body.status : null;
      setHealth(status === "UP" ? "UP" : status === "DOWN" || status === "OUT_OF_SERVICE" ? "DOWN" : "UNREACHABLE");
    } catch {
      setHealth("UNREACHABLE");
    }
  }, []);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const body = await load("/api/admin/dashboard");
      if (body === null) return;
      if (!isDashboard(body)) throw new Error(text.apiError);
      setDashboard(body);
      await loadHealth();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }, [load, loadHealth, text.apiError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const t = text.dashboard;
  const healthText = health === "UP" ? t.healthUp : health === "DOWN" ? t.healthDown
    : health === "UNREACHABLE" ? t.healthUnreachable : text.loading;
  return (
    <AdminFrame
      session={session}
      current="dashboard"
      heading={{ eyebrow: t.eyebrow, title: t.title, description: t.description }}
      onSignedIn={() => void loadAll()}
    >
      <div className="admin-filters">
        <button type="button" className="text-button" onClick={() => void loadAll()}>{text.refresh}</button>
      </div>
      {error ? <p className="error-message page-message" role="alert">{error}</p> : null}

      <section className={`panel health-panel health-${(health ?? "loading").toLowerCase()}`} aria-label={t.health}>
        <span className="stat-label">{t.health}</span>
        <strong data-testid="health-status">{healthText}</strong>
        <small className="muted">{t.healthHelp}</small>
      </section>

      {dashboard ? (
        <>
          <section className="dashboard-grid" aria-label={t.title}>
            {DASHBOARD_COUNTS.map((key) => (
              <div key={key} className="stat-card">
                <span className="stat-label">{t.counts[key]}</span>
                <strong>{dashboard[key]}</strong>
              </div>
            ))}
          </section>
          <p className="report-meta page-message">{t.generatedAt}: {formatTime(dashboard.generatedAt, locale)}</p>
        </>
      ) : null}
    </AdminFrame>
  );
}
