import { Alert } from '@mui/material';

/**
 * Reserves the error-message row in a form even when there is nothing to show.
 * `visibility` keeps the Alert's exact height in the layout while removing the
 * placeholder from the accessibility tree; the form and its buttons therefore
 * never move when an error appears or disappears.
 */
export function FormErrorSlot({ error }: { error: string | null }) {
  return (
    <Alert
      severity='error'
      role={error ? 'alert' : undefined}
      aria-hidden={error ? undefined : true}
      sx={{ mb: 2.5, visibility: error ? 'visible' : 'hidden' }}
    >
      {error ?? '\u00A0'}
    </Alert>
  );
}
