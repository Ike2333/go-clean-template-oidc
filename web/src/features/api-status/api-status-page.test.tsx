import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import ApiStatusPage from './api-status-page';

it('shows the API catalog with no health or request boundary panels', () => {
  render(<ApiStatusPage />);
  expect(screen.getByRole('heading', { name: 'API 状态' })).toBeInTheDocument();
  expect(screen.getByRole('table', { name: '后端接口清单' })).toBeInTheDocument();
  expect(screen.queryByText('后端健康')).not.toBeInTheDocument();
  expect(screen.queryByText('请求边界')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '重新检查' })).not.toBeInTheDocument();
});
