"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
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

/** Users: find, view, suspend and restore (T07). */
export default function UsersPage() {
  return (
    <ResourceConsole<UserSummary, UserDetail>
      config={({ text, locale }) => {
        const t = text.users;
        const roles = (values: StaffRole[]) =>
          values.length === 0 ? text.none : values.map((role) => t.roleNames[role]).join(", ");
        return {
          nav: "users",
          heading: { eyebrow: t.eyebrow, title: t.title, description: t.description },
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
          columns: [
            { label: t.username, value: (user) => user.username ?? text.none },
            { label: t.displayName, value: (user) => user.displayName ?? text.none },
            { label: t.status, value: (user) => t.statuses[user.status] },
            { label: t.roles, value: (user) => roles(user.roles) },
            { label: t.openReports, value: (user) => user.openReports },
            { label: t.joined, value: (user) => formatTime(user.createdAt, locale) },
          ],
          detailTitle: (detail) => detail.user.username ?? detail.user.id,
          detailId: (detail) => detail.user.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.user.id}</code>],
            [t.displayName, detail.user.displayName ?? text.none],
            [t.email, detail.user.email ?? t.emailHidden],
            [t.status, t.statuses[detail.user.status]],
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
