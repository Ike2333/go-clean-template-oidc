import { StrictMode } from 'react';
import type { SyntheticEvent } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionButton } from './action-button';
import { StatusSwitch } from './status-switch';
import { REFRESH_ANIMATION_MS } from '../hooks/use-refresh-guard';

describe('ActionButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reserves both labels and runs at most once per second', () => {
    const onClick = vi.fn();
    render(
      <ActionButton icon={<span data-testid='icon' />} loadingLabel='刷新中…' onClick={onClick}>
        刷新
      </ActionButton>,
    );

    expect(screen.getByText('刷新')).toBeInTheDocument();
    expect(screen.getByText('刷新中…')).toBeInTheDocument();
    const button = screen.getByRole('button');

    fireEvent.click(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(999));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(1));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('spins the refresh icon and debounces backend calls behind one turn', () => {
    const onClick = vi.fn();
    render(
      <ActionButton
        refresh
        icon={<span data-testid='refresh-icon' />}
        loading
        loadingLabel='刷新中…'
        onClick={onClick}
      >
        刷新
      </ActionButton>,
    );

    const button = screen.getByRole('button');
    expect(button).toBeEnabled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('刷新中…')).not.toBeInTheDocument();

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).toBeEnabled();

    // A click during the turn restarts the animation but does not call the API.
    act(() => vi.advanceTimersByTime(100));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    // The deadline was reset by the second click, so the turn is still active.
    act(() => vi.advanceTimersByTime(REFRESH_ANIMATION_MS - 100));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    // After the restarted turn has fully ended, the next click refreshes again.
    act(() => vi.advanceTimersByTime(REFRESH_ANIMATION_MS));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('submits the enclosing form exactly once', () => {
    const onSubmit = vi.fn((event: SyntheticEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <ActionButton type='submit' icon={<span />} loadingLabel='登录中…'>
          登录
        </ActionButton>
      </form>,
    );

    fireEvent.click(screen.getByRole('button'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('clears the running state under StrictMode after the promise settles', async () => {
    let resolve: () => void = () => {};
    const pending = new Promise<void>((done) => {
      resolve = done;
    });
    render(
      <StrictMode>
        <ActionButton icon={<span />} loadingLabel='刷新中…' onClick={() => pending}>
          刷新
        </ActionButton>
      </StrictMode>,
    );

    const button = screen.getByRole('button');
    fireEvent.click(button);
    expect(button).toBeDisabled();

    await act(async () => {
      resolve();
      await pending;
    });
    act(() => vi.advanceTimersByTime(1000));
    expect(button).toBeEnabled();
  });

  it('stays busy until a returned promise settles', async () => {
    let resolve: () => void = () => {};
    const pending = new Promise<void>((done) => {
      resolve = done;
    });
    render(
      <ActionButton icon={<span />} loadingLabel='保存中…' onClick={() => pending}>
        保存
      </ActionButton>,
    );

    const button = screen.getByRole('button');
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(screen.getByText('保存中…')).toBeInTheDocument();

    await act(async () => {
      resolve();
      await pending;
    });
    // The one-second cooldown still keeps the button disabled after a fast response.
    expect(button).toBeDisabled();
    act(() => vi.advanceTimersByTime(1000));
    expect(button).toBeEnabled();
  });
});

describe('StatusSwitch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores rapid toggles for one second', () => {
    const onStatusChange = vi.fn();
    render(
      <StatusSwitch checked={false} label='切换用户状态' onStatusChange={onStatusChange} />,
    );

    const toggle = screen.getByRole('switch', { name: '切换用户状态' });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith(true);

    act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(toggle);
    expect(onStatusChange).toHaveBeenCalledTimes(2);
  });
});
