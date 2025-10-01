import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Descriptions,
  Empty,
  List,
  Modal,
  Space,
  Spin,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import type { TabsProps, TimelineProps } from 'antd';
import { Api } from '../lib';
import type {
  Contact,
  JournalEntry,
  JournalStageChangePayload,
  Lead,
  PipelineType,
  PullPipelineItem,
  Recommendation,
} from '../types';

export type QuickViewTarget =
  | { type: 'lead'; entity: Lead }
  | { type: 'pull'; entity: PullPipelineItem }
  | { type: 'contact'; entity: Contact };

interface LeadQuickModalProps {
  open: boolean;
  target: QuickViewTarget | null;
  onClose: () => void;
}

const formatCurrency = (value?: number) =>
  value === undefined ? '—' : `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const formatDateTime = (value?: string) =>
  value ? new Date(value).toLocaleString('it-IT') : '—';

const getModalTitle = (target: QuickViewTarget | null) => {
  if (!target) {
    return 'Scheda rapida';
  }
  if (target.type === 'lead') {
    return target.entity.title;
  }
  if (target.type === 'pull') {
    return target.entity.contactName ?? target.entity.contactId;
  }
  const contact = target.entity;
  return `${contact.firstName} ${contact.lastName}`.trim() || contact.email || contact.id;
};

type TimelineItems = NonNullable<TimelineProps['items']>;

const mapJournalToTimeline = (entries: JournalEntry[]): TimelineItems =>
  entries.map((entry) => {
    const color = entry.eventType === 'PIPELINE_STAGE_CHANGE' ? 'blue' : entry.eventType === 'NOTE' ? 'purple' : 'gray';
    const stagePayload: JournalStageChangePayload | undefined =
      entry.eventType === 'PIPELINE_STAGE_CHANGE' && entry.payload && 'stageTo' in entry.payload
        ? (entry.payload as JournalStageChangePayload)
        : undefined;
    const header = stagePayload
      ? `Cambio stage: ${stagePayload.stageFrom ?? '—'} → ${stagePayload.stageTo}`
      : entry.eventType === 'INTERACTION'
        ? 'Interazione registrata'
        : 'Nota timeline';
    return {
      key: entry.id,
      color,
      label: formatDateTime(entry.at),
      children: (
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Typography.Text strong>{header}</Typography.Text>
          <Typography.Text type="secondary">{entry.actor.name}</Typography.Text>
          {entry.notes ? <Typography.Paragraph style={{ marginBottom: 0 }}>{entry.notes}</Typography.Paragraph> : null}
        </Space>
      ),
    };
  });

const RecommendationList = ({ items }: { items: Recommendation[] }) => {
  if (!items.length) {
    return <Empty description="Nessuna raccomandazione disponibile" />;
  }
  return (
    <List
      itemLayout="vertical"
      dataSource={items}
      renderItem={(item) => (
        <List.Item key={item.id} extra={item.confidence ? <Tag color="blue">Confidenza {Math.round(item.confidence * 100)}%</Tag> : null}>
          <List.Item.Meta
            title={
              <Space size={8} wrap>
                <Typography.Text strong>{item.title}</Typography.Text>
                <Tag color="purple">{item.type}</Tag>
              </Space>
            }
            description={item.description}
          />
          {item.tags?.length ? (
            <Space size={4} wrap>
              {item.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </Space>
          ) : null}
        </List.Item>
      )}
    />
  );
};

const buildInfoItems = (target: QuickViewTarget | null) => {
  if (!target) {
    return [];
  }
  if (target.type === 'lead') {
    const lead = target.entity;
    return [
      { label: 'Pipeline', children: <Tag color="geekblue">PUSH</Tag> },
      { label: 'Stage', children: <Tag>{lead.status}</Tag> },
      { label: 'Valore', children: formatCurrency(lead.value ?? lead.valueSummary?.amount) },
      { label: 'Probabilità', children: lead.probability ? `${Math.round(lead.probability * 100)}%` : '—' },
      { label: 'Creato il', children: formatDateTime(lead.createdAt) },
      { label: 'Aggiornato il', children: formatDateTime(lead.updatedAt) },
      { label: 'Note', children: lead.notes ?? '—' },
    ];
  }
  if (target.type === 'pull') {
    const item = target.entity;
    return [
      { label: 'Pipeline', children: <Tag color="green">PULL</Tag> },
      { label: 'Stato', children: <Tag color="blue">{item.status}</Tag> },
      { label: 'Valore atteso', children: formatCurrency(item.expectedValue) },
      { label: 'Ultimo ordine', children: formatDateTime(item.lastOrderDate) },
      { label: 'Creato il', children: formatDateTime(item.createdAt) },
      { label: 'Aggiornato il', children: formatDateTime(item.updatedAt) },
      { label: 'Note', children: item.notes ?? '—' },
    ];
  }
  const contact = target.entity;
  return [
    { label: 'Territorio', children: <Tag color="purple">{contact.territory}</Tag> },
    { label: 'Email', children: contact.email ?? '—' },
    { label: 'Telefono', children: contact.phone ?? '—' },
    { label: 'Ultimo ordine', children: formatDateTime(contact.lastOrderDate) },
    { label: 'Valore vita', children: formatCurrency(contact.lifetimeValue) },
    {
      label: 'Tag',
      children: contact.tags?.length ? (
        <Space size={4} wrap>
          {contact.tags.map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </Space>
      ) : (
        '—'
      ),
    },
  ];
};

export const LeadQuickModal = ({ open, target, onClose }: LeadQuickModalProps) => {
  const accountId = target
    ? target.type === 'contact'
      ? target.entity.id
      : target.entity.contactId
    : undefined;
  const pipeline: PipelineType | undefined = target
    ? target.type === 'lead'
      ? 'PUSH'
      : target.type === 'pull'
        ? 'PULL'
        : undefined
    : undefined;

  const journalQuery = useQuery({
    queryKey: ['journal', accountId, pipeline],
    queryFn: () => Api.getJournal({ accountId: accountId!, pipeline }),
    enabled: open && !!accountId,
  });

  const recommendationsQuery = useQuery({
    queryKey: ['recommendations', accountId, pipeline],
    queryFn: () => Api.getRecommendations({ accountId: accountId!, pipeline }),
    enabled: open && !!accountId,
  });

  const infoItems = useMemo(() => buildInfoItems(target), [target]);
  const timelineItems = useMemo<TimelineItems>(() => mapJournalToTimeline(journalQuery.data ?? []), [journalQuery.data]);

  const tabs: TabsProps['items'] = [
    {
      key: 'info',
      label: 'Info',
      children: (
        <Descriptions bordered column={1} size="small" items={infoItems} style={{ marginTop: 8 }} />
      ),
    },
    {
      key: 'timeline',
      label: 'Timeline',
      children: journalQuery.isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
          <Spin />
        </div>
      ) : timelineItems.length ? (
        <Timeline items={timelineItems} />
      ) : (
        <Empty description="Nessun evento registrato" />
      ),
    },
    {
      key: 'recommendations',
      label: 'Raccomandazioni',
      children: recommendationsQuery.isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
          <Spin />
        </div>
      ) : (
        <RecommendationList items={recommendationsQuery.data ?? []} />
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={720}
      title={
        <Space size={8} align="center">
          <Typography.Text strong>{getModalTitle(target)}</Typography.Text>
          {pipeline ? <Tag>{pipeline}</Tag> : null}
        </Space>
      }
      footer={null}
      destroyOnClose
    >
      <Tabs defaultActiveKey="info" items={tabs} />
    </Modal>
  );
};

export default LeadQuickModal;
