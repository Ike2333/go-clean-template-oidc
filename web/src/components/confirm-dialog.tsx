import { translate as tr, useTranslation } from '../i18n';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import type { ReactNode } from 'react';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import { ActionButton } from './action-button';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = tr('确认'),
  confirmColor = 'primary',
  loading = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  confirmColor?: 'primary' | 'error';
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslation();
  return (
    <Dialog open={open} onClose={loading ? undefined : onClose} maxWidth='xs' fullWidth aria-labelledby='confirm-title'>
      <DialogTitle id='confirm-title'>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText component='div'>{description}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          {t('取消')}
        </Button>
        <ActionButton
          color={confirmColor}
          variant='contained'
          icon={confirmColor === 'error' ? <DeleteOutlineRounded /> : <TaskAltRounded />}
          loading={loading}
          loadingLabel={t('处理中…')}
          onClick={onConfirm}
        >
          {confirmLabel}
        </ActionButton>
      </DialogActions>
    </Dialog>
  );
}
