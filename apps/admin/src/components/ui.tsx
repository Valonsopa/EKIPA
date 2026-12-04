"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

/**
 * Small building blocks of the admin site (docs/design/brand-and-ui.md section 11): labelled fields, status
 * badges with words, banners, empty / error / loading states and the typed confirmation dialog for
 * destructive actions. Styles live in src/app/globals.css (`ek-*` classes on the --ek-* tokens).
 */

/** Replaces {placeholders} in translated text. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

export type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

type FieldProps = {
  label: string;
  help?: string;
  error?: string;
  className?: string;
  children: (control: ControlProps) => ReactNode;
};

/** A visible label tied to its control, with optional helper text and an inline error. */
export function Field({ label, help, error, className, children }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(" ");
  return (
    <div className={className ? `ek-field ${className}` : "ek-field"}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {help ? <p id={helpId} className="ek-help">{help}</p> : null}
      {error ? <p id={errorId} className="ek-field-error" role="alert">{error}</p> : null}
    </div>
  );
}

export type Tone = "success" | "warning" | "error" | "info" | "neutral" | "live" | "confirmed";

/** A status always carries its word; the colour only repeats it. */
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`ek-badge ek-badge--${tone}`}>{children}</span>;
}

type BannerProps = {
  tone: "success" | "error" | "warning" | "info";
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
};

/** An inline message at the top of the content: errors are alerts, confirmations are polite status updates. */
export function Banner({ tone, title, children, action, onDismiss, dismissLabel }: BannerProps) {
  return (
    <div className={`ek-banner ek-banner--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <div className="ek-stack-sm">
        {title ? <p className="ek-banner-title">{title}</p> : null}
        {children ? <p>{children}</p> : null}
        {action}
      </div>
      {onDismiss && dismissLabel ? (
        <button type="button" className="ek-button ek-button--tertiary" onClick={onDismiss}>{dismissLabel}</button>
      ) : null}
    </div>
  );
}

type StateProps = { title: string; body?: string; action?: ReactNode; level?: 2 | 3 };

/** Shown where the list would be when there is nothing to show. Left-aligned, says what to do next. */
export function EmptyState({ title, body, action, level = 2 }: StateProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className="ek-state">
      <Heading>{title}</Heading>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  );
}

type ErrorStateProps = { title: string; body: string; retryLabel: string; onRetry: () => void; level?: 2 | 3 };

/** A section that failed to load: the translated reason and a way to try again. Never a raw server message. */
export function ErrorState({ title, body, retryLabel, onRetry, level = 2 }: ErrorStateProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className="ek-state ek-state--error" role="alert">
      <Heading>{title}</Heading>
      <p>{body}</p>
      <button type="button" className="ek-button" onClick={onRetry}>{retryLabel}</button>
    </div>
  );
}

/** Placeholder rows while a table loads (shown after 300 ms so fast answers do not flash). */
export function TableSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" aria-live="polite" className="ek-table-wrap" aria-busy="true">
      <span className="ek-visually-hidden">{label}</span>
      {visible ? Array.from({ length: rows }, (_, index) => (
        <div key={index} className="ek-skeleton-row" aria-hidden="true">
          <span className="ek-skeleton-bar" />
          <span className="ek-skeleton-bar" />
          <span className="ek-skeleton-bar" />
        </div>
      )) : null}
    </div>
  );
}

export type ConfirmCopy = { confirmType: string; confirmHint: string; goBack: string; working: string };

type ConfirmDialogProps = {
  title: string;
  consequence: string;
  /** The username or name the person has to type before the action unlocks. */
  confirmName: string;
  confirmLabel: string;
  copy: ConfirmCopy;
  busy: boolean;
  error?: string;
  /** Extra fields (reason, duration) owned by the caller. */
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * The confirmation for ban, delete, cancel and revoke: states the consequence, asks for a typed confirmation
 * of the name, keeps focus inside, closes on Escape and returns focus to the button that opened it.
 */
export function ConfirmDialog({
  title, consequence, confirmName, confirmLabel, copy, busy, error, children, onCancel, onConfirm,
}: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === confirmName;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.querySelector<HTMLElement>("input, textarea, select")?.focus();
    return () => opener?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (!busy) onCancel();
      return;
    }
    if (event.key !== "Tab" || !dialog.current) return;
    const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>(
      "input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])",
    ));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="ek-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <div ref={dialog} className="ek-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={bodyId} onKeyDown={onKeyDown}>
        <form className="ek-stack" onSubmit={(event) => { event.preventDefault(); if (matches && !busy) onConfirm(); }}>
          <h2 id={titleId}>{title}</h2>
          <p id={bodyId}>{consequence}</p>
          {children}
          <Field label={fill(copy.confirmType, { name: confirmName })} help={matches ? undefined : copy.confirmHint}>
            {(control) => (
              <input {...control} className="ek-input ek-mono" value={typed} autoComplete="off" spellCheck={false}
                onChange={(event) => setTyped(event.target.value)} />
            )}
          </Field>
          {error ? <p className="ek-field-error" role="alert">{error}</p> : null}
          <div className="ek-button-row">
            <button type="button" className="ek-button" onClick={onCancel} disabled={busy}>{copy.goBack}</button>
            <button type="submit" className="ek-button ek-button--danger" disabled={!matches || busy}
              title={matches ? undefined : copy.confirmHint} aria-busy={busy || undefined}>
              {busy ? copy.working : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
