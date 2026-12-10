import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSkillProfile, useSkillFrameworks, useSkillLabels, useSkillVocabularies } from './useSkillProfile';

const { mockUseAuth, mockSkillService, mockReadCompetencyFramework, mockIsInitialized } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockSkillService: { profileRead: vi.fn(), roleList: vi.fn() },
  mockReadCompetencyFramework: vi.fn(),
  mockIsInitialized: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('../AppInitializer', () => ({ AppInitializer: { isInitialized: mockIsInitialized } }));
vi.mock('../services/skill/competencyFrameworkRead', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/skill/competencyFrameworkRead')>()),
  readCompetencyFramework: mockReadCompetencyFramework,
}));
vi.mock('../services/skill', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/skill')>()),
  skillService: mockSkillService,
}));

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useSkillProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ userId: 'u1' });
    mockIsInitialized.mockReturnValue(true);
  });

  it('reads the profile with evidence and normalises it', async () => {
    mockSkillService.profileRead.mockResolvedValue({
      data: { skills: [{ skillId: 'hand-hygiene', frameworkId: 'fw' }, { skillId: 'ppe', frameworkId: 'fw' }, {}] },
    });
    const { result } = renderHook(() => useSkillProfile(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.skills).toHaveLength(2));

    expect(mockSkillService.profileRead).toHaveBeenCalledWith({ evidence: true });
    expect(result.current.heldCodes.has('hand-hygiene')).toBe(true);
    expect(result.current.frameworkIds).toEqual(['fw']);
    expect(result.current.isError).toBe(false);
  });

  it('surfaces a failed read as isError rather than an empty profile', async () => {
    mockSkillService.profileRead.mockRejectedValue(new Error('404'));
    const { result } = renderHook(() => useSkillProfile(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.skills).toEqual([]);
  });

  it('does not fetch without a user', () => {
    mockUseAuth.mockReturnValue({ userId: null });
    const { result } = renderHook(() => useSkillProfile(), { wrapper: createWrapper() });
    expect(mockSkillService.profileRead).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
  });
});

const httpError = (status: number) => Object.assign(new Error(`Request failed (${status})`), { status });

// lern's role/list answers 404 when a framework has no roles yet; that must read as "no roles".
describe('useSkillFrameworks with role/list', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads roles and role names', async () => {
    mockSkillService.roleList.mockResolvedValue({
      data: { frameworkId: 'fw', roles: { nurse: ['dose'] }, roleNames: { nurse: 'Nurse' } },
    });
    const { result } = renderHook(() => useSkillFrameworks(['fw', 'fw', '']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.metas.fw).toBeDefined());
    expect(mockSkillService.roleList).toHaveBeenCalledTimes(1);
    expect(mockSkillService.roleList).toHaveBeenCalledWith('fw');
    expect(result.current.metas.fw?.roleCodes).toEqual(['nurse']);
    expect(result.current.metas.fw?.roleNames).toEqual({ nurse: 'Nurse' });
  });

  it('treats a 404 as a framework with no roles', async () => {
    mockSkillService.roleList.mockRejectedValue(httpError(404));
    const { result } = renderHook(() => useSkillFrameworks(['fw']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.metas.fw).toBeDefined());
    expect(result.current.metas.fw?.roleCodes).toEqual([]);
    expect(result.current.metas.fw?.roles).toEqual({});
  });

  // Regression: with no stale time every mount and window focus refetched role/list.
  it('reads role/list once for several mounts and a window focus', async () => {
    mockSkillService.roleList.mockResolvedValue({ data: { frameworkId: 'fw', roles: {}, roleNames: {} } });
    const wrapper = createWrapper();
    const first = renderHook(() => useSkillFrameworks(['fw']), { wrapper });
    await waitFor(() => expect(first.result.current.metas.fw).toBeDefined());
    const second = renderHook(() => useSkillFrameworks(['fw']), { wrapper });
    await waitFor(() => expect(second.result.current.metas.fw).toBeDefined());
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 20));
    expect(mockSkillService.roleList).toHaveBeenCalledTimes(1);
  });

  it('still fails on other errors', async () => {
    mockSkillService.roleList.mockRejectedValue(httpError(500));
    const { result } = renderHook(() => useSkillFrameworks(['fw']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.metas.fw).toBeUndefined();
  });
});

const competencyTree = {
  framework: {
    categories: [
      {
        code: 'competency',
        index: 1,
        terms: [
          { identifier: 'c1', code: 'comp', name: 'Comp', category: 'competency', associations: [{ identifier: 's1', category: 'skill' }] },
        ],
      },
      { code: 'skill', index: 2, terms: [{ identifier: 's1', code: 'hmis', name: 'HMIS Reporting', category: 'skill' }] },
    ],
  },
};

describe('useSkillVocabularies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads names from the competency framework read', async () => {
    mockReadCompetencyFramework.mockResolvedValue(competencyTree);
    const { result } = renderHook(() => useSkillVocabularies(['fw']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.vocabularies.fw).toBeDefined());
    expect(mockReadCompetencyFramework).toHaveBeenCalledWith('fw');
    expect(result.current.vocabularies.fw?.labels.hmis).toBe('HMIS Reporting');
    expect(result.current.vocabularies.fw?.skillField).toBe('skill');
  });

  it('settles when a framework is not a competency framework, and names fall back to the code', async () => {
    mockReadCompetencyFramework.mockRejectedValue(httpError(404));
    const { result } = renderHook(() => useSkillLabels(['USF']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.labelOf('dv', 'USF')).toEqual({ name: 'Dv', resolved: false });
  });

  it('keeps the same vocabularies object across re-renders once loaded', async () => {
    mockReadCompetencyFramework.mockResolvedValue(competencyTree);
    const { result, rerender } = renderHook(() => useSkillVocabularies(['fw']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.vocabularies.fw).toBeDefined());
    const first = result.current.vocabularies;
    rerender();
    rerender();
    // A new object per render would re-run every memo keyed on it (names, path skills, My Skills).
    expect(result.current.vocabularies).toBe(first);
  });

  it('never calls role/list for names', async () => {
    mockReadCompetencyFramework.mockResolvedValue(competencyTree);
    const { result } = renderHook(() => useSkillLabels(['fw']), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.labelOf('hmis', 'fw').name).toBe('HMIS Reporting');
    expect(mockSkillService.roleList).not.toHaveBeenCalled();
  });
});

describe('useSkillProfile enabled option', () => {
  it('does not read the profile when disabled', () => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ userId: 'u1' });
    mockIsInitialized.mockReturnValue(true);
    renderHook(() => useSkillProfile({ enabled: false }), { wrapper: createWrapper() });
    expect(mockSkillService.profileRead).not.toHaveBeenCalled();
  });
});
