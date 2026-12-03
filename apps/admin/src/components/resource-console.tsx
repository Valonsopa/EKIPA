"use client";

import { FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import {
  type AuditEntry,
  DURATION_MAX_HOURS,
  PAGE_SIZE,
  parseReason,
  parseSuspension,
  QUERY_MAX,
  REASON_MAX,
  REASON_MIN,
} from "@/lib/operations";
import { AdminFrame, type AdminSession, formatTime, type NavKey, useAdminSession } from "./admin-shell";

/**
 * A list with search and filters, a detail panel with the audit history, and reasoned actions (T07). The users,
 * content, matches and tournaments pages are this console with their own columns, facts and actions.
 */

export type Column<S> = { label: string; value: (item: S) => ReactNode };

export type ConsoleAction<D> = {
  key: string;
  title: string;
  button: string;
  /** Route handler path for the item, e.g. /api/admin/users/{id}/suspend. */
  path: (id: string) => string;
  withDuration: boolean;
  available: (detail: D) => boolean;
  done: string;
};

export type ResourceConfig<S, D> = {
  nav: NavKey;
  heading: { eyebrow: string; title: string; description: string };
  listUrl: string;
  searchPlaceholder: string;
  statuses: readonly string[];
  statusLabel: (status: string) => string;
  /** A second filter: a select of fixed values (roles) or a free activity slug. */
  secondFilter?: { name: string; label: string; options?: readonly string[]; optionLabel?: (value: string) => string;
    allLabel?: string; placeholder?: string };
  isSummary: (value: unknown) => value is S;
  isDetail: (value: unknown) => value is D;
  summaryId: (item: S) => string;
  columns: Column<S>[];
  detailTitle: (detail: D) => string;
  detailId: (detail: D) => string;
  facts: (detail: D) => [string, ReactNode][];
  extra?: (detail: D) => ReactNode;
  history: (detail: D) => AuditEntry[];
  actions: ConsoleAction<D>[];
};

type Props<S, D> = { config: (session: AdminSession) => ResourceConfig<S, D> };

export function ResourceConsole<S, D>({ config: makeConfig }: Props<S, D>) {
  const session = useAdminSession();
  const { text, locale, load, send } = session;
  const config = makeConfig(session);
  const { listUrl, isSummary, isDetail } = config;

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [second, setSecond] = useState("");
  const [applied, setApplied] = useState({ query: "", status: "", second: "" });
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<S[]>([]);
  const [selected, setSelected] = useState<D | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [durations, setDurations] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const secondName = config.secondFilter?.name;

  const loadList = useCallback(async () => {
    setError("");
    const search = new URLSearchParams();
    if (applied.query.trim()) search.set("q", applied.query.trim());
    if (applied.status) search.set("status", applied.status);
    if (secondName && applied.second.trim()) search.set(secondName, applied.second.trim());
    if (offset > 0) search.set("offset", String(offset));
    const suffix = search.toString();
    try {
      const body = await load(suffix ? `${listUrl}?${suffix}` : listUrl);
      if (body === null) return;
      if (!Array.isArray(body)) throw new Error(text.apiError);
      setItems(body.filter(isSummary));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }, [applied, offset, secondName, load, listUrl, isSummary, text.apiError]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function openItem(id: string) {
    setError("");
    setNotice("");
    try {
      const body = await load(`${listUrl}/${encodeURIComponent(id)}`);
      if (body === null) return;
      if (!isDetail(body)) throw new Error(text.apiError);
      setSelected(body);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setApplied({ query, status, second });
  }

  async function act(action: ConsoleAction<D>, detail: D, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const reason = (reasons[action.key] ?? "").trim();
    if (reason.length < REASON_MIN || reason.length > REASON_MAX) {
      setError(text.reasonRequired);
      return;
    }
    const payload = action.withDuration
      ? parseSuspension({ reason, durationHours: durations[action.key] ?? "" })
      : parseReason({ reason });
    if (!payload) {
      setError(text.durationRequired);
      return;
    }
    setBusy(true);
    try {
      const body = await send(action.path(config.detailId(detail)), payload);
      if (isDetail(body)) setSelected(body);
      setReasons((current) => ({ ...current, [action.key]: "" }));
      setDurations((current) => ({ ...current, [action.key]: "" }));
      await loadList();
      setNotice(action.done);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  const filter = config.secondFilter;
  return (
    <AdminFrame session={session} current={config.nav} heading={config.heading} onSignedIn={() => void loadList()}>
      <form className="admin-filters" onSubmit={applyFilters} role="search">
        <label>
          <span>{text.search}</span>
          <input type="search" value={query} maxLength={QUERY_MAX} placeholder={config.searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label>
          <span>{text.statusFilter}</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{text.allStatuses}</option>
            {config.statuses.map((option) => (
              <option key={option} value={option}>{config.statusLabel(option)}</option>
            ))}
          </select>
        </label>
        {filter ? (
          <label>
            <span>{filter.label}</span>
            {filter.options ? (
              <select value={second} onChange={(event) => setSecond(event.target.value)}>
                <option value="">{filter.allLabel ?? text.allStatuses}</option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>{filter.optionLabel ? filter.optionLabel(option) : option}</option>
                ))}
              </select>
            ) : (
              <input value={second} maxLength={80} placeholder={filter.placeholder}
                onChange={(event) => setSecond(event.target.value)} />
            )}
          </label>
        ) : null}
        <button type="submit" className="primary-button">{text.apply}</button>
        <button type="button" className="text-button" onClick={() => void loadList()}>{text.refresh}</button>
      </form>

      {error ? <p className="error-message page-message" role="alert">{error}</p> : null}
      {notice ? <p className="success-message page-message" role="status">{notice}</p> : null}

      <section className="moderation-grid admin-grid">
        <div>
          <div className="panel table-panel">
            <table className="history-table data-table" aria-label={config.heading.title}>
              <thead>
                <tr>
                  {config.columns.map((column) => <th key={column.label}>{column.label}</th>)}
                  <th aria-label={text.open} />
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr><td colSpan={config.columns.length + 1} className="empty-state">{text.empty}</td></tr>
                ) : null}
                {items.map((item) => (
                  <tr key={config.summaryId(item)}
                    className={selected && config.detailId(selected) === config.summaryId(item) ? "selected" : undefined}>
                    {config.columns.map((column) => <td key={column.label}>{column.value(item)}</td>)}
                    <td>
                      <button type="button" className="text-button" onClick={() => void openItem(config.summaryId(item))}>
                        {text.open}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button type="button" className="text-button" disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{text.previous}</button>
            <button type="button" className="text-button" disabled={items.length < PAGE_SIZE}
              onClick={() => setOffset(offset + PAGE_SIZE)}>{text.next}</button>
          </div>
        </div>

        {selected ? (
          <article className="panel report-detail" aria-label={config.detailTitle(selected)}>
            <header className="panel-heading">
              <div><h2>{config.detailTitle(selected)}</h2></div>
              <button type="button" className="text-button" onClick={() => setSelected(null)}>{text.close}</button>
            </header>
            <dl className="report-facts">
              {config.facts(selected).map(([label, value]) => (
                <div key={label} className="fact-row"><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {config.extra ? config.extra(selected) : null}

            {config.actions.filter((action) => action.available(selected)).map((action) => (
              <form key={action.key} className="form-grid action-form" onSubmit={(event) => void act(action, selected, event)}>
                <h3>{action.title}</h3>
                {action.withDuration ? (
                  <label>
                    <span>{text.durationHours}</span>
                    <input type="number" min={1} max={DURATION_MAX_HOURS} value={durations[action.key] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDurations((current) => ({ ...current, [action.key]: value }));
                      }} />
                    <small>{text.durationHelp}</small>
                  </label>
                ) : null}
                <label>
                  <span>{text.reasonLabel}</span>
                  <textarea value={reasons[action.key] ?? ""} maxLength={REASON_MAX}
                    onChange={(event) => {
                      const value = event.target.value;
                      setReasons((current) => ({ ...current, [action.key]: value }));
                    }} />
                </label>
                <button className="primary-button" type="submit" disabled={busy}>{action.button}</button>
              </form>
            ))}

            <h3>{text.history}</h3>
            {config.history(selected).length === 0 ? <p className="report-meta">{text.noHistory}</p> : (
              <table className="history-table">
                <thead>
                  <tr>
                    <th>{text.occurredAt}</th><th>{text.actor}</th><th>{text.actionLabel}</th>
                    <th>{text.reasonLabel}</th><th>{text.endsAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {config.history(selected).map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatTime(entry.occurredAt, locale)}</td>
                      <td>{entry.actorUsername ?? text.none}</td>
                      <td>{text.auditAction[entry.action]}</td>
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
    </AdminFrame>
  );
}
