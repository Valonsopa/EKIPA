"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
import { fill, StatusBadge, type Tone } from "@/components/ui";
import {
  isPostDetail,
  isPostSummary,
  type PostDetail,
  POST_STATUSES,
  type PostStatus,
  type PostSummary,
} from "@/lib/operations";

const STATUS_TONE: Record<PostStatus, Tone> = { OPEN: "success", CLOSED: "neutral", EXPIRED: "neutral", REMOVED: "error" };

const author = (detail: PostDetail) => (detail.post.authorUsername ? `@${detail.post.authorUsername}` : detail.post.id);

/** Content: "Looking to Play" posts, with removal (T07). */
export default function ContentPage() {
  return (
    <ResourceConsole<PostSummary, PostDetail>
      config={({ text, locale }) => {
        const t = text.content;
        const visibility = (value: string) =>
          value === "PUBLIC" || value === "FRIENDS" || value === "PRIVATE" ? t.visibilities[value] : value;
        return {
          nav: "content",
          heading: { title: t.title, description: t.description },
          listUrl: "/api/admin/content/posts",
          searchPlaceholder: t.searchPlaceholder,
          statuses: POST_STATUSES,
          statusLabel: (status) => t.statuses[status as PostStatus],
          secondFilter: { name: "activity", label: text.activityFilter, placeholder: text.activityPlaceholder },
          isSummary: isPostSummary,
          isDetail: isPostDetail,
          summaryId: (post) => post.id,
          summaryName: (post) => `${post.authorUsername ? `@${post.authorUsername}` : text.none} · ${post.activitySlug}`,
          columns: [
            { label: t.author, value: (post) => (post.authorUsername ? `@${post.authorUsername}` : text.none) },
            { label: t.activity, value: (post) => post.activitySlug },
            { label: t.message, value: (post) => post.message ?? t.noMessage },
            { label: t.status, value: (post) => <StatusBadge tone={STATUS_TONE[post.status]}>{t.statuses[post.status]}</StatusBadge> },
            { label: t.openReports, value: (post) => post.openReports, numeric: true },
            { label: text.createdAt, value: (post) => <span className="ek-mono">{formatTime(post.createdAt, locale)}</span> },
          ],
          detailTitle: (detail) => `${author(detail)} · ${detail.post.activitySlug}`,
          detailId: (detail) => detail.post.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.post.id}</code>],
            [t.author, detail.post.authorUsername ?? text.none],
            [t.message, detail.post.message ?? t.noMessage],
            [t.visibility, visibility(detail.post.visibility)],
            [t.status, <StatusBadge key="status" tone={STATUS_TONE[detail.post.status]}>{t.statuses[detail.post.status]}</StatusBadge>],
            [t.openReports, detail.post.openReports],
            [text.createdAt, formatTime(detail.post.createdAt, locale)],
            [t.expiresAt, formatTime(detail.post.expiresAt, locale)],
            [t.removedAt, formatTime(detail.post.removedAt, locale)],
          ],
          history: (detail) => detail.history,
          actions: [
            {
              key: "remove",
              title: t.removeTitle,
              button: t.remove,
              path: (id) => `/api/admin/content/posts/${encodeURIComponent(id)}/remove`,
              withDuration: false,
              available: (detail) => detail.post.status !== "REMOVED",
              done: t.removed,
              destructive: {
                title: (detail) => fill(t.removeConfirmTitle, { name: author(detail) }),
                consequence: t.removeConsequence,
                confirm: t.removeConfirm,
                name: author,
              },
            },
          ],
        };
      }}
    />
  );
}
