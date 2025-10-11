import { useEffect, useMemo } from 'react';
import { Form, Input, Modal, Select, Space, Tag, Typography } from 'antd';
import type { ArchiveReason } from '../lib';
import { getArchiveReasons } from '../domain/pipeline/archive';
import type { Outcome } from '../domain/pipeline/archive';
import type { Lead, PipelineType, PullPipelineItem } from '../types';

export type ArchiveTarget = { type: 'PUSH'; lead: Lead } | { type: 'PULL'; item: PullPipelineItem };

interface ArchiveModalProps {
  open: boolean;
  target: ArchiveTarget | null;
  pipelineType: PipelineType;
  stageKey: string;
  outcome?: Outcome;
  onCancel: () => void;
  onConfirm: (values: { reason: ArchiveReason; note?: string }) => void;
  confirmLoading?: boolean;
  defaultReason?: ArchiveReason;
  reasonOptions?: Array<{ value: ArchiveReason; label: string }>;
  reasonDisabled?: boolean;
  noteRequired?: boolean;
}

export const ArchiveModal = (props: ArchiveModalProps) => {
  const {
    open,
    target,
    pipelineType,
    stageKey,
    outcome,
    onCancel,
    onConfirm,
    confirmLoading,
    defaultReason,
    reasonOptions,
    reasonDisabled,
    noteRequired,
  } = props;
  const [form] = Form.useForm<{ reason: ArchiveReason; note?: string }>();
  const ctxOutcome: Outcome = outcome ?? 'negative';
  const reasons = useMemo(
    () => getArchiveReasons(pipelineType, stageKey ?? 'DEFAULT', ctxOutcome),
    [pipelineType, stageKey, ctxOutcome],
  );
  const successOnly = ctxOutcome === 'success' && reasons.length === 1 && reasons[0] === 'Successfully';
  const options = useMemo(() => {
    if (reasonOptions && reasonOptions.length > 0) {
      return reasonOptions;
    }
    return reasons.map((reason) => ({ value: reason as ArchiveReason, label: reason }));
  }, [reasonOptions, reasons]);

  useEffect(() => {
    if (!open) {
      form.resetFields();
      return;
    }
    const preferredReason = successOnly ? ('Successfully' as ArchiveReason) : defaultReason;
    const initialReason = preferredReason ?? form.getFieldValue('reason') ?? options[0]?.value;
    if (initialReason) {
      form.setFieldsValue({ reason: initialReason });
    }
  }, [open, form, defaultReason, options, successOnly]);

  const handleOk = async () => {
    if (successOnly) {
      const noteValue = form.getFieldValue('note');
      onConfirm({
        reason: 'Successfully',
        note: typeof noteValue === 'string' && noteValue.trim() ? noteValue.trim() : undefined,
      });
      return;
    }
    const values = await form.validateFields();
    const chosen = values.reason;
    if (!chosen) {
      return;
    }
    onConfirm({
      reason: chosen,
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
          {!successOnly ? (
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
          ) : null}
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
