import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Descriptions, Empty, List, Modal, Select, Space, Spin, Tabs, Tag, Typography } from 'antd';
import type { TabsProps } from 'antd';
import { Api, formatDateIt, formatEuro, formatTimeIt } from '../lib';
import type {
  ClientType,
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
  clientType?: ClientType;
  onClientTypeChange?: (leadId: string, value: ClientType | undefined) => void;
}

const CLIENT_TYPE_OPTIONS: { label: string; value: ClientType }[] = [
  { label: 'Tabaccheria', value: 'Tabaccheria' },
  { label: 'Negoziante', value: 'Negoziante' },
  { label: 'Distributore', value: 'Distributore' },
  { label: 'Corporate', value: 'Corporate' },
];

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

const RECOMMENDATION_TYPE_META: Record<Recommendation['type'], { label: string; color: string }> = {
  next_best_action: { label: 'Prossima azione', color: 'geekblue' },
  cross_sell: { label: 'Cross-sell', color: 'purple' },
  retention: { label: 'Retention', color: 'green' },
  follow_up: { label: 'Follow-up', color: 'orange' },
};

const PRIORITY_COLORS: Record<Recommendation['priority'], string> = {
  1: 'red',
  2: 'gold',
  3: 'default',
};

const formatDueDate = (value?: string) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
};

const RecommendationList = ({ items }: { items: Recommendation[] }) => {
  if (!items.length) {
    return <Empty description="Nessuna raccomandazione disponibile" />;
  }
  const sorted = [...items].sort((a, b) => a.priority - b.priority);
  return (
    <List
      itemLayout="vertical"
      dataSource={sorted}
      renderItem={(item) => {
        const meta = RECOMMENDATION_TYPE_META[item.type];
        const dueAt = formatDueDate(item.suggested_due_at);
        return (
          <List.Item
            key={item.id}
            extra={<Tag color={PRIORITY_COLORS[item.priority]}>Priorità {item.priority}</Tag>}
          >
            <List.Item.Meta
              title={
                <Space size={8} wrap>
                  <Typography.Text strong>{item.label}</Typography.Text>
                  <Tag color={meta.color}>{meta.label}</Tag>
                </Space>
              }
              description={item.reason}
            />
            <Space size={8} wrap>
              {dueAt ? <Tag color="blue">Entro {dueAt}</Tag> : null}
            </Space>
          </List.Item>
        );
      }}
    />
  );
};

export const LeadQuickModal = ({
  open,
  target,
  onClose,
  clientType,
  onClientTypeChange,
}: LeadQuickModalProps) => {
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

  const [localClientType, setLocalClientType] = useState<ClientType | undefined>(clientType);

  useEffect(() => {
    setLocalClientType(clientType);
  }, [clientType, target]);

  const handleClientTypeChange = useCallback(
    (value: ClientType | undefined) => {
      setLocalClientType(value ?? undefined);
      if (target?.type === 'lead') {
        onClientTypeChange?.(target.entity.id, value);
      }
    },
    [onClientTypeChange, target],
  );

  const infoItems = useMemo(() => {
    if (!target) {
      return [];
    }
    if (target.type === 'lead') {
      const lead = target.entity;
      return [
        {
          label: 'Tipo cliente',
          children: (
            <Select<ClientType>
              placeholder="Seleziona il tipo di cliente"
              options={CLIENT_TYPE_OPTIONS}
              value={localClientType}
              onChange={(value) => handleClientTypeChange(value as ClientType | undefined)}
              allowClear
            />
          ),
        },
        { label: 'Pipeline', children: <Tag color="geekblue">PUSH</Tag> },
        { label: 'Stage', children: <Tag>{stageCodeToLabel(lead.status)}</Tag> },
        {
          label: 'Valore',
          children: formatEuro(lead.value ?? lead.valueSummary?.amount ?? null),
        },
        {
          label: 'Probabilità',
          children: lead.probability ? `${Math.round(lead.probability * 100)}%` : '—',
        },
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
  }, [handleClientTypeChange, localClientType, target]);
  const timelineEvents = useMemo<JournalEntry[]>(() => {
    if (!journalQuery.data?.length) {
      return [];
    }
    return [...journalQuery.data].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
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
