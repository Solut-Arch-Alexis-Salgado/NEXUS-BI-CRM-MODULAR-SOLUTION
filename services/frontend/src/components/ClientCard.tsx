import { PhoneOutlined } from '@ant-design/icons';
import { Button, Card, Space, Tag, Tooltip, Typography } from 'antd';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { useContactMembership } from '../hooks';
import type { Contact, PipelineType } from '../types';
import { stageCodeToLabel } from '../lib';
import { evaluateContactDataQuality, getDataQualityBadgeColor } from '../lib/dataQuality';
import { formatDateIt, formatEuro } from '../lib/format';
import styles from './ClientCard.module.css';

interface ClientCardProps {
  contact: Contact;
  onClick?: (contact: Contact) => void;
  onOpenTimeline: (contact: Contact) => void;
  onOpenPipeline: (contact: Contact) => void;
}

const PIPELINE_LABELS: Record<PipelineType, string> = {
  PUSH: 'Pipeline PUSH',
  PULL: 'Pipeline PULL',
};

const DEFAULT_STAGE: Record<PipelineType, string> = {
  PUSH: 'NUOVI',
  PULL: 'NUOVO_ORDINE',
};

export const ClientCard = ({ contact, onClick, onOpenTimeline, onOpenPipeline }: ClientCardProps) => {
  const qualityBadges = evaluateContactDataQuality(contact).slice(0, 2);
  const { exists, pipeline, stage } = useContactMembership(contact.id);

  const handleCardClick = () => {
    onClick?.(contact);
  };

  const handleTimelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenTimeline(contact);
  };

  const activePipeline = pipeline ?? null;
  const derivedStage = activePipeline ? stage ?? DEFAULT_STAGE[activePipeline] : null;
  const activePipelineLabel = activePipeline ? PIPELINE_LABELS[activePipeline] : null;
  const activeStageLabel = stageCodeToLabel(derivedStage ?? undefined);
  const pipelineLink = activePipeline
    ? (() => {
        const params = new URLSearchParams({
          pipeline: activePipeline,
          focus: contact.id,
        });
        if (derivedStage) {
          params.set('stage', derivedStage);
        }
        return `/deals?${params.toString()}`;
      })()
    : null;

  const pipelinePill = activePipelineLabel ? (
    pipelineLink ? (
      <Link
        to={pipelineLink}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <Tag color={activePipeline === 'PULL' ? 'green' : 'geekblue'}>
          {activePipelineLabel} • {activeStageLabel}
        </Tag>
      </Link>
    ) : (
      <Tag color={activePipeline === 'PULL' ? 'green' : 'geekblue'}>
        {activePipelineLabel} • {activeStageLabel}
      </Tag>
    )
  ) : (
    <Tag color="geekblue">In pipeline</Tag>
  );

  const pipelineCta = exists
    ? pipelinePill
    : (
        <Button
          type="primary"
          size="small"
          onClick={(event) => {
            event.stopPropagation();
            onOpenPipeline(contact);
          }}
        >
          {contact.isClosed ? 'Riapri pipeline' : 'Aggiungi a pipeline'}
        </Button>
      );

  const closedReasonLabel = contact.closedReason?.replaceAll('_', ' ') ?? 'Senza motivo';
  const closedBadge = (
    <Tag color="red" key="closed">
      CHIUSO — {closedReasonLabel}
    </Tag>
  );
  const closedBadgeWithTooltip = contact.closedNote ? (
    <Tooltip title={contact.closedNote}>{closedBadge}</Tooltip>
  ) : (
    closedBadge
  );

  const lastOrderDateLabel = formatDateIt(contact.lastOrderDate ?? null);
  const lastOrderValueLabel = formatEuro(contact.lastOrderValue ?? null);

  return (
    <Card
      className={styles.clientCard}
      hoverable
      onClick={handleCardClick}
      style={{ minHeight: 180 }}
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
          <div>
            <Typography.Text strong>
              {contact.firstName} {contact.lastName}
            </Typography.Text>
            <div>
              <Typography.Text type="secondary">{contact.email ?? '—'}</Typography.Text>
            </div>
          </div>
          <Space>
            {contact.isActive ? (
              <Tag color="green">Cliente attivo</Tag>
            ) : (
              <Tag color="blue">Prospect</Tag>
            )}
            <Tag color="purple">{contact.territory}</Tag>
            {contact.isClosed ? closedBadgeWithTooltip : null}
          </Space>
        </Space>
        <Space size="small">
          <PhoneOutlined />
          <Typography.Text>{contact.phone ?? '—'}</Typography.Text>
        </Space>
        <Space direction="vertical" size={4}>
          <Typography.Text type="secondary">Tag cliente</Typography.Text>
          <Space wrap>
            {(contact.tags ?? []).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {contact.tags?.length ? null : <Tag color="default">Nessun tag</Tag>}
          </Space>
        </Space>
        <Space wrap>
          {qualityBadges.map((badge) => (
            <Tag key={badge.key} color={getDataQualityBadgeColor(badge.severity)}>
              {badge.label}
            </Tag>
          ))}
        </Space>
        <div className={styles.footer}>
          <div className={styles.orderInfo}>
            <Typography.Text type="secondary" className={styles.metaLine}>
              Ultimo ordine:
              <span className={styles.metaValue}>{lastOrderDateLabel}</span>
            </Typography.Text>
            <Typography.Text type="secondary" className={styles.metaLine}>
              Valore:
              <span className={styles.metaValue}>{lastOrderValueLabel}</span>
            </Typography.Text>
          </div>
          <div className={styles.actions}>
            <Button type="default" size="small" onClick={handleTimelineClick}>
              Vedi Timeline
            </Button>
            {pipelineCta}
          </div>
        </div>
      </Space>
    </Card>
  );
};
