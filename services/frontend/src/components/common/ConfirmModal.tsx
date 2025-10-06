import { useEffect, useMemo, useState } from 'react';
import { Alert, Input, Modal, Typography } from 'antd';

const { Text, Paragraph, Title } = Typography;

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: string;
  textareaLabel?: string;
  textareaPlaceholder?: string;
  textareaRequired?: boolean;
  confirmText?: string;
  cancelText?: string;
  defaultValue?: string;
  onConfirm: (value: string) => Promise<void>;
  onClose: () => void;
  autoFocus?: boolean;
}

export const ConfirmModal = ({
  open,
  title,
  description,
  textareaLabel,
  textareaPlaceholder,
  textareaRequired,
  confirmText,
  cancelText,
  defaultValue,
  onConfirm,
  onClose,
  autoFocus = true,
}: ConfirmModalProps) => {
  const [value, setValue] = useState(defaultValue ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue(defaultValue ?? '');
      setError(null);
    }
  }, [defaultValue, open]);

  const confirmLabel = confirmText ?? 'Conferma';
  const cancelLabel = cancelText ?? 'Annulla';

  const textareaId = useMemo(() => `confirm-modal-textarea-${Math.random().toString(36).slice(2, 9)}`, []);

  const handleConfirm = async () => {
    if (textareaRequired && !value.trim()) {
      setError('Questo campo è obbligatorio.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onConfirm(value.trim());
      onClose();
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : typeof caughtError === 'string'
            ? caughtError
            : 'Operazione non riuscita.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (!loading) {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onCancel={handleCancel}
      onOk={handleConfirm}
      okText={confirmLabel}
      cancelText={cancelLabel}
      confirmLoading={loading}
      centered
      destroyOnClose
      title={<Title level={4} style={{ margin: 0 }}>{title}</Title>}
      afterClose={() => {
        setValue(defaultValue ?? '');
        setError(null);
      }}
    >
      <div style={{ display: 'grid', gap: 16 }}>
        {description ? <Paragraph>{description}</Paragraph> : null}
        {textareaLabel ? (
          <label htmlFor={textareaId} style={{ display: 'grid', gap: 8 }}>
            <Text strong>{textareaLabel}</Text>
            <Input.TextArea
              id={textareaId}
              ref={autoFocus ? ((node) => node?.focus()) : undefined}
              placeholder={textareaPlaceholder}
              autoSize={{ minRows: 3, maxRows: 6 }}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              disabled={loading}
            />
          </label>
        ) : null}
        {error ? <Alert type="error" showIcon message={error} /> : null}
      </div>
    </Modal>
  );
};
