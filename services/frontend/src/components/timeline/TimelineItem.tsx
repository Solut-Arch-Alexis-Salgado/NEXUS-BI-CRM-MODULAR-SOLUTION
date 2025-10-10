import { formatDateIt, formatTimeIt } from '../../lib/format';
import { stageCodeToLabel } from '../../lib/labels';
import type { ArchiveReason } from '../../lib';
import { getArchiveReasonLabel } from '../../domain/pipeline/archive';
import type { JournalEntry } from '../../types';

const STAGE_EVENT_TYPES = new Set(['stage_transition', 'lead_recycle', 'order_reopen', 'rework']);
const ARCHIVE_EVENT_TYPES = new Set(['archive_requested', 'archive_approved', 'archive_rejected']);

const STAGE_EVENT_LABELS: Record<string, string> = {
  stage_transition: 'Cambio stage',
  lead_recycle: 'Riciclo lead',
  order_reopen: 'Riapertura ordine',
  rework: 'Rework pipeline',
};

const ARCHIVE_EVENT_LABELS: Record<string, string> = {
  archive_requested: 'Richiesta di archiviazione',
  archive_approved: 'Archiviazione completata',
  archive_rejected: 'Archiviazione rifiutata',
};

export interface TimelineItemProps {
  event: JournalEntry;
}

export const TimelineItem = ({ event }: TimelineItemProps) => {
  const when = event.at;
  const date = formatDateIt(when);
  const time = formatTimeIt(when);
  const dateLabel = time === '—' ? date : `${date} ${time}`;
  const isStageChange = STAGE_EVENT_TYPES.has(event.type) && event.from_stage && event.to_stage;
  const isArchiveEvent = ARCHIVE_EVENT_TYPES.has(event.type);
  const note = event.note ?? (typeof event.payload?.note === 'string' ? event.payload.note : undefined);
  const moveReason = isStageChange
    ? typeof event.payload?.reason === 'string'
      ? (event.payload.reason as string)
      : undefined
    : undefined;
  const archiveReason = isArchiveEvent
    ? getArchiveReasonLabel(event.payload?.reason as ArchiveReason | undefined)
    : undefined;
  const archiveStageLabel = isArchiveEvent && event.from_stage ? stageCodeToLabel(event.from_stage) : undefined;
  const stageEventLabel = STAGE_EVENT_LABELS[event.type] ?? 'Cambio stage';
  const archiveEventLabel = ARCHIVE_EVENT_LABELS[event.type] ?? 'Archiviazione';

  return (
    <div className="tl-item">
      {isStageChange ? (
        <>
          <div className="tl-title">
            <span className="tl-title-leading">{stageEventLabel}:</span>
            <span className="tl-badge">{stageCodeToLabel(event.from_stage)}</span>
            <span className="tl-arrow">→</span>
            <span className="tl-badge">{stageCodeToLabel(event.to_stage)}</span>
            {moveReason ? <span className="tl-badge">{moveReason}</span> : null}
          </div>
          <div className="tl-meta">
            <span className="tl-actor">{event.performed_by ?? '—'}</span>
            <span className="tl-dot" aria-hidden />
            <span className="tl-date">{dateLabel}</span>
          </div>
          {note ? <div className="tl-note">{note}</div> : null}
        </>
      ) : isArchiveEvent ? (
        <>
          <div className="tl-title">
            <span className="tl-title-leading">{archiveEventLabel}</span>
            {archiveStageLabel ? <span className="tl-badge">{archiveStageLabel}</span> : null}
            {archiveReason ? <span className="tl-badge">{archiveReason}</span> : null}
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
