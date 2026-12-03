"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
import {
  isTournamentDetail,
  isTournamentSummary,
  type TournamentDetail,
  TOURNAMENT_STATUSES,
  type TournamentStatus,
  type TournamentSummary,
} from "@/lib/operations";

/** Tournaments: view and cancel (T07). */
export default function TournamentsPage() {
  return (
    <ResourceConsole<TournamentSummary, TournamentDetail>
      config={({ text, locale }) => {
        const t = text.tournaments;
        const format = (value: string) =>
          value === "KNOCKOUT" || value === "GROUPS_KNOCKOUT" ? t.formats[value] : value;
        return {
          nav: "tournaments",
          heading: { eyebrow: t.eyebrow, title: t.title, description: t.description },
          listUrl: "/api/admin/tournaments",
          searchPlaceholder: t.searchPlaceholder,
          statuses: TOURNAMENT_STATUSES,
          statusLabel: (status) => t.statuses[status as TournamentStatus],
          secondFilter: { name: "activity", label: text.activityFilter, placeholder: text.activityPlaceholder },
          isSummary: isTournamentSummary,
          isDetail: isTournamentDetail,
          summaryId: (tournament) => tournament.id,
          columns: [
            { label: t.name, value: (tournament) => tournament.name },
            { label: t.organiser, value: (tournament) => tournament.organiserUsername ?? text.none },
            { label: t.activity, value: (tournament) => tournament.activitySlug },
            { label: t.format, value: (tournament) => format(tournament.format) },
            { label: t.teams, value: (tournament) => tournament.teamCount },
            { label: t.status, value: (tournament) => t.statuses[tournament.status] },
          ],
          detailTitle: (detail) => detail.tournament.name,
          detailId: (detail) => detail.tournament.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.tournament.id}</code>],
            [t.organiser, detail.tournament.organiserUsername ?? text.none],
            [t.activity, detail.tournament.activitySlug],
            [t.format, format(detail.tournament.format)],
            [t.status, t.statuses[detail.tournament.status]],
            [t.fixtures, t.fixturesValue.replace("{completed}", String(detail.completedFixtureCount))
              .replace("{total}", String(detail.fixtureCount))],
            [t.disputes, detail.openDisputes],
            [text.createdAt, formatTime(detail.tournament.createdAt, locale)],
            [t.cancelledAt, formatTime(detail.tournament.cancelledAt, locale)],
            [t.cancelReason, detail.cancelReason ?? text.none],
          ],
          extra: (detail) => (
            <section aria-label={t.teams}>
              <h3>{t.teams}</h3>
              {detail.teams.length === 0 ? <p className="report-meta">{t.noTeams}</p> : (
                <ul className="plain-list">
                  {detail.teams.map((team) => <li key={team.teamId}>{team.name}</li>)}
                </ul>
              )}
            </section>
          ),
          history: (detail) => detail.history,
          actions: [
            {
              key: "cancel",
              title: t.cancelTitle,
              button: t.cancel,
              path: (id) => `/api/admin/tournaments/${encodeURIComponent(id)}/cancel`,
              withDuration: false,
              available: (detail) =>
                detail.tournament.status !== "CANCELLED" && detail.tournament.status !== "COMPLETED",
              done: t.cancelled,
            },
          ],
        };
      }}
    />
  );
}
