import type { ComponentProps } from 'react';
import { Switch } from '@mui/material';
import { ACTION_COOLDOWN_MS, useActionCooldown } from '../hooks/use-action-cooldown';

type SwitchProps = ComponentProps<typeof Switch>;

export interface StatusSwitchProps
  extends Omit<SwitchProps, 'checked' | 'disabled' | 'onChange' | 'slotProps'> {
  checked: boolean;
  disabled?: boolean;
  loading?: boolean;
  label: string;
  onStatusChange: (checked: boolean) => void;
  cooldownMs?: number;
}

/**
 * Controlled switch for status mutations. A click runs the change immediately,
 * then ignores further input for at least one second so an impatient double
 * click cannot start two requests. The switch keeps its fixed size; only the
 * checked/disabled state and the busy attribute change.
 */
export function StatusSwitch({
  checked,
  disabled,
  loading = false,
  label,
  onStatusChange,
  cooldownMs = ACTION_COOLDOWN_MS,
  ...rest
}: StatusSwitchProps) {
  const { coolingDown, run } = useActionCooldown(cooldownMs);
  const busy = loading || coolingDown;

  return (
    <Switch
      {...rest}
      checked={checked}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onChange={(event) => {
        const next = event.target.checked;
        run(() => onStatusChange(next));
      }}
      slotProps={{ input: { 'aria-label': label } }}
    />
  );
}
