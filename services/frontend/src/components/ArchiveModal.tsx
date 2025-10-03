import { useEffect } from 'react';
import { Form, Input, Modal, Select, Space, Tag, Typography } from 'antd';
import type { ArchiveReason } from '../lib';
import type { Lead, PullPipelineItem } from '../types';

export type ArchiveTarget = { type: 'PUSH'; lead: Lead } | { type: 'PULL'; item: PullPipelineItem };

const ARCHIVE_REASONS = ['DUPLICATE', 'NO_RESPONSE', 'BUDGET', 'NOT_INTERESTED', 'TEST', 'OTHER'] as const satisfies readonly ArchiveReason[];

const ARCHIVE_REASON_OPTIONS = ARCHIVE_REASONS.map((reason) => ({
  value: reason,
  label:
    reason === 'DUPLICATE'
      ? 'Duplicato'
      : reason === 'NO_RESPONSE'
        ? 'Nessuna risposta'
        : reason === 'BUDGET'
          ? 'Budget insufficiente'
          : reason === 'NOT_INTERESTED'
            ? 'Non interessato'
            : reason === 'TEST'
              ? 'Test'
              : 'Altro',
}));

interface ArchiveModalProps {
  open: boolean;
  target: ArchiveTarget | null;
  onCancel: () => void;
  onConfirm: (values: { reason: ArchiveReason; note?: string }) => void;
  confirmLoading?: boolean;
}

export const ArchiveModal = ({ open, target, onCancel, onConfirm, confirmLoading }: ArchiveModalProps) => {
  const [form] = Form.useForm<{ reason: ArchiveReason; note?: string }>();

  useEffect(() => {
    if (!open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    onConfirm({
      reason: values.reason,
      note: values.note?.trim() ? values.note.trim() : undefined,
    });
  };

  const stageLabel = target
    ? target.type === 'PUSH'
      ? target.lead.status
      : target.item.status
    : undefined;
  const pipelineLabel = target?.type === 'PULL' ? 'PULL' : 'PUSH';
  const entityLabel = target
    ? target.type === 'PUSH'
      ? target.lead.title
      : target.item.contactName ?? target.item.contactId
    : '';

  return (
    <Modal
      open={open}
      title="Archivia elemento di pipeline"
      onCancel={onCancel}
      onOk={handleOk}
      okText="Archivia"
      okButtonProps={{ loading: confirmLoading, danger: true }}
      destroyOnClose
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Paragraph style={{ marginBottom: 0 }}>
          {target
            ? `Stai archiviando "${entityLabel}" dalla pipeline ${pipelineLabel} (stage ${stageLabel}).`
            : 'Stai archiviando un elemento di pipeline.'}
        </Typography.Paragraph>
        {stageLabel ? (
          <Space size={8} wrap>
            <Tag color={target?.type === 'PULL' ? 'green' : 'blue'}>{pipelineLabel}</Tag>
            <Tag>{stageLabel}</Tag>
          </Space>
        ) : null}
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="reason"
            label="Motivazione"
            rules={[{ required: true, message: 'Inserisci la motivazione dell\'archiviazione' }]}
          >
            <Select
              placeholder="Seleziona una motivazione"
              options={ARCHIVE_REASON_OPTIONS}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item name="note" label="Nota (opzionale)">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
};
