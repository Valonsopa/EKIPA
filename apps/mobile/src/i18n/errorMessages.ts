import type { getCopy } from "@ekipa/i18n";
import { ApiError } from "../api";

type Copy = ReturnType<typeof getCopy>;

/** Stable server error codes (see ErrorProblem in packages/contracts/openapi.yaml). */
export type ApiErrorCode =
  | "EMAIL_NOT_CONFIGURED"
  | "SMS_NOT_CONFIGURED"
  | "SMS_RATE_LIMITED"
  | "PHONE_CODE_INVALID";

const MESSAGE_KEYS: Record<ApiErrorCode, keyof Copy> = {
  EMAIL_NOT_CONFIGURED: "emailUnavailable",
  SMS_NOT_CONFIGURED: "smsUnavailable",
  SMS_RATE_LIMITED: "smsRateLimited",
  PHONE_CODE_INVALID: "phoneCodeInvalid",
};

function isApiErrorCode(code: string): code is ApiErrorCode {
  return Object.prototype.hasOwnProperty.call(MESSAGE_KEYS, code);
}

/**
 * Turns a failed request into translated text. The server sends a stable `code`, never
 * translated text; unknown errors fall back to the given translated message.
 */
export function errorMessage(reason: unknown, copy: Copy, fallback: string): string {
  if (reason instanceof ApiError && reason.code && isApiErrorCode(reason.code)) {
    const message = copy[MESSAGE_KEYS[reason.code]];
    if (typeof message === "string") return message;
  }
  return fallback;
}
