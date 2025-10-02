import { Modal } from 'antd';
import type { ReactNode } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  okText?: string;
  cancelText?: string;
  confirmLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  children?: ReactNode;
}

export const ConfirmModal = ({
  open,
  title,
  description,
  okText = 'Conferma',
  cancelText = 'Annulla',
  confirmLoading,
  onConfirm,
  onCancel,
  danger,
  children,
}: ConfirmModalProps) => (
  <Modal
    open={open}
    title={title}
    okText={okText}
    cancelText={cancelText}
    onOk={onConfirm}
    onCancel={onCancel}
    okButtonProps={{ loading: confirmLoading, danger }}
    destroyOnClose
  >
    {description}
    {children}
  </Modal>
);
