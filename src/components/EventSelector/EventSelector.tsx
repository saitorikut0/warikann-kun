import React, { useEffect, useState } from "react";
import {
  EVENT_SELECT_CHANNEL,
  type EventData,
  loadEventsFromStorage,
  STORAGE_KEY,
} from "../../lib/warikan";
import styles from "./EventSelector.module.css";

export interface SelectEventDetail {
  eventId: string;
  isNewMode: boolean;
  newEventName: string;
}

export default function EventSelector() {
  const [events, setEvents] = useState<EventData[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [isNewMode, setIsNewMode] = useState<boolean>(false);
  const [newEventName, setNewEventName] = useState<string>("");

  const syncFromStorage = (preferredId?: string, forceNew?: boolean) => {
    const loaded = loadEventsFromStorage();
    setEvents(loaded);

    if (forceNew || loaded.length === 0) {
      setIsNewMode(true);
      setSelectedEventId("");
      return;
    }

    const nextId =
      preferredId && loaded.some((e) => e.id === preferredId)
        ? preferredId
        : loaded[0].id;

    setIsNewMode(false);
    setSelectedEventId(nextId);
  };

  useEffect(() => {
    syncFromStorage();

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        syncFromStorage(selectedEventId || undefined);
      }
    };

    const onExternalSelect = (e: Event) => {
      const custom = e as CustomEvent<SelectEventDetail>;
      if (!custom.detail) return;
      const loaded = loadEventsFromStorage();
      setEvents(loaded);
      setIsNewMode(custom.detail.isNewMode);
      setSelectedEventId(custom.detail.eventId);
      if (!custom.detail.isNewMode) {
        setNewEventName("");
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(EVENT_SELECT_CHANNEL, onExternalSelect);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(EVENT_SELECT_CHANNEL, onExternalSelect);
    };
  }, []);

  const emitSelection = (eventId: string, nextIsNew: boolean, nextName: string) => {
    window.dispatchEvent(
      new CustomEvent<SelectEventDetail>(EVENT_SELECT_CHANNEL, {
        detail: {
          eventId,
          isNewMode: nextIsNew,
          newEventName: nextName,
        },
      })
    );
  };

  const handleSelectChange = (val: string) => {
    if (val === "__NEW__") {
      setIsNewMode(true);
      setNewEventName("");
      emitSelection("", true, "");
    } else {
      setIsNewMode(false);
      setSelectedEventId(val);
      setNewEventName("");
      emitSelection(val, false, "");
    }
  };

  const handleNewNameChange = (val: string) => {
    setNewEventName(val);
    emitSelection("", true, val);
  };

  const handleCardClick = (evId: string) => {
    setIsNewMode(false);
    setSelectedEventId(evId);
    setNewEventName("");
    emitSelection(evId, false, "");
  };

  const uncompletedEvents = events.filter((e) => !e.isCompleted);

  return (
    <div>
      <div className={styles.eventSelectWrapper}>
        <select
          className={styles.headerSelect}
          value={isNewMode ? "__NEW__" : selectedEventId}
          onChange={(e) => handleSelectChange(e.target.value)}
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
              {ev.isCompleted ? " (精算完了)" : ""}
            </option>
          ))}
          <option value="__NEW__">＋ 新しいイベントを作成</option>
        </select>
      </div>

      {uncompletedEvents.length > 0 && (
        <div className={styles.uncompletedWrapper}>
          <div className={styles.uncompletedTitle}>📋 精算中のイベント</div>
          <div className={styles.uncompletedList}>
            {uncompletedEvents.map((ev) => (
              <div
                key={ev.id}
                className={styles.uncompletedCard}
                onClick={() => handleCardClick(ev.id)}
              >
                {ev.name}
              </div>
            ))}
          </div>
        </div>
      )}

      {isNewMode && (
        <div className={styles.newEventBox}>
          <input
            type="text"
            className={styles.fullInput}
            placeholder="新しいイベント名 (例: 夏旅行)"
            value={newEventName}
            onChange={(e) => handleNewNameChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
