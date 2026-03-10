import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CharacterManager from './CharacterManager';
import * as characterService from '../services/characterService';
import { Character } from '../services/characterService';

// Mock dependencies
vi.mock('react-window', () => ({
  FixedSizeList: ({ children, itemCount, itemSize, itemData, height, width }: any) => (
    <div data-testid="virtual-list" style={{ height, width }}>
      {Array.from({ length: itemCount }).map((_, index) => (
        <div key={index} data-testid="virtual-row">
            {children({ index, style: { height: itemSize }, data: itemData })}
        </div>
      ))}
    </div>
  ),
}));

vi.mock('react-virtualized-auto-sizer', () => ({
  default: ({ children }: any) => {
    return children({ height: 500, width: 300 });
  },
}));

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('CharacterManager Component', () => {
  const mockProjectId = 'proj-123';
  const mockCharacters = [
    { id: '1', name: 'Alice', description: 'A brave girl', project_id: mockProjectId },
    { id: '2', name: 'Bob', description: 'A quiet boy', project_id: mockProjectId },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(characterService, 'getCharacters').mockResolvedValue(mockCharacters);
  });

  it('renders character list correctly', async () => {
    render(<CharacterManager projectId={mockProjectId} />);
    
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });
  });

  it('filters characters based on search text', async () => {
    render(<CharacterManager projectId={mockProjectId} />);
    
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('搜索人物...');
    fireEvent.change(searchInput, { target: { value: 'Alice' } });

    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });
  });

  it('opens add character modal', async () => {
    render(<CharacterManager projectId={mockProjectId} />);
    
    const addButton = screen.getByRole('button', { name: /plus/i });
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(screen.getByText('添加人物')).toBeInTheDocument();
    });
  });

  it('calls createCharacter on modal ok', async () => {
    const createSpy = vi.spyOn(characterService, 'createCharacter').mockResolvedValue({ id: '3', name: 'Charlie', description: 'New', project_id: mockProjectId });
    render(<CharacterManager projectId={mockProjectId} />);
    
    fireEvent.click(screen.getByRole('button', { name: /plus/i }));
    
    await waitFor(() => screen.getByText('添加人物'));
    
    fireEvent.change(screen.getByLabelText('人物名称'), { target: { value: 'Charlie' } });
    fireEvent.change(screen.getByLabelText('综合描述'), { target: { value: 'New' } });
    
    // Find save button
    const saveButton = screen.getByText('保存');
    fireEvent.click(saveButton);
    
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(mockProjectId, { name: 'Charlie', description: 'New' });
    });
  });

  it('calls updateCharacter on edit modal ok', async () => {
    const user = userEvent.setup();
    const updateSpy = vi.spyOn(characterService, 'updateCharacter').mockResolvedValue({ id: '1', name: 'Alice Updated', description: 'Updated', project_id: mockProjectId });
    render(<CharacterManager projectId={mockProjectId} />);
    
    await waitFor(() => screen.getByText('Alice'));

    const editButtons = screen.getAllByLabelText('edit');
    await user.click(editButtons[0]);
    
    await waitFor(() => screen.getByText('编辑人物'));
    
    const nameInput = screen.getByLabelText('人物名称');
    await user.clear(nameInput);
    await user.type(nameInput, 'Alice Updated');
    
    // Use fireEvent for Modal button
    const saveButton = screen.getByText('保存');
    fireEvent.click(saveButton);
    
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('1', expect.objectContaining({ name: 'Alice Updated' }));
    });
  });

  it('calls deleteCharacter on confirm', async () => {
    const user = userEvent.setup();
    const deleteSpy = vi.spyOn(characterService, 'deleteCharacter').mockResolvedValue(undefined);
    render(<CharacterManager projectId={mockProjectId} />);
    
    await waitFor(() => screen.getByText('Alice'));

    const deleteButtons = screen.getAllByLabelText('delete');
    await user.click(deleteButtons[0]);

    // Popconfirm should appear
    await waitFor(() => screen.getByText('确认删除该人物？'));
    
    // Find confirm button directly in DOM (Portal)
    await waitFor(() => {
      const btn = document.querySelector('.ant-popover .ant-btn-primary');
      if (!btn) throw new Error('Confirm button not found');
    });
    
    const confirmButton = document.querySelector('.ant-popover .ant-btn-primary')!;
    
    // Use fireEvent to click
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('1');
    });
  });
});
