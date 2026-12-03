"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getAdminModerationCopy, getAdminOperationsCopy, type AdminModerationCopy, type Locale } from "@ekipa/i18n";
import {
  type Appeal,
  type AppealOutcome,
  type Decision,
  DECISIONS,
  DURATION_MAX_HOURS,
  isAppeal,
  isQueueReport,
  parseDecision,
  type QueueReport,
  REASON_MAX,
  REASON_MIN,
  type ReportStatus,
} from "@/lib/moderation";

type Tab = "reports" | "appeals";
type Filter = "ACTIVE" | ReportStatus;
type Access = "loading" | "signedOut" | "denied" | "ready";

const LOCALES: Locale[] = ["sq", "mk", "en"];
const FILTERS: Filter[] = ["ACTIVE", "OPEN", "UNDER_REVIEW", "ACTIONED", "DISMISSED"];

/** Turns a failed response into translated text, using the API's stable error code where there is one. */
async function failureText(response: Response, text: AdminModerationCopy): Promise<string> {
  let code: unknown;
  try {
    const body: unknown = await response.json();
    code = body && typeof body === "object" && "code" in body ? body.code : undefined;
  } catch {
    code = undefined;
  }
  if (code === "REPORT_ALREADY_CLOSED") return text.alreadyClosed;
  if (code === "APPEAL_ALREADY_DECIDED") return text.appealAlreadyDecided;
  if (code === "APPEAL_REVIEWER_CONFLICT") return text.reviewerConflict;
  const byStatus: Record<number, string> = {
    400: text.invalidRequest,
    401: text.sessionExpired,
    403: text.accessDenied,
    404: text.notFound,
    409: text.invalidRequest,
    422: text.invalidRequest,
    429: text.rateLimited,
  };
  return byStatus[response.status] ?? text.apiError;
}

function formatTime(value: string | null, locale: Locale): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date);
}

export default function ModerationPage() {
  const [locale, setLocale] = useState<Locale>("sq");
  const text = getAdminModerationCopy(locale);
  const [access, setAccess] = useState<Access>("loading");
  const [tab, setTab] = useState<Tab>("reports");
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [reports, setReports] = useState<QueueReport[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [selected, setSelected] = useState<QueueReport | null>(null);
  const [action, setAction] = useState<Decision>("WARN");
  const [durationHours, setDurationHours] = useState("");
  const [reason, setReason] = useState("");
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  /** Handles the answers every list request can get: signed out, not a moderator, or an error. */
  const readList = useCallback(async (url: string): Promise<unknown[] | null> => {
    const response = await fetch(url, { cache: "no-store" });
    if (response.status === 401) {
      setAccess("signedOut");
      return null;
    }
    if (response.status === 403) {
      setAccess("denied");
      return null;
    }
    if (!response.ok) throw new Error(await failureText(response, text));
    const body: unknown = await response.json();
    if (!Array.isArray(body)) throw new Error(text.apiError);
    setAccess("ready");
    return body;
  }, [text]);

  const loadReports = useCallback(async () => {
    setError("");
    try {
      const query = filter === "ACTIVE" ? "" : `?status=${filter}`;
      const list = await readList(`/api/admin/moderation/reports${query}`);
      if (list) setReports(list.filter(isQueueReport));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }, [filter, readList, text.apiError]);

  const loadAppeals = useCallback(async () => {
    setError("");
    try {
      const list = await readList("/api/admin/moderation/appeals");
      if (list) setAppeals(list.filter(isAppeal));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }, [readList, text.apiError]);

  useEffect(() => {
    if (tab === "reports") void loadReports();
    else void loadAppeals();
  }, [tab, loadReports, loadAppeals]);

  async function openReport(reportId: string) {
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/moderation/reports/${encodeURIComponent(reportId)}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await failureText(response, text));
      const body: unknown = await response.json();
      if (!isQueueReport(body)) throw new Error(text.apiError);
      setSelected(body);
      setAction("WARN");
      setDurationHours("");
      setReason("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }

  async function startReview(report: QueueReport) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/moderation/reports/${encodeURIComponent(report.id)}/review`, {
        method: "POST",
      });
      if (!response.ok) throw new Error(await failureText(response, text));
      const body: unknown = await response.json();
      if (isQueueReport(body)) setSelected(body);
      setNotice(text.reviewStarted);
      await loadReports();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setError("");
    setNotice("");
    const trimmed = reason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setError(text.reasonRequired);
      return;
    }
    const needsDuration = action === "MUTE" || action === "SUSPEND";
    const payload = parseDecision({
      action,
      reason: trimmed,
      durationHours: needsDuration ? durationHours : null,
    });
    if (!payload) {
      setError(text.durationRequired);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/moderation/reports/${encodeURIComponent(selected.id)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await failureText(response, text));
      setNotice(text.decisionSaved);
      await openReport(selected.id);
      setNotice(text.decisionSaved);
      await loadReports();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function decideAppeal(appeal: Appeal, outcome: AppealOutcome) {
    setError("");
    setNotice("");
    const trimmed = (appealReasons[appeal.id] ?? "").trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setError(text.reasonRequired);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/moderation/appeals/${encodeURIComponent(appeal.id)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, reason: trimmed }),
      });
      if (!response.ok) throw new Error(await failureText(response, text));
      setAppealReasons((current) => ({ ...current, [appeal.id]: "" }));
      await loadAppeals();
      setNotice(text.appealDecided);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        setError(response.status === 401 ? text.signInError : await failureText(response, text));
        return;
      }
      setPassword("");
      if (tab === "reports") await loadReports();
      else await loadAppeals();
    } catch {
      setError(text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // The local session is cleared either way.
    } finally {
      setAccess("signedOut");
      setReports([]);
      setAppeals([]);
      setSelected(null);
      setBusy(false);
    }
  }

  const decisionOpen = selected !== null && (selected.status === "OPEN" || selected.status === "UNDER_REVIEW");
  const needsDuration = action === "MUTE" || action === "SUSPEND";

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="EKIPA">
          <span className="brand-mark">E</span>
          <span>EKIPA<span className="brand-admin"> / ADMIN</span></span>
        </a>
        <div className="top-actions">
          <a className="text-button" href="/dashboard">{getAdminOperationsCopy(locale).nav.dashboard}</a>
          <a className="text-button" href="/">{text.licensesLink}</a>
          <nav className="locale-switch" aria-label={text.language}>
            {LOCALES.map((option) => (
              <button
                key={option}
                type="button"
                className={locale === option ? "locale active" : "locale"}
                aria-pressed={locale === option}
                onClick={() => setLocale(option)}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </nav>
          {access === "ready" || access === "denied" ? (
            <button type="button" className="text-button" onClick={() => void signOut()} disabled={busy}>
              {text.signOut}
            </button>
          ) : null}
        </div>
      </header>

      <section className="intro">
        <p className="eyebrow"><span className="eyebrow-dot" />{text.eyebrow}</p>
        <h1>{text.title}</h1>
        <p className="intro-copy">{text.description}</p>
      </section>

      {access === "loading" ? <section className="panel loading-panel" role="status">{text.loading}</section> : null}

      {access === "signedOut" ? (
        <section className="panel login-panel">
          <div className="panel-heading">
            <div>
              <h2>{text.signInTitle}</h2>
              <p>{text.signInHelp}</p>
            </div>
          </div>
          <form onSubmit={(event) => void signIn(event)} className="form-grid">
            <label>
              <span>{text.email}</span>
              <input type="email" value={email} autoComplete="username" required
                onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label>
              <span>{text.password}</span>
              <input type="password" value={password} autoComplete="current-password" required
                onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error ? <p className="error-message" role="alert">{error}</p> : null}
            <button className="primary-button" type="submit" disabled={busy}>{text.signIn}</button>
          </form>
        </section>
      ) : null}

      {access === "denied" ? (
        <section className="panel denied-panel" role="alert">
          <div className="denied-icon" aria-hidden="true">!</div>
          <h2>{text.accessDenied}</h2>
          <p>{text.securityNote}</p>
        </section>
      ) : null}

      {access === "ready" ? (
        <>
          <nav className="moderation-tabs" aria-label={text.title}>
            {(["reports", "appeals"] as Tab[]).map((option) => (
              <button
                key={option}
                type="button"
                className={tab === option ? "locale active" : "locale"}
                aria-pressed={tab === option}
                onClick={() => { setTab(option); setSelected(null); setNotice(""); }}
              >
                {option === "reports" ? text.tabReports : text.tabAppeals}
              </button>
            ))}
            {tab === "reports" ? (
              <label className="moderation-filter">
                <span>{text.filterLabel}</span>
                <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
                  {FILTERS.map((option) => (
                    <option key={option} value={option}>
                      {option === "ACTIVE" ? text.filterActive : text.status[option]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button type="button" className="text-button"
              onClick={() => void (tab === "reports" ? loadReports() : loadAppeals())}>
              {text.refresh}
            </button>
          </nav>

          {error ? <p className="error-message page-message" role="alert">{error}</p> : null}
          {notice ? <p className="success-message page-message" role="status">{notice}</p> : null}

          {tab === "reports" ? (
            <section className="moderation-grid">
              <ul className="moderation-list" aria-label={text.tabReports}>
                {reports.length === 0 ? <li className="empty-state">{text.emptyReports}</li> : null}
                {reports.map((report) => (
                  <li key={report.id} className={selected?.id === report.id ? "panel report-row selected" : "panel report-row"}>
                    <div>
                      <strong>{text.targetType[report.targetType]} · {report.targetUsername}</strong>
                      <span className="report-meta">
                        {text.reason[report.reasonCode]} · {text.status[report.status]} · {formatTime(report.createdAt, locale)}
                      </span>
                      <span className="report-meta">
                        {text.openAgainstTarget.replace("{count}", String(report.openReportsAgainstTarget))}
                      </span>
                    </div>
                    <button type="button" className="text-button" onClick={() => void openReport(report.id)}>
                      {text.openReport}
                    </button>
                  </li>
                ))}
              </ul>

              {selected ? (
                <article className="panel report-detail" aria-label={text.decisionTitle}>
                  <header className="panel-heading">
                    <div>
                      <h2>{text.targetType[selected.targetType]} · {selected.targetUsername}</h2>
                      <p>{text.status[selected.status]}</p>
                    </div>
                    <button type="button" className="text-button" onClick={() => setSelected(null)}>
                      {text.closeReport}
                    </button>
                  </header>
                  <dl className="report-facts">
                    <dt>{text.reported}</dt><dd>{selected.targetUsername}</dd>
                    <dt>{text.reportedBy}</dt><dd>{selected.reporterUsername}</dd>
                    <dt>{text.reasonLabel}</dt><dd>{text.reason[selected.reasonCode]}</dd>
                    <dt>{text.details}</dt><dd>{selected.details ?? text.noDetails}</dd>
                    <dt>{text.createdAt}</dt><dd>{formatTime(selected.createdAt, locale)}</dd>
                  </dl>

                  {selected.status === "OPEN" ? (
                    <button type="button" className="primary-button" disabled={busy}
                      onClick={() => void startReview(selected)}>
                      {text.startReview}
                    </button>
                  ) : null}

                  {decisionOpen ? (
                    <form className="form-grid" onSubmit={(event) => void decide(event)}>
                      <h3>{text.decisionTitle}</h3>
                      <label>
                        <span>{text.actionLabel}</span>
                        <select value={action} onChange={(event) => setAction(event.target.value as Decision)}>
                          {DECISIONS.map((option) => (
                            <option key={option} value={option}>{text.action[option]}</option>
                          ))}
                        </select>
                      </label>
                      {needsDuration ? (
                        <label>
                          <span>{text.durationHours}</span>
                          <input type="number" min={1} max={DURATION_MAX_HOURS} value={durationHours}
                            onChange={(event) => setDurationHours(event.target.value)} />
                          <small>{text.durationHelp}</small>
                        </label>
                      ) : null}
                      <label>
                        <span>{text.decisionReason}</span>
                        <textarea value={reason} maxLength={REASON_MAX}
                          onChange={(event) => setReason(event.target.value)} />
                      </label>
                      <button className="primary-button" type="submit" disabled={busy}>{text.submitDecision}</button>
                    </form>
                  ) : null}

                  <h3>{text.history}</h3>
                  {selected.history.length === 0 ? <p className="report-meta">{text.noHistory}</p> : (
                    <table className="history-table">
                      <thead>
                        <tr>
                          <th>{text.occurredAt}</th><th>{text.actor}</th><th>{text.actionLabel}</th>
                          <th>{text.reasonLabel}</th><th>{text.endsAt}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.history.map((entry) => (
                          <tr key={entry.id}>
                            <td>{formatTime(entry.occurredAt, locale)}</td>
                            <td>{entry.actorUsername}</td>
                            <td>{text.action[entry.action]}</td>
                            <td>{entry.reason}</td>
                            <td>{formatTime(entry.sanctionEndsAt, locale)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </article>
              ) : null}
            </section>
          ) : (
            <ul className="moderation-list" aria-label={text.tabAppeals}>
              {appeals.length === 0 ? <li className="empty-state">{text.emptyAppeals}</li> : null}
              {appeals.map((appeal) => (
                <li key={appeal.id} className="panel appeal-row">
                  <p><strong>{text.appellant}:</strong> {appeal.appellantUsername}</p>
                  <p>
                    <strong>{text.originalDecision}:</strong> {text.action[appeal.action]} · {appeal.actionReason}
                    {" "}({appeal.actionActorUsername}, {formatTime(appeal.sanctionEndsAt, locale)})
                  </p>
                  <p><strong>{text.appealMessage}:</strong> {appeal.message}</p>
                  <p className="report-meta">{text.appealStatus[appeal.status]}</p>
                  {appeal.status === "OPEN" ? (
                    <div className="form-grid">
                      <label>
                        <span>{text.appealReason}</span>
                        <textarea value={appealReasons[appeal.id] ?? ""} maxLength={REASON_MAX}
                          onChange={(event) => {
                            const value = event.target.value;
                            setAppealReasons((current) => ({ ...current, [appeal.id]: value }));
                          }} />
                      </label>
                      <div className="appeal-actions">
                        <button type="button" className="primary-button" disabled={busy}
                          onClick={() => void decideAppeal(appeal, "UPHELD")}>{text.uphold}</button>
                        <button type="button" className="primary-button" disabled={busy}
                          onClick={() => void decideAppeal(appeal, "OVERTURNED")}>{text.overturn}</button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <p className="report-meta">{text.securityNote}</p>
        </>
      ) : null}
    </main>
  );
}
