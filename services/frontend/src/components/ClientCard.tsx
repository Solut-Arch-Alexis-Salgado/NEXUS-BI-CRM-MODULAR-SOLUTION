import { PhoneOutlined } from '@ant-design/icons';
import { Button, Card, Dropdown, Space, Tag, Tooltip, Typography, message, notification } from 'antd';
import type { MenuProps } from 'antd';
import { isAxiosError } from 'axios';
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

export const ClientCard = ({
  contact,
  onClick,
  onOpenTimeline,
  onOpenPipeline: _onOpenPipeline,
}: ClientCardProps) => {
  void _onOpenPipeline;
  const qualityBadges = evaluateContactDataQuality(contact).slice(0, 2);
  const { exists, pipeline, stage, updatedAt, createMembership, refetch } = useContactMembership(contact.id);

  const handleAssignToPipeline = (pipeline: PipelineType) => {
    const defaultStage = DEFAULT_STAGE[pipeline];
    createMembership.mutate(
      { pipeline, stage: defaultStage },
      {
        onSuccess: (response) => {
          const nextPipeline = response.pipeline ?? pipeline;
          const nextStage = response.stage ?? DEFAULT_STAGE[nextPipeline];
          const pipelineLabel = PIPELINE_LABELS[nextPipeline];
          const stageLabel = stageCodeToLabel(nextStage);
          console.debug('[ClientCard] membership assigned', {
            contactId: contact.id,
            pipeline: nextPipeline,
            stage: nextStage,
            updatedAt: response.updatedAt ?? updatedAt ?? null,
          });
          message.success(`Aggiunto a ${pipelineLabel} • ${stageLabel}`);
        },
        onError: (error: unknown) => {
          if (isAxiosError(error) && error.response?.status === 409) {
            const code = (error.response.data as { code?: string } | undefined)?.code;
            if (code === 'ALREADY_IN_PIPELINE') {
              message.info('Il contatto è già presente nella pipeline selezionata.');
              void refetch();
              console.debug('[ClientCard] membership already present', {
                contactId: contact.id,
                pipeline,
              });
              return;
            }
          }
          const description = error instanceof Error ? error.message : undefined;
          notification.error({
            message: 'Impossibile aggiungere alla pipeline',
            description,
          });
        },
      },
    );
  };

  const handleCardClick = () => {
    onClick?.(contact);
  };

  const handleTimelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenTimeline(contact);
  };

  const pipelineMenu: MenuProps = {
    items: [
      { key: 'PUSH', label: 'Prospect PUSH', disabled: createMembership.isPending },
      { key: 'PULL', label: 'Clienti attivi PULL', disabled: createMembership.isPending },
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      handleAssignToPipeline(key as PipelineType);
    },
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
        <Dropdown menu={pipelineMenu} trigger={['click']}>
          <Button
            type="primary"
            size="small"
            loading={createMembership.isPending}
            disabled={createMembership.isPending}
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
