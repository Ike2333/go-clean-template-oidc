import { useEffect, useRef, useState } from 'react';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { Box, Button, CircularProgress } from '@mui/material';
import { ACTION_COOLDOWN_MS, useActionCooldown } from '../hooks/use-action-cooldown';
import { useRefreshGuard } from '../hooks/use-refresh-guard';
import { RefreshIcon } from './refresh-icon';

type ButtonProps = ComponentProps<typeof Button>;

export interface ActionButtonProps
  extends Omit<ButtonProps, 'children' | 'onClick' | 'startIcon'> {
  children: ReactNode;
  /** Leading icon. Provide it when `loading` is used so the icon slot exists in every state. */
  icon?: ReactNode;
  loading?: boolean;
  /** Optional label shown while busy. Both labels are laid out, so the width never changes. */
  loadingLabel?: ReactNode;
  /**
   * Refresh-button mode: keep the button enabled and label stable, spin the
   * leading refresh icon once, and debounce backend calls behind that turn.
   */
  refresh?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  cooldownMs?: number;
}

/**
 * Button for actions that call the backend.
 * <p>
 * The outer Button is stable across state changes: only the leading icon and
 * the visible label slot change. Both idle and busy labels occupy the same grid
 * cell, so the button width is reserved for the longest label from the first
 * render and the surrounding toolbar never shifts. Clicks are debounced for at
 * least one second and a returned Promise keeps the button busy until it settles.
 */
export function ActionButton({
  children,
  icon,
  loading = false,
  loadingLabel,
  refresh = false,
  onClick,
  cooldownMs = ACTION_COOLDOWN_MS,
  disabled,
  type,
  ...rest
}: ActionButtonProps) {
  const { coolingDown, run } = useActionCooldown(cooldownMs);
  const { spinning, spinKey, beginRefresh } = useRefreshGuard();
  const [running, setRunning] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    // React StrictMode runs setup -> cleanup -> setup in development.
    // Restore the flag on every setup so the second mount can still clear running.
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const busy = refresh ? false : loading || coolingDown || running;

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (refresh) {
      event.preventDefault();
      if (!beginRefresh()) return;
      const result = onClick?.(event);
      if (isPromiseLike(result)) {
        void Promise.resolve(result).catch(() => {
          // The caller already surfaces the failure.
        });
      }
      return;
    }

    if (busy) return;

    const submitter = event.currentTarget;
    const form = submitter.form;
    if (type === 'submit' && form && !onClick) {
      // React may flush the coolingDown/disabled state before the browser runs
      // the button's default form submission, which cancels the submit. Submit
      // explicitly while the button is still enabled, then consume the cooldown.
      event.preventDefault();
      run(() => form.requestSubmit(submitter));
      return;
    }

    run(() => {
      const result = onClick?.(event);
      if (isPromiseLike(result)) {
        setRunning(true);
        void Promise.resolve(result)
          .finally(() => {
            if (mountedRef.current) setRunning(false);
          })
          .catch(() => {
            // The caller already surfaces the failure; avoid an unhandled rejection here.
          });
      }
    });
  }

  const leadingIcon = busy ? <CircularProgress size={14} color='inherit' aria-hidden /> : icon;
  const hasLoadingLabel = !refresh && loadingLabel !== undefined && loadingLabel !== null;
  const leadingContent = refresh ? (
    <RefreshIcon spinning={spinning} spinKey={spinKey}>
      {icon}
    </RefreshIcon>
  ) : (
    leadingIcon
  );

  return (
    <Button
      {...rest}
      type={type}
      disabled={refresh ? disabled : busy || disabled}
      aria-busy={refresh ? undefined : busy || undefined}
      onClick={handleClick}
      startIcon={
        icon || busy ? (
          <Box
            component='span'
            sx={{ width: 18, height: 18, display: 'inline-grid', placeItems: 'center', flexShrink: 0 }}
          >
            {leadingContent}
          </Box>
        ) : undefined
      }
    >
      <Box
        component='span'
        sx={{
          display: 'inline-grid',
          alignItems: 'center',
          '& > span': { gridArea: '1 / 1', whiteSpace: 'nowrap' },
        }}
      >
        <Box
          component='span'
          sx={{ visibility: busy && hasLoadingLabel ? 'hidden' : 'visible' }}
        >
          {children}
        </Box>
        {hasLoadingLabel ? (
          <Box component='span' sx={{ visibility: busy ? 'visible' : 'hidden' }}>
            {loadingLabel}
          </Box>
        ) : null}
      </Box>
    </Button>
  );
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}
