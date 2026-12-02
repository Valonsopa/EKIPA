# Email and SMS configuration

## Email

Set `APP_MAIL_PROVIDER=smtp` to enable SMTP. The default `disabled` value fails closed.

- `SMTP_HOST`: SMTP server host.
- `SMTP_PORT`: SMTP port, default `587`.
- `SMTP_USERNAME`: SMTP account username.
- `SMTP_PASSWORD`: SMTP account password.
- `SMTP_AUTH`: enable SMTP authentication, default `true`.
- `SMTP_STARTTLS`: enable STARTTLS, default `true`.
- `APP_MAIL_FROM`: sender address, default `no-reply@ekipa.local`.

Use `APP_MAIL_PROVIDER=logging` only in a development environment. It logs verification codes and must not be used in production.

## SMS

Set `APP_SMS_PROVIDER=logging` only for local development. The default `disabled` value fails closed with HTTP 503.

The logging adapter is a development switch, not a live provider. A real SMS provider requires a separate credentialed integration and approved sender configuration; no credentials are stored in this repository.

### Phone code limits (PROPOSED)

- A code expires 10 minutes after it is sent.
- A code allows 5 guesses; after that even the correct code is rejected until a new code is requested.
- A new code for the same phone can be requested once per minute; a new code resets the guess count.

## Error codes

Error responses are problem documents (`application/problem+json`) with a stable `code` field. The app shows a translated message for each code; the server never sends translated text.

| HTTP | `code` | When |
| --- | --- | --- |
| 503 | `EMAIL_NOT_CONFIGURED` | Registration or password reset while `APP_MAIL_PROVIDER` is `disabled` (production profile). |
| 503 | `SMS_NOT_CONFIGURED` | `POST /v1/auth/phone/start` while `APP_SMS_PROVIDER` is `disabled` (the default). |
| 429 | `SMS_RATE_LIMITED` | A code was sent to the same phone less than one minute ago. |
| 400 | `PHONE_CODE_INVALID` | Wrong, expired, already used or locked phone code. |
