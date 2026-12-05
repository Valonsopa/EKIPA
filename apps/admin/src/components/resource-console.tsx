"use client";

import { FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
import { AdminFrame, type AdminSession, formatTime, messageOf, type NavKey, useAdminSession } from "./admin-shell";
import { Banner, ConfirmDialog, EmptyState, ErrorState, Field, fill, TableSkeleton } from "./ui";

/**
 * A list with search and filters, a detail panel with the audit history, and reasoned actions (T07). The users,
 * content, matches and tournaments pages are this console with their own columns, facts and actions.
 * Destructive actions open a dialog that states the consequence and needs the name typed back.
 */

export type Column<S> = {
  label: string;
  value: (item: S) => ReactNode;
  /** Right-aligned, tabular numbers. */
  numeric?: boolean;
};

export type DestructiveConfirm<D> = {
  title: (detail: D) => string;
  consequence: string;
  confirm: string;
  /** What the person has to type: the username or the name of the thing. */
  name: (detail: D) => string;
  /** True when another action can reverse it (a suspension can be restored). */
  undoable?: boolean;
};

export type ConsoleAction<D> = {
  key: string;
  title: string;
  button: string;
  /** Route handler path for the item, e.g. /api/admin/users/{id}/suspend. */
  path: (id: string) => string;
  withDuration: boolean;
  available: (detail: D) => boolean;
  done: string;
  destructive?: DestructiveConfirm<D>;
};

export type ResourceConfig<S, D> = {
  nav: NavKey;
  heading: { title: string; description: string };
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
  /** The name of a row, read by screen readers on its "Open" button. */
  summaryName: (item: S) => string;
  columns: Column<S>[];
  detailTitle: (detail: D) => string;
  detailId: (detail: D) => string;
  facts: (detail: D) => [string, ReactNode][];
  extra?: (detail: D) => ReactNode;
  /** Links shown under the facts, e.g. "Grant team licence" for a user. */
  links?: (detail: D) => ReactNode;
  history: (detail: D) => AuditEntry[];
  actions: ConsoleAction<D>[];
};

type Props<S, D> = { config: (session: AdminSession) => ResourceConfig<S, D> };
type ListState = "loading" | "ready" | "error";
type Filters = { query: string; status: string; second: string };

const NO_FILTERS: Filters = { query: "", status: "", second: "" };

export function ResourceConsole<S, D>({ config: makeConfig }: Props<S, D>) {
  const session = useAdminSession();
  const { text, locale, load, send } = session;
  const config = makeConfig(session);
  const { listUrl, isSummary, isDetail } = config;

  const [draft, setDraft] = useState<Filters>(NO_FILTERS);
  const [applied, setApplied] = useState<Filters>(NO_FILTERS);
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<S[]>([]);
  const [listState, setListState] = useState<ListState>("loading");
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<D | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [durations, setDurations] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<{ key: string; message: string; field: boolean } | null>(null);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<ConsoleAction<D> | null>(null);
  const secondName = config.secondFilter?.name;
  const opener = useRef<HTMLElement | null>(null);
  const detailTitle = useRef<HTMLHeadingElement>(null);

  const loadList = useCallback(async () => {
    setListState((current) => (current === "ready" ? "ready" : "loading"));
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
      setListState("ready");
    } catch (caught) {
      setListError(messageOf(caught, text));
      setListState("error");
    }
  }, [applied, offset, secondName, load, listUrl, isSummary, text]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function openItem(id: string) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPageError("");
    setNotice("");
    setFormError(null);
    try {
      const body = await load(`${listUrl}/${encodeURIComponent(id)}`);
      if (body === null) return;
      if (!isDetail(body)) throw new Error(text.apiError);
      setSelected(body);
    } catch (caught) {
      setPageError(messageOf(caught, text));
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setApplied(draft);
  }

  function clearFilters() {
    setDraft(NO_FILTERS);
    setOffset(0);
    setApplied(NO_FILTERS);
  }

  /** Checks the reason (and duration) and gives the request body, or shows what to fix. */
  function payloadFor(action: ConsoleAction<D>): unknown | null {
    const reason = (reasons[action.key] ?? "").trim();
    if (reason.length < REASON_MIN || reason.length > REASON_MAX) {
      setFormError({ key: action.key, message: text.reasonRequired, field: true });
      return null;
    }
    const payload = action.withDuration
      ? parseSuspension({ reason, durationHours: durations[action.key] ?? "" })
      : parseReason({ reason });
    if (!payload) {
      setFormError({ key: action.key, message: text.durationRequired, field: true });
      return null;
    }
    return payload;
  }

  async function run(action: ConsoleAction<D>, detail: D) {
    setFormError(null);
    setNotice("");
    setPageError("");
    const payload = payloadFor(action);
    if (payload === null) return;
    setBusy(true);
    try {
      const body = await send(action.path(config.detailId(detail)), payload);
      if (isDetail(body)) setSelected(body);
      setReasons((current) => ({ ...current, [action.key]: "" }));
      setDurations((current) => ({ ...current, [action.key]: "" }));
      setConfirming(null);
      setNotice(action.done);
      await loadList();
    } catch (caught) {
      setFormError({ key: action.key, message: messageOf(caught, text), field: false });
    } finally {
      setBusy(false);
    }
  }

  function submitInline(action: ConsoleAction<D>, detail: D, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(action, detail);
  }

  function reasonField(action: ConsoleAction<D>) {
    const error = formError?.key === action.key && formError.field ? formError.message : undefined;
    return (
      <>
        {action.withDuration ? (
          <Field label={text.durationHours} help={text.durationHelp}>
            {(control) => (
              <input {...control} className="ek-input ek-num" type="number" min={1} max={DURATION_MAX_HOURS}
                value={durations[action.key] ?? ""} onChange={(event) => {
                  const value = event.target.value;
                  setDurations((current) => ({ ...current, [action.key]: value }));
                }} />
            )}
          </Field>
        ) : null}
        <Field label={text.reasonLabel} error={error}>
          {(control) => (
            <textarea {...control} className="ek-input" maxLength={REASON_MAX} value={reasons[action.key] ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setReasons((current) => ({ ...current, [action.key]: value }));
              }} />
          )}
        </Field>
      </>
    );
  }

  const filter = config.secondFilter;
  const filtered = applied.query.trim() !== "" || applied.status !== "" || applied.second.trim() !== "";
  const selectedId = selected ? config.detailId(selected) : null;

  // Keyboard and screen reader users: opening an item moves focus to its panel heading; closing returns it.
  useEffect(() => {
    if (selectedId) detailTitle.current?.focus();
  }, [selectedId]);

  function closeDetail() {
    setSelected(null);
    const target = opener.current;
    opener.current = null;
    // Wait for the panel to unmount, then go back to the "Open" button that opened it.
    setTimeout(() => (target?.isConnected ? target : null)?.focus(), 0);
  }
  const history = selected ? config.history(selected) : [];

  return (
    <AdminFrame session={session} current={config.nav} title={config.heading.title}
      description={config.heading.description} onSignedIn={() => void loadList()}>
      <form className="ek-toolbar" onSubmit={applyFilters} role="search" aria-label={text.search}>
        <Field label={text.search}>
          {(control) => (
            <input {...control} className="ek-input" type="search" value={draft.query} maxLength={QUERY_MAX}
              placeholder={config.searchPlaceholder}
              onChange={(event) => setDraft({ ...draft, query: event.target.value })} />
          )}
        </Field>
        <Field label={text.statusFilter}>
          {(control) => (
            <select {...control} className="ek-input" value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
              <option value="">{text.allStatuses}</option>
              {config.statuses.map((option) => (
                <option key={option} value={option}>{config.statusLabel(option)}</option>
              ))}
            </select>
          )}
        </Field>
        {filter ? (
          <Field label={filter.label}>
            {(control) => filter.options ? (
              <select {...control} className="ek-input" value={draft.second}
                onChange={(event) => setDraft({ ...draft, second: event.target.value })}>
                <option value="">{filter.allLabel ?? text.allStatuses}</option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>{filter.optionLabel ? filter.optionLabel(option) : option}</option>
                ))}
              </select>
            ) : (
              <input {...control} className="ek-input" value={draft.second} maxLength={80} placeholder={filter.placeholder}
                onChange={(event) => setDraft({ ...draft, second: event.target.value })} />
            )}
          </Field>
        ) : null}
        <div className="ek-button-row">
          <button type="submit" className="ek-button">{text.apply}</button>
          <button type="button" className="ek-button ek-button--tertiary" onClick={() => void loadList()}>
            {text.refresh}
          </button>
        </div>
      </form>

      {pageError ? (
        <Banner tone="error" onDismiss={() => setPageError("")} dismissLabel={text.shell.dismiss}>{pageError}</Banner>
      ) : null}
      {notice ? (
        <Banner tone="success" title={notice} onDismiss={() => setNotice("")} dismissLabel={text.shell.dismiss}
          action={selected ? <a href="#audit-history">{text.shell.seeAudit}</a> : undefined} />
      ) : null}

      <div className={selected ? "ek-split has-detail" : "ek-split"}>
        <section aria-label={config.heading.title}>
          {listState === "loading" ? <TableSkeleton label={text.loading} /> : null}
          {listState === "error" ? (
            <ErrorState title={text.shell.loadErrorTitle} body={listError} retryLabel={text.shell.tryAgain}
              onRetry={() => void loadList()} />
          ) : null}
          {listState === "ready" && items.length === 0 ? (
            filtered ? (
              <EmptyState title={text.shell.emptyTitle} body={text.shell.emptyFilteredBody}
                action={<button type="button" className="ek-button" onClick={clearFilters}>{text.shell.clearFilters}</button>} />
            ) : (
              <EmptyState title={text.shell.emptyAllTitle} body={text.shell.emptyAllBody} />
            )
          ) : null}
          {listState === "ready" && items.length > 0 ? (
            <>
              <div className="ek-table-wrap">
                <table className="ek-table">
                  <caption className="ek-visually-hidden">{config.heading.title}</caption>
                  <thead>
                    <tr>
                      {config.columns.map((column) => (
                        <th key={column.label} scope="col" className={column.numeric ? "is-numeric" : undefined}>
                          {column.label}
                        </th>
                      ))}
                      <th scope="col" className="is-action"><span className="ek-visually-hidden">{text.shell.actions}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const id = config.summaryId(item);
                      const isSelected = selectedId === id;
                      return (
                        <tr key={id} className={isSelected ? "is-selected" : undefined}
                          aria-current={isSelected ? "true" : undefined}>
                          {config.columns.map((column, index) => {
                            const className = column.numeric ? "is-numeric" : undefined;
                            return index === 0
                              ? <th key={column.label} scope="row" className={className}>{column.value(item)}</th>
                              : <td key={column.label} className={className}>{column.value(item)}</td>;
                          })}
                          <td className="is-action">
                            <button type="button" className="ek-button ek-button--tertiary"
                              aria-label={fill(text.shell.openNamed, { name: config.summaryName(item) })}
                              onClick={() => void openItem(id)}>
                              {text.open}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="ek-pager">
                <span className="ek-num" role="status">{fill(text.shell.rows, { from: offset + 1, to: offset + items.length })}</span>
                <div className="ek-button-row">
                  <button type="button" className="ek-button" disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{text.previous}</button>
                  <button type="button" className="ek-button" disabled={items.length < PAGE_SIZE}
                    onClick={() => setOffset(offset + PAGE_SIZE)}>{text.next}</button>
                </div>
              </div>
            </>
          ) : null}
        </section>

        {selected ? (
          <section className="ek-panel ek-stack" aria-labelledby="detail-title">
            <div className="ek-panel-header">
              <h2 id="detail-title" className="ek-section-title" tabIndex={-1} ref={detailTitle}>{config.detailTitle(selected)}</h2>
              <button type="button" className="ek-button ek-button--tertiary" onClick={closeDetail}>
                {text.close}
              </button>
            </div>
            <dl className="ek-facts">
              {config.facts(selected).map(([label, value]) => (
                <div key={label} className="ek-fact-row"><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {config.links ? <div className="ek-button-row">{config.links(selected)}</div> : null}
            {config.extra ? config.extra(selected) : null}

            {config.actions.filter((action) => action.available(selected)).map((action) => (
              action.destructive ? (
                <div key={action.key} className="ek-divider ek-stack-sm">
                  <h3 className="ek-section-title">{action.title}</h3>
                  <p className="ek-muted">{action.destructive.consequence}</p>
                  <div>
                    <button type="button" className="ek-button ek-button--danger-outline" disabled={busy}
                      onClick={() => { setFormError(null); setNotice(""); setConfirming(action); }}>
                      {action.button}
                    </button>
                  </div>
                </div>
              ) : (
                <form key={action.key} className="ek-divider ek-stack" onSubmit={(event) => submitInline(action, selected, event)}>
                  <h3 className="ek-section-title">{action.title}</h3>
                  {reasonField(action)}
                  {formError?.key === action.key && !formError.field
                    ? <p className="ek-field-error" role="alert">{formError.message}</p> : null}
                  <div>
                    <button className="ek-button" type="submit" disabled={busy}>{action.button}</button>
                  </div>
                </form>
              )
            ))}

            <div className="ek-divider ek-stack-sm" id="audit-history">
              <h3 className="ek-section-title" tabIndex={-1}>{text.history}</h3>
              {history.length === 0 ? <p className="ek-muted">{text.noHistory}</p> : (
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
                      {history.map((entry) => (
                        <tr key={entry.id}>
                          <td className="ek-mono">{formatTime(entry.occurredAt, locale)}</td>
                          <td>{entry.actorUsername ?? text.none}</td>
                          <td>{text.auditAction[entry.action]}</td>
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

      {confirming && confirming.destructive && selected ? (
        <ConfirmDialog
          title={confirming.destructive.title(selected)}
          consequence={confirming.destructive.undoable
            ? confirming.destructive.consequence
            : `${confirming.destructive.consequence} ${text.shell.cannotUndo}`}
          confirmName={confirming.destructive.name(selected)}
          confirmLabel={confirming.destructive.confirm}
          copy={text.shell}
          busy={busy}
          error={formError?.key === confirming.key && !formError.field ? formError.message : undefined}
          onCancel={() => { setConfirming(null); setFormError(null); }}
          onConfirm={() => void run(confirming, selected)}
        >
          {reasonField(confirming)}
        </ConfirmDialog>
      ) : null}
    </AdminFrame>
  );
}
