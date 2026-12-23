import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readCompetencyFramework } from '../services/skill/competencyFrameworkRead';
import { searchLearnerFrameworks } from '../services/skill/learnerFrameworks';
import { useFrameworkNames, useLearnerFrameworkSearch } from './useLearnerFrameworks';

// The org comes from the signed-in learner's profile, not ChannelManager (resolved once at start).
let profile: Record<string, unknown> | undefined = { rootOrgId: 'org1' };
let profileLoading = false;
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ userId: 'u1' }) }));
vi.mock('./useUser', () => ({
  useUser: () => ({ data: profileLoading ? undefined : profile, isLoading: profileLoading }),
}));
vi.mock('../AppInitializer', () => ({ AppInitializer: { isInitialized: () => true } }));
vi.mock('../services/skill/learnerFrameworks', async (orig) => ({
  ...(await orig<typeof import('../services/skill/learnerFrameworks')>()),
  searchLearnerFrameworks: vi.fn(),
}));
vi.mock('../services/skill/competencyFrameworkRead', async (orig) => ({
  ...(await orig<typeof import('../services/skill/competencyFrameworkRead')>()),
  readCompetencyFramework: vi.fn(),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  vi.clearAllMocks();
  profile = { rootOrgId: 'org1' };
  profileLoading = false;
});

describe('useLearnerFrameworkSearch', () => {
  it("searches the learner's org once enabled", async () => {
    vi.mocked(searchLearnerFrameworks).mockResolvedValue([{ id: 'fw', name: 'Nursing' }]);
    const { result } = renderHook(() => useLearnerFrameworkSearch('nur', true), { wrapper });
    await waitFor(() => expect(result.current.frameworks).toHaveLength(1));
    expect(searchLearnerFrameworks).toHaveBeenCalledWith('org1', 'nur');
  });

  it("falls back to the root org's hashTagId", async () => {
    profile = { rootOrg: { hashTagId: 'org2' } };
    vi.mocked(searchLearnerFrameworks).mockResolvedValue([]);
    renderHook(() => useLearnerFrameworkSearch('', true), { wrapper });
    await waitFor(() => expect(searchLearnerFrameworks).toHaveBeenCalledWith('org2', ''));
  });

  it('waits while disabled, or while the profile loads', () => {
    expect(
      renderHook(() => useLearnerFrameworkSearch('', false), { wrapper }).result.current.isLoading,
    ).toBe(false);
    profileLoading = true;
    const { result } = renderHook(() => useLearnerFrameworkSearch('', true), { wrapper });
    expect(searchLearnerFrameworks).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ isLoading: true, isError: false });
  });

  // e.g. the app started offline and the profile could not be read: say so, rather than spin forever
  it('reports an error when there is no org to search in', () => {
    profile = undefined;
    const { result } = renderHook(() => useLearnerFrameworkSearch('', true), { wrapper });
    expect(searchLearnerFrameworks).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ isLoading: false, isError: true });
  });
});

describe('useFrameworkNames', () => {
  it('names frameworks from their read, keeping the id when a read fails', async () => {
    vi.mocked(readCompetencyFramework).mockImplementation(async (id) => {
      if (id === 'gone') throw new Error('404');
      return { framework: { name: 'Nursing' } };
    });
    const { result } = renderHook(() => useFrameworkNames(['fw', 'gone', 'fw']), { wrapper });
    await waitFor(() => expect(result.current('fw')).toBe('Nursing'));
    expect(result.current('gone')).toBe('gone');
  });
});
