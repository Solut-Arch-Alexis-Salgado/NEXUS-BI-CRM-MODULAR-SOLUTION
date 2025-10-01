import { useEffect } from 'react';
import { Form, Input, Modal, Space, Typography } from 'antd';
import type { Lead } from '../types';

interface PromotionModalProps {
  open: boolean;
  lead: Lead | null;
  onCancel: () => void;
  onConfirm: (values: { note?: string }) => void;
  confirmLoading?: boolean;
}

export const PromotionModal = ({ open, lead, onCancel, onConfirm, confirmLoading }: PromotionModalProps) => {
  const [form] = Form.useForm<{ note?: string }>();

  useEffect(() => {
    if (!open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    onConfirm(values);
  };

  return (
    <Modal
      open={open}
      title="Promuovi alla pipeline PULL"
      onCancel={onCancel}
      onOk={handleOk}
      okText="Promuovi"
      okButtonProps={{ loading: confirmLoading }}
      destroyOnClose
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Paragraph style={{ marginBottom: 0 }}>
          {lead
            ? `Confermi di promuovere "${lead.title}" in pipeline clienti attivi?`
            : 'Confermi la promozione nella pipeline clienti attivi?'}
        </Typography.Paragraph>
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item name="note" label="Nota (opzionale)">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 5 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
};
