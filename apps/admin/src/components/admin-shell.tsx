"use client";

import { FormEvent, type ReactNode, useCallback, useMemo, useState } from "react";
import { type AdminOperationsCopy, getAdminOperationsCopy, type Locale } from "@ekipa/i18n";

/**
 * The frame every admin operations page shares (T07): navigation, language switch, staff sign-in, the
 * "no access" panel and the helpers that turn API answers into session state and translated errors.
 */

export type Access = "loading" | "signedOut" | "denied" | "ready";
export type NavKey = "dashboard" | "users" | "content" | "matches" | "tournaments";

const LOCALES: Locale[] = ["sq", "mk", "en"];
const NAV: { key: NavKey | "moderation" | "licenses"; href: string }[] = [
  { key: "dashboard", href: "/dashboard" },
  { key: "users", href: "/users" },
  { key: "content", href: "/content" },
  { key: "matches", href: "/matches" },
  { key: "tournaments", href: "/tournaments" },
  { key: "moderation", href: "/moderation" },
  { key: "licenses", href: "/" },
];

export function formatTime(value: string | null | undefined, locale: Locale): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date);
}

/** Translated text for a failed write or detail request (the API's English detail is never shown). */
export function failureText(status: number, text: AdminOperationsCopy): string {
  const byStatus: Record<number, string> = {
    400: text.invalidRequest,
    401: text.sessionExpired,
    403: text.actionForbidden,
    404: text.notFound,
    409: text.conflict,
    422: text.invalidRequest,
    429: text.rateLimited,
  };
  return byStatus[status] ?? text.apiError;
}

export type AdminSession = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  text: AdminOperationsCopy;
  access: Access;
  setAccess: (access: Access) => void;
  /** GET JSON. Signed out (401) or no staff role (403) switch the page state and give null. */
  load: (url: string) => Promise<unknown | null>;
  /** POST JSON. A refusal throws an Error with translated text; a 401 also signs the page out. */
  send: (url: string, payload: unknown) => Promise<unknown>;
};

export function useAdminSession(): AdminSession {
  const [locale, setLocale] = useState<Locale>("sq");
  const [access, setAccess] = useState<Access>("loading");
  const text = getAdminOperationsCopy(locale);

  const load = useCallback(async (url: string): Promise<unknown | null> => {
    let response: Response;
    try {
      response = await fetch(url, { cache: "no-store" });
    } catch {
      setAccess("ready");
      throw new Error(text.apiError);
    }
    if (response.status === 401) {
      setAccess("signedOut");
      return null;
    }
    if (response.status === 403) {
      setAccess("denied");
      return null;
    }
    // Any other answer shows the page, so an API failure is reported in it instead of an endless "loading".
    setAccess("ready");
    if (!response.ok) throw new Error(failureText(response.status, text));
    return response.json();
  }, [text]);

  const send = useCallback(async (url: string, payload: unknown): Promise<unknown> => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status === 401) setAccess("signedOut");
    if (!response.ok) throw new Error(failureText(response.status, text));
    return response.json();
  }, [text]);

  return useMemo(() => ({ locale, setLocale, text, access, setAccess, load, send }),
    [locale, text, access, load, send]);
}

type FrameProps = {
  session: AdminSession;
  current: NavKey;
  heading: { eyebrow: string; title: string; description: string };
  /** Called after a successful sign-in, to load the page's data. */
  onSignedIn: () => void;
  children: ReactNode;
};

export function AdminFrame({ session, current, heading, onSignedIn, children }: FrameProps) {
  const { text, access, setAccess, locale, setLocale } = session;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
        setError(response.status === 401 ? text.signInError : failureText(response.status, text));
        return;
      }
      setPassword("");
      onSignedIn();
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
      setBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/dashboard" aria-label="EKIPA">
          <span className="brand-mark">E</span>
          <span>EKIPA<span className="brand-admin"> / ADMIN</span></span>
        </a>
        <div className="top-actions">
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
      <nav className="admin-nav" aria-label={text.navLabel}>
        {NAV.map((item) => (
          <a
            key={item.key}
            href={item.href}
            className={item.key === current ? "admin-nav-link active" : "admin-nav-link"}
            aria-current={item.key === current ? "page" : undefined}
          >
            {text.nav[item.key]}
          </a>
        ))}
      </nav>

      <section className="intro">
        <p className="eyebrow"><span className="eyebrow-dot" />{heading.eyebrow}</p>
        <h1>{heading.title}</h1>
        <p className="intro-copy">{heading.description}</p>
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
          {children}
          <p className="report-meta page-message">{text.securityNote}</p>
        </>
      ) : null}
    </main>
  );
}
