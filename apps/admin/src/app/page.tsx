"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getAdminOperationsCopy } from "@ekipa/i18n";

type Locale = "sq" | "mk" | "en";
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

const copy = {
  sq: {
    eyebrow: "OPERACIONET EKIPA",
    title: "Administrimi i licencave",
    description: "Menaxho licencat e krijimit të ekipeve dhe shqyrto historikun e audituar.",
    email: "Email-i i llogarisë",
    password: "Fjalëkalimi",
    signIn: "Hyr si administrator",
    signOut: "Dil",
    signInTitle: "Hyrje e sigurt",
    signInHelp: "Përdor llogarinë EKIPA me rolin SUPER_ADMIN.",
    accessDenied: "Kjo llogari nuk ka leje administratori.",
    signInError: "Hyrja dështoi. Kontrollo kredencialet dhe rolin.",
    apiError: "Nuk mund të lidhemi me API-në e EKIPA. Provo përsëri.",
    invalidRequest: "Të dhënat nuk janë të vlefshme. Kontrolloji dhe provo përsëri.",
    sessionExpired: "Seanca ka skaduar. Hyr përsëri.",
    notFound: "Përdoruesi ose licenca nuk u gjet.",
    conflict: "Licenca nuk mund të ndryshohet sepse gjendja e saj ka ndryshuar ose ekziston tashmë.",
    rateLimited: "U bënë shumë kërkesa. Prit pak dhe provo përsëri.",
    language: "Gjuha",
    grantedAction: "Dhënë",
    licenses: "Licencat",
    records: "Regjistrime",
    refresh: "Rifresko",
    grantTitle: "Jep ose rinovo licencë",
    userId: "ID e përdoruesit (UUID)",
    activity: "Aktiviteti",
    activityHelp: "Përdor identifikuesin e aktivitetit, p.sh. football ose counter-strike-2.",
    expiresAt: "Skadon më (opsionale)",
    reason: "Arsyeja e vendimit",
    grant: "Ruaj licencën",
    granted: "Licenca u ruajt dhe u auditua.",
    revoke: "Revoko",
    revokeReason: "Arsyeja e revokimit",
    revokePrompt: "Përshkruaj arsyen e revokimit për auditim.",
    revokeConfirm: "Konfirmo revokimin",
    cancel: "Anulo",
    active: "Aktive",
    activeFoot: "Licenca aktive për ekipe",
    expired: "Skaduar",
    revoked: "Revokuar",
    events: "Historiku",
    noEvents: "Nuk ka ngjarje.",
    empty: "Nuk ka licenca për t'u shfaqur.",
    loading: "Duke ngarkuar…",
    target: "Përdoruesi",
    grantedAt: "Dhënë",
    expiry: "Skadimi",
    action: "Veprimi",
    actor: "Administratori",
    reasonLabel: "Arsyeja",
    occurredAt: "Koha (UTC)",
    mandatoryReason: "Arsyeja duhet të ketë të paktën 5 karaktere.",
    adminScope: "Konsola e parë e administrimit · Licencat e ekipeve",
    moderationLink: "Radha e moderimit",
    securityNote: "Rolet administrative caktohen vetëm nga operatori i autorizuar; kjo konsolë nuk mund të japë privilegje.",
  },
  mk: {
    eyebrow: "ЕКИПА ОПЕРАЦИИ",
    title: "Управување со лиценци",
    description: "Управувај со лиценците за создавање тимови и прегледај ја ревидираната историја.",
    email: "Е-пошта на сметката",
    password: "Лозинка",
    signIn: "Најави се како администратор",
    signOut: "Одјави се",
    signInTitle: "Безбедна најава",
    signInHelp: "Користи EKIPA сметка со улога SUPER_ADMIN.",
    accessDenied: "Оваа сметка нема администраторски дозволи.",
    signInError: "Најавата не успеа. Провери ги податоците и улогата.",
    apiError: "Не може да се поврзе со EKIPA API. Обиди се повторно.",
    invalidRequest: "Податоците не се валидни. Провери ги и обиди се повторно.",
    sessionExpired: "Сесијата истече. Најави се повторно.",
    notFound: "Корисникот или лиценцата не е пронајдена.",
    conflict: "Лиценцата не може да се измени бидејќи нејзината состојба е променета или веќе постои.",
    rateLimited: "Има премногу барања. Почекај малку и обиди се повторно.",
    language: "Јазик",
    grantedAction: "Доделена",
    licenses: "Лиценци",
    records: "Записи",
    refresh: "Освежи",
    grantTitle: "Додели или обнови лиценца",
    userId: "ID на корисникот (UUID)",
    activity: "Активност",
    activityHelp: "Користи идентификатор, на пр. football или counter-strike-2.",
    expiresAt: "Истекува на (изборно)",
    reason: "Причина за одлуката",
    grant: "Зачувај лиценца",
    granted: "Лиценцата е зачувана и евидентирана.",
    revoke: "Повлечи",
    revokeReason: "Причина за повлекување",
    revokePrompt: "Опиши ја причината за повлекување за евиденција.",
    revokeConfirm: "Потврди повлекување",
    cancel: "Откажи",
    active: "Активна",
    activeFoot: "Активни лиценци за тимови",
    expired: "Истечена",
    revoked: "Повлечена",
    events: "Историја",
    noEvents: "Нема настани.",
    empty: "Нема лиценци за прикажување.",
    loading: "Се вчитува…",
    target: "Корисник",
    grantedAt: "Доделена",
    expiry: "Истекување",
    action: "Дејство",
    actor: "Администратор",
    reasonLabel: "Причина",
    occurredAt: "Време (UTC)",
    mandatoryReason: "Причината мора да има најмалку 5 знаци.",
    adminScope: "Прва административна конзола · Лиценци за тимови",
    moderationLink: "Редица за модерација",
    securityNote: "Администраторските улоги ги доделува само овластен оператор; конзолата не може да доделува привилегии.",
  },
  en: {
    eyebrow: "EKIPA OPERATIONS",
    title: "Creator license administration",
    description: "Manage team creator licenses and review their audited history.",
    email: "Account email",
    password: "Password",
    signIn: "Sign in as administrator",
    signOut: "Sign out",
    signInTitle: "Secure sign-in",
    signInHelp: "Use an EKIPA account that already has the SUPER_ADMIN role.",
    accessDenied: "This account does not have administrator access.",
    signInError: "Sign-in failed. Check your credentials and administrator role.",
    apiError: "Could not reach the EKIPA API. Try again.",
    invalidRequest: "The submitted information is invalid. Check it and try again.",
    sessionExpired: "Your session expired. Sign in again.",
    notFound: "The user or license could not be found.",
    conflict: "The license changed or already exists and could not be updated.",
    rateLimited: "Too many requests. Wait a moment and try again.",
    language: "Language",
    grantedAction: "Granted",
    licenses: "Licenses",
    records: "Records",
    refresh: "Refresh",
    grantTitle: "Grant or renew a license",
    userId: "User ID (UUID)",
    activity: "Activity",
    activityHelp: "Use the activity slug, for example football or counter-strike-2.",
    expiresAt: "Expires at (optional)",
    reason: "Reason for this decision",
    grant: "Save license",
    granted: "License saved and audited.",
    revoke: "Revoke",
    revokeReason: "Reason for revocation",
    revokePrompt: "Provide the reason for revocation for the audit record.",
    revokeConfirm: "Confirm revocation",
    cancel: "Cancel",
    active: "Active",
    activeFoot: "Active team creator licenses",
    expired: "Expired",
    revoked: "Revoked",
    events: "Audit history",
    noEvents: "No audit events.",
    empty: "No licenses to display.",
    loading: "Loading…",
    target: "User",
    grantedAt: "Granted",
    expiry: "Expiry",
    action: "Action",
    actor: "Administrator",
    reasonLabel: "Reason",
    occurredAt: "Time (UTC)",
    mandatoryReason: "The reason must contain at least five characters.",
    adminScope: "First admin console · Team creator licenses",
    moderationLink: "Moderation queue",
    securityNote: "Administrator roles are provisioned only by an authorized operator; this console cannot grant privileges.",
  },
} satisfies Record<Locale, Record<string, string>>;

function isLicenseList(value: unknown): value is License[] {
  return Array.isArray(value) && value.every((item) =>
    item && typeof item === "object"
    && "id" in item && typeof item.id === "string"
    && "userId" in item && typeof item.userId === "string"
    && "activitySlug" in item && typeof item.activitySlug === "string"
    && "grantedAt" in item && typeof item.grantedAt === "string");
}

function isEventList(value: unknown): value is LicenseEvent[] {
  return Array.isArray(value) && value.every((item) =>
    item && typeof item === "object"
    && "id" in item && typeof item.id === "string"
    && "reason" in item && typeof item.reason === "string"
    && "action" in item && (item.action === "GRANTED" || item.action === "REVOKED"));
}

function responseError(response: Response, text: typeof copy[Locale]): string {
  const messages: Record<number, string> = {
    400: text.invalidRequest,
    401: text.sessionExpired,
    403: text.accessDenied,
    404: text.notFound,
    409: text.conflict,
    422: text.invalidRequest,
    429: text.rateLimited,
    502: text.apiError,
    503: text.apiError,
  };
  return messages[response.status] ?? text.apiError;
}

function formatTime(value: string | null, locale: Locale) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

export default function AdminPage() {
  const [locale, setLocale] = useState<Locale>("sq");
  const [licenses, setLicenses] = useState<License[]>([]);
  const [events, setEvents] = useState<Record<string, LicenseEvent[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [userId, setUserId] = useState("");
  const [activitySlug, setActivitySlug] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [reason, setReason] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const text = copy[locale];

  const loadLicenses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/licenses", { cache: "no-store" });
      if (response.status === 401) {
        setAuthenticated(false);
        setAccessDenied(false);
        setLicenses([]);
        setLoading(false);
        return;
      }
      if (response.status === 403) {
        setAuthenticated(true);
        setAccessDenied(true);
        setError(text.accessDenied);
        setLoading(false);
        return;
      }
      if (!response.ok) throw new Error(responseError(response, text));
      const result: unknown = await response.json();
      if (!isLicenseList(result)) throw new Error(text.apiError);
      setLicenses(result);
      setAuthenticated(true);
      setAccessDenied(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setLoading(false);
    }
  }, [text.accessDenied, text.apiError]);

  useEffect(() => {
    void loadLicenses();
  }, [loadLicenses]);

  const activeCount = useMemo(() => licenses.filter((license) =>
    !license.revokedAt && (!license.expiresAt || Date.parse(license.expiresAt) > Date.now())).length, [licenses]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        setLoginError(response.status === 401
          ? text.signInError
          : responseError(response, text));
        return;
      }
      setPassword("");
      await loadLicenses();
    } catch {
      setLoginError(text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userId.trim(),
          activitySlug: activitySlug.trim().toLowerCase(),
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
          reason: reason.trim(),
        }),
      });
      if (!response.ok) throw new Error(responseError(response, text));
      setUserId("");
      setActivitySlug("");
      setExpiresAt("");
      setReason("");
      setNotice(text.granted);
      await loadLicenses();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(license: License) {
    const revokeReason = window.prompt(text.revokePrompt);
    if (revokeReason === null) return;
    if (revokeReason.trim().length < 5) {
      setError(text.mandatoryReason);
      return;
    }
    if (!window.confirm(text.revokeConfirm)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/licenses/${encodeURIComponent(license.id)}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: revokeReason.trim() }),
      });
      if (!response.ok) throw new Error(responseError(response, text));
      setNotice(text.granted);
      await loadLicenses();
      if (expanded === license.id) await loadEvents(license.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    } finally {
      setBusy(false);
    }
  }

  async function loadEvents(licenseId: string) {
    setError("");
    try {
      const response = await fetch(`/api/admin/licenses/${encodeURIComponent(licenseId)}/events`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(responseError(response, text));
      const result: unknown = await response.json();
      if (!isEventList(result)) throw new Error(text.apiError);
      setEvents((current) => ({ ...current, [licenseId]: result }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.apiError);
    }
  }

  async function toggleEvents(licenseId: string) {
    if (expanded === licenseId) {
      setExpanded(null);
      return;
    }
    setExpanded(licenseId);
    if (!events[licenseId]) await loadEvents(licenseId);
  }

  async function signOut() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) setError(responseError(response, text));
      setAuthenticated(false);
      setLicenses([]);
      setEvents({});
      setExpanded(null);
      setEmail("");
      setPassword("");
    } catch {
      setError(text.apiError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="topbar">
        <a className="brand" href="/" aria-label="EKIPA">
          <span className="brand-mark">E</span>
          <span>EKIPA<span className="brand-admin"> / ADMIN</span></span>
        </a>
        <div className="top-actions">
          <a className="text-button" href="/dashboard">{getAdminOperationsCopy(locale).nav.dashboard}</a>
          <a className="text-button" href="/moderation">{text.moderationLink}</a>
          <nav className="locale-switch" aria-label={text.language}>
            {(["sq", "mk", "en"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={locale === option}
                className={locale === option ? "locale active" : "locale"}
                onClick={() => setLocale(option)}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </nav>
          {authenticated ? (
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

      {loading ? (
        <section className="panel loading-panel" role="status">{text.loading}</section>
      ) : !authenticated ? (
        <section className="panel login-panel">
          <div className="panel-heading">
            <div className="panel-icon">↗</div>
            <div>
              <h2>{text.signInTitle}</h2>
              <p>{text.signInHelp}</p>
            </div>
          </div>
          <form onSubmit={(event) => void signIn(event)} className="form-grid">
            <label>
              <span>{text.email}</span>
              <input
                autoComplete="username"
                type="email"
                required
                maxLength={320}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              <span>{text.password}</span>
              <input
                autoComplete="current-password"
                type="password"
                required
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {loginError ? <p className="error-message" role="alert">{loginError}</p> : null}
            {error ? <p className="error-message" role="alert">{error}</p> : null}
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? text.loading : text.signIn}
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </section>
      ) : accessDenied ? (
        <section className="panel denied-panel" role="alert">
          <div className="denied-icon" aria-hidden="true">!</div>
          <h2>{text.accessDenied}</h2>
          <p>{text.signInHelp}</p>
        </section>
      ) : (
        <>
          <section className="stats-row" aria-label={text.licenses}>
            <div className="stat-card">
              <span className="stat-label">{text.licenses}</span>
              <strong>{licenses.length}</strong>
              <span className="stat-foot">{text.records}</span>
            </div>
            <div className="stat-card stat-highlight">
              <span className="stat-label">{text.active}</span>
              <strong>{activeCount}</strong>
              <span className="stat-foot">{text.activeFoot}</span>
            </div>
          </section>

          <section className="panel grant-panel">
            <div className="panel-heading">
              <div className="panel-icon">+</div>
              <div>
                <h2>{text.grantTitle}</h2>
                <p>{text.securityNote}</p>
              </div>
            </div>
            <form onSubmit={(event) => void grant(event)} className="grant-form">
              <label>
                <span>{text.userId}</span>
                <input
                  required
                  inputMode="text"
                  pattern="[0-9a-fA-F-]{36}"
                  title="UUID"
                  value={userId}
                  onChange={(event) => setUserId(event.target.value)}
                />
              </label>
              <label>
                <span>{text.activity}</span>
                <input
                  required
                  maxLength={80}
                  pattern="[a-z0-9-]+"
                  value={activitySlug}
                  onChange={(event) => setActivitySlug(event.target.value)}
                />
                <small>{text.activityHelp}</small>
              </label>
              <label>
                <span>{text.expiresAt}</span>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                />
              </label>
              <label className="reason-field">
                <span>{text.reason}</span>
                <input
                  required
                  minLength={5}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <button className="primary-button grant-button" type="submit" disabled={busy}>
                {busy ? text.loading : text.grant}
                <span aria-hidden="true">→</span>
              </button>
            </form>
          </section>

          {error ? <p className="error-message page-message" role="alert">{error}</p> : null}
          {notice ? <p className="success-message page-message" role="status">{notice}</p> : null}

          <section className="licenses-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">{text.records}</p>
                <h2>{text.licenses}</h2>
              </div>
              <button type="button" className="text-button" onClick={() => void loadLicenses()}>
                ↻ <span>{text.refresh}</span>
              </button>
            </div>
            {licenses.length === 0 ? (
              <div className="panel empty-state">{text.empty}</div>
            ) : (
              <div className="license-list">
                {licenses.map((license) => {
                  const isRevoked = Boolean(license.revokedAt);
                  const isExpired = Boolean(license.expiresAt && Date.parse(license.expiresAt) <= Date.now());
                  const status = isRevoked ? text.revoked : isExpired ? text.expired : text.active;
                  return (
                    <article className="panel license-card" key={license.id}>
                      <div className="license-main">
                        <div className="license-activity">
                          <span className="activity-icon" aria-hidden="true">◎</span>
                          <div>
                            <h3>{license.activitySlug}</h3>
                            <p>{text.target}: {license.username || license.userId}</p>
                          </div>
                        </div>
                        <span className={`status-chip ${isRevoked ? "status-revoked" : isExpired ? "status-expired" : ""}`}>
                          <i aria-hidden="true" />{status}
                        </span>
                      </div>
                      <div className="license-meta">
                        <div><span>{text.grantedAt}</span><strong>{formatTime(license.grantedAt, locale)}</strong></div>
                        <div><span>{text.expiry}</span><strong>{formatTime(license.expiresAt, locale)}</strong></div>
                        <div className="uuid-field"><span>{text.userId}</span><strong title={license.userId}>{license.userId}</strong></div>
                      </div>
                      <div className="license-actions">
                        <button className="text-button" type="button" onClick={() => void toggleEvents(license.id)}>
                          {expanded === license.id ? "−" : "↗"} {text.events}
                        </button>
                        {!isRevoked && !isExpired ? (
                          <button
                            className="danger-button"
                            type="button"
                            disabled={busy}
                            onClick={() => void revoke(license)}
                          >
                            {text.revoke}
                          </button>
                        ) : null}
                      </div>
                      {expanded === license.id ? (
                        <div className="audit-panel">
                          <h4>{text.events}</h4>
                          {(events[license.id] ?? []).length === 0 ? (
                            <p className="muted">{text.noEvents}</p>
                          ) : (events[license.id] ?? []).map((entry) => (
                            <div className="audit-event" key={entry.id}>
                              <span className={`event-tag ${entry.action === "REVOKED" ? "event-revoked" : ""}`}>
                                {entry.action === "REVOKED" ? text.revoked : text.grantedAction}
                              </span>
                              <div className="event-details">
                                <p><strong>{text.actor}:</strong> <code>{entry.actorUserId}</code></p>
                                <p><strong>{text.target}:</strong> <code>{entry.targetUserId}</code> · {entry.activitySlug}</p>
                                <p><strong>{text.expiry}:</strong> {formatTime(entry.licenseExpiresAt, locale)}</p>
                                <p><strong>{text.reasonLabel}:</strong> {entry.reason}</p>
                                <p><strong>{text.occurredAt}:</strong> {formatTime(entry.occurredAt, locale)}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <footer className="footer">
        <span>{text.adminScope}</span>
        <span>EKIPA · {new Date().getUTCFullYear()}</span>
      </footer>
    </main>
  );
}
