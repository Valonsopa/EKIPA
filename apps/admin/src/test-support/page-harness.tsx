import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Test helpers for the admin pages (jsdom): renders a page against a fake API behind fetch and drives it the way
 * a person would, by labels and button text. Not a test file itself (Jest only collects *.test.ts(x)).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export type Call = { url: string; method: string; body: unknown };
export type Answer = { status: number; body?: unknown };
export type Route = (call: Call) => Answer | undefined;

export type Harness = {
  calls: Call[];
  /** Routes are tried in order; the first one that answers wins. Unknown requests get a 500. */
  routes: Route[];
  container: HTMLDivElement;
  render: (page: ReactElement) => Promise<void>;
  text: () => string;
  button: (label: string) => HTMLButtonElement;
  hasButton: (label: string) => boolean;
  click: (element: HTMLElement) => Promise<void>;
  field: (label: string) => HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  type: (label: string, value: string) => Promise<void>;
  /** The open confirmation dialog, if any. */
  dialog: () => HTMLElement | null;
  /** Text of every role="alert" element. */
  alerts: () => string[];
  key: (element: HTMLElement, key: string) => Promise<void>;
  submit: (label: string) => Promise<void>;
  lastCall: (method: string, prefix: string) => Call | undefined;
  cleanup: () => Promise<void>;
};

/** Answers {@code method} requests whose URL starts with {@code prefix}. */
export function on(method: string, prefix: string, answer: Answer | ((call: Call) => Answer)): Route {
  return (call) => (call.method === method && call.url.startsWith(prefix)
    ? (typeof answer === "function" ? answer(call) : answer)
    : undefined);
}

/** Answers {@code method} requests whose URL is exactly {@code url}, or exactly {@code url} plus a query. */
export function onPath(method: string, url: string, answer: Answer | ((call: Call) => Answer)): Route {
  return (call) => (call.method === method && (call.url === url || call.url.startsWith(`${url}?`))
    ? (typeof answer === "function" ? answer(call) : answer)
    : undefined);
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

export function createHarness(): Harness {
  // The page remembers the chosen language in localStorage; every test starts from the default (Albanian).
  window.localStorage.clear();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const harness: Harness = {
    calls: [],
    routes: [],
    container,
    async render(page) {
      await act(async () => {
        root.render(page);
      });
      await flush();
    },
    text: () => container.textContent ?? "",
    button(label) {
      const found = Array.from(container.querySelectorAll("button")).find((node) => node.textContent === label);
      if (!found) throw new Error(`No button "${label}" in: ${container.textContent}`);
      return found;
    },
    hasButton: (label) => Array.from(container.querySelectorAll("button")).some((node) => node.textContent === label),
    async click(element) {
      await act(async () => {
        element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await flush();
    },
    field(label) {
      // A visible <label for> tied to its control: the way a screen reader finds the field.
      const match = Array.from(container.querySelectorAll("label")).find((node) => node.textContent === label);
      const control = match?.htmlFor ? document.getElementById(match.htmlFor) : match?.querySelector("input, textarea, select");
      if (!control) throw new Error(`No field "${label}" in: ${container.textContent}`);
      return control as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    },
    dialog: () => container.querySelector<HTMLElement>('[role="dialog"]'),
    alerts: () => Array.from(container.querySelectorAll('[role="alert"]')).map((node) => node.textContent ?? ""),
    async key(element, key) {
      await act(async () => {
        element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
      await flush();
    },
    async type(label, value) {
      const element = harness.field(label);
      const prototype = element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      await act(async () => {
        Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
        element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
      });
    },
    async submit(label) {
      await harness.click(harness.button(label));
    },
    lastCall: (method, prefix) => [...harness.calls].reverse()
      .find((call) => call.method === method && call.url.startsWith(prefix)),
    async cleanup() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    harness.calls.push(call);
    const answer = harness.routes.map((route) => route(call)).find((found) => found !== undefined)
      ?? { status: 500, body: { status: 500 } };
    return {
      ok: answer.status >= 200 && answer.status < 300,
      status: answer.status,
      json: async () => answer.body,
    } as Response;
  }) as typeof fetch;
  return harness;
}

/** An audit entry as the API returns it. */
export function auditEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: "99999999-9999-4999-8999-999999999999",
    source: "ADMIN",
    action: "USER_RESTORED",
    actorUserId: "44444444-4444-4444-8444-444444444444",
    actorUsername: "mod_ana",
    subjectType: "USER",
    subjectId: "11111111-1111-4111-8111-111111111111",
    targetUserId: "11111111-1111-4111-8111-111111111111",
    reason: "Appeal accepted by phone",
    sanctionEndsAt: null,
    occurredAt: "2026-12-02T10:00:00Z",
    ...overrides,
  };
}
