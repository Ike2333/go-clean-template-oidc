import { translate as tr } from '../i18n';
import { useState } from 'react';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';

type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'slotProps'> & {
  showLabel?: string;
  hideLabel?: string;
};

export function PasswordField({
  showLabel = tr('显示密码'),
  hideLabel = tr('隐藏密码'),
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position='end'>
              <IconButton
                aria-label={visible ? hideLabel : showLabel}
                onClick={() => setVisible((value) => !value)}
                edge='end'
              >
                {visible ? <VisibilityOffOutlined fontSize='small' /> : <VisibilityOutlined fontSize='small' />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
