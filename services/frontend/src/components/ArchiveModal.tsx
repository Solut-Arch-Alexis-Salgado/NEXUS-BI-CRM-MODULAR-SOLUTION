import { useEffect, useMemo } from 'react';
import { Form, Input, Modal, Select, Space, Tag, Typography } from 'antd';
import type { ArchiveReason } from '../lib';
import { getArchiveReasonOptions } from '../domain/pipeline/archive';
import type { Lead, PullPipelineItem } from '../types';

export type ArchiveTarget = { type: 'PUSH'; lead: Lead } | { type: 'PULL'; item: PullPipelineItem };

interface ArchiveModalProps {
  open: boolean;
  target: ArchiveTarget | null;
  onCancel: () => void;
  onConfirm: (values: { reason: ArchiveReason; note?: string }) => void;
  confirmLoading?: boolean;
  defaultReason?: ArchiveReason;
  reasonOptions?: Array<{ value: ArchiveReason; label: string }>;
  reasonDisabled?: boolean;
  noteRequired?: boolean;
}

export const ArchiveModal = ({
  open,
  target,
  onCancel,
  onConfirm,
  confirmLoading,
  defaultReason,
  reasonOptions,
  reasonDisabled,
  noteRequired,
}: ArchiveModalProps) => {
  const [form] = Form.useForm<{ reason: ArchiveReason; note?: string }>();
  const fallbackOptions = useMemo(() => {
    if (!target) {
      return getArchiveReasonOptions();
    }
    const pipelineType = target.type === 'PULL' ? 'PULL' : 'PUSH';
    const stageId = target.type === 'PULL' ? target.item.status : target.lead.status;
    return getArchiveReasonOptions({ pipelineType, stageId });
  }, [target]);

  const options = useMemo(() => {
    if (!reasonOptions || reasonOptions.length === 0) {
      return fallbackOptions;
    }
    if (reasonDisabled) {
      return reasonOptions;
    }
    const merged = new Map<ArchiveReason, string>();
    reasonOptions.forEach((option) => {
      merged.set(option.value, option.label);
    });
    fallbackOptions.forEach((option) => {
      if (!merged.has(option.value)) {
        merged.set(option.value, option.label);
      }
    });
    return Array.from(merged.entries()).map(([value, label]) => ({ value, label }));
  }, [fallbackOptions, reasonDisabled, reasonOptions]);

  useEffect(() => {
    if (!open) {
      form.resetFields();
      return;
    }
    const initialReason = defaultReason ?? form.getFieldValue('reason') ?? options[0]?.value;
    if (initialReason) {
      form.setFieldsValue({ reason: initialReason });
    }
  }, [open, form, defaultReason, options]);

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
              options={options}
              showSearch
              optionFilterProp="label"
              disabled={reasonDisabled || options.length <= 1}
            />
          </Form.Item>
          <Form.Item
            name="note"
            label={noteRequired ? 'Note' : 'Nota (opzionale)'}
            required={noteRequired}
            rules={
              noteRequired
                ? [
                    {
                      required: true,
                      whitespace: true,
                      message: 'Inserisci una nota',
                    },
                    {
                      validator: (_, value) => {
                        if (typeof value !== 'string') {
                          return Promise.reject(new Error('Inserisci una nota'));
                        }
                        return value.trim().length > 0
                          ? Promise.resolve()
                          : Promise.reject(new Error('Inserisci una nota'));
                      },
                    },
                  ]
                : undefined
            }
          >
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
};
