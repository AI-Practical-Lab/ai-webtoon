import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import HomePage from '../HomePage';
import * as projectService from '../../services/projectService';
import * as assetsService from '../../services/assetsService';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Mock services
vi.mock('../../services/projectService');
vi.mock('../../services/assetsService');
vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({}),
  },
}));

// Mock useStore
const mockSetAuthModalOpen = vi.fn();
vi.mock('../../store/useStore', () => ({
  default: () => ({
    user: { id: 'user1', username: 'testuser' },
    setAuthModalOpen: mockSetAuthModalOpen,
  }),
}));

// Mock environment variables
vi.stubGlobal('import.meta', {
  env: {
    VITE_PROMO_VIDEO_URL: 'http://example.com/video.mp4'
  }
});

describe('HomePage', () => {
  const mockCategories = [
    { id: 'cat1', name: 'Category 1', code: 'c1', description: 'd1' },
    { id: 'cat2', name: 'Category 2', code: 'c2', description: 'd2' },
  ];

  const mockProjects = [
    {
      id: 'proj1',
      title: 'Project 1',
      status: 'completed',
      category_name: 'Category 1',
      created_at: '2023-01-01',
      asset_category_id: 'cat1',
      aspect_ratio: '16:9',
    },
    {
      id: 'proj2',
      title: 'Project 2',
      status: 'draft',
      category_name: 'Category 2',
      created_at: '2023-01-02',
      asset_category_id: 'cat2',
      aspect_ratio: '16:9',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (assetsService.getAssetCategories as any).mockResolvedValue(mockCategories);
    (projectService.getProjects as any).mockResolvedValue({
      items: mockProjects,
      total: 2,
      page: 1,
      page_size: 8,
    });
  });

  it('renders filter dropdown with categories', async () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('所有分类')).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Category 1' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Category 2' })).toBeInTheDocument();
    });
  });

  it('filters projects when category is selected', async () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    );

    // Wait for initial load
    await waitFor(() => {
      expect(projectService.getProjects).toHaveBeenCalledWith(1, 8, '', undefined, '');
    });

    // Select a category
    // Note: The select element is the one with categories.
    // There might be other inputs, but this is the only combobox currently or we can find by display value.
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'cat1' } });

    // Verify API called with new category
    await waitFor(() => {
      expect(projectService.getProjects).toHaveBeenCalledWith(1, 8, '', undefined, 'cat1');
    });
  });

  it('displays category tags on project cards', async () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Project 1')).toBeInTheDocument();
      // Check for category tags
      const tags1 = screen.getAllByText('Category 1');
      expect(tags1.length).toBeGreaterThan(0);
      const tags2 = screen.getAllByText('Category 2');
      expect(tags2.length).toBeGreaterThan(0);
    });
  });

  it('initializes filter from URL', async () => {
    render(
      <MemoryRouter initialEntries={['/?category=cat2']}>
        <Routes>
          <Route path="/" element={<HomePage />} />
        </Routes>
      </MemoryRouter>
    );

    // Verify API called with category from URL
    await waitFor(() => {
      expect(projectService.getProjects).toHaveBeenCalledWith(1, 8, '', undefined, 'cat2');
    });

    // Verify dropdown value
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('cat2');
  });
});
