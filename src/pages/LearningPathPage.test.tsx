import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import LearningPathPage from './LearningPathPage';

const mockRouterPush = vi.fn();
const mockRouterGoBack = vi.fn();
vi.mock('@ionic/react', () => ({
  IonPage: ({ children, className }: any) => <div data-testid="ion-page" className={className}>{children}</div>,
  IonHeader: ({ children }: any) => <div data-testid="ion-header">{children}</div>,
  IonToolbar: ({ children }: any) => <div data-testid="ion-toolbar">{children}</div>,
  IonContent: ({ children }: any) => <div data-testid="ion-content">{children}</div>,
  IonModal: ({ isOpen, children }: any) => (isOpen ? <div data-testid="ion-modal">{children}</div> : null),
  IonSpinner: () => <div data-testid="ion-spinner" />,
  useIonRouter: () => ({ push: mockRouterPush, goBack: mockRouterGoBack }),
  useIonViewDidEnter: vi.fn(),
}));

vi.mock('./LearningPathPage.css', () => ({}));

vi.mock('../components/icons/CollectionIcons', () => ({
  BackIcon: () => <span data-testid="back-icon" />,
}));

vi.mock('../components/common/PageLoader', () => ({
  default: ({ message, error }: any) => (
    <div data-testid="page-loader">
      {message && <span>{message}</span>}
      {error && <span>{error}</span>}
    </div>
  ),
}));

vi.mock('../components/learningPath/LPProgressCard', () => ({
  default: ({ progressPct }: any) => <div data-testid="lp-progress-card">{progressPct}%</div>,
}));
vi.mock('../components/learningPath/LPLedger', () => ({
  default: ({ onOpenPrior, onOpenOutcome, onOpenLevel, onOpenCourse, current }: any) => (
    <div data-testid="lp-ledger">
      {current && <button onClick={current.onOpen}>current:{current.courseId}</button>}
      <button onClick={onOpenPrior}>ledger-open-prior</button>
      <button onClick={onOpenOutcome}>ledger-open-outcome</button>
      <button onClick={() => onOpenLevel('l1')}>ledger-open-level</button>
      <button onClick={() => onOpenCourse('c1', 'leaf1')}>ledger-open-course</button>
    </div>
  ),
}));
vi.mock('../components/learningPath/LPCertificateCard', () => ({
  default: ({ unlocked, onViewSummary }: any) => (
    <div data-testid="lp-cert-card" data-unlocked={unlocked}>
      {onViewSummary && <button onClick={onViewSummary}>cert-view-summary</button>}
    </div>
  ),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ pathId: 'lp1', contextId: undefined }),
  useLocation: () => ({ pathname: '/learning-path/lp1', state: undefined }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (opts) return `${key}:${JSON.stringify(opts)}`;
      return key;
    },
  }),
}));

const { mockUseAuth, mockUseLearningPath } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUseLearningPath: vi.fn(),
}));
vi.mock('../contexts/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('../hooks/useLearningPath', () => ({ useLearningPath: mockUseLearningPath }));

const { mockUsePathSkills } = vi.hoisted(() => ({ mockUsePathSkills: vi.fn() }));
vi.mock('../hooks/usePathSkills', () => ({ usePathSkills: mockUsePathSkills }));

/** `usePathSkills` result: `held` codes are gained, `pending` still to do - the My Skills rule. */
function pathSkills(held: string[] = [], pending: string[] = [], overrides: Record<string, unknown> = {}) {
  const skills = [
    ...held.map((code) => ({ code, state: 'held' as const })),
    ...pending.map((code) => ({ code, state: 'pending' as const })),
  ];
  return {
    summary: skills.length ? { skills, held: held.length, total: skills.length } : undefined,
    heldCodes: new Set(held),
    stateOf: (code: string) => skills.find((s) => s.code === code),
    name: (code: string) => `name:${code}`,
    isLoading: false,
    isError: false,
    ...overrides,
  };
}

function baseLp(overrides: Record<string, unknown> = {}) {
  return {
    model: { name: 'Path A', description: 'desc', levels: [], allSkills: [], allSkillCodes: [], courseTotal: 0 },
    policy: 'Fixed',
    progress: { pct: 0, completed: 0, total: 0, doneLevels: 0, levelCount: 0 },
    levelProgress: [],
    levelStatuses: [],
    priorState: { progress: null, done: true },
    outcomeState: { progress: null, unlocked: false, done: false },
    certificateUnlocked: false,
    enrollment: {
      isEnrolled: false,
      effectiveContextId: undefined,
      enrollableBatches: [],
      batchListLoading: false,
      batchListError: undefined,
      isBatchEnded: false,
      isBatchUpcoming: false,
      batchEndDate: undefined,
      certPreviewUrl: undefined,
      enrol: { mutateAsync: vi.fn(), isPending: false, error: undefined },
      unenrol: { mutateAsync: vi.fn(), isPending: false, error: undefined },
    },
    resumeTarget: null,
    isTrackable: true,
    isCreatorViewingOwnPath: false,
    isLoading: false,
    isError: false,
    ...overrides,
  };
}

describe('LearningPathPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePathSkills.mockReturnValue(pathSkills());
    mockUseAuth.mockReturnValue({ isAuthenticated: true, userId: 'u1' });
  });

  it('shows the loading state', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ isLoading: true }));
    render(<LearningPathPage />);
    expect(screen.getByTestId('page-loader')).toBeInTheDocument();
  });

  it('shows the error state', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ isError: true }));
    render(<LearningPathPage />);
    expect(screen.getByText('learningPath.errorLoading')).toBeInTheDocument();
  });

  it('shows the not-found state when there is no model data at all', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({ model: { name: '', description: '', levels: [], allSkills: [], allSkillCodes: [], courseTotal: 0 } })
    );
    render(<LearningPathPage />);
    expect(screen.getByText('learningPath.notFound')).toBeInTheDocument();
  });

  it('renders the enrolled view with progress card, ledger and certificate card', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({
        model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 },
        enrollment: { ...baseLp().enrollment, isEnrolled: true },
      })
    );
    render(<LearningPathPage />);
    expect(screen.getByTestId('lp-progress-card')).toBeInTheDocument();
    expect(screen.getByTestId('lp-ledger')).toBeInTheDocument();
    expect(screen.getByTestId('lp-cert-card')).toBeInTheDocument();
  });

  it('shows the join-the-path CTA when authenticated but not enrolled', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({ model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 } })
    );
    render(<LearningPathPage />);
    expect(screen.getByText('learningPath.joinThePath')).toBeInTheDocument();
  });

  describe('before joining', () => {
    const preJoinLp = () =>
      baseLp({ model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: ['a', 'b'], courseTotal: 1 } });

    it("shows the path's target role and what the learner already holds", () => {
      mockUsePathSkills.mockReturnValue(
        pathSkills([], [], { role: { code: 'chef', name: 'Continental Chef', held: 0, required: 2, readiness: 0, notTaught: [] } })
      );
      mockUseLearningPath.mockReturnValue(preJoinLp());
      render(<LearningPathPage />);
      expect(screen.getByTestId('lp-path-intro')).toBeInTheDocument();
      expect(screen.getByText('learningPath.preparesForRole:{"role":"Continental Chef"}')).toBeInTheDocument();
      expect(screen.getByText('mySkills.metOf:{"met":0,"required":2}')).toBeInTheDocument();
    });

    it('lists the levels and courses before joining', () => {
      mockUseLearningPath.mockReturnValue(preJoinLp());
      render(<LearningPathPage />);
      expect(screen.getByTestId('lp-ledger')).toBeInTheDocument();
      expect(screen.queryByTestId('lp-progress-card')).not.toBeInTheDocument();
    });

    it('asks to join instead of opening the prior assessment before joining (negative)', () => {
      mockUseLearningPath.mockReturnValue(preJoinLp());
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('ledger-open-prior'));
      expect(mockRouterPush).not.toHaveBeenCalledWith('/learning-path/lp1/prior', 'forward', 'push');
    });

    it('shows no role box when the path names no role (negative)', () => {
      mockUsePathSkills.mockReturnValue(pathSkills([], [], { role: undefined }));
      mockUseLearningPath.mockReturnValue(preJoinLp());
      render(<LearningPathPage />);
      expect(screen.queryByTestId('lp-progress-role')).not.toBeInTheDocument();
    });
  });

  it('shows the sign-in CTA when not authenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, userId: null });
    mockUseLearningPath.mockReturnValue(
      baseLp({ model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 } })
    );
    render(<LearningPathPage />);
    expect(screen.getByText('collection.loginToBeginJourney')).toBeInTheDocument();
    expect(screen.queryByText('learningPath.joinThePath')).not.toBeInTheDocument();
  });

  it('shows the creator note instead of the enrol CTA for the path\'s own creator', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({
        model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 },
        isCreatorViewingOwnPath: true,
      })
    );
    render(<LearningPathPage />);
    expect(screen.getByText('learningPath.creatorCannotEnrol')).toBeInTheDocument();
    expect(screen.queryByTestId('lp-progress-card')).not.toBeInTheDocument();
  });

  it('opens the batch picker modal when the join CTA is clicked', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({
        model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 },
        enrollment: {
          ...baseLp().enrollment,
          enrollableBatches: [{ identifier: 'b1', name: 'Batch 1' }],
        },
      })
    );
    render(<LearningPathPage />);
    fireEvent.click(screen.getByText('learningPath.joinThePath'));
    expect(screen.getByTestId('ion-modal')).toBeInTheDocument();
    expect(screen.getByText('Batch 1')).toBeInTheDocument();
    // The confirm CTA must be present — it was rendered off-screen before.
    expect(screen.getByRole('button', { name: 'learningPath.joinTheBatch' })).toBeInTheDocument();
  });

  it('enrols into the batch the learner picks in the sheet', () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    mockUseLearningPath.mockReturnValue(
      baseLp({
        model: { name: 'Path A', description: '', levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }], allSkills: [], allSkillCodes: [], courseTotal: 1 },
        enrollment: {
          ...baseLp().enrollment,
          enrollableBatches: [
            { identifier: 'b1', name: 'Batch 1' },
            { identifier: 'b2', name: 'Batch 2' },
          ],
          enrol: { mutateAsync, isPending: false },
        },
      })
    );
    render(<LearningPathPage />);
    fireEvent.click(screen.getByText('learningPath.joinThePath'));

    expect(screen.getByRole('button', { name: 'learningPath.joinTheBatch' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'b2' } });
    fireEvent.click(screen.getByRole('button', { name: 'learningPath.joinTheBatch' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      courseId: 'lp1',
      userId: 'u1',
      batchId: 'b2',
    });
  });

  it('navigates back via the parent route stored in location.state, or goBack otherwise', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPage />);
    fireEvent.click(screen.getByTestId('back-icon').closest('button')!);
    expect(mockRouterGoBack).toHaveBeenCalled();
  });

  const enrolledLp = () =>
    baseLp({
      model: {
        name: 'Path A',
        description: '',
        priorAssessment: undefined,
        outcomeAssessment: undefined,
        levels: [{ identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [] }],
        allSkills: [], allSkillCodes: [],
        courseTotal: 1,
      },
      enrollment: { ...baseLp().enrollment, isEnrolled: true },
    });

  describe('ledger navigation wiring', () => {
    it.each([
      ['prior assessment', 'ledger-open-prior', '/learning-path/lp1/prior'],
      ['level detail', 'ledger-open-level', '/learning-path/lp1/level/l1'],
      ['player', 'ledger-open-course', '/learning-path/lp1/course/c1/content/leaf1'],
    ])('pushes the %s route when the ledger fires it', (_name, trigger, route) => {
      mockUseLearningPath.mockReturnValue(enrolledLp());
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText(trigger));
      expect(mockRouterPush).toHaveBeenCalledWith(route, 'forward', 'push');
    });

    it('pushes the outcome assessment route when the ledger fires onOpenOutcome', () => {
      const lp = enrolledLp();
      mockUseLearningPath.mockReturnValue({
        ...lp,
        model: {
          ...lp.model,
          outcomeAssessment: { identifier: 'outcome1', name: 'Outcome', leafNodesCount: 1, leafIds: ['q2'], skills: [], skillCodes: [], isAssessmentCourse: true },
        },
      });
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('ledger-open-outcome'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/outcome', 'forward', 'push');
    });


  });

  describe('certificate completion summary', () => {
    it('lets the certificate card open the completion summary', () => {
      mockUseLearningPath.mockReturnValue(enrolledLp());
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('cert-view-summary'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/complete', 'forward', 'push');
    });

    it('offers the summary as the bottom button on a finished path without a certificate, which has no card', () => {
      mockUseLearningPath.mockReturnValue({
        ...enrolledLp(),
        levelStatuses: ['completed'],
        certificateUnlocked: true,
        enrollment: { ...enrolledLp().enrollment, hasCertTemplate: false },
      });
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('learningPath.viewCompletionSummary'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/complete', 'forward', 'push');
    });

    it('keeps the summary on the certificate card, not the bottom button, when the path has a certificate (negative)', () => {
      mockUseLearningPath.mockReturnValue({
        ...enrolledLp(),
        levelStatuses: ['completed'],
        certificateUnlocked: true,
        enrollment: { ...enrolledLp().enrollment, hasCertTemplate: true },
      });
      render(<LearningPathPage />);
      expect(screen.queryByText('learningPath.viewCompletionSummary')).not.toBeInTheDocument();
    });
  });

  describe('current step', () => {
    const courseOf = (identifier: string) => ({
      identifier, name: identifier, leafNodesCount: 1, leafIds: [`${identifier}-leaf`], skills: [], skillCodes: [], isAssessmentCourse: false,
    });
    const levelsOf = (...courseIds: string[]) =>
      courseIds.map((id, index) => ({ identifier: `l${index + 1}`, name: id, index, skills: [], skillCodes: [], courses: [courseOf(id)] }));
    const enrolledIn = (...ids: string[]) => new Map(ids.map((id) => [id, { collectionId: id, contentStatus: {} }]));
    const lpWith = (model: Record<string, unknown>, rest: Record<string, unknown> = {}) => {
      const lp = enrolledLp();
      return { ...lp, model: { ...lp.model, ...model }, resumeTarget: null, ...rest };
    };

    it('is the resume target, opened at its exact item, with no button at the bottom', () => {
      mockUseLearningPath.mockReturnValue({
        ...enrolledLp(),
        resumeTarget: { collectionId: 'course1', contentId: 'leafX', contextId: 'ctx1' },
      });
      const { container } = render(<LearningPathPage />);
      fireEvent.click(screen.getByText('current:course1'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/course1/content/leafX', 'forward', 'push');
      expect(container.querySelector('.lp-bottom-cta')).toBeNull();
    });

    it('falls back to a pending prior assessment when there is no resume target yet', () => {
      mockUseLearningPath.mockReturnValue(
        lpWith({ priorAssessment: courseOf('prior1') }, { priorState: { progress: null, done: false } })
      );
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('current:prior1'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/prior', 'forward', 'push');
    });

    it('falls back to the first open course that is not optional', () => {
      mockUseLearningPath.mockReturnValue(
        lpWith(
          { levels: levelsOf('c1', 'c2', 'c3') },
          { summaryByCollectionId: enrolledIn('c2'), pathSummary: { contentStatus: {}, optionalNodes: ['c1'] } }
        )
      );
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('current:c2'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/c2/content/c2-leaf', 'forward', 'push');
    });

    it('falls back to the outcome assessment once it opens', () => {
      mockUseLearningPath.mockReturnValue(
        lpWith(
          { levels: [], outcomeAssessment: courseOf('outcome1') },
          { outcomeState: { progress: null, unlocked: true, done: false } }
        )
      );
      render(<LearningPathPage />);
      fireEvent.click(screen.getByText('current:outcome1'));
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/outcome', 'forward', 'push');
    });

    it('is nothing while every course is still locked', () => {
      mockUseLearningPath.mockReturnValue(lpWith({ levels: levelsOf('c1') }, { summaryByCollectionId: new Map() }));
      render(<LearningPathPage />);
      expect(screen.queryByText(/^current:/)).not.toBeInTheDocument();
    });

    it('is nothing on a finished path, even with an optional course left to resume', () => {
      mockUseLearningPath.mockReturnValue({
        ...enrolledLp(),
        progress: { ...enrolledLp().progress, pct: 100 },
        resumeTarget: { collectionId: 'course1', contentId: 'leafX', contextId: 'ctx1' },
      });
      render(<LearningPathPage />);
      expect(screen.queryByText(/^current:/)).not.toBeInTheDocument();
    });

    it('is nothing once the path is fully complete', () => {
      mockUseLearningPath.mockReturnValue({
        ...enrolledLp(),
        levelStatuses: ['completed'],
        resumeTarget: null,
      });
      render(<LearningPathPage />);
      expect(screen.queryByText(/^current:/)).not.toBeInTheDocument();
    });
  });
});
