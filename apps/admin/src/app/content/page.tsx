"use client";

import { ResourceConsole } from "@/components/resource-console";
import { formatTime } from "@/components/admin-shell";
import {
  isPostDetail,
  isPostSummary,
  type PostDetail,
  POST_STATUSES,
  type PostStatus,
  type PostSummary,
} from "@/lib/operations";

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
          heading: { eyebrow: t.eyebrow, title: t.title, description: t.description },
          listUrl: "/api/admin/content/posts",
          searchPlaceholder: t.searchPlaceholder,
          statuses: POST_STATUSES,
          statusLabel: (status) => t.statuses[status as PostStatus],
          secondFilter: { name: "activity", label: text.activityFilter, placeholder: text.activityPlaceholder },
          isSummary: isPostSummary,
          isDetail: isPostDetail,
          summaryId: (post) => post.id,
          columns: [
            { label: t.author, value: (post) => post.authorUsername ?? text.none },
            { label: t.activity, value: (post) => post.activitySlug },
            { label: t.message, value: (post) => post.message ?? t.noMessage },
            { label: t.status, value: (post) => t.statuses[post.status] },
            { label: t.openReports, value: (post) => post.openReports },
            { label: text.createdAt, value: (post) => formatTime(post.createdAt, locale) },
          ],
          detailTitle: (detail) => `${detail.post.authorUsername ?? text.none} · ${detail.post.activitySlug}`,
          detailId: (detail) => detail.post.id,
          facts: (detail) => [
            [text.idLabel, <code key="id">{detail.post.id}</code>],
            [t.author, detail.post.authorUsername ?? text.none],
            [t.message, detail.post.message ?? t.noMessage],
            [t.visibility, visibility(detail.post.visibility)],
            [t.status, t.statuses[detail.post.status]],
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
            },
          ],
        };
      }}
    />
  );
}
