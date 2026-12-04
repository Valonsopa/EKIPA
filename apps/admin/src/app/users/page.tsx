"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
import { fill, StatusBadge, type Tone } from "@/components/ui";
import {
  isUserDetail,
  isUserSummary,
  STAFF_ROLES,
  type StaffRole,
  type UserDetail,
  USER_STATUSES,
  type UserStatus,
  type UserSummary,
} from "@/lib/operations";

/** What a staff member types to confirm a suspension: the username, or the id of an account without one. */
const confirmName = (detail: UserDetail) => (detail.user.username ? `@${detail.user.username}` : detail.user.id);

const STATUS_TONE: Record<UserStatus, Tone> = { ACTIVE: "success", MUTED: "warning", SUSPENDED: "error", DELETED: "neutral" };

/** Users: find, view, suspend and restore (T07), and a shortcut to grant a team licence. */
export default function UsersPage() {
  return (
    <ResourceConsole<UserSummary, UserDetail>
      config={({ text, locale }) => {
        const t = text.users;
        const roles = (values: StaffRole[]) =>
          values.length === 0 ? text.none : values.map((role) => t.roleNames[role]).join(", ");
        return {
          nav: "users",
          heading: { title: t.title, description: t.description },
          listUrl: "/api/admin/users",
          searchPlaceholder: t.searchPlaceholder,
          statuses: USER_STATUSES,
          statusLabel: (status) => t.statuses[status as UserStatus],
          secondFilter: {
            name: "role",
            label: t.roleFilter,
            options: STAFF_ROLES,
            optionLabel: (role) => t.roleNames[role as StaffRole],
            allLabel: t.allRoles,
          },
          isSummary: isUserSummary,
          isDetail: isUserDetail,
          summaryId: (user) => user.id,
          summaryName: (user) => (user.username ? `@${user.username}` : user.id),
          columns: [
            { label: t.username, value: (user) => (user.username ? `@${user.username}` : text.none) },
            { label: t.displayName, value: (user) => user.displayName ?? text.none },
            { label: t.status, value: (user) => <StatusBadge tone={STATUS_TONE[user.status]}>{t.statuses[user.status]}</StatusBadge> },
            { label: t.roles, value: (user) => roles(user.roles) },
            { label: t.openReports, value: (user) => user.openReports, numeric: true },
            { label: t.joined, value: (user) => <span className="ek-mono">{formatTime(user.createdAt, locale)}</span> },
          ],
          detailTitle: (detail) => (detail.user.username ? `@${detail.user.username}` : detail.user.id),
          detailId: (detail) => detail.user.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.user.id}</code>],
            [t.displayName, detail.user.displayName ?? text.none],
            [t.email, detail.user.email ?? t.emailHidden],
            [t.status, <StatusBadge key="status" tone={STATUS_TONE[detail.user.status]}>{t.statuses[detail.user.status]}</StatusBadge>],
            [t.roles, roles(detail.user.roles)],
            [t.suspendedUntil, formatTime(detail.user.suspendedUntil, locale)],
            [t.mutedUntil, formatTime(detail.user.mutedUntil, locale)],
            [t.openReports, detail.user.openReports],
            [t.city, detail.city ?? text.none],
            [t.locale, detail.locale ?? text.none],
            [t.activities, detail.activities.length === 0 ? text.none : detail.activities.join(", ")],
            [t.matchesOrganised, detail.matchesOrganised],
            [t.teamsOwned, detail.teamsOwned],
            [t.reportsFiled, detail.reportsFiled],
            [t.joined, formatTime(detail.user.createdAt, locale)],
            [t.deletionScheduledFor, formatTime(detail.deletionScheduledFor, locale)],
            [t.deletedAt, formatTime(detail.user.deletedAt, locale)],
          ],
          links: (detail) => (detail.user.status === "DELETED" ? null : (
            <a className="ek-button" href={`/?user=${encodeURIComponent(detail.user.id)}`}>{t.grantLicense}</a>
          )),
          history: (detail) => detail.history,
          actions: [
            {
              key: "suspend",
              title: t.suspendTitle,
              button: t.suspend,
              path: (id) => `/api/admin/users/${encodeURIComponent(id)}/suspend`,
              withDuration: true,
              available: (detail) => detail.user.status === "ACTIVE" || detail.user.status === "MUTED",
              done: t.suspended,
              destructive: {
                title: (detail) => fill(t.suspendConfirmTitle, { name: confirmName(detail) }),
                consequence: t.suspendConsequence,
                confirm: t.suspendConfirm,
                name: confirmName,
                undoable: true,
              },
            },
            {
              key: "restore",
              title: t.restoreTitle,
              button: t.restore,
              path: (id) => `/api/admin/users/${encodeURIComponent(id)}/restore`,
              withDuration: false,
              available: (detail) => detail.user.suspendedUntil !== null || detail.user.mutedUntil !== null,
              done: t.restored,
            },
          ],
        };
      }}
    />
  );
}
