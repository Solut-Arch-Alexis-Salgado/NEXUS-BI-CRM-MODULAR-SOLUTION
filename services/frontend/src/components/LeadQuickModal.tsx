import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Descriptions, Empty, List, Modal, Space, Spin, Tabs, Tag, Typography } from 'antd';
import type { TabsProps } from 'antd';
import { Api, formatDateIt, formatEuro, formatTimeIt } from '../lib';
import type {
  Contact,
  JournalEntry,
  Lead,
  PipelineType,
  PullPipelineItem,
  Recommendation,
} from '../types';
import TimelineItem from './timeline/TimelineItem';
import { stageCodeToLabel } from '../lib/labels';
import '../styles/timeline.css';

export type QuickViewTarget =
  | { type: 'lead'; entity: Lead }
  | { type: 'pull'; entity: PullPipelineItem }
  | { type: 'contact'; entity: Contact };

interface LeadQuickModalProps {
  open: boolean;
  target: QuickViewTarget | null;
  onClose: () => void;
}

const formatDateLabel = (value?: string | null) => {
  if (!value) {
    return '—';
  }
  return formatDateIt(value);
};

const formatDateTimeLabel = (value?: string | null) => {
  if (!value) {
    return '—';
  }
  const date = formatDateIt(value);
  const time = formatTimeIt(value);
  if (date === '—') {
    return '—';
  }
  return time === '—' ? date : `${date} ${time}`;
};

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
      { label: 'Stage', children: <Tag>{stageCodeToLabel(lead.status)}</Tag> },
      {
        label: 'Valore',
        children: formatEuro(lead.value ?? lead.valueSummary?.amount ?? null),
      },
      { label: 'Probabilità', children: lead.probability ? `${Math.round(lead.probability * 100)}%` : '—' },
      { label: 'Creato il', children: formatDateTimeLabel(lead.createdAt) },
      { label: 'Aggiornato il', children: formatDateTimeLabel(lead.updatedAt) },
      { label: 'Note', children: lead.notes ?? '—' },
    ];
  }
  if (target.type === 'pull') {
    const item = target.entity;
    return [
      { label: 'Pipeline', children: <Tag color="green">PULL</Tag> },
      { label: 'Stato', children: <Tag color="blue">{stageCodeToLabel(item.status)}</Tag> },
      { label: 'Valore atteso', children: formatEuro(item.expectedValue ?? null) },
      { label: 'Ultimo ordine', children: formatDateLabel(item.lastOrderDate) },
      { label: 'Creato il', children: formatDateTimeLabel(item.createdAt) },
      { label: 'Aggiornato il', children: formatDateTimeLabel(item.updatedAt) },
      { label: 'Note', children: item.notes ?? '—' },
    ];
  }
  const contact = target.entity;
  return [
    { label: 'Territorio', children: <Tag color="purple">{contact.territory}</Tag> },
    { label: 'Email', children: contact.email ?? '—' },
    { label: 'Telefono', children: contact.phone ?? '—' },
    { label: 'Ultimo ordine', children: formatDateLabel(contact.lastOrderDate) },
    { label: 'Valore vita', children: formatEuro(contact.lifetimeValue ?? null) },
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
  const contactId = target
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
    queryKey: ['journal', contactId, pipeline],
    queryFn: () => Api.getJournal({ contactId: contactId!, pipeline }),
    enabled: open && !!contactId,
  });

  const recommendationsQuery = useQuery({
    queryKey: ['recommendations', contactId, pipeline],
    queryFn: () => Api.getRecommendations({ accountId: contactId!, pipeline }),
    enabled: open && !!contactId,
  });

  const infoItems = useMemo(() => buildInfoItems(target), [target]);
  const timelineEvents = useMemo<JournalEntry[]>(() => {
    if (!journalQuery.data?.length) {
      return [];
    }
    return [...journalQuery.data].sort(
      (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
    );
  }, [journalQuery.data]);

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
      ) : timelineEvents.length ? (
        <div className="timeline-list">
          {timelineEvents.map((event) => (
            <TimelineItem key={event.id} event={event} />
          ))}
        </div>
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
