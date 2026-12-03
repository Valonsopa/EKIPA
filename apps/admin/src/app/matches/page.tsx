"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
import {
  isMatchDetail,
  isMatchSummary,
  type MatchDetail,
  MATCH_STATUSES,
  type MatchStatus,
  type MatchSummary,
} from "@/lib/operations";

/** Casual matches: view and cancel (T07). */
export default function MatchesPage() {
  return (
    <ResourceConsole<MatchSummary, MatchDetail>
      config={({ text, locale }) => {
        const t = text.matches;
        const players = (match: MatchSummary) =>
          t.playersValue.replace("{count}", String(match.participantCount)).replace("{max}", String(match.maxPlayers));
        return {
          nav: "matches",
          heading: { eyebrow: t.eyebrow, title: t.title, description: t.description },
          listUrl: "/api/admin/matches",
          searchPlaceholder: t.searchPlaceholder,
          statuses: MATCH_STATUSES,
          statusLabel: (status) => t.statuses[status as MatchStatus],
          secondFilter: { name: "activity", label: text.activityFilter, placeholder: text.activityPlaceholder },
          isSummary: isMatchSummary,
          isDetail: isMatchDetail,
          summaryId: (match) => match.id,
          columns: [
            { label: t.matchTitle, value: (match) => match.title },
            { label: t.organiser, value: (match) => match.ownerUsername ?? text.none },
            { label: t.activity, value: (match) => match.activitySlug },
            { label: t.startsAt, value: (match) => formatTime(match.startAt, locale) },
            { label: t.players, value: players },
            { label: t.status, value: (match) => t.statuses[match.status] },
          ],
          detailTitle: (detail) => detail.match.title,
          detailId: (detail) => detail.match.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.match.id}</code>],
            [t.organiser, detail.match.ownerUsername ?? text.none],
            [t.activity, detail.match.activitySlug],
            [t.status, t.statuses[detail.match.status]],
            [t.startsAt, formatTime(detail.match.startAt, locale)],
            [t.endsAt, formatTime(detail.match.endAt, locale)],
            [t.players, players(detail.match)],
            [t.waitlist, detail.waitlistCount],
            [t.openReports, detail.match.openReports],
            [t.details, detail.description ?? text.none],
          ],
          extra: (detail) => (
            <section aria-label={t.participants}>
              <h3>{t.participants}</h3>
              {detail.participants.length === 0 ? <p className="report-meta">{t.noParticipants}</p> : (
                <ul className="plain-list">
                  {detail.participants.map((participant) => (
                    <li key={participant.userId}>
                      {participant.username ?? participant.userId} · {formatTime(participant.joinedAt, locale)}
                    </li>
                  ))}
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
              path: (id) => `/api/admin/matches/${encodeURIComponent(id)}/cancel`,
              withDuration: false,
              available: (detail) => detail.match.status !== "CANCELLED" && Date.parse(detail.match.endAt) > Date.now(),
              done: t.cancelled,
            },
          ],
        };
      }}
    />
  );
}
