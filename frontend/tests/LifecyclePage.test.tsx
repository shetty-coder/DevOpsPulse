import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LifecyclePage } from '../src/pages/LifecyclePage';

vi.mock('../src/api/client', () => ({
  apiClient: {
    getDashboard: vi.fn().mockRejectedValue(new Error('offline')),
  },
}));

describe('LifecyclePage', () => {
  it('renders all 8 DevOps stages and navigates via clicks and keyboard arrows', () => {
    render(
      <MemoryRouter>
        <LifecyclePage />
      </MemoryRouter>
    );

    const stages = ['Plan', 'Code', 'Build', 'Test', 'Release', 'Deploy', 'Operate', 'Monitor'];
    for (const s of stages) {
      expect(screen.getByRole('tab', { name: new RegExp(s, 'i') })).toBeInTheDocument();
    }

    expect(screen.getByRole('heading', { name: '1. Plan' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next Stage' }));
    expect(screen.getByRole('heading', { name: '2. Code' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: '3. Build' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: '2. Code' })).toBeInTheDocument();
  });
});
