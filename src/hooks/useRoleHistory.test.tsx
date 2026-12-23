import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRoleHistory } from './useRoleHistory';
import { skillService } from '../services/skill';

vi.mock('../services/skill', () => ({ skillService: { roleHistory: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userId: 'me' }) }));
vi.mock('../AppInitializer', () => ({ AppInitializer: { isInitialized: () => true } }));

const ROW = {
  frameworkId: 'fw',
  assignedRole: 'qa',
  targetRoles: ['lead'],
  source: 'HRMS',
  changedBy: 'admin-1',
  changedOn: '2026-12-09T09:59:35.323+00:00',
};
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

beforeEach(() => vi.clearAllMocks());

describe('useRoleHistory (mobile)', () => {
  it("builds the learner's timeline, enveloped or not", async () => {
    vi.mocked(skillService.roleHistory).mockResolvedValue({ data: { result: { history: [ROW] } }, status: 200, headers: {} } as never);
    const { result } = renderHook(() => useRoleHistory(), { wrapper });
    await waitFor(() => expect(result.current.timeline).toBeDefined());
    expect(result.current.timeline?.tenures[0]).toMatchObject({ role: 'qa', by: { kind: 'admin', userId: 'admin-1' } });
    expect(result.current.timeline?.goals).toHaveLength(1);
  });
});
