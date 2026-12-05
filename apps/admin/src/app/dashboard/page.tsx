"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminFrame, formatTime, messageOf, useAdminSession } from "@/components/admin-shell";
import { formatNumber } from "@/lib/format";
import { ErrorState, StatusBadge, TableSkeleton } from "@/components/ui";
import { type Dashboard, DASHBOARD_COUNTS, isDashboard } from "@/lib/operations";

type Health = "UP" | "DOWN" | "UNREACHABLE" | null;

/** Where each count is worked on, so a number is a way into the queue and not a decoration. */
const COUNT_PAGE: Record<(typeof DASHBOARD_COUNTS)[number], string> = {
  usersTotal: "/users",
  usersNewLast7Days: "/users",
  usersSuspended: "/users",
  usersMuted: "/users",
  pendingAccountDeletions: "/users",
  openReports: "/moderation",
  openAppeals: "/moderation",
  openPosts: "/content",
  upcomingMatches: "/matches",
  activeTournaments: "/tournaments",
  openDisputes: "/tournaments",
};

/** The dashboard (T07): the server's health and the counts that need attention. */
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
      setError(messageOf(caught, text));
    }
  }, [load, loadHealth, text]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const t = text.dashboard;
  const healthText = health === "UP" ? t.healthUp : health === "DOWN" ? t.healthDown
    : health === "UNREACHABLE" ? t.healthUnreachable : text.loading;
  const healthTone = health === "UP" ? "success" : health === null ? "neutral" : "error";
  return (
    <AdminFrame
      session={session}
      current="dashboard"
      title={t.title}
      description={t.description}
      primaryAction={<a className="ek-button ek-button--primary" href="/moderation">{t.openModeration}</a>}
      onSignedIn={() => void loadAll()}
    >
      <section className="ek-health" aria-label={t.health}>
        <span className="ek-muted">{t.health}</span>
        <span data-testid="health-status" className={`health-${(health ?? "loading").toLowerCase()}`}>
          <StatusBadge tone={healthTone}>{healthText}</StatusBadge>
        </span>
        <span className="ek-help">{t.healthHelp}</span>
        <button type="button" className="ek-button ek-button--tertiary" onClick={() => void loadAll()}>{text.refresh}</button>
      </section>

      {error ? (
        <ErrorState title={text.shell.loadErrorTitle} body={error} retryLabel={text.shell.tryAgain}
          onRetry={() => void loadAll()} />
      ) : null}

      {!error && !dashboard ? <TableSkeleton label={text.loading} /> : null}

      {dashboard ? (
        <section aria-labelledby="counts-title" className="ek-stack-sm">
          <h2 id="counts-title" className="ek-section-title">{t.countsTitle}</h2>
          <ul className="ek-kpis">
            {DASHBOARD_COUNTS.map((key) => (
              <li key={key} className="ek-kpi">
                <span className="ek-kpi-label">{t.counts[key]}</span>
                <a className="ek-kpi-value" href={COUNT_PAGE[key]}>{formatNumber(dashboard[key], locale)}</a>
              </li>
            ))}
          </ul>
          <p className="ek-help">{t.generatedAt}: <span className="ek-mono">{formatTime(dashboard.generatedAt, locale)}</span></p>
        </section>
      ) : null}
    </AdminFrame>
  );
}
