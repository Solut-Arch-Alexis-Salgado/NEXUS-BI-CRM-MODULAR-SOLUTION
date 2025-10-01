import { useEffect } from 'react';
import { Form, Input, Modal, Space, Tag, Typography } from 'antd';
import type { Lead, PullPipelineItem } from '../types';

export type ArchiveTarget = { type: 'PUSH'; lead: Lead } | { type: 'PULL'; item: PullPipelineItem };

interface ArchiveModalProps {
  open: boolean;
  target: ArchiveTarget | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
  confirmLoading?: boolean;
}

export const ArchiveModal = ({ open, target, onCancel, onConfirm, confirmLoading }: ArchiveModalProps) => {
  const [form] = Form.useForm<{ reason: string }>();

  useEffect(() => {
    if (!open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    onConfirm(values.reason);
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
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
};
