"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type {
  HrBoardCategory,
  HrBootstrapPayload,
} from "@/lib/hrStandaloneTypes";
import { HR_BOARD_CATEGORY_LABELS } from "@/lib/hrStandaloneTypes";
import { hrApiFetch } from "@/lib/hrClientApi";
import { HrBadge, HrField, HrMobileSelect } from "../shared/HrSharedUi";

export interface MobileBoardTabProps {
  data: HrBootstrapPayload;
  onRefresh: (opts?: { ym?: string; date?: string }) => Promise<void>;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
}

const BOARD_TABS: Array<{ key: "NOTICE" | "FREE" | "DEPT"; label: string }> = [
  { key: "NOTICE", label: "사내공지" },
  { key: "FREE", label: "자유게시판" },
  { key: "DEPT", label: "부서게시판" },
];

export function MobileBoardTab({
  data,
  onRefresh,
  onError,
  onNotify,
}: MobileBoardTabProps) {
  const canWriteNotice =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [activeCat, setActiveCat] = useState<"NOTICE" | "FREE" | "DEPT">("NOTICE");
  const [expandedPostId, setExpandedPostId] = useState<number | null>(null);
  const [confirmingPostId, setConfirmingPostId] = useState<number | null>(null);

  const [composeOpen, setComposeOpen] = useState(false);
  const [postCategory, setPostCategory] = useState<HrBoardCategory>(
    canWriteNotice ? "NOTICE" : "FREE"
  );
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [requireReadReceipt, setRequireReadReceipt] = useState(true);
  const [submittingPost, setSubmittingPost] = useState(false);

  const unreadNoticeCount = useMemo(
    () =>
      data.posts.filter((p) => p.boardCategory === "NOTICE" && !p.isReadByMe)
        .length,
    [data.posts]
  );

  const filteredPosts = useMemo(() => {
    const list = data.posts.filter((p) => p.boardCategory === activeCat);
    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [data.posts, activeCat]);

  const handleOpenCompose = () => {
    if (!composeOpen) {
      if (activeCat === "NOTICE" && !canWriteNotice) {
        setPostCategory("FREE");
      } else {
        setPostCategory(activeCat);
      }
    }
    setComposeOpen((v) => !v);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingPost) return;
    if (!postTitle.trim()) {
      onError("게시글 제목을 입력하십시오.");
      return;
    }
    if (!postContent.trim()) {
      onError("게시글 내용을 입력하십시오.");
      return;
    }

    setSubmittingPost(true);
    try {
      await hrApiFetch("/api/hr/board", {
        method: "POST",
        body: JSON.stringify({
          action: "CREATE_POST",
          boardCategory: postCategory,
          boardName: HR_BOARD_CATEGORY_LABELS[postCategory],
          title: postTitle.trim(),
          content: postContent.trim(),
          isPinned: postCategory === "NOTICE" ? isPinned : false,
          requireReadReceipt:
            postCategory === "NOTICE" ? requireReadReceipt : false,
        }),
      });
      await onRefresh();
      setPostTitle("");
      setPostContent("");
      setComposeOpen(false);
      if (
        postCategory === "NOTICE" ||
        postCategory === "FREE" ||
        postCategory === "DEPT"
      ) {
        setActiveCat(postCategory);
      }
      onNotify("게시글 등록 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleConfirmRead = async (postId: number) => {
    if (confirmingPostId !== null) return;
    setConfirmingPostId(postId);
    try {
      await hrApiFetch("/api/hr/board", {
        method: "POST",
        body: JSON.stringify({
          action: "CONFIRM_READ",
          postId,
          id: postId,
        }),
      });
      await onRefresh();
      onNotify("열람 확인 처리 완료");
    } catch (err) {
      onError(err instanceof Error ? err.message : "요청 처리 실패");
    } finally {
      setConfirmingPostId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="py-2.5 border-b border-[var(--hr-line)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {BOARD_TABS.map((tab) => {
            const showUnread = tab.key === "NOTICE" && unreadNoticeCount > 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveCat(tab.key)}
                className={`h-11 px-3 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs border-b ${ activeCat === tab.key ? "border-[var(--hr-accent)] text-[var(--hr-accent)] font-bold" : "border-transparent text-[var(--hr-muted)]" }`}
              >
                <span>{tab.label}</span>
                {showUnread ? (
                  <span className="text-[11px] font-bold text-[var(--hr-alert)] whitespace-nowrap shrink-0">
                    {unreadNoticeCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleOpenCompose}
          className="hr-btn hr-btn-sm"
        >
          <span>{composeOpen ? "작성 닫기" : "게시글 작성"}</span>
        </button>
      </section>

      {composeOpen ? (
        <form onSubmit={handleCreatePost} className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5 pb-2 border-b border-[var(--hr-border)] text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            <span>신규 게시글 등록</span>
          </div>

          <HrField label="게시판 구분" required>
            <HrMobileSelect
              title="게시판 구분 선택"
              value={postCategory}
              onChange={(val) => setPostCategory(val as HrBoardCategory)}
              options={[
                ...(canWriteNotice ? [{ value: "NOTICE", label: "사내공지" }] : []),
                { value: "FREE", label: "자유게시판" },
                { value: "DEPT", label: "부서게시판" },
              ]}
            />
          </HrField>

          {postCategory === "NOTICE" && canWriteNotice ? (
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 font-bold text-[var(--hr-ink-sub)] whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>상단 고정</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-bold text-[var(--hr-ink-sub)] whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={requireReadReceipt}
                  onChange={(e) => setRequireReadReceipt(e.target.checked)}
                />
                <span>열람확인 대상</span>
              </label>
            </div>
          ) : null}

          <HrField label="제목" required>
            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="게시글 제목 입력"
              className="hr-input w-full"
            />
          </HrField>

          <HrField label="내용" required>
            <textarea
              rows={4}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="게시글 본문 입력"
              className="hr-textarea w-full"
            />
          </HrField>

          <button
            type="submit"
            disabled={submittingPost}
            className="hr-btn hr-btn-primary w-full"
          >
            <span>{submittingPost ? "등록 처리중" : "게시글 등록"}</span>
          </button>
        </form>
      ) : null}

      <section className="py-3 border-b border-[var(--hr-line)] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--hr-border)]">
          <span className="text-xs font-bold text-[var(--hr-ink)] whitespace-nowrap">
            {HR_BOARD_CATEGORY_LABELS[activeCat]} 목록 · {filteredPosts.length}건
          </span>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--hr-ink-muted)]">
            등록된 게시글이 없습니다.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--hr-border)]">
            {filteredPosts.map((post) => {
              const isExpanded = expandedPostId === post.id;
              const isNotice = post.boardCategory === "NOTICE";
              return (
                <div key={post.id} className="py-2.5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPostId((prev) =>
                        prev === post.id ? null : post.id
                      )
                    }
                    className="w-full text-left flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {post.isPinned ? (
                          <span className="text-[11px] text-[var(--hr-accent)] whitespace-nowrap shrink-0">고정</span>
                        ) : null}
                        <span className="text-xs font-bold text-[var(--hr-ink)] truncate">
                          {post.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isNotice ? (
                          <HrBadge
                            label={post.isReadByMe ? "열람완료" : "미열람"}
                            tone={post.isReadByMe ? "success" : "warning"}
                          />
                        ) : null}
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-[var(--hr-ink-muted)] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--hr-ink-muted)] shrink-0" />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--hr-ink-sub)]">
                      <span className="whitespace-nowrap">
                        {post.authorName} · {post.departmentName} ·{" "}
                        {post.createdAt.slice(0, 10)}
                      </span>
                      {isNotice ? (
                        <span className="inline-flex items-center gap-1 font-bold whitespace-nowrap shrink-0">
                          <span>
                            {post.readCount} / {post.totalTargetCount}명
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </button>

                  {isExpanded ? (
                    <div className="pt-2.5 border-t border-[var(--hr-border)] flex flex-col gap-2.5 text-xs">
                      <div className="whitespace-pre-wrap leading-relaxed text-[var(--hr-ink)]">
                        {post.content}
                      </div>

                      {isNotice ? (
                        <div className="pt-2 border-t border-[var(--hr-border)] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--hr-ink-sub)] whitespace-nowrap">
                            열람현황: {post.readCount} / {post.totalTargetCount}명
                          </span>
                          <button
                            type="button"
                            disabled={
                              post.isReadByMe || confirmingPostId === post.id
                            }
                            onClick={() => handleConfirmRead(post.id)}
                            className={`hr-btn hr-btn-sm ${
                              post.isReadByMe ? "" : "hr-btn-primary"
                            }`}
                          >
                            <span>
                              {post.isReadByMe
                                ? "열람완료"
                                : confirmingPostId === post.id
                                ? "처리중"
                                : "열람 확인"}
                            </span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
