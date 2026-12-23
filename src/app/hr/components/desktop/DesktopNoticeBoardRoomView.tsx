"use client";

import React, { useMemo, useState } from "react";
import { BookOpen, CalendarPlus, CheckCircle2, DoorOpen, Edit3, Eye, Megaphone, PenSquare, Plus, Trash2, X } from "lucide-react";
import { hrApiFetch } from "@/lib/hrClientApi";
import {
  HR_BOARD_CATEGORY_LABELS,
  type HrBoardCategory,
  type HrBoardPost,
  type HrMeetingRoom,
} from "@/lib/hrStandaloneTypes";
import { HrBadge, HrField } from "../shared/HrSharedUi";
import { DesktopRegulationView } from "./DesktopRegulationView";
import type { HrDesktopViewProps } from "./DesktopAttendanceLedgerView";

const HOUR_SLOTS = [
  { start: "09:00", end: "10:00", label: "09~10" },
  { start: "10:00", end: "11:00", label: "10~11" },
  { start: "11:00", end: "12:00", label: "11~12" },
  { start: "12:00", end: "13:00", label: "12~13" },
  { start: "13:00", end: "14:00", label: "13~14" },
  { start: "14:00", end: "15:00", label: "14~15" },
  { start: "15:00", end: "16:00", label: "15~16" },
  { start: "16:00", end: "17:00", label: "16~17" },
  { start: "17:00", end: "18:00", label: "17~18" },
  { start: "18:00", end: "19:00", label: "18~19" },
];

export function DesktopNoticeBoardRoomView({
  data,
  onRefresh,
  onError,
  onNotify,
}: HrDesktopViewProps) {
  const isManagerOrAdmin =
    data.user.roleCode === "ADMIN" || data.user.roleCode === "MANAGER";

  const [subTab, setSubTab] = useState<"BOARD" | "REGULATION" | "ROOMS">("BOARD");
  const [busy, setBusy] = useState(false);

  // 서브탭 1: 사내공지·사내게시판 상태
  const [catFilter, setCatFilter] = useState<"ALL" | HrBoardCategory>("ALL");
  const [postKeyword, setPostKeyword] = useState("");
  const [selectedPostId, setSelectedPostId] = useState<number | null>(
    data.posts[0]?.id ?? null
  );

  // 공지·게시글 작성 모달 상태
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [newPostCat, setNewPostCat] = useState<HrBoardCategory>(
    isManagerOrAdmin ? "NOTICE" : "FREE"
  );
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostContent, setNewPostContent] = useState("");
  const [newPostPinned, setNewPostPinned] = useState(false);
  const [newPostReceipt, setNewPostReceipt] = useState(true);
  const [newPostAttachment, setNewPostAttachment] = useState("");

  // 서브탭 2: 회의실 추가·편집 모달 상태
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editRoomId, setEditRoomId] = useState<number>(0);
  const [roomName, setRoomName] = useState("");
  const [roomLocation, setRoomLocation] = useState("본사 4층");
  const [roomCapacity, setRoomCapacity] = useState<number>(8);
  const [roomEquipment, setRoomEquipment] = useState(
    "모니터, 화상카메라, 화이트보드"
  );
  const [roomActive, setRoomActive] = useState(true);

  // 회의실 예약 등록 모달 상태
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [bookRoomId, setBookRoomId] = useState<number>(
    data.rooms[0]?.id ?? 0
  );
  const [bookDate, setBookDate] = useState<string>(data.selectedDate);
  const [bookStart, setBookStart] = useState<string>("10:00");
  const [bookEnd, setBookEnd] = useState<string>("11:00");
  const [bookTitle, setBookTitle] = useState<string>("");
  const [bookAttendees, setBookAttendees] = useState<number>(4);

  const filteredPosts = useMemo(() => {
    const kw = postKeyword.trim().toLowerCase();
    return data.posts.filter((p) => {
      if (catFilter !== "ALL" && p.boardCategory !== catFilter) return false;
      if (kw) {
        const hay = `${p.title} ${p.content} ${p.authorName} ${p.departmentName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data.posts, catFilter, postKeyword]);

  const selectedPost: HrBoardPost | null = useMemo(() => {
    if (filteredPosts.length === 0) return null;
    return (
      filteredPosts.find((p) => p.id === selectedPostId) || filteredPosts[0]
    );
  }, [filteredPosts, selectedPostId]);

  const noticeReceiptAudit = useMemo(() => {
    const refPost =
      (selectedPost && selectedPost.boardCategory === "NOTICE"
        ? selectedPost
        : null) ||
      data.posts.find(
        (p) => p.boardCategory === "NOTICE" && p.requireReadReceipt
      ) ||
      selectedPost;

    if (!refPost) {
      const target = Math.max(1, data.directory.length);
      return { target, read: 0, unread: target };
    }
    const target = Math.max(refPost.totalTargetCount, refPost.readCount);
    const read = refPost.readCount;
    const unread = Math.max(0, target - read);
    return { target, read, unread };
  }, [selectedPost, data.posts, data.directory.length]);

  const dateBookings = useMemo(
    () =>
      data.roomBookings.filter((b) => b.bookingDate === data.selectedDate),
    [data.roomBookings, data.selectedDate]
  );

  const overlapCount = useMemo(() => {
    let overlaps = 0;
    for (let i = 0; i < dateBookings.length; i++) {
      for (let j = i + 1; j < dateBookings.length; j++) {
        const a = dateBookings[i];
        const b = dateBookings[j];
        if (
          a.roomId === b.roomId &&
          a.startTime < b.endTime &&
          a.endTime > b.startTime
        ) {
          overlaps += 1;
        }
      }
    }
    return overlaps;
  }, [dateBookings]);

  const openPostModal = () => {
    setNewPostCat(isManagerOrAdmin ? "NOTICE" : "FREE");
    setNewPostTitle("");
    setNewPostContent("");
    setNewPostPinned(isManagerOrAdmin);
    setNewPostReceipt(true);
    setNewPostAttachment("");
    setPostModalOpen(true);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostContent.trim()) {
      onError("제목과 본문 내용을 모두 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      const res = await hrApiFetch<{ success: true; id: number }>(
        "/api/hr/board",
        {
          method: "POST",
          body: JSON.stringify({
            action: "CREATE_POST",
            boardCategory: newPostCat,
            boardName: HR_BOARD_CATEGORY_LABELS[newPostCat],
            title: newPostTitle.trim(),
            content: newPostContent.trim(),
            isPinned: newPostCat === "NOTICE" ? newPostPinned : false,
            requireReadReceipt:
              newPostCat === "NOTICE" ? newPostReceipt : false,
            attachmentName: newPostAttachment.trim(),
          }),
        }
      );
      setPostModalOpen(false);
      setSelectedPostId(res.id);
      onNotify("게시글이 등록되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "게시글 등록에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRead = async (postId: number) => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/board", {
        method: "POST",
        body: JSON.stringify({
          action: "CONFIRM_READ",
          postId,
          id: postId,
        }),
      });
      onNotify("열람 확인이 기록되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "열람 확인에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/board", {
        method: "POST",
        body: JSON.stringify({
          action: "DELETE_POST",
          postId,
          id: postId,
        }),
      });
      if (selectedPostId === postId) {
        setSelectedPostId(null);
      }
      onNotify("게시글이 삭제되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "게시글 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openRoomModal = (room?: HrMeetingRoom) => {
    if (!isManagerOrAdmin) {
      onError("회의실 관리는 관리자 권한이 필요합니다.");
      return;
    }
    if (room) {
      setEditRoomId(room.id);
      setRoomName(room.name);
      setRoomLocation(room.location);
      setRoomCapacity(room.capacity);
      setRoomEquipment(room.equipment);
      setRoomActive(room.isActive);
    } else {
      setEditRoomId(0);
      setRoomName("");
      setRoomLocation("본사 4층");
      setRoomCapacity(8);
      setRoomEquipment("모니터, 화상카메라, 화이트보드");
      setRoomActive(true);
    }
    setRoomModalOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) {
      onError("회의실 명칭을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/rooms", {
        method: "POST",
        body: JSON.stringify({
          action: "SAVE_ROOM",
          id: editRoomId,
          name: roomName.trim(),
          location: roomLocation.trim(),
          capacity: Number(roomCapacity || 6),
          equipment: roomEquipment.trim(),
          isActive: roomActive,
        }),
      });
      setRoomModalOpen(false);
      onNotify("회의실 정보가 저장되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "회의실 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const openBookModal = (preset?: {
    roomId?: number;
    startTime?: string;
    endTime?: string;
  }) => {
    const activeRooms = data.rooms.filter((r) => r.isActive);
    const defaultRoom =
      preset?.roomId ?? activeRooms[0]?.id ?? data.rooms[0]?.id ?? 0;
    setBookRoomId(defaultRoom);
    setBookDate(data.selectedDate);
    setBookStart(preset?.startTime ?? "10:00");
    setBookEnd(preset?.endTime ?? "11:00");
    setBookTitle("");
    setBookAttendees(4);
    setBookModalOpen(true);
  };

  const handleBookRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookRoomId || !bookTitle.trim()) {
      onError("회의실과 회의 제목을 입력하십시오.");
      return;
    }
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/rooms", {
        method: "POST",
        body: JSON.stringify({
          action: "BOOK_ROOM",
          roomId: bookRoomId,
          bookingDate: bookDate,
          startTime: bookStart,
          endTime: bookEnd,
          title: bookTitle.trim(),
          attendeeCount: Number(bookAttendees || 2),
        }),
      });
      setBookModalOpen(false);
      onNotify("회의실 예약이 등록되었습니다.");
      await onRefresh({ date: bookDate });
    } catch (err) {
      onError(err instanceof Error ? err.message : "회의실 예약에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    setBusy(true);
    try {
      await hrApiFetch("/api/hr/rooms", {
        method: "POST",
        body: JSON.stringify({
          action: "CANCEL_BOOKING",
          id: bookingId,
          bookingId,
        }),
      });
      onNotify("회의실 예약이 취소되었습니다.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "예약 취소에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const canDeleteSelectedPost =
    selectedPost &&
    (selectedPost.authorId === data.user.id || isManagerOrAdmin);

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* 상단 탭 헤더 (사내공지·사내게시판 | 사내규정 조회·검색) */}
      <div className="hr-subbar p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("BOARD")}
          className={`hr-btn ${subTab === "BOARD" ? "hr-btn-primary" : ""}`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>사내공지·사내게시판</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("REGULATION")}
          className={`hr-btn ${subTab === "REGULATION" ? "hr-btn-primary" : ""}`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>사내규정 조회·검색</span>
        </button>
      </div>

      {subTab === "REGULATION" ? (
        <DesktopRegulationView
          data={data}
          onRefresh={onRefresh}
          onError={onError}
          onNotify={onNotify}
          mode="VIEW_ONLY"
        />
      ) : subTab === "BOARD" ? (
        <>
          {/* 1. 좌상단 필터 + 2. 우상단 게시글 작성 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="게시판 구분">
                <select
                  value={catFilter}
                  onChange={(e) =>
                    setCatFilter(e.target.value as "ALL" | HrBoardCategory)
                  }
                  className="hr-select w-36"
                >
                  <option value="ALL">전체</option>
                  <option value="NOTICE">사내공지</option>
                  <option value="FREE">자유게시판</option>
                  <option value="DEPT">부서게시판</option>
                </select>
              </HrField>

              <HrField label="검색어">
                <input
                  type="text"
                  value={postKeyword}
                  onChange={(e) => setPostKeyword(e.target.value)}
                  className="hr-input w-52"
                />
              </HrField>
            </div>

            <button
              type="button"
              onClick={openPostModal}
              className="hr-btn hr-btn-primary"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>공지·게시글 작성</span>
            </button>
          </div>

          {/* 3. 중앙 본문 마스터-디테일: 좌측 게시글 목록 | 우측 본문·열람명단 */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[430px]">
            <div className="xl:col-span-6 hr-grid-wrap">
              <table className="hr-grid">
                <thead>
                  <tr>
                    <th>조치</th>
                    <th>구분</th>
                    <th>제목</th>
                    <th>작성자</th>
                    <th>열람현황</th>
                    <th>등록일</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPosts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="text-center text-[var(--hr-ink-muted)]"
                      >
                        내용 없음
                      </td>
                    </tr>
                  ) : (
                    filteredPosts.map((post) => {
                      const isSel = selectedPost?.id === post.id;
                      return (
                        <tr
                          key={post.id}
                          onClick={() => setSelectedPostId(post.id)}
                          className={
                            isSel
                              ? "!bg-[var(--hr-primary-tint)] cursor-pointer"
                              : "cursor-pointer"
                          }
                        >
                          <td>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPostId(post.id);
                              }}
                              className={`hr-btn hr-btn-sm ${
                                isSel ? "hr-btn-primary" : ""
                              }`}
                            >
                              열람
                            </button>
                          </td>
                          <td>
                            <HrBadge
                              label={
                                HR_BOARD_CATEGORY_LABELS[post.boardCategory]
                              }
                              tone={
                                post.boardCategory === "NOTICE"
                                  ? "alert"
                                  : "neutral"
                              }
                            />
                          </td>
                          <td title={post.title}>
                            <span className="inline-flex items-center gap-1 font-bold">
                              {post.isPinned ? <span>고정</span> : null}
                              <span>{post.title}</span>
                            </span>
                          </td>
                          <td>
                            {post.authorName} · {post.departmentName}
                          </td>
                          <td className="font-mono">
                            {post.readCount}/{post.totalTargetCount}명
                          </td>
                          <td className="font-mono">
                            {post.createdAt.slice(0, 10)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 우측 게시글 본문 리더 및 열람완료 명단 */}
            <div className="xl:col-span-6 hr-panel p-4 flex flex-col justify-between gap-3">
              {!selectedPost ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--hr-ink-muted)]">
                  내용 없음
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--hr-border)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <HrBadge
                          label={
                            HR_BOARD_CATEGORY_LABELS[selectedPost.boardCategory]
                          }
                          tone={
                            selectedPost.boardCategory === "NOTICE"
                              ? "alert"
                              : "accent"
                          }
                        />
                        <span className="text-sm font-bold truncate">
                          {selectedPost.title}
                        </span>
                      </div>
                      <HrBadge
                        label={selectedPost.isReadByMe ? "열람완료" : "미열람"}
                        tone={selectedPost.isReadByMe ? "accent" : "alert"}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--hr-ink-sub)]">
                      <span className="whitespace-nowrap">
                        작성자: <strong>{selectedPost.authorName}</strong> ·{" "}
                        {selectedPost.departmentName}
                      </span>
                      <span className="font-mono whitespace-nowrap">
                        등록일시:{" "}
                        {selectedPost.createdAt.slice(0, 16).replace("T", " ")}
                      </span>
                    </div>

                    <div className="hr-subbar p-3.5 text-xs leading-relaxed whitespace-pre-wrap min-h-[140px] max-h-[220px] overflow-auto">
                      {selectedPost.content}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="hr-label flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            열람완료 명단 ({selectedPost.readCount} /{" "}
                            {selectedPost.totalTargetCount}명)
                          </span>
                        </span>
                      </div>

                      <div className="hr-subbar p-2.5 flex flex-wrap gap-1.5 max-h-28 overflow-auto text-xs">
                        {selectedPost.readers &&
                        selectedPost.readers.length > 0 ? (
                          selectedPost.readers.map((rd) => (
                            <span
                              key={rd.employeeId}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--hr-border-strong)] bg-[var(--hr-bg-panel)] whitespace-nowrap"
                            >
                              <strong>{rd.employeeName}</strong>
                              <span className="text-[var(--hr-ink-muted)]">
                                {rd.departmentName} · {rd.readAt.slice(5, 16).replace("T", " ")}
                              </span>
                            </span>
                          ))
                        ) : (
                          <span className="text-[var(--hr-ink-muted)]">
                            누적 열람 확인 인원: {selectedPost.readCount}명
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--hr-border)] flex items-center justify-between gap-2">
                    <div>
                      {canDeleteSelectedPost ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleDeletePost(selectedPost.id)
                          }
                          className="hr-btn hr-btn-danger hr-btn-sm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>게시글 삭제</span>
                        </button>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={busy || selectedPost.isReadByMe}
                      onClick={() => void handleConfirmRead(selectedPost.id)}
                      className="hr-btn hr-btn-primary hr-btn-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {selectedPost.isReadByMe ? "열람 확인됨" : "열람 확인"}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 4. 우하단 대차대조 감사 바 */}
          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              필독공지 대상 {noticeReceiptAudit.target}명 = 열람완료{" "}
              {noticeReceiptAudit.read}명 + 미열람 {noticeReceiptAudit.unread}명
            </div>

            {selectedPost && !selectedPost.isReadByMe ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmRead(selectedPost.id)}
                className="hr-btn hr-btn-success"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>열람 확인</span>
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          {/* 서브탭 2: 회의실 예약관리 */}
          <div className="hr-panel p-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <HrField label="예약 조회일자">
                <input
                  type="date"
                  value={data.selectedDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      void onRefresh({ date: e.target.value });
                    }
                  }}
                  className="hr-input w-40"
                />
              </HrField>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isManagerOrAdmin ? (
                <button
                  type="button"
                  onClick={() => openRoomModal()}
                  className="hr-btn"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>회의실 추가</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => openBookModal()}
                className="hr-btn hr-btn-primary"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>예약 등록</span>
              </button>
            </div>
          </div>

          {/* 회의실 시간대 배정표 (09:00 ~ 19:00) */}
          <div className="hr-grid-wrap">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th>조치</th>
                  <th>회의실 · 위치 · 정원</th>
                  {HOUR_SLOTS.map((slot) => (
                    <th key={slot.start} className="text-center font-mono">
                      {slot.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rooms.map((room) => (
                  <tr key={room.id}>
                    <td>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!room.isActive}
                          onClick={() => openBookModal({ roomId: room.id })}
                          className="hr-btn hr-btn-primary hr-btn-sm"
                        >
                          예약
                        </button>
                        {isManagerOrAdmin ? (
                          <button
                            type="button"
                            onClick={() => openRoomModal(room)}
                            className="hr-btn hr-btn-sm"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold">{room.name}</span>
                        <span className="text-[11px] text-[var(--hr-ink-muted)]">
                          {room.location} · {room.capacity}인
                        </span>
                      </div>
                    </td>
                    {HOUR_SLOTS.map((slot) => {
                      const matched = dateBookings.find(
                        (b) =>
                          b.roomId === room.id &&
                          b.startTime < slot.end &&
                          b.endTime > slot.start
                      );
                      return (
                        <td
                          key={slot.start}
                          className={`text-center ${
                            matched ? "bg-[var(--hr-primary-tint)]" : ""
                          }`}
                        >
                          {matched ? (
                            <span
                              title={`${matched.startTime}~${matched.endTime} ${matched.title} · ${matched.employeeName}`}
                              className="text-[11px] font-bold text-[var(--hr-accent)]"
                            >
                              {matched.employeeName}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!room.isActive}
                              onClick={() =>
                                openBookModal({
                                  roomId: room.id,
                                  startTime: slot.start,
                                  endTime: slot.end,
                                })
                              }
                              className="text-[11px] text-[var(--hr-ink-muted)] hover:text-[var(--hr-primary)] font-bold"
                            >
                              가능
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 일자별 예약 기록 그리드 (최좌측 예약취소 조치 컬럼) */}
          <div className="hr-grid-wrap flex-1 min-h-[220px]">
            <table className="hr-grid">
              <thead>
                <tr>
                  <th>조치</th>
                  <th>회의실</th>
                  <th>예약일자</th>
                  <th>시간대</th>
                  <th>회의 제목</th>
                  <th>예약자</th>
                  <th>소속 부서</th>
                  <th>참석인원</th>
                </tr>
              </thead>
              <tbody>
                {dateBookings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="text-center text-[var(--hr-ink-muted)]"
                    >
                      내용 없음
                    </td>
                  </tr>
                ) : (
                  dateBookings.map((bk) => {
                    const canCancel =
                      bk.employeeId === data.user.id || isManagerOrAdmin;
                    return (
                      <tr key={bk.id}>
                        <td>
                          {canCancel ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancelBooking(bk.id)}
                              className="hr-btn hr-btn-danger hr-btn-sm"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>예약취소</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-[var(--hr-ink-muted)]">
                              확정
                            </span>
                          )}
                        </td>
                        <td className="font-bold">{bk.roomName}</td>
                        <td className="font-mono">{bk.bookingDate}</td>
                        <td className="font-mono font-bold">
                          {bk.startTime} ~ {bk.endTime}
                        </td>
                        <td className="font-bold">{bk.title}</td>
                        <td>{bk.employeeName}</td>
                        <td>{bk.departmentName}</td>
                        <td className="font-mono">{bk.attendeeCount}명</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 4. 우하단 대차대조 감사 바 */}
          <div className="hr-audit-bar">
            <div className="whitespace-nowrap">
              등록 회의실 {data.rooms.length}실 = 사용중{" "}
              {data.rooms.filter((r) => r.isActive).length}실 + 미사용{" "}
              {data.rooms.filter((r) => !r.isActive).length}실 | 금일 예약{" "}
              {dateBookings.length}건 · 시간 중복 {overlapCount}건
            </div>

            <button
              type="button"
              onClick={() => openBookModal()}
              className="hr-btn hr-btn-primary"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>회의실 예약 등록</span>
            </button>
          </div>
        </>
      )}

      {/* 공지·게시글 작성 모달 */}
      {postModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleCreatePost}
            className="hr-panel w-full max-w-xl p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                공지·게시글 작성
              </span>
              <button
                type="button"
                onClick={() => setPostModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <HrField label="게시판 구분" required>
                <select
                  value={newPostCat}
                  onChange={(e) =>
                    setNewPostCat(e.target.value as HrBoardCategory)
                  }
                  className="hr-select w-full"
                >
                  {isManagerOrAdmin ? (
                    <option value="NOTICE">사내공지</option>
                  ) : null}
                  <option value="FREE">자유게시판</option>
                  <option value="DEPT">부서게시판</option>
                </select>
              </HrField>

              <HrField label="상단 고정">
                <select
                  value={newPostPinned ? "YES" : "NO"}
                  onChange={(e) => setNewPostPinned(e.target.value === "YES")}
                  disabled={!isManagerOrAdmin || newPostCat !== "NOTICE"}
                  className="hr-select w-full"
                >
                  <option value="NO">일반 게시</option>
                  <option value="YES">상단 고정</option>
                </select>
              </HrField>

              <HrField label="열람확인 집계">
                <select
                  value={newPostReceipt ? "YES" : "NO"}
                  onChange={(e) => setNewPostReceipt(e.target.value === "YES")}
                  disabled={newPostCat !== "NOTICE"}
                  className="hr-select w-full"
                >
                  <option value="YES">필독 열람집계</option>
                  <option value="NO">미집계</option>
                </select>
              </HrField>
            </div>

            <HrField label="제목" required>
              <input
                type="text"
                value={newPostTitle}
                onChange={(e) => setNewPostTitle(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <HrField label="본문 내용" required>
              <textarea
                rows={6}
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                className="hr-textarea w-full"
              />
            </HrField>

            <HrField label="첨부 문서명">
              <input
                type="text"
                value={newPostAttachment}
                onChange={(e) => setNewPostAttachment(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setPostModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                게시글 등록
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 회의실 추가·편집 모달 */}
      {roomModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleSaveRoom}
            className="hr-panel w-full max-w-md p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                {editRoomId > 0 ? "회의실 정보 편집" : "신규 회의실 등록"}
              </span>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <HrField label="회의실 명칭" required>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="grid grid-cols-2 gap-3">
              <HrField label="위치" required>
                <input
                  type="text"
                  value={roomLocation}
                  onChange={(e) => setRoomLocation(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="수용 정원 명" required>
                <input
                  type="number"
                  min={1}
                  value={roomCapacity}
                  onChange={(e) => setRoomCapacity(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>
            </div>

            <HrField label="보유 장비">
              <input
                type="text"
                value={roomEquipment}
                onChange={(e) => setRoomEquipment(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <HrField label="사용상태">
              <select
                value={roomActive ? "ACTIVE" : "INACTIVE"}
                onChange={(e) => setRoomActive(e.target.value === "ACTIVE")}
                className="hr-select w-full"
              >
                <option value="ACTIVE">사용중</option>
                <option value="INACTIVE">사용중지</option>
              </select>
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                회의실 저장
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 회의실 예약 등록 모달 */}
      {bookModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 hr-overlay"
        >
          <form
            onSubmit={handleBookRoom}
            className="hr-panel w-full max-w-md p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hr-border)]">
              <span className="text-sm font-bold whitespace-nowrap">
                회의실 예약 등록
              </span>
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="hr-btn hr-btn-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <HrField label="회의실 선택" required>
              <select
                value={bookRoomId}
                onChange={(e) => setBookRoomId(Number(e.target.value))}
                className="hr-select w-full"
              >
                {data.rooms
                  .filter((r) => r.isActive)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.location} · {r.capacity}인
                    </option>
                  ))}
              </select>
            </HrField>

            <div className="grid grid-cols-2 gap-3">
              <HrField label="예약일자" required>
                <input
                  type="date"
                  value={bookDate}
                  onChange={(e) => setBookDate(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="참석인원 명" required>
                <input
                  type="number"
                  min={1}
                  value={bookAttendees}
                  onChange={(e) => setBookAttendees(Number(e.target.value))}
                  className="hr-input w-full font-mono"
                />
              </HrField>

              <HrField label="시작시각" required>
                <input
                  type="time"
                  value={bookStart}
                  onChange={(e) => setBookStart(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>

              <HrField label="종료시각" required>
                <input
                  type="time"
                  value={bookEnd}
                  onChange={(e) => setBookEnd(e.target.value)}
                  className="hr-input w-full"
                />
              </HrField>
            </div>

            <HrField label="회의 제목" required>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                className="hr-input w-full"
              />
            </HrField>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hr-border)]">
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="hr-btn"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={busy}
                className="hr-btn hr-btn-primary"
              >
                예약 확정
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default DesktopNoticeBoardRoomView;
