import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLearningPath } from './useLearningPath';
import { LP_HIERARCHY_NO_ASSESSMENTS } from '../services/learningPath/__fixtures__/lpHierarchyNoAssessments.fixture';

const { mockUseAuth, mockUseCollection, mockUseViewerSummary, mockUseLearningPathEnrollment, mockUseLevelWaivers, mockUseRefreshWhileUnlocking } =
  vi.hoisted(() => ({
    mockUseAuth: vi.fn(),
    mockUseCollection: vi.fn(),
    mockUseViewerSummary: vi.fn(),
    mockUseLearningPathEnrollment: vi.fn(),
    mockUseLevelWaivers: vi.fn(),
    mockUseRefreshWhileUnlocking: vi.fn(),
  }));

vi.mock('./useSkillFields', () => ({
  useSkillFields: () => ({ fieldOf: () => undefined, isLoading: false }),
}));
vi.mock('./useSkillProfile', () => ({
  useSkillLabels: () => ({ labelOf: (code: string) => ({ name: code, resolved: false }), isLoading: false }),
}));
vi.mock('../contexts/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('./useCollection', () => ({ useCollection: mockUseCollection }));
vi.mock('./useViewerSummary', () => ({ useViewerSummary: mockUseViewerSummary }));
vi.mock('./useRefreshWhileUnlocking', () => ({ useRefreshWhileUnlocking: mockUseRefreshWhileUnlocking }));
vi.mock('./useLearningPathEnrollment', () => ({ useLearningPathEnrollment: mockUseLearningPathEnrollment }));
vi.mock('./useLevelWaivers', () => ({ useLevelWaivers: mockUseLevelWaivers }));

function record(overrides: Record<string, unknown>) {
  return { userId: 'u1', active: true, status: 1, progress: 0, contentStatus: {}, ...overrides };
}

describe('useLearningPath', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ isAuthenticated: true, userId: 'u1' });
    mockUseLevelWaivers.mockReturnValue({});
    // `isEnrolled` is explicit: `deriveLevelStatuses` defaults it to `true`, so
    // leaving it undefined would silently never exercise the unenrolled guard.
    mockUseLearningPathEnrollment.mockReturnValue({ effectiveContextId: 'ctx1', isEnrolled: true });
  });

  it('is loading while the hierarchy is fetching', () => {
    mockUseCollection.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseViewerSummary.mockReturnValue({ data: [], isLoading: false });

    const { result } = renderHook(() => useLearningPath('lp1', undefined));
    expect(result.current.isLoading).toBe(true);
  });

  it('derives a not-enrolled, all-zero model when there is no hierarchy data yet', () => {
    mockUseCollection.mockReturnValue({ data: null, isLoading: false, isError: false });
    mockUseViewerSummary.mockReturnValue({ data: [], isLoading: false });

    const { result } = renderHook(() => useLearningPath('lp1', undefined));
    expect(result.current.model.levels).toEqual([]);
    expect(result.current.progress.pct).toBe(0);
    expect(result.current.certificateUnlocked).toBe(false);
  });

  it('composes hierarchy + Viewer Service summary into progress/status/certificate state', () => {
    mockUseCollection.mockReturnValue({
      data: { hierarchyRoot: LP_HIERARCHY_NO_ASSESSMENTS, createdBy: 'other-user', trackable: { enabled: 'Yes' } },
      isLoading: false,
      isError: false,
    });
    const pathSummary = record({
      collectionId: 'do_2146317230884208641312',
      contextId: 'ctx1',
      completionPercentage: 50,
    });
    const firstCourse = record({
      collectionId: 'do_2146316303263006721126',
      contextId: 'ctx1:do_2146316303263006721126',
    });
    mockUseViewerSummary.mockReturnValue({ data: [pathSummary, firstCourse], isLoading: false });

    const { result } = renderHook(() => useLearningPath('do_2146317230884208641312', 'ctx1'));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.policy).toBe('Fixed');
    expect(result.current.progress.pct).toBe(50);
    expect(result.current.levelStatuses).toHaveLength(2);
    // Enrolled in level 1's course only, so level 2 is still locked
    expect(result.current.levelStatuses[0]).not.toBe('locked');
    expect(result.current.levelStatuses[1]).toBe('locked');
    expect(mockUseRefreshWhileUnlocking).toHaveBeenLastCalledWith(false);
    expect(result.current.isTrackable).toBe(true);
    expect(result.current.isCreatorViewingOwnPath).toBe(false);
  });

  it('keeps refreshing while the next course enrolment has not arrived', () => {
    mockUseCollection.mockReturnValue({
      data: { hierarchyRoot: LP_HIERARCHY_NO_ASSESSMENTS },
      isLoading: false,
      isError: false,
    });
    mockUseViewerSummary.mockReturnValue({ data: [], isLoading: false });

    const { result } = renderHook(() => useLearningPath('do_2146317230884208641312', 'ctx1'));
    expect(result.current.levelStatuses).toEqual(['locked', 'locked']);
    expect(mockUseRefreshWhileUnlocking).toHaveBeenLastCalledWith(true);
  });

  it('locks every level for an unenrolled learner, regardless of policy', () => {
    mockUseCollection.mockReturnValue({
      data: { hierarchyRoot: LP_HIERARCHY_NO_ASSESSMENTS },
      isLoading: false,
      isError: false,
    });
    mockUseLearningPathEnrollment.mockReturnValue({ effectiveContextId: undefined, isEnrolled: false });
    mockUseViewerSummary.mockReturnValue({ data: [], isLoading: false });

    const { result } = renderHook(() => useLearningPath('do_2146317230884208641312', undefined));

    expect(result.current.levelStatuses).toHaveLength(2);
    expect(result.current.levelStatuses.every((s) => s === 'locked')).toBe(true);
  });

  it('marks isCreatorViewingOwnPath when the current user authored the path', () => {
    mockUseCollection.mockReturnValue({
      data: { hierarchyRoot: LP_HIERARCHY_NO_ASSESSMENTS, createdBy: 'u1' },
      isLoading: false,
      isError: false,
    });
    mockUseViewerSummary.mockReturnValue({ data: [], isLoading: false });

    const { result } = renderHook(() => useLearningPath('lp1', undefined));
    expect(result.current.isCreatorViewingOwnPath).toBe(true);
  });

  it('unlocks the certificate once every level and the outcome assessment are complete', () => {
    mockUseCollection.mockReturnValue({
      data: { hierarchyRoot: LP_HIERARCHY_NO_ASSESSMENTS },
      isLoading: false,
      isError: false,
    });
    const pathSummary = record({
      collectionId: 'do_2146317230884208641312',
      contextId: 'ctx1',
      completionPercentage: 100,
      contentStatus: {
        do_21463158442296934411: 2,
        do_214631592231313408130: 2,
        do_214631615408873472110: 2,
      },
    });
    mockUseViewerSummary.mockReturnValue({ data: [pathSummary], isLoading: false });

    const { result } = renderHook(() => useLearningPath('do_2146317230884208641312', 'ctx1'));
    expect(result.current.levelStatuses).toEqual(['completed', 'completed']);
    // No outcomeAssessment in this fixture, so the certificate unlocks on levels alone.
    expect(result.current.certificateUnlocked).toBe(true);
  });
});
