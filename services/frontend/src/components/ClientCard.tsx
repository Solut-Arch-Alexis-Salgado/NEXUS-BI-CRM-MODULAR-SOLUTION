import { PhoneOutlined } from '@ant-design/icons';
import { Button, Card, Space, Tag, Typography } from 'antd';
import type { MouseEvent } from 'react';
import type { Contact } from '../types';
import { evaluateContactDataQuality, getDataQualityBadgeColor } from '../lib/dataQuality';
import { formatDateIt, formatEuro } from '../lib/format';
import styles from './ClientCard.module.css';

interface ClientCardProps {
  contact: Contact;
  onClick?: (contact: Contact) => void;
  onOpenTimeline: (contact: Contact) => void;
  onOpenPipeline: (contact: Contact) => void;
}

export const ClientCard = ({ contact, onClick, onOpenTimeline, onOpenPipeline }: ClientCardProps) => {
  const qualityBadges = evaluateContactDataQuality(contact).slice(0, 2);

  const handleCardClick = () => {
    onClick?.(contact);
  };

  const handleTimelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenTimeline(contact);
  };

  const handlePipelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenPipeline(contact);
  };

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
            <Button type="primary" size="small" onClick={handlePipelineClick}>
              Aggiungi a Pipeline (PUSH/PULL)
            </Button>
          </div>
        </div>
      </Space>
    </Card>
  );
};
