import { formatDateIt, formatTimeIt } from '../../lib/format';
import { stageCodeToLabel } from '../../lib/labels';
import type { JournalEntry } from '../../types';

export interface TimelineItemProps {
  event: JournalEntry;
}

export const TimelineItem = ({ event }: TimelineItemProps) => {
  const when = event.performedAt;
  const date = formatDateIt(when);
  const time = formatTimeIt(when);
  const dateLabel = time === '—' ? date : `${date} ${time}`;
  const isStageChange = event.kind === 'STAGE_CHANGE' && event.fromStage && event.toStage;

  return (
    <div className="tl-item">
      {isStageChange ? (
        <>
          <div className="tl-title">
            <span className="tl-title-leading">Cambio stage:</span>
            <span className="tl-badge">{stageCodeToLabel(event.fromStage)}</span>
            <span className="tl-arrow">→</span>
            <span className="tl-badge">{stageCodeToLabel(event.toStage)}</span>
          </div>
          <div className="tl-meta">
            <span className="tl-actor">{event.actor}</span>
            <span className="tl-dot" aria-hidden />
            <span className="tl-date">{dateLabel}</span>
          </div>
          {event.note ? <div className="tl-note">{event.note}</div> : null}
        </>
      ) : (
        <>
          <div className="tl-title">{event.note ?? 'Evento timeline'}</div>
          <div className="tl-meta">
            <span className="tl-actor">{event.actor}</span>
            <span className="tl-dot" aria-hidden />
            <span className="tl-date">{dateLabel}</span>
          </div>
        </>
      )}
    </div>
  );
};

export default TimelineItem;
