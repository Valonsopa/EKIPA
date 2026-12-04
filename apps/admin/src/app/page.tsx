"use client";

import { FormEvent, Fragment, useCallback, useEffect, useState } from "react";
import type { AdminOperationsCopy } from "@ekipa/i18n";
import {
  AdminFrame, AdminRequestError, formatTime, messageOf, useAdminSession,
} from "@/components/admin-shell";
import {
  Banner, ConfirmDialog, EmptyState, ErrorState, Field, fill, StatusBadge, TableSkeleton, type Tone,
} from "@/components/ui";
import { isUserDetail, isUserSummary, REASON_MAX, REASON_MIN, type UserSummary } from "@/lib/operations";

/**
 * Team-creator licences (super admins). A phone user without Gold I rank is told to ask EKIPA staff for a
 * licence; this page is where staff find that person by @username, pick the sport and grant it, and where a
 * licence is revoked (typed confirmation) with its audit history.
 */

type License = {
  id: string;
  userId: string;
  username: string;
  activitySlug: string;
  grantedBy: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
};

type LicenseEvent = {
  id: string;
  actorUserId: string;
  targetUserId: string;
  activitySlug: string;
  action: "GRANTED" | "REVOKED";
  licenseExpiresAt: string | null;
  reason: string;
  occurredAt: string;
};

type LicenseStatus = "ACTIVE" | "EXPIRED" | "REVOKED";
type Person = { id: string; username: string | null };

/** Sports in the activity catalogue (V1__activity_catalog.sql), in its order. */
const LICENSE_ACTIVITIES = [
  "football", "basketball", "volleyball", "tennis", "table-tennis", "padel", "counter-strike-2",
] as const;
type LicenseActivity = (typeof LICENSE_ACTIVITIES)[number];

const STATUS_TONE: Record<LicenseStatus, Tone> = { ACTIVE: "success", EXPIRED: "warning", REVOKED: "neutral" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isLicense(item: unknown): item is License {
  return typeof item === "object" && item !== null
    && "id" in item && typeof item.id === "string"
    && "userId" in item && typeof item.userId === "string"
    && "activitySlug" in item && typeof item.activitySlug === "string"
    && "grantedAt" in item && typeof item.grantedAt === "string";
}

function isEvent(item: unknown): item is LicenseEvent {
  return typeof item === "object" && item !== null
    && "id" in item && typeof item.id === "string"
    && "reason" in item && typeof item.reason === "string"
    && "action" in item && (item.action === "GRANTED" || item.action === "REVOKED");
}

function statusOf(license: License): LicenseStatus {
  if (license.revokedAt) return "REVOKED";
  if (license.expiresAt && Date.parse(license.expiresAt) <= Date.now()) return "EXPIRED";
  return "ACTIVE";
}

function personName(person: { username: string | null; id: string }): string {
  return person.username ? `@${person.username}` : person.id;
}

function activityName(slug: string, text: AdminOperationsCopy): string {
  return (LICENSE_ACTIVITIES as readonly string[]).includes(slug)
    ? text.licenses.activityNames[slug as LicenseActivity]
    : slug;
}

/** A licence-specific text for a refused grant or revoke. */
function licenceFailure(caught: unknown, text: AdminOperationsCopy): string {
  if (caught instanceof AdminRequestError) {
    if (caught.status === 409) return text.licenses.conflict;
    if (caught.status === 404) return text.licenses.notFound;
  }
  return messageOf(caught, text);
}

export default function LicensesPage() {
  const session = useAdminSession();
  const { text, locale, load, send } = session;
  const t = text.licenses;

  const [licenses, setLicenses] = useState<License[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState("");
  const [events, setEvents] = useState<Record<string, LicenseEvent[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; licenseId: string | null } | null>(null);
  const [pageError, setPageError] = useState("");

  // Grant form
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<UserSummary[] | null>(null);
  const [findError, setFindError] = useState("");
  const [person, setPerson] = useState<Person | null>(null);
  const [activity, setActivity] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [reason, setReason] = useState("");
  const [grantErrors, setGrantErrors] = useState<{ person?: string; activity?: string; reason?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  // Revoke dialog
  const [revoking, setRevoking] = useState<License | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeError, setRevokeError] = useState<{ field: boolean; message: string } | null>(null);

  const loadLicenses = useCallback(async () => {
    try {
      const body = await load("/api/admin/licenses");
      if (body === null) return;
      if (!Array.isArray(body)) throw new Error(text.apiError);
      setLicenses(body.filter(isLicense));
      setListState("ready");
    } catch (caught) {
      setListError(messageOf(caught, text));
      setListState("error");
    }
  }, [load, text]);

  /** Opened from a user's page (/?user={id}): that person is already chosen. */
  const loadPreselected = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("user");
    if (!id || !UUID.test(id)) return;
    try {
      const body = await load(`/api/admin/users/${encodeURIComponent(id)}`);
      if (body !== null && isUserDetail(body)) setPerson({ id: body.user.id, username: body.user.username });
    } catch {
      setPerson({ id, username: null });
    }
  }, [load]);

  useEffect(() => {
    void loadLicenses().then(loadPreselected);
  }, [loadLicenses, loadPreselected]);

  async function findPeople(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFindError("");
    setMatches(null);
    const term = query.trim().replace(/^@/, "");
    if (!term) {
      setFindError(t.noPeople);
      return;
    }
    try {
      const body = await load(`/api/admin/users?q=${encodeURIComponent(term)}`);
      if (body === null) return;
      const found = Array.isArray(body) ? body.filter(isUserSummary).filter((user) => user.status !== "DELETED") : [];
      setMatches(found);
      if (found.length === 0) setFindError(t.noPeople);
    } catch (caught) {
      setFindError(messageOf(caught, text));
    }
  }

  async function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const errors: typeof grantErrors = {};
    if (!person) errors.person = t.personRequired;
    if (!activity) errors.activity = t.activityRequired;
    const trimmed = reason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) errors.reason = text.reasonRequired;
    setGrantErrors(errors);
    if (!person || Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      await send("/api/admin/licenses", {
        userId: person.id,
        activitySlug: activity,
        expiresAt: expiresOn ? `${expiresOn}T23:59:59Z` : null,
        reason: trimmed,
      });
      setNotice({
        message: fill(t.granted, { name: personName(person), activity: activityName(activity, text) }),
        licenseId: null,
      });
      setPerson(null);
      setQuery("");
      setMatches(null);
      setActivity("");
      setExpiresOn("");
      setReason("");
      await loadLicenses();
    } catch (caught) {
      setGrantErrors({ form: licenceFailure(caught, text) });
    } finally {
      setBusy(false);
    }
  }

  const loadEvents = useCallback(async (licenseId: string) => {
    try {
      const body = await load(`/api/admin/licenses/${encodeURIComponent(licenseId)}/events`);
      if (body === null) return;
      if (!Array.isArray(body)) throw new Error(text.apiError);
      setEvents((current) => ({ ...current, [licenseId]: body.filter(isEvent) }));
    } catch (caught) {
      setPageError(messageOf(caught, text));
    }
  }, [load, text]);

  async function toggleHistory(licenseId: string) {
    if (expanded === licenseId) {
      setExpanded(null);
      return;
    }
    setExpanded(licenseId);
    await loadEvents(licenseId);
  }

  async function revoke() {
    if (!revoking) return;
    const trimmed = revokeReason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setRevokeError({ field: true, message: text.reasonRequired });
      return;
    }
    setBusy(true);
    setRevokeError(null);
    try {
      await send(`/api/admin/licenses/${encodeURIComponent(revoking.id)}/revoke`, { reason: trimmed });
      setNotice({
        message: fill(t.revoked, {
          name: personName({ id: revoking.userId, username: revoking.username || null }),
          activity: activityName(revoking.activitySlug, text),
          reason: trimmed,
        }),
        licenseId: revoking.id,
      });
      setRevoking(null);
      setRevokeReason("");
      await loadLicenses();
      if (expanded === revoking.id) await loadEvents(revoking.id);
    } catch (caught) {
      setRevokeError({ field: false, message: licenceFailure(caught, text) });
    } finally {
      setBusy(false);
    }
  }

  async function showAudit(licenseId: string) {
    setExpanded(licenseId);
    await loadEvents(licenseId);
    document.getElementById(`history-${licenseId}`)?.focus();
  }

  const revokingName = revoking ? personName({ id: revoking.userId, username: revoking.username || null }) : "";

  return (
    <AdminFrame session={session} current="licenses" title={t.title} description={t.description}
      deniedText={t.denied} onSignedIn={() => void loadLicenses()}>
      {notice ? (
        <Banner tone="success" title={notice.message} onDismiss={() => setNotice(null)} dismissLabel={text.shell.dismiss}
          action={notice.licenseId ? (
            <button type="button" className="ek-button ek-button--tertiary"
              onClick={() => void showAudit(notice.licenseId ?? "")}>{text.shell.seeAudit}</button>
          ) : undefined} />
      ) : null}
      {pageError ? (
        <Banner tone="error" onDismiss={() => setPageError("")} dismissLabel={text.shell.dismiss}>{pageError}</Banner>
      ) : null}

      <section className="ek-panel ek-stack" aria-labelledby="grant-title">
        <div className="ek-stack-sm">
          <h2 id="grant-title" className="ek-section-title">{t.grantTitle}</h2>
          <p className="ek-muted">{t.grantHelp}</p>
        </div>

        {person ? (
          <div className="ek-banner ek-banner--info" role="status">
            <p className="ek-banner-title">{fill(t.chosen, { name: personName(person) })}</p>
            <button type="button" className="ek-button ek-button--tertiary"
              onClick={() => { setPerson(null); setMatches(null); }}>{t.changePerson}</button>
          </div>
        ) : (
          <form className="ek-stack-sm" onSubmit={(event) => void findPeople(event)} role="search" aria-label={t.findLabel}>
            <div className="ek-toolbar">
              <Field label={t.findLabel} help={t.findHelp} error={findError || grantErrors.person}>
                {(control) => (
                  <input {...control} className="ek-input" value={query} maxLength={80} autoComplete="off"
                    onChange={(event) => setQuery(event.target.value)} />
                )}
              </Field>
              <button type="submit" className="ek-button">{t.find}</button>
            </div>
            {matches && matches.length > 0 ? (
              <fieldset className="ek-fieldset">
                <legend className="ek-legend">{t.chooseLegend}</legend>
                <div className="ek-table-wrap">
                  {matches.map((user) => (
                    <label key={user.id} className="ek-choice">
                      <input type="radio" name="licence-person" value={user.id}
                        onChange={() => { setPerson({ id: user.id, username: user.username }); setGrantErrors({}); }} />
                      <span><strong>{personName(user)}</strong>{user.displayName ? ` · ${user.displayName}` : ""}</span>
                      <StatusBadge tone={user.status === "ACTIVE" ? "success" : "warning"}>
                        {text.users.statuses[user.status]}
                      </StatusBadge>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </form>
        )}

        <form className="ek-stack" onSubmit={(event) => void grant(event)} noValidate>
          <div className="ek-form-grid">
            <Field label={t.activity} error={grantErrors.activity}>
              {(control) => (
                <select {...control} className="ek-input" value={activity} onChange={(event) => setActivity(event.target.value)}>
                  <option value="">{t.activityPlaceholder}</option>
                  {LICENSE_ACTIVITIES.map((slug) => <option key={slug} value={slug}>{t.activityNames[slug]}</option>)}
                </select>
              )}
            </Field>
            <Field label={t.expiresAt} help={t.expiresHelp}>
              {(control) => (
                <input {...control} className="ek-input" type="date" value={expiresOn}
                  onChange={(event) => setExpiresOn(event.target.value)} />
              )}
            </Field>
            <Field label={t.reason} help={t.reasonHelp} error={grantErrors.reason} className="ek-span-all">
              {(control) => (
                <textarea {...control} className="ek-input" value={reason} maxLength={REASON_MAX}
                  onChange={(event) => setReason(event.target.value)} />
              )}
            </Field>
          </div>
          {person && activity ? (
            <p className="ek-muted">{fill(t.summary, { name: personName(person), activity: activityName(activity, text) })}</p>
          ) : null}
          {grantErrors.form ? <p className="ek-field-error" role="alert">{grantErrors.form}</p> : null}
          <div>
            <button type="submit" className="ek-button ek-button--primary" disabled={busy} aria-busy={busy || undefined}>
              {busy ? text.shell.working : t.grant}
            </button>
          </div>
        </form>
      </section>

      <section className="ek-section ek-stack-sm" aria-labelledby="licences-title">
        <div className="ek-panel-header">
          <h2 id="licences-title" className="ek-section-title">{t.listTitle}</h2>
          <button type="button" className="ek-button ek-button--tertiary" onClick={() => void loadLicenses()}>
            {text.refresh}
          </button>
        </div>
        {listState === "loading" ? <TableSkeleton label={text.loading} /> : null}
        {listState === "error" ? (
          <ErrorState title={text.shell.loadErrorTitle} body={listError} retryLabel={text.shell.tryAgain}
            onRetry={() => void loadLicenses()} level={3} />
        ) : null}
        {listState === "ready" && licenses.length === 0 ? (
          <EmptyState title={t.emptyTitle} body={t.emptyBody} level={3} />
        ) : null}
        {listState === "ready" && licenses.length > 0 ? (
          <div className="ek-table-wrap">
            <table className="ek-table">
              <caption className="ek-visually-hidden">{t.listTitle}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.user}</th>
                  <th scope="col">{t.activity}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.grantedAt}</th>
                  <th scope="col">{t.endsAt}</th>
                  <th scope="col" className="is-action"><span className="ek-visually-hidden">{text.shell.actions}</span></th>
                </tr>
              </thead>
              <tbody>
                {licenses.map((license) => {
                  const status = statusOf(license);
                  const name = personName({ id: license.userId, username: license.username || null });
                  const history = events[license.id] ?? [];
                  return (
                    <Fragment key={license.id}>
                      <tr>
                        <th scope="row">{name}</th>
                        <td>{activityName(license.activitySlug, text)}</td>
                        <td><StatusBadge tone={STATUS_TONE[status]}>{t.statuses[status]}</StatusBadge></td>
                        <td className="ek-mono">{formatTime(license.grantedAt, locale)}</td>
                        <td className="ek-mono">{license.expiresAt ? formatTime(license.expiresAt, locale) : t.noEnd}</td>
                        <td className="is-action">
                          <div className="ek-button-row">
                            <button type="button" className="ek-button ek-button--tertiary"
                              aria-expanded={expanded === license.id} aria-controls={`history-${license.id}`}
                              onClick={() => void toggleHistory(license.id)}>
                              {expanded === license.id ? t.hideHistory : t.history}
                            </button>
                            {status === "ACTIVE" ? (
                              <button type="button" className="ek-button ek-button--danger-outline" disabled={busy}
                                onClick={() => { setNotice(null); setRevokeError(null); setRevokeReason(""); setRevoking(license); }}>
                                {t.revoke}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {expanded === license.id ? (
                        <tr className="ek-subrow">
                          <td colSpan={6}>
                            <div id={`history-${license.id}`} tabIndex={-1} className="ek-stack-sm">
                              <h3 className="ek-section-title">{fill(t.historyTitle, { name })}</h3>
                              {history.length === 0 ? <p className="ek-muted">{t.noEvents}</p> : (
                                <table className="ek-table ek-table--compact">
                                  <thead>
                                    <tr>
                                      <th scope="col">{text.occurredAt}</th>
                                      <th scope="col">{text.actionLabel}</th>
                                      <th scope="col">{t.actor}</th>
                                      <th scope="col">{t.endsAt}</th>
                                      <th scope="col">{text.reasonLabel}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {history.map((entry) => (
                                      <tr key={entry.id}>
                                        <td className="ek-mono">{formatTime(entry.occurredAt, locale)}</td>
                                        <td>
                                          <StatusBadge tone={entry.action === "REVOKED" ? "neutral" : "success"}>
                                            {t.eventActions[entry.action]}
                                          </StatusBadge>
                                        </td>
                                        <td className="ek-mono">{entry.actorUserId}</td>
                                        <td className="ek-mono">
                                          {entry.licenseExpiresAt ? formatTime(entry.licenseExpiresAt, locale) : t.noEnd}
                                        </td>
                                        <td>{entry.reason}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {revoking ? (
        <ConfirmDialog
          title={fill(t.revokeConfirmTitle, { name: revokingName, activity: activityName(revoking.activitySlug, text) })}
          consequence={t.revokeConsequence}
          confirmName={revokingName}
          confirmLabel={t.revokeConfirm}
          copy={text.shell}
          busy={busy}
          error={revokeError && !revokeError.field ? revokeError.message : undefined}
          onCancel={() => { setRevoking(null); setRevokeError(null); }}
          onConfirm={() => void revoke()}
        >
          <Field label={text.reasonLabel} error={revokeError?.field ? revokeError.message : undefined}>
            {(control) => (
              <textarea {...control} className="ek-input" value={revokeReason} maxLength={REASON_MAX}
                onChange={(event) => setRevokeReason(event.target.value)} />
            )}
          </Field>
        </ConfirmDialog>
      ) : null}
    </AdminFrame>
  );
}
