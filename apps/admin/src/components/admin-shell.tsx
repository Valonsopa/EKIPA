"use client";

import { FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { type AdminOperationsCopy, getAdminOperationsCopy, type Locale } from "@ekipa/i18n";
import { formatTime } from "../lib/format";
import { Banner, Field, fill, StatusBadge, TableSkeleton } from "./ui";

/**
 * The frame every admin page shares: a 232 px left navigation, a 56 px top bar with the environment, the
 * language and the signed-in staff member, and the page title with at most one primary action. It also owns
 * staff sign-in, the "no access" state and the helpers that turn API answers into page state and translated
 * errors (never the server's own text).
 */

export type Access = "loading" | "signedOut" | "denied" | "ready";
export type NavKey = "dashboard" | "users" | "content" | "matches" | "tournaments" | "moderation" | "licenses";
export type Environment = "local" | "staging" | "production";

const LOCALES: Locale[] = ["sq", "mk", "en"];
const LOCALE_STORAGE_KEY = "ekipa.admin.locale";
const NAV: { key: NavKey; href: string }[] = [
  { key: "dashboard", href: "/dashboard" },
  { key: "users", href: "/users" },
  { key: "content", href: "/content" },
  { key: "matches", href: "/matches" },
  { key: "tournaments", href: "/tournaments" },
  { key: "moderation", href: "/moderation" },
  { key: "licenses", href: "/" },
];

export { formatTime };

/** Which environment the site runs in, from its host name: a STAGING badge must be impossible to miss. */
export function environmentOf(hostname: string): Environment {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost")
    || host.endsWith(".test") || host === "") return "local";
  if (/(^|[.-])(staging|stage|preview|qa|dev|test)[.-]/.test(host)) return "staging";
  return "production";
}

/** Translated text for a failed request (the API's English detail is never shown). */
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

/** An error whose message is already translated, plus the HTTP status so pages can pick a more specific text. */
export class AdminRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null) {
    super(message);
  }
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return body && typeof body === "object" && "code" in body && typeof body.code === "string" ? body.code : null;
  } catch {
    return null;
  }
}

export type AdminSession = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  text: AdminOperationsCopy;
  access: Access;
  setAccess: (access: Access) => void;
  /** GET JSON. Signed out (401) or no staff role (403) switch the page state and give null. */
  load: (url: string) => Promise<unknown | null>;
  /** POST JSON. A refusal throws an AdminRequestError with translated text; a 401 also signs the page out. */
  send: (url: string, payload?: unknown) => Promise<unknown>;
};

export function useAdminSession(): AdminSession {
  const [locale, setLocaleState] = useState<Locale>("sq");
  const [access, setAccess] = useState<Access>("loading");
  const text = getAdminOperationsCopy(locale);

  // The saved language is read after the first render, so server and browser render the same first frame.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === "sq" || saved === "mk" || saved === "en") setLocaleState(saved);
    } catch {
      // Storage can be blocked; the language then lasts for this visit only.
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // See above.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const load = useCallback(async (url: string): Promise<unknown | null> => {
    let response: Response;
    try {
      response = await fetch(url, { cache: "no-store" });
    } catch {
      setAccess("ready");
      throw new AdminRequestError(text.apiError, 0, null);
    }
    if (response.status === 401) {
      setAccess("signedOut");
      return null;
    }
    if (response.status === 403) {
      setAccess("denied");
      return null;
    }
    // Any other answer shows the page, so a failure is reported in it instead of an endless "loading".
    setAccess("ready");
    if (!response.ok) {
      throw new AdminRequestError(failureText(response.status, text), response.status, await errorCode(response));
    }
    return response.json();
  }, [text]);

  const send = useCallback(async (url: string, payload?: unknown): Promise<unknown> => {
    let response: Response;
    try {
      response = await fetch(url, payload === undefined ? { method: "POST" } : {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new AdminRequestError(text.apiError, 0, null);
    }
    if (response.status === 401) setAccess("signedOut");
    if (!response.ok) {
      throw new AdminRequestError(failureText(response.status, text), response.status, await errorCode(response));
    }
    return response.json();
  }, [text]);

  return useMemo(() => ({ locale, setLocale, text, access, setAccess, load, send }),
    [locale, setLocale, text, access, load, send]);
}

/** Translated text of anything a page caught. */
export function messageOf(caught: unknown, text: AdminOperationsCopy): string {
  return caught instanceof Error && caught.message ? caught.message : text.apiError;
}

function LocaleSwitch({ session }: { session: AdminSession }) {
  const { text, locale, setLocale } = session;
  return (
    <div className="ek-locale" role="group" aria-label={text.language}>
      {LOCALES.map((option) => (
        <button key={option} type="button" lang={option} aria-pressed={locale === option}
          onClick={() => setLocale(option)}>
          {text.shell.localeNames[option]}
        </button>
      ))}
    </div>
  );
}

function Wordmark({ text }: { text: AdminOperationsCopy }) {
  return (
    <a className="ek-wordmark" href="/dashboard">
      <strong>EKIPA</strong>
      <span>{text.shell.product}</span>
    </a>
  );
}

type FrameProps = {
  session: AdminSession;
  current: NavKey;
  title: string;
  description?: string;
  /** The page's single primary action (or none). */
  primaryAction?: ReactNode;
  /** Text for an account that is signed in but may not use this page. */
  deniedText?: string;
  /** Called after a successful sign-in, to load the page's data. */
  onSignedIn: () => void;
  children: ReactNode;
};

export function AdminFrame({
  session, current, title, description, primaryAction, deniedText, onSignedIn, children,
}: FrameProps) {
  const { text, access, setAccess } = session;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [environment, setEnvironment] = useState<Environment | null>(null);
  const [staffName, setStaffName] = useState<string | null>(null);

  useEffect(() => {
    setEnvironment(environmentOf(window.location.hostname));
  }, []);

  // WCAG 2.4.2: every page has its own title, so the tab and the screen reader announcement say where you are.
  const signedOut = access === "signedOut";
  useEffect(() => {
    document.title = `${signedOut ? text.signInTitle : title} · ${text.shell.product}`;
  }, [signedOut, text.signInTitle, text.shell.product, title]);

  useEffect(() => {
    if (access !== "ready" && access !== "denied") {
      setStaffName(null);
      return;
    }
    let active = true;
    fetch("/api/admin/me", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() as Promise<unknown> : null))
      .then((body) => {
        if (active && body && typeof body === "object" && "username" in body && typeof body.username === "string") {
          setStaffName(`@${body.username}`);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [access]);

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
      // A player account can sign in but has no staff role: refuse here, before any admin screen is shown.
      // The dashboard is open to MODERATOR and SUPER_ADMIN only, so a 403 from it means "not staff".
      const staffCheck = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (staffCheck.status === 403) {
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } catch {
          // The refusal below stands even if the session could not be cleared.
        }
        setError(text.accessDenied);
        return;
      }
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

  if (access === "signedOut") {
    return (
      <main className="ek-signin">
        <div className="ek-signin-top">
          <Wordmark text={text} />
          <LocaleSwitch session={session} />
        </div>
        <section className="ek-panel ek-signin-card ek-stack" aria-labelledby="sign-in-title">
          <div className="ek-stack-sm">
            <h1 id="sign-in-title">{text.signInTitle}</h1>
            <p className="ek-muted">{text.signInHelp}</p>
          </div>
          <form onSubmit={(event) => void signIn(event)} className="ek-stack" noValidate={false}>
            <Field label={text.email}>
              {(control) => (
                <input {...control} className="ek-input" type="email" value={email} autoComplete="username" required
                  maxLength={320} onChange={(event) => setEmail(event.target.value)} />
              )}
            </Field>
            <Field label={text.password}>
              {(control) => (
                <input {...control} className="ek-input" type="password" value={password}
                  autoComplete="current-password" required maxLength={72}
                  onChange={(event) => setPassword(event.target.value)} />
              )}
            </Field>
            {error ? <p className="ek-field-error" role="alert">{error}</p> : null}
            <button className="ek-button ek-button--primary" type="submit" disabled={busy} aria-busy={busy || undefined}>
              {busy ? text.loading : text.signIn}
            </button>
          </form>
          <p className="ek-help">{text.securityNote}</p>
        </section>
      </main>
    );
  }

  return (
    <div className="ek-app">
      <a className="ek-skip-link" href="#main">{text.shell.skipToContent}</a>
      <aside className="ek-sidebar">
        <Wordmark text={text} />
        <nav className="ek-nav" aria-label={text.navLabel}>
          <ul>
            {NAV.map((item) => (
              <li key={item.key}>
                <a href={item.href} aria-current={item.key === current ? "page" : undefined}>{text.nav[item.key]}</a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="ek-main-column">
        <header className="ek-topbar">
          <div className="ek-topbar-env">
            {environment ? (
              <span>
                <span className="ek-visually-hidden">{text.shell.environmentLabel}: </span>
                <StatusBadge tone={environment === "production" ? "neutral" : "warning"}>
                  {text.shell.environments[environment]}
                </StatusBadge>
              </span>
            ) : null}
          </div>
          <LocaleSwitch session={session} />
          {staffName ? <span className="ek-topbar-user">{fill(text.shell.signedInAs, { name: staffName })}</span> : null}
          {access === "ready" || access === "denied" ? (
            <button type="button" className="ek-button" onClick={() => void signOut()} disabled={busy}>
              {text.signOut}
            </button>
          ) : null}
        </header>
        <main id="main" className="ek-content" tabIndex={-1}>
          <div className="ek-page-header">
            <div>
              <h1>{title}</h1>
              {description ? <p>{description}</p> : null}
            </div>
            {access === "ready" && primaryAction ? <div className="ek-page-actions">{primaryAction}</div> : null}
          </div>

          {access === "loading" ? <TableSkeleton label={text.loading} /> : null}

          {access === "denied" ? (
            <Banner tone="error" title={deniedText ?? text.accessDenied}>{text.securityNote}</Banner>
          ) : null}

          {access === "ready" ? (
            <>
              {children}
              <p className="ek-footnote ek-help">{text.securityNote}</p>
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
