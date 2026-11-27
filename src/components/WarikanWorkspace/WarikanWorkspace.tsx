import React, { useEffect, useMemo, useState } from "react";
import {
  calculateSettlements,
  EVENT_SELECT_CHANNEL,
  type EventData,
  FIXED_MEMBERS,
  loadEventsFromStorage,
  type Member,
  type PaymentItem,
  PELICAN_IMG_URL,
  saveEventsToStorage,
  STORAGE_KEY,
} from "../../lib/warikan";
import type { SelectEventDetail } from "./../EventSelector/EventSelector";
import styles from "./WarikanWorkspace.module.css";

export default function WarikanWorkspace() {
  const [events, setEvents] = useState<EventData[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [isNewMode, setIsNewMode] = useState<boolean>(false);
  const [pendingNewEventName, setPendingNewEventName] = useState<string>("");

  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"simple" | "detail">("simple");

  const [simplePayer, setSimplePayer] = useState<string>(FIXED_MEMBERS[0]);
  const [simpleSelected, setSimpleSelected] = useState<string[]>([...FIXED_MEMBERS]);
  const [simpleTitle, setSimpleTitle] = useState<string>("");
  const [simpleAmount, setSimpleAmount] = useState<string>("");

  const [detailPayer, setDetailPayer] = useState<string>(FIXED_MEMBERS[0]);
  const [detailTitle, setDetailTitle] = useState<string>("");
  const [detailCosts, setDetailCosts] = useState<Record<string, string>>({
    川上: "",
    石川: "",
    齋藤: "",
  });

  const [isRenameModalOpen, setIsRenameModalOpen] = useState<boolean>(false);
  const [renameInput, setRenameInput] = useState<string>("");
  const [isDeleteEventModalOpen, setIsDeleteEventModalOpen] = useState<boolean>(false);
  const [deleteTargetPaymentId, setDeleteTargetPaymentId] = useState<string | null>(null);

  const applyEvents = (nextEvents: EventData[], nextSelectedId?: string, nextIsNew?: boolean) => {
    setEvents(nextEvents);
    saveEventsToStorage(nextEvents);

    const resolvedNew = nextIsNew ?? nextEvents.length === 0;
    const resolvedId = resolvedNew
      ? ""
      : nextSelectedId && nextEvents.some((e) => e.id === nextSelectedId)
        ? nextSelectedId
        : nextEvents[0]?.id || "";

    setIsNewMode(resolvedNew);
    setSelectedEventId(resolvedId);

    window.dispatchEvent(
      new CustomEvent<SelectEventDetail>(EVENT_SELECT_CHANNEL, {
        detail: {
          eventId: resolvedId,
          isNewMode: resolvedNew,
          newEventName: resolvedNew ? pendingNewEventName : "",
        },
      })
    );
  };

  useEffect(() => {
    const initial = loadEventsFromStorage();
    setEvents(initial);
    if (initial.length > 0) {
      setSelectedEventId(initial[0].id);
      setIsNewMode(false);
    } else {
      setIsNewMode(true);
    }

    const onSelectEvent = (e: Event) => {
      const custom = e as CustomEvent<SelectEventDetail>;
      if (!custom.detail) return;
      setEvents(loadEventsFromStorage());
      setIsNewMode(custom.detail.isNewMode);
      setSelectedEventId(custom.detail.eventId);
      setPendingNewEventName(custom.detail.newEventName);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setEvents(loadEventsFromStorage());
      }
    };

    window.addEventListener(EVENT_SELECT_CHANNEL, onSelectEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT_SELECT_CHANNEL, onSelectEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const currentEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const settlements = useMemo(() => {
    if (!currentEvent) return [];
    return calculateSettlements(currentEvent.payments, currentEvent.settlementStatus);
  }, [currentEvent]);

  const detailTotal = useMemo(
    () => Object.values(detailCosts).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [detailCosts]
  );

  const displayedPayments = useMemo(() => {
    if (!currentEvent) return [];
    return [...currentEvent.payments].reverse();
  }, [currentEvent]);

  const resetFormFields = () => {
    setEditingPaymentId(null);
    setActiveTab("simple");
    setSimplePayer(FIXED_MEMBERS[0]);
    setSimpleSelected([...FIXED_MEMBERS]);
    setSimpleTitle("");
    setSimpleAmount("");
    setDetailPayer(FIXED_MEMBERS[0]);
    setDetailTitle("");
    setDetailCosts({ 川上: "", 石川: "", 齋藤: "" });
  };

  const openCreateModal = () => {
    resetFormFields();
    setIsFormModalOpen(true);
  };

  const openEditModal = (item: PaymentItem) => {
    setEditingPaymentId(item.id);
    if (item.details && Object.keys(item.details).length > 0) {
      setActiveTab("detail");
      setDetailPayer(item.payer);
      setDetailTitle(item.title);
      const nextCosts: Record<string, string> = { 川上: "", 石川: "", 齋藤: "" };
      for (const m of FIXED_MEMBERS) {
        if (item.details[m]) nextCosts[m] = String(item.details[m]);
      }
      setDetailCosts(nextCosts);
    } else {
      setActiveTab("simple");
      setSimplePayer(item.payer);
      setSimpleTitle(item.title);
      setSimpleAmount(String(item.amount));
      setSimpleSelected(item.participants.length > 0 ? item.participants : [...FIXED_MEMBERS]);
    }
    setIsFormModalOpen(true);
  };

  const toggleSimpleMember = (member: Member) => {
    setSimpleSelected((prev) =>
      prev.includes(member) ? prev.filter((m) => m !== member) : [...prev, member]
    );
  };

  const handleSavePayment = () => {
    let targetEventId = selectedEventId;
    let updatedEvents = [...events];

    if (isNewMode) {
      const trimmed = pendingNewEventName.trim();
      if (!trimmed) {
        alert("イベント名を入力してください");
        return;
      }
      const created: EventData = {
        id: `ev-${Date.now()}`,
        name: trimmed,
        isCompleted: false,
        payments: [],
        settlementStatus: {},
      };
      updatedEvents = [created, ...updatedEvents];
      targetEventId = created.id;
    }

    let payer = "";
    let title = "";
    let totalAmount = 0;
    let participants: string[] = [];
    let details: Record<string, number> | undefined = undefined;

    if (activeTab === "simple") {
      payer = simplePayer;
      title = simpleTitle.trim() || "立て替え";
      totalAmount = Number(simpleAmount);
      participants = [...simpleSelected];

      if (!payer || !totalAmount || totalAmount <= 0 || participants.length === 0) {
        alert("入力項目を確認してください");
        return;
      }
    } else {
      payer = detailPayer;
      title = detailTitle.trim() || "立て替え";
      const obj: Record<string, number> = {};
      const selected: string[] = [];
      let sum = 0;

      for (const m of FIXED_MEMBERS) {
        const cost = Number(detailCosts[m]) || 0;
        if (cost > 0) {
          obj[m] = cost;
          selected.push(m);
          sum += cost;
        }
      }

      totalAmount = sum;
      participants = selected;
      details = obj;

      if (!payer || totalAmount <= 0) {
        alert("金額を入力してください");
        return;
      }
    }

    updatedEvents = updatedEvents.map((ev) => {
      if (ev.id !== targetEventId) return ev;

      const nextPayments: PaymentItem[] = editingPaymentId
        ? ev.payments.map((p) =>
            p.id === editingPaymentId
              ? { ...p, payer, title, amount: totalAmount, participants, details }
              : p
          )
        : [
            ...ev.payments,
            {
              id: `pay-${Date.now()}`,
              payer,
              title,
              amount: totalAmount,
              participants,
              details,
            },
          ];

      return { ...ev, payments: nextPayments };
    });

    setPendingNewEventName("");
    setIsFormModalOpen(false);
    resetFormFields();
    applyEvents(updatedEvents, targetEventId, false);
  };

  const openRenameModal = () => {
    if (!currentEvent || isNewMode) return;
    setRenameInput(currentEvent.name);
    setIsRenameModalOpen(true);
  };

  const handleRenameEvent = () => {
    const trimmed = renameInput.trim();
    if (!currentEvent || !trimmed || trimmed === currentEvent.name) {
      setIsRenameModalOpen(false);
      return;
    }
    const nextEvents = events.map((ev) =>
      ev.id === currentEvent.id ? { ...ev, name: trimmed } : ev
    );
    setIsRenameModalOpen(false);
    applyEvents(nextEvents, currentEvent.id, false);
  };

  const handleDeleteEvent = () => {
    if (!currentEvent || isNewMode) return;
    const remaining = events.filter((ev) => ev.id !== currentEvent.id);
    setIsDeleteEventModalOpen(false);
    applyEvents(remaining, remaining[0]?.id, remaining.length === 0);
  };

  const handleDeletePayment = () => {
    if (!currentEvent || !deleteTargetPaymentId) return;
    const nextEvents = events.map((ev) =>
      ev.id === currentEvent.id
        ? { ...ev, payments: ev.payments.filter((p) => p.id !== deleteTargetPaymentId) }
        : ev
    );
    setDeleteTargetPaymentId(null);
    applyEvents(nextEvents, currentEvent.id, false);
  };

  const handleToggleSettlement = (from: string, to: string, amount: number, checked: boolean) => {
    if (!currentEvent || currentEvent.isCompleted) return;
    const key = `${from}-${to}-${amount}`;
    const nextEvents = events.map((ev) =>
      ev.id === currentEvent.id
        ? { ...ev, settlementStatus: { ...ev.settlementStatus, [key]: checked } }
        : ev
    );
    applyEvents(nextEvents, currentEvent.id, false);
  };

  const handleSetEventCompletion = (completed: boolean) => {
    if (!currentEvent) return;
    const nextEvents = events.map((ev) =>
      ev.id === currentEvent.id ? { ...ev, isCompleted: completed } : ev
    );
    applyEvents(nextEvents, currentEvent.id, false);
  };

  return (
    <div>
      {(!currentEvent || !currentEvent.isCompleted) && (
        <button type="button" className={styles.btnPrimary} onClick={openCreateModal}>
          ＋ 立て替えを追加
        </button>
      )}

      {currentEvent && (
        <div>
          {currentEvent.isCompleted ? (
            <>
              <div className={styles.completedBanner}>🎉 このイベントは精算完了しています</div>
              <button
                type="button"
                className={styles.btnReopen}
                onClick={() => handleSetEventCompletion(false)}
              >
                🔄 精算を再開する（未精算に戻す）
              </button>
            </>
          ) : (
            currentEvent.payments.length > 0 && (
              <button
                type="button"
                className={styles.btnComplete}
                onClick={() => handleSetEventCompletion(true)}
              >
                ✅ このイベントを精算完了にする
              </button>
            )
          )}
        </div>
      )}

      <div className={styles.sectionTitle}>精算方法（送金リスト）</div>
      {settlements.length === 0 ? (
        <p className={styles.emptyText}>精算の必要はありません。</p>
      ) : (
        settlements.map((s, idx) => (
          <div
            key={`${s.from}-${s.to}-${s.amount}-${idx}`}
            className={`${styles.settleCard} ${s.isCompleted ? styles.settleCompleted : ""}`}
          >
            <label className={styles.settleLabel}>
              <input
                type="checkbox"
                className={styles.settleCheckbox}
                checked={s.isCompleted}
                disabled={Boolean(currentEvent?.isCompleted)}
                onChange={(e) => handleToggleSettlement(s.from, s.to, s.amount, e.target.checked)}
              />
              <span className={styles.settleText}>
                <strong>{s.from}</strong> ➔ <strong>{s.to}</strong> へ{" "}
                <strong>¥{s.amount.toLocaleString()}</strong> 送金
              </span>
            </label>
          </div>
        ))
      )}

      <div className={styles.sectionTitle}>みんなの立て替え</div>
      {displayedPayments.length === 0 ? (
        <p className={styles.emptyText}>まだ立て替えデータがありません。</p>
      ) : (
        displayedPayments.map((p) => (
          <div key={p.id} className={styles.card}>
            <div>
              <div className={styles.cardTitleRow}>
                <span className={styles.cardTitle}>{p.title}</span>
                {!currentEvent?.isCompleted && (
                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className={styles.btnEditItem}
                      onClick={() => openEditModal(p)}
                      title="編集"
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      className={styles.btnDeleteItem}
                      onClick={() => setDeleteTargetPaymentId(p.id)}
                      title="削除"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>
              <div className={styles.cardSub}>{p.payer} が立て替え</div>
              <div className={styles.badgeGroup}>
                {p.participants.map((name, i) => (
                  <div key={`${p.id}-${name}-${i}`} className={styles.badge}>
                    {name.substring(0, 1)}
                  </div>
                ))}
              </div>
            </div>
            <div className={styles.cardAmount}>¥{p.amount.toLocaleString()}</div>
          </div>
        ))
      )}

      {currentEvent && !isNewMode && (
        <div className={styles.eventManagementArea}>
          <div className={styles.eventManagementTitle}>⚙️ 現在のイベントの管理</div>
          <button type="button" className={styles.btnManageRename} onClick={openRenameModal}>
            ✏️ イベント名を変更する
          </button>
          <button
            type="button"
            className={styles.btnManageDelete}
            onClick={() => setIsDeleteEventModalOpen(true)}
          >
            🗑️ イベントを削除する
          </button>
        </div>
      )}

      {isFormModalOpen && (
        <div className={styles.modal}>
          <div className={styles.modalContent}>
            <div className={`app-header ${styles.modalHeader}`}>
              <div className={`logo-title ${styles.modalLogoTitle}`}>
                <img src={PELICAN_IMG_URL} alt="ペリカン" className={styles.modalPelicanImg} />
                ワリカンくん
              </div>
            </div>

            <div className={styles.tabContainer}>
              <div
                className={`${styles.tab} ${activeTab === "simple" ? styles.tabActive : ""}`}
                onClick={() => setActiveTab("simple")}
              >
                <span className={styles.tabBadge}>おすすめ</span>かんたん入力
              </div>
              <div
                className={`${styles.tab} ${activeTab === "detail" ? styles.tabActive : ""}`}
                onClick={() => setActiveTab("detail")}
              >
                こだわり入力
              </div>
            </div>

            {activeTab === "simple" ? (
              <div className={styles.sentenceBlock}>
                <select
                  className={styles.inlineSelect}
                  value={simplePayer}
                  onChange={(e) => setSimplePayer(e.target.value)}
                >
                  {FIXED_MEMBERS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>{" "}
                <strong>が</strong>

                <div className={styles.checkboxGroup}>
                  {FIXED_MEMBERS.map((m) => (
                    <div key={m} className={styles.checkboxItem}>
                      <input
                        type="checkbox"
                        id={`chk_${m}`}
                        checked={simpleSelected.includes(m)}
                        onChange={() => toggleSimpleMember(m)}
                      />
                      <label htmlFor={`chk_${m}`}>{m}</label>
                    </div>
                  ))}
                </div>

                <strong>の</strong>
                <input
                  type="text"
                  className={styles.inlineInput}
                  placeholder="タクシー代"
                  value={simpleTitle}
                  onChange={(e) => setSimpleTitle(e.target.value)}
                />
                <strong>を払って、</strong>
                <br />
                <strong>¥</strong>
                <input
                  type="number"
                  className={styles.inlineInput}
                  placeholder="4800"
                  value={simpleAmount}
                  onChange={(e) => setSimpleAmount(e.target.value)}
                />
                <strong>かかった。</strong>
              </div>
            ) : (
              <div>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabel}>払った人</div>
                  <select
                    className="full-input"
                    value={detailPayer}
                    onChange={(e) => setDetailPayer(e.target.value)}
                  >
                    {FIXED_MEMBERS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabel}>件名</div>
                  <input
                    type="text"
                    className="full-input"
                    placeholder="タクシー代"
                    value={detailTitle}
                    onChange={(e) => setDetailTitle(e.target.value)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabel}>メンバーごとの負担額</div>
                  {FIXED_MEMBERS.map((m) => (
                    <div key={m} className={styles.memberCostRow}>
                      <div className={styles.memberName}>{m}</div>
                      <div>
                        ¥{" "}
                        <input
                          type="number"
                          className={styles.memberCostInput}
                          placeholder="0"
                          value={detailCosts[m] ?? ""}
                          onChange={(e) =>
                            setDetailCosts((prev) => ({ ...prev, [m]: e.target.value }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className={`${styles.fieldGroup} ${styles.totalRow}`}>
                  <div className={`${styles.fieldLabel} ${styles.totalLabel}`}>合計</div>
                  <div className={styles.totalValue}>
                    ¥ <span>{detailTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            <div className={`${styles.actionBtnsRow} ${styles.actionBtnsColumn}`}>
              <button
                type="button"
                className={`${styles.btnSubmitMain} ${styles.btnSave}`}
                onClick={handleSavePayment}
              >
                保存する
              </button>
              <button
                type="button"
                className={styles.btnBackGray}
                onClick={() => setIsFormModalOpen(false)}
              >
                戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {isRenameModalOpen && (
        <div className={styles.modal}>
          <div className={`${styles.modalContent} ${styles.modalMini}`}>
            <h3 className={styles.miniModalTitleBlue}>✏️ イベント名の変更</h3>
            <p className={styles.miniModalDesc}>新しいイベント名を入力してください。</p>
            <input
              type="text"
              className={`full-input ${styles.miniModalInput}`}
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
            />
            <div className={styles.actionBtnsRow}>
              <button
                type="button"
                className={`${styles.btnBackGray} ${styles.miniBtn}`}
                onClick={() => setIsRenameModalOpen(false)}
              >
                キャンセル
              </button>
              <button
                type="button"
                className={`${styles.btnSubmitMain} ${styles.btnSave} ${styles.miniBtn}`}
                onClick={handleRenameEvent}
              >
                変更する
              </button>
            </div>
          </div>
        </div>
      )}

      {isDeleteEventModalOpen && currentEvent && (
        <div className={styles.modal}>
          <div className={`${styles.modalContent} ${styles.modalMini}`}>
            <h3 className={styles.miniModalTitleRed}>🗑️ イベントの削除</h3>
            <p className={styles.deleteConfirmText}>
              イベント <strong>「{currentEvent.name}」</strong> を完全に削除しますか？
            </p>
            <p className={styles.deleteWarningText}>※この操作は取り消せません。</p>
            <div className={styles.actionBtnsRow}>
              <button
                type="button"
                className={`${styles.btnBackGray} ${styles.miniBtn}`}
                onClick={() => setIsDeleteEventModalOpen(false)}
              >
                キャンセル
              </button>
              <button
                type="button"
                className={`${styles.btnSubmitRed} ${styles.miniBtn}`}
                onClick={handleDeleteEvent}
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetPaymentId && (
        <div className={styles.modal}>
          <div className={`${styles.modalContent} ${styles.modalMini}`}>
            <h3 className={styles.miniModalTitleRed}>🗑️ 立て替えの削除</h3>
            <p className={styles.deleteConfirmText}>この立て替え記録を削除しますか？</p>
            <p className={styles.deleteWarningText}>※この操作は取り消せません。</p>
            <div className={styles.actionBtnsRow}>
              <button
                type="button"
                className={`${styles.btnBackGray} ${styles.miniBtn}`}
                onClick={() => setDeleteTargetPaymentId(null)}
              >
                キャンセル
              </button>
              <button
                type="button"
                className={`${styles.btnSubmitRed} ${styles.miniBtn}`}
                onClick={handleDeletePayment}
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
