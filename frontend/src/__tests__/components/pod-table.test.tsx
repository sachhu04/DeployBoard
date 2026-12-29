import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PodTable } from '@/components/dashboard/pod-table';
import type { Pod } from '@/lib/types';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The terminal and editor initialize browser APIs outside this table's contract.
vi.mock('@/components/dashboard/terminal-dialog', () => ({ TerminalDialog: () => null }));
vi.mock('@/components/dashboard/yaml-dialog', () => ({ YamlDialog: () => null }));

describe('PodTable', () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const mockPods: Pod[] = [
    {
      name: 'test-pod-1',
      namespace: 'default',
      status: 'Running',
      restarts: 0,
      age: '5m',
      node: 'node-1',
      created_at: '2026-07-01T10:55:00Z',
      ip: '10.244.0.2',
    },
    {
      name: 'test-pod-2',
      namespace: 'default',
      status: 'CrashLoopBackOff',
      restarts: 5,
      age: '1h',
      node: 'node-2',
      created_at: '2026-07-01T10:00:00Z',
      ip: '10.244.0.3',
    },
  ];

  it('renders correctly with pods', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <PodTable pods={mockPods} isLoading={false} />
      </QueryClientProvider>
    );
    
    // Check headers
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
    
    // Check pod data
    expect(screen.getByText('test-pod-1')).toBeInTheDocument();
    expect(screen.getByText('test-pod-2')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('CrashLoopBackOff')).toBeInTheDocument();
  });

  it('renders action buttons', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <PodTable pods={[mockPods[0]]} isLoading={false} />
      </QueryClientProvider>
    );
    
    expect(screen.getByRole('button', { name: 'Exec Shell' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Pod' })).toBeInTheDocument();
  });
});
