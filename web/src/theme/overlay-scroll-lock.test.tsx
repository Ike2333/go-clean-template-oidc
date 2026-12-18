import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, DialogContent, MenuItem, TextField } from '@mui/material';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from '../components/confirm-dialog';
import { AppearanceProvider } from './appearance-provider';

function StatusDialog() {
  const [status, setStatus] = useState('ENABLED');
  return (
    <Dialog open>
      <DialogContent>
        <TextField select label='状态' value={status} onChange={(event) => setStatus(event.target.value)}>
          <MenuItem value='ENABLED'>启用</MenuItem>
          <MenuItem value='DISABLED'>禁用</MenuItem>
        </TextField>
      </DialogContent>
    </Dialog>
  );
}

function expectBodyScrollable() {
  expect(document.body.style.overflow).not.toBe('hidden');
  expect(document.body.style.paddingRight).toBe('');
}

describe('overlay scroll locking', () => {
  it('keeps body scrolling when a confirmation dialog and its select menu open', async () => {
    document.body.removeAttribute('style');
    render(
      <AppearanceProvider>
        <ConfirmDialog open title='删除角色' description='确认删除该角色？' onClose={() => {}} onConfirm={() => {}} />
      </AppearanceProvider>,
    );
    expectBodyScrollable();
  });

  it('keeps body scrolling when a dialog contains a select menu', async () => {
    document.body.removeAttribute('style');
    render(
      <AppearanceProvider>
        <StatusDialog />
      </AppearanceProvider>,
    );
    expectBodyScrollable();

    await userEvent.click(screen.getByRole('combobox', { name: '状态' }));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expectBodyScrollable();
  });
});
