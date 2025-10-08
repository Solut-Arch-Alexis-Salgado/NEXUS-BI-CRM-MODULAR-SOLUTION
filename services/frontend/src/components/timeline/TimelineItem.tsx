import { formatDateIt, formatTimeIt } from '../../lib/format';
import { stageCodeToLabel } from '../../lib/labels';
import type { JournalEntry } from '../../types';

const STAGE_EVENT_TYPES = new Set(['stage_transition', 'lead_recycle', 'order_reopen', 'rework']);

export interface TimelineItemProps {
  event: JournalEntry;
}

export const TimelineItem = ({ event }: TimelineItemProps) => {
  const when = event.at;
  const date = formatDateIt(when);
  const time = formatTimeIt(when);
  const dateLabel = time === '—' ? date : `${date} ${time}`;
  const isStageChange = STAGE_EVENT_TYPES.has(event.type) && event.from_stage && event.to_stage;
  const note = event.note ?? (typeof event.payload?.note === 'string' ? event.payload.note : undefined);

  return (
    <div className="tl-item">
      {isStageChange ? (
        <>
          <div className="tl-title">
            <span className="tl-title-leading">Cambio stage:</span>
            <span className="tl-badge">{stageCodeToLabel(event.from_stage)}</span>
            <span className="tl-arrow">→</span>
            <span className="tl-badge">{stageCodeToLabel(event.to_stage)}</span>
          </div>
          <div className="tl-meta">
            <span className="tl-actor">{event.performed_by ?? '—'}</span>
            <span className="tl-dot" aria-hidden />
            <span className="tl-date">{dateLabel}</span>
          </div>
          {note ? <div className="tl-note">{note}</div> : null}
        </>
      ) : (
        <>
          <div className="tl-title">{note ?? 'Evento timeline'}</div>
          <div className="tl-meta">
            <span className="tl-actor">{event.performed_by ?? '—'}</span>
            <span className="tl-dot" aria-hidden />
            <span className="tl-date">{dateLabel}</span>
          </div>
        </>
      )}
    </div>
  );
};

export default TimelineItem;
