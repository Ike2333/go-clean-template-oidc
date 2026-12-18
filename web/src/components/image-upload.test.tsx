import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ImageUpload } from './image-upload';

describe('ImageUpload (logo mode)', () => {
  it('previews the current logo instead of opening the file picker', async () => {
    const remove = vi.fn();
    render(
      <ImageUpload kind='logo' size={88} value='https://example.com/logo.png' name='Acme' onUpload={vi.fn()} onRemove={remove} />,
    );

    const input = screen.getByLabelText('选择组织 Logo 图片') as HTMLInputElement;
    const picker = vi.spyOn(input, 'click').mockImplementation(() => {});

    await userEvent.click(screen.getByRole('button', { name: '预览组织 Logo 大图' }));
    expect(picker).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Acme Logo大图预览' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '关闭预览' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '组织 Logo 操作' }));
    await userEvent.click(screen.getByRole('menuitem', { name: '上传图片' }));
    expect(picker).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: '组织 Logo 操作' }));
    await userEvent.click(screen.getByRole('menuitem', { name: '移除图片' }));
    expect(remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: '确认移除' }));
    expect(remove).toHaveBeenCalledOnce();
  });
});
