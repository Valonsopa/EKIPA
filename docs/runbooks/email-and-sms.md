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
