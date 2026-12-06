"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { type AdminModerationCopy, getAdminModerationCopy } from "@ekipa/i18n";
import { AdminFrame, AdminRequestError, formatTime, useAdminSession } from "@/components/admin-shell";
import {
  Banner, ConfirmDialog, EmptyState, ErrorState, Field, fill, StatusBadge, TableSkeleton, type Tone,
} from "@/components/ui";
import {
  type Appeal,
  type AppealOutcome,
  type AppealStatus,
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
type ListState = "loading" | "ready" | "error";

const FILTERS: Filter[] = ["ACTIVE", "OPEN", "UNDER_REVIEW", "ACTIONED", "DISMISSED"];
const REPORT_TONE: Record<ReportStatus, Tone> = { OPEN: "warning", UNDER_REVIEW: "info", ACTIONED: "success", DISMISSED: "neutral" };
const APPEAL_TONE: Record<AppealStatus, Tone> = { OPEN: "warning", UPHELD: "neutral", OVERTURNED: "success" };

/** Translated text for a refused request, using the API's stable error code where there is one. */
function moderationFailure(caught: unknown, text: AdminModerationCopy): string {
  if (!(caught instanceof AdminRequestError)) return text.apiError;
  if (caught.code === "REPORT_ALREADY_CLOSED") return text.alreadyClosed;
  if (caught.code === "APPEAL_ALREADY_DECIDED") return text.appealAlreadyDecided;
  if (caught.code === "APPEAL_REVIEWER_CONFLICT") return text.reviewerConflict;
  const byStatus: Record<number, string> = {
    400: text.invalidRequest,
    401: text.sessionExpired,
    403: text.accessDenied,
    404: text.notFound,
    409: text.invalidRequest,
    422: text.invalidRequest,
    429: text.rateLimited,
  };
  return byStatus[caught.status] ?? text.apiError;
}

/** The moderation queue (T06): reports with a reasoned decision, and appeals. Sanctions need a typed confirmation. */
export default function ModerationPage() {
  const session = useAdminSession();
  const { locale, load, send } = session;
  const text = getAdminModerationCopy(locale);
  const shell = session.text.shell;

  const [tab, setTab] = useState<Tab>("reports");
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [reports, setReports] = useState<QueueReport[]>([]);
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [listState, setListState] = useState<ListState>("loading");
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<QueueReport | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const reportTitle = useRef<HTMLHeadingElement>(null);
  const selectedReportId = selected?.id ?? null;
  // Opening a report moves focus to its heading; closing returns it to the button that opened it.
  useEffect(() => {
    if (selectedReportId) reportTitle.current?.focus();
  }, [selectedReportId]);
  function closeReport() {
    setSelected(null);
    const target = opener.current;
    opener.current = null;
    setTimeout(() => (target?.isConnected ? target : null)?.focus(), 0);
  }
  const [action, setAction] = useState<Decision>("WARN");
  const [durationHours, setDurationHours] = useState("");
  const [reason, setReason] = useState("");
  const [decisionError, setDecisionError] = useState<{ field: "reason" | "duration" | "form"; message: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});
  const [appealErrors, setAppealErrors] = useState<Record<string, string>>({});
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async (url: string): Promise<unknown[] | null> => {
    setListState((current) => (current === "ready" ? "ready" : "loading"));
    try {
      const body = await load(url);
      if (body === null) return null;
      if (!Array.isArray(body)) throw new AdminRequestError(text.apiError, 502, null);
      setListState("ready");
      return body;
    } catch (caught) {
      setListError(moderationFailure(caught, text));
      setListState("error");
      return null;
    }
  }, [load, text]);

  const loadReports = useCallback(async () => {
    const query = filter === "ACTIVE" ? "" : `?status=${filter}`;
    const list = await loadList(`/api/admin/moderation/reports${query}`);
    if (list) setReports(list.filter(isQueueReport));
  }, [filter, loadList]);

  const loadAppeals = useCallback(async () => {
    const list = await loadList("/api/admin/moderation/appeals");
    if (list) setAppeals(list.filter(isAppeal));
  }, [loadList]);

  const reload = useCallback(() => (tab === "reports" ? loadReports() : loadAppeals()), [tab, loadReports, loadAppeals]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function openReport(reportId: string, keepNotice = false) {
    if (!keepNotice) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPageError("");
    if (!keepNotice) setNotice("");
    try {
      const body = await load(`/api/admin/moderation/reports/${encodeURIComponent(reportId)}`);
      if (body === null) return;
      if (!isQueueReport(body)) throw new AdminRequestError(text.apiError, 502, null);
      setSelected(body);
      setAction("WARN");
      setDurationHours("");
      setReason("");
      setDecisionError(null);
    } catch (caught) {
      setPageError(moderationFailure(caught, text));
    }
  }

  async function startReview(report: QueueReport) {
    setBusy(true);
    setPageError("");
    setNotice("");
    try {
      const body = await send(`/api/admin/moderation/reports/${encodeURIComponent(report.id)}/review`);
      if (isQueueReport(body)) setSelected(body);
      setNotice(text.reviewStarted);
      await loadReports();
    } catch (caught) {
      setPageError(moderationFailure(caught, text));
    } finally {
      setBusy(false);
    }
  }

  /** Checks the decision form; a mute or suspension then asks for the typed confirmation. */
  function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDecisionError(null);
    setNotice("");
    const trimmed = reason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setDecisionError({ field: "reason", message: text.reasonRequired });
      return;
    }
    if (!payload()) {
      setDecisionError({ field: "duration", message: text.durationRequired });
      return;
    }
    if (action === "MUTE" || action === "SUSPEND") setConfirming(true);
    else void decide();
  }

  function payload() {
    const needsDuration = action === "MUTE" || action === "SUSPEND";
    return parseDecision({ action, reason: reason.trim(), durationHours: needsDuration ? durationHours : null });
  }

  async function decide() {
    const body = payload();
    if (!selected || !body) return;
    setBusy(true);
    try {
      await send(`/api/admin/moderation/reports/${encodeURIComponent(selected.id)}/actions`, body);
      setConfirming(false);
      await openReport(selected.id, true);
      setNotice(fill(text.decisionSavedFor, { action: text.action[body.action], name: `@${selected.targetUsername}` }));
      await loadReports();
    } catch (caught) {
      setDecisionError({ field: "form", message: moderationFailure(caught, text) });
    } finally {
      setBusy(false);
    }
  }

  async function decideAppeal(appeal: Appeal, outcome: AppealOutcome) {
    setNotice("");
    setAppealErrors((current) => ({ ...current, [appeal.id]: "" }));
    const trimmed = (appealReasons[appeal.id] ?? "").trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setAppealErrors((current) => ({ ...current, [appeal.id]: text.reasonRequired }));
      return;
    }
    setBusy(true);
    try {
      await send(`/api/admin/moderation/appeals/${encodeURIComponent(appeal.id)}/decision`, { outcome, reason: trimmed });
      setAppealReasons((current) => ({ ...current, [appeal.id]: "" }));
      await loadAppeals();
      setNotice(fill(text.appealDecidedFor, { name: `@${appeal.appellantUsername}`, outcome: text.appealStatus[outcome] }));
    } catch (caught) {
      setAppealErrors((current) => ({ ...current, [appeal.id]: moderationFailure(caught, text) }));
    } finally {
      setBusy(false);
    }
  }

  function switchTab(next: Tab) {
    setTab(next);
    setSelected(null);
    setNotice("");
    setPageError("");
  }

  const decisionOpen = selected !== null && (selected.status === "OPEN" || selected.status === "UNDER_REVIEW");
  const needsDuration = action === "MUTE" || action === "SUSPEND";
  const fieldError = (field: "reason" | "duration") => (decisionError?.field === field ? decisionError.message : undefined);

  return (
    <AdminFrame session={session} current="moderation" title={text.title} description={text.description}
      deniedText={text.accessDenied} onSignedIn={() => void reload()}>
      <div className="ek-toolbar">
        <div className="ek-segmented" role="group" aria-label={text.title}>
          {(["reports", "appeals"] as Tab[]).map((option) => (
            <button key={option} type="button" aria-pressed={tab === option} onClick={() => switchTab(option)}>
              {option === "reports" ? text.tabReports : text.tabAppeals}
            </button>
          ))}
        </div>
        {tab === "reports" ? (
          <Field label={text.filterLabel}>
            {(control) => (
              <select {...control} className="ek-input" value={filter}
                onChange={(event) => setFilter(event.target.value as Filter)}>
                {FILTERS.map((option) => (
                  <option key={option} value={option}>{option === "ACTIVE" ? text.filterActive : text.status[option]}</option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        <button type="button" className="ek-button ek-button--tertiary" onClick={() => void reload()}>{text.refresh}</button>
      </div>

      {pageError ? <Banner tone="error" onDismiss={() => setPageError("")} dismissLabel={shell.dismiss}>{pageError}</Banner> : null}
      {notice ? (
        <Banner tone="success" title={notice} onDismiss={() => setNotice("")} dismissLabel={shell.dismiss}
          action={selected ? <a href="#audit-history">{shell.seeAudit}</a> : undefined} />
      ) : null}

      {listState === "loading" ? <TableSkeleton label={text.loading} /> : null}
      {listState === "error" ? (
        <ErrorState title={text.loadErrorTitle} body={listError} retryLabel={text.tryAgain} onRetry={() => void reload()} />
      ) : null}

      {listState === "ready" && tab === "reports" ? (
        <div className={selected ? "ek-split has-detail" : "ek-split"}>
          <section aria-label={text.tabReports}>
            {reports.length === 0 ? (
              filter === "ACTIVE" ? <EmptyState title={text.emptyReportsTitle} body={text.emptyReports} /> : (
                <EmptyState title={text.emptyFilteredTitle} body={text.emptyFilteredBody}
                  action={<button type="button" className="ek-button" onClick={() => setFilter("ACTIVE")}>{text.showWaiting}</button>} />
              )
            ) : (
              <div className="ek-table-wrap">
                <table className="ek-table">
                  <caption className="ek-visually-hidden">{text.tabReports}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{text.target}</th>
                      <th scope="col">{text.reasonLabel}</th>
                      <th scope="col">{text.statusLabel}</th>
                      <th scope="col" className="is-numeric">{text.openReportsColumn}</th>
                      <th scope="col">{text.createdAt}</th>
                      <th scope="col" className="is-action"><span className="ek-visually-hidden">{shell.actions}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((report) => (
                      <tr key={report.id} className={selected?.id === report.id ? "is-selected" : undefined}
                        aria-current={selected?.id === report.id ? "true" : undefined}>
                        <th scope="row">{text.targetType[report.targetType]} · @{report.targetUsername}</th>
                        <td>{text.reason[report.reasonCode]}</td>
                        <td><StatusBadge tone={REPORT_TONE[report.status]}>{text.status[report.status]}</StatusBadge></td>
                        <td className="is-numeric">
                          <span aria-hidden="true">{report.openReportsAgainstTarget}</span>
                          <span className="ek-visually-hidden">
                            {fill(text.openAgainstTarget, { count: report.openReportsAgainstTarget })}
                          </span>
                        </td>
                        <td className="ek-mono">{formatTime(report.createdAt, locale)}</td>
                        <td className="is-action">
                          <button type="button" className="ek-button ek-button--tertiary"
                            aria-label={fill(text.openNamed, { name: `@${report.targetUsername}` })}
                            onClick={() => void openReport(report.id)}>
                            {text.openReport}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selected ? (
            <section className="ek-panel ek-stack" aria-labelledby="report-title">
              <div className="ek-panel-header">
                <div className="ek-stack-sm">
                  <h2 id="report-title" className="ek-section-title" tabIndex={-1} ref={reportTitle}>
                    {text.targetType[selected.targetType]} · @{selected.targetUsername}
                  </h2>
                  <div><StatusBadge tone={REPORT_TONE[selected.status]}>{text.status[selected.status]}</StatusBadge></div>
                </div>
                <button type="button" className="ek-button ek-button--tertiary" onClick={closeReport}>
                  {text.closeReport}
                </button>
              </div>
              <dl className="ek-facts">
                <div className="ek-fact-row"><dt>{text.reported}</dt><dd>@{selected.targetUsername}</dd></div>
                <div className="ek-fact-row"><dt>{text.reportedBy}</dt><dd>@{selected.reporterUsername}</dd></div>
                <div className="ek-fact-row"><dt>{text.reasonLabel}</dt><dd>{text.reason[selected.reasonCode]}</dd></div>
                <div className="ek-fact-row"><dt>{text.details}</dt><dd>{selected.details ?? text.noDetails}</dd></div>
                {selected.targetType === "MESSAGE" ? (
                  <div className="ek-fact-row"><dt>{text.evidence}</dt><dd>{selected.evidence ?? text.evidenceRemoved}</dd></div>
                ) : null}
                <div className="ek-fact-row"><dt>{text.createdAt}</dt><dd className="ek-mono">{formatTime(selected.createdAt, locale)}</dd></div>
                <div className="ek-fact-row">
                  <dt>{text.openReportsColumn}</dt><dd className="ek-num">{selected.openReportsAgainstTarget}</dd>
                </div>
              </dl>

              {selected.status === "OPEN" ? (
                <div>
                  <button type="button" className="ek-button" disabled={busy} onClick={() => void startReview(selected)}>
                    {text.startReview}
                  </button>
                </div>
              ) : null}

              {decisionOpen ? (
                <form className="ek-divider ek-stack" onSubmit={submitDecision} noValidate>
                  <h3 className="ek-section-title">{text.decisionTitle}</h3>
                  <Field label={text.actionLabel}>
                    {(control) => (
                      <select {...control} className="ek-input" value={action}
                        onChange={(event) => setAction(event.target.value as Decision)}>
                        {DECISIONS.map((option) => <option key={option} value={option}>{text.action[option]}</option>)}
                      </select>
                    )}
                  </Field>
                  {needsDuration ? (
                    <Field label={text.durationHours} help={text.durationHelp} error={fieldError("duration")}>
                      {(control) => (
                        <input {...control} className="ek-input ek-num" type="number" min={1} max={DURATION_MAX_HOURS}
                          value={durationHours} onChange={(event) => setDurationHours(event.target.value)} />
                      )}
                    </Field>
                  ) : null}
                  <Field label={text.decisionReason} error={fieldError("reason")}>
                    {(control) => (
                      <textarea {...control} className="ek-input" value={reason} maxLength={REASON_MAX}
                        onChange={(event) => setReason(event.target.value)} />
                    )}
                  </Field>
                  {decisionError?.field === "form" && !confirming
                    ? <p className="ek-field-error" role="alert">{decisionError.message}</p> : null}
                  <div>
                    <button className="ek-button ek-button--primary" type="submit" disabled={busy}>{text.submitDecision}</button>
                  </div>
                </form>
              ) : null}

              <div className="ek-divider ek-stack-sm" id="audit-history">
                <h3 className="ek-section-title">{text.history}</h3>
                {selected.history.length === 0 ? <p className="ek-muted">{text.noHistory}</p> : (
                  <div className="ek-table-wrap">
                    <table className="ek-table ek-table--compact">
                      <caption className="ek-visually-hidden">{text.history}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{text.occurredAt}</th><th scope="col">{text.actor}</th>
                          <th scope="col">{text.actionLabel}</th><th scope="col">{text.reasonLabel}</th>
                          <th scope="col">{text.endsAt}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.history.map((entry) => (
                          <tr key={entry.id}>
                            <td className="ek-mono">{formatTime(entry.occurredAt, locale)}</td>
                            <td>@{entry.actorUsername}</td>
                            <td>{text.action[entry.action]}</td>
                            <td>{entry.reason}</td>
                            <td className="ek-mono">{formatTime(entry.sanctionEndsAt, locale)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {listState === "ready" && tab === "appeals" ? (
        appeals.length === 0 ? <EmptyState title={text.emptyAppealsTitle} body={text.emptyAppeals} /> : (
          <ul className="ek-cards" aria-label={text.tabAppeals}>
            {appeals.map((appeal) => (
              <li key={appeal.id}>
                <article className="ek-panel ek-stack" aria-labelledby={`appeal-${appeal.id}`}>
                  <div className="ek-panel-header">
                    <h2 id={`appeal-${appeal.id}`} className="ek-section-title">
                      {text.appellant}: @{appeal.appellantUsername}
                    </h2>
                    <StatusBadge tone={APPEAL_TONE[appeal.status]}>{text.appealStatus[appeal.status]}</StatusBadge>
                  </div>
                  <dl className="ek-facts">
                    <div className="ek-fact-row">
                      <dt>{text.originalDecision}</dt>
                      <dd>
                        {text.action[appeal.action]} · {appeal.actionReason} (@{appeal.actionActorUsername},{" "}
                        <span className="ek-mono">{formatTime(appeal.sanctionEndsAt, locale)}</span>)
                      </dd>
                    </div>
                    <div className="ek-fact-row"><dt>{text.appealMessage}</dt><dd>{appeal.message}</dd></div>
                    <div className="ek-fact-row">
                      <dt>{text.appealSent}</dt><dd className="ek-mono">{formatTime(appeal.createdAt, locale)}</dd>
                    </div>
                  </dl>
                  {appeal.status === "OPEN" ? (
                    <div className="ek-stack-sm">
                      <Field label={text.appealReason} error={appealErrors[appeal.id] || undefined}>
                        {(control) => (
                          <textarea {...control} className="ek-input" maxLength={REASON_MAX}
                            value={appealReasons[appeal.id] ?? ""}
                            onChange={(event) => {
                              const value = event.target.value;
                              setAppealReasons((current) => ({ ...current, [appeal.id]: value }));
                            }} />
                        )}
                      </Field>
                      <div className="ek-button-row">
                        <button type="button" className="ek-button" disabled={busy}
                          onClick={() => void decideAppeal(appeal, "UPHELD")}>{text.uphold}</button>
                        <button type="button" className="ek-button" disabled={busy}
                          onClick={() => void decideAppeal(appeal, "OVERTURNED")}>{text.overturn}</button>
                      </div>
                    </div>
                  ) : null}
                </article>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {confirming && selected ? (
        <ConfirmDialog
          title={fill(text.confirmSanctionTitle, { action: text.action[action], name: `@${selected.targetUsername}` })}
          consequence={text.confirmSanctionBody}
          confirmName={`@${selected.targetUsername}`}
          confirmLabel={text.confirmDecision}
          copy={shell}
          busy={busy}
          error={decisionError?.field === "form" ? decisionError.message : undefined}
          onCancel={() => { setConfirming(false); setDecisionError(null); }}
          onConfirm={() => void decide()}
        />
      ) : null}
    </AdminFrame>
  );
}
