import { PhoneOutlined } from '@ant-design/icons';
import { Button, Card, Dropdown, Space, Tag, Tooltip, Typography, message, notification } from 'antd';
import type { MenuProps } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { useContactMembership } from '../hooks';
import type { Contact, PipelineType } from '../types';
import { createContactMembership, stageCodeToLabel } from '../lib';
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

export const ClientCard = ({
  contact,
  onClick,
  onOpenTimeline,
  onOpenPipeline: _onOpenPipeline,
}: ClientCardProps) => {
  const qualityBadges = evaluateContactDataQuality(contact).slice(0, 2);
  const membershipQuery = useContactMembership(contact.id);
  const membership = membershipQuery.data;
  const queryClient = useQueryClient();

  const assignMutation = useMutation({
    mutationFn: async (pipeline: PipelineType) => {
      const stage = DEFAULT_STAGE[pipeline];
      return await createContactMembership(contact.id, { pipeline, stage });
    },
    onSuccess: (response, pipeline) => {
      const stage = response.stage ?? DEFAULT_STAGE[pipeline];
      const pipelineLabel = PIPELINE_LABELS[pipeline];
      const stageLabel = stageCodeToLabel(stage);
      queryClient.invalidateQueries({ queryKey: ['membership', contact.id] });
      message.success(`Aggiunto a ${pipelineLabel} • ${stageLabel}`);
    },
    onError: (error: unknown) => {
      const description = error instanceof Error ? error.message : undefined;
      notification.error({
        message: 'Impossibile aggiungere alla pipeline',
        description,
      });
    },
  });

  const handleCardClick = () => {
    onClick?.(contact);
  };

  const handleTimelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenTimeline(contact);
  };

  const pipelineMenu: MenuProps = {
    items: [
      { key: 'PUSH', label: 'Prospect PUSH', disabled: assignMutation.isPending },
      { key: 'PULL', label: 'Clienti attivi PULL', disabled: assignMutation.isPending },
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      assignMutation.mutate(key as PipelineType);
    },
  };

  const hasActiveMembership = Boolean(membership?.exists && membership.pipeline && membership.stage);
  const activePipelineLabel = membership?.pipeline ? PIPELINE_LABELS[membership.pipeline] : null;
  const activeStageLabel = stageCodeToLabel(membership?.stage ?? undefined);
  const pipelineLink = membership?.pipeline
    ? (() => {
        const params = new URLSearchParams({
          pipeline: membership.pipeline,
          focus: contact.id,
        });
        if (membership.stage) {
          params.set('stage', membership.stage);
        }
        return `/deals?${params.toString()}`;
      })()
    : null;

  const pipelinePill =
    hasActiveMembership && activePipelineLabel && pipelineLink ? (
      <Link
        to={pipelineLink}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <Tag color={membership?.pipeline === 'PULL' ? 'green' : 'geekblue'}>
          {activePipelineLabel} • {activeStageLabel}
        </Tag>
      </Link>
    ) : null;

  const pipelineCta = pipelinePill ?? (
    <Dropdown menu={pipelineMenu} trigger={['click']}>
      <Button
        type="primary"
        size="small"
        loading={assignMutation.isPending}
        disabled={assignMutation.isPending}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        {contact.isClosed ? 'Riapri pipeline' : 'Aggiungi a pipeline'}
      </Button>
    </Dropdown>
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
