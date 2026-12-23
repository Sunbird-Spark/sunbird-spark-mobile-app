import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import LearningPathPlayerPage from './LearningPathPlayerPage';

const mockRouterPush = vi.fn();
vi.mock('@ionic/react', () => ({
  IonAlert: ({ isOpen, header, message, buttons }: any) =>
    isOpen ? (
      <div data-testid="ion-alert">
        <span>{header}</span>
        <span>{message}</span>
        <button onClick={() => buttons[0].handler()}>ok</button>
      </div>
    ) : null,
  IonPage: ({ children, className }: any) => <div data-testid="ion-page" className={className}>{children}</div>,
  IonHeader: ({ children }: any) => <div>{children}</div>,
  IonFooter: ({ children }: any) => <div data-testid="ion-footer">{children}</div>,
  IonToolbar: ({ children }: any) => <div data-testid="ion-toolbar">{children}</div>,
  IonModal: ({ isOpen, children }: any) => (isOpen ? <div data-testid="ion-modal">{children}</div> : null),
  useIonRouter: () => ({ push: mockRouterPush, goBack: vi.fn() }),
}));

vi.mock('./LearningPathPlayerPage.css', () => ({}));

vi.mock('../components/collection/CollectionContentPlayer', () => ({
  default: ({ contentId, lpContext, onClose, embedded }: any) => (
    <div data-testid="content-player" data-content-id={contentId} data-lp-context={JSON.stringify(lpContext)} data-embedded={String(embedded)}>
      <button onClick={onClose}>close</button>
    </div>
  ),
}));
vi.mock('../components/learningPath/LPCourseUnitTree', () => ({
  default: () => <div data-testid="lp-unit-tree" />,
}));
vi.mock('../components/learningPath/LPCertificateCard', () => ({
  default: () => <div data-testid="lp-cert-card" />,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ pathId: 'lp1', contextId: undefined, courseId: 'c1', contentId: 'leaf2' }),
  useLocation: () => ({ pathname: '/learning-path/lp1/course/c1/content/leaf2', state: undefined }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${JSON.stringify(opts)}` : key),
  }),
}));

const { mockUseLearningPath } = vi.hoisted(() => ({ mockUseLearningPath: vi.fn() }));
vi.mock('../hooks/useLearningPath', () => ({ useLearningPath: mockUseLearningPath }));

const course = {
  identifier: 'c1',
  name: 'Course 1',
  leafNodesCount: 3,
  leafIds: ['leaf1', 'leaf2', 'leaf3'],
  skills: [],
  isAssessmentCourse: false,
  units: [{ identifier: 'leaf1', name: 'Lesson 1', isUnit: false, leafIds: ['leaf1'], children: [] }],
};

/** Course enrolments by id - being enrolled is what opens a course. */
const enrolled = (...ids: string[]) => new Map(ids.map((id) => [id, { collectionId: id }]));

function baseLp(overrides: Record<string, unknown> = {}) {
  return {
    model: {
      priorAssessment: undefined,
      outcomeAssessment: undefined,
      levels: [{ identifier: 'l1', name: 'Foundations', index: 0, skills: [], courses: [course] }],
    },
    progress: { pct: 30, doneLevels: 0 },
    certificateUnlocked: false,
    pathSummary: { contentStatus: {} },
    summaryByCollectionId: enrolled('c1'),
    hierarchyRoot: undefined,
    enrollment: { isEnrolled: true, isBatchEnded: false, effectiveContextId: 'ctx1', certPreviewUrl: undefined },
    isLoading: false,
    ...overrides,
  };
}

describe('LearningPathPlayerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a join-required alert and does not mount the player when not enrolled', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ enrollment: { ...baseLp().enrollment, isEnrolled: false } }));
    render(<LearningPathPlayerPage />);
    expect(screen.getByTestId('ion-alert')).toBeInTheDocument();
    expect(screen.queryByTestId('content-player')).not.toBeInTheDocument();
  });

  it('renders the player with lpContext scoped to the LP root + plain contextId', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    const player = screen.getByTestId('content-player');
    expect(player).toHaveAttribute('data-content-id', 'leaf2');
    expect(JSON.parse(player.getAttribute('data-lp-context')!)).toEqual({ pathId: 'lp1', contextId: 'ctx1' });
  });

  it('enables Previous/Next based on position within the course leafIds', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    const prevBtn = screen.getByText('learningPath.previous');
    const nextBtn = screen.getByText('learningPath.next');
    expect(prevBtn).not.toBeDisabled();
    expect(nextBtn).not.toBeDisabled();
  });

  it('navigates to the next leaf in the course when Next is clicked', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    fireEvent.click(screen.getByText('learningPath.next'));
    expect(mockRouterPush).toHaveBeenCalledWith(
      '/learning-path/lp1/course/c1/content/leaf3',
      'none',
      'replace'
    );
  });

  it('navigates to the previous leaf in the course when Previous is clicked', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    fireEvent.click(screen.getByText('learningPath.previous'));
    expect(mockRouterPush).toHaveBeenCalledWith(
      '/learning-path/lp1/course/c1/content/leaf1',
      'none',
      'replace'
    );
  });

  it('goes back to the path from the header arrow', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1', 'back', 'pop');
  });

  it('opens the "Path contents" bottom sheet on crumb click', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    expect(screen.queryByTestId('ion-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/learningPath.playerCrumb/));
    expect(screen.getByTestId('ion-modal')).toBeInTheDocument();
    expect(screen.getByTestId('lp-cert-card')).toBeInTheDocument();
  });

  // The open leaf is leaf2; here it is the LAST leaf of course 1, and course 2 sits in Level 2.
  const twoLevels = (course2Open: boolean, contentStatus: Record<string, number> = {}) =>
    baseLp({
      model: {
        priorAssessment: undefined,
        outcomeAssessment: undefined,
        levels: [
          { identifier: 'l1', name: 'Foundations', index: 0, skills: [], courses: [{ ...course, leafIds: ['leaf1', 'leaf2'] }] },
          { identifier: 'l2', name: 'Next', index: 1, skills: [], courses: [{ ...course, identifier: 'c2', name: 'Course 2', leafIds: ['c2leaf1'] }] },
        ],
      },
      summaryByCollectionId: course2Open ? enrolled('c1', 'c2') : enrolled('c1'),
      pathSummary: { contentStatus },
    });

  it('carries Next on into the next course once it is open', () => {
    mockUseLearningPath.mockReturnValue(twoLevels(true));
    render(<LearningPathPlayerPage />);
    fireEvent.click(screen.getByText('learningPath.next'));
    expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/c2/content/c2leaf1', 'none', 'replace');
  });

  it('never steps into a locked course', () => {
    mockUseLearningPath.mockReturnValue(twoLevels(false));
    render(<LearningPathPlayerPage />);
    expect(screen.getByText('learningPath.next').closest('button')).toBeDisabled();
  });

  it('waits on the last item while the next course is locked, then moves on once it opens', () => {
    vi.useFakeTimers();
    try {
      mockUseLearningPath.mockReturnValue(twoLevels(false, { leaf2: 1 }));
      const { rerender } = render(<LearningPathPlayerPage />);
      mockUseLearningPath.mockReturnValue(twoLevels(false, { leaf1: 2, leaf2: 2 }));
      rerender(<LearningPathPlayerPage />);
      vi.advanceTimersByTime(5000);
      expect(mockRouterPush).not.toHaveBeenCalled();
      mockUseLearningPath.mockReturnValue(twoLevels(true, { leaf1: 2, leaf2: 2 }));
      rerender(<LearningPathPlayerPage />);
      vi.advanceTimersByTime(1200);
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/c2/content/c2leaf1', 'none', 'replace');
    } finally {
      vi.useRealTimers();
    }
  });

  it('blocks a direct link to a locked course and goes back to the path', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ summaryByCollectionId: new Map() }));
    render(<LearningPathPlayerPage />);
    expect(screen.queryByTestId('content-player')).not.toBeInTheDocument();
    expect(screen.getByText('learningPath.courseLockedMessage')).toBeInTheDocument();
    fireEvent.click(screen.getByText('ok'));
    expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1', 'back', 'pop');
  });

  it('moves on by itself when the open item is completed', () => {
    vi.useFakeTimers();
    try {
      mockUseLearningPath.mockReturnValue(twoLevels(true, { leaf2: 1 }));
      const { rerender } = render(<LearningPathPlayerPage />);
      mockUseLearningPath.mockReturnValue(twoLevels(true, { leaf2: 2 }));
      rerender(<LearningPathPlayerPage />);
      vi.advanceTimersByTime(1200);
      expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/c2/content/c2leaf1', 'none', 'replace');
    } finally {
      vi.useRealTimers();
    }
  });

  // Course 2 is waived by the prior assessment ("You already hold"): Next still goes there - the
  // learner chose to click - but finishing leaf2 does not carry them into it by itself.
  const waivedNext = (contentStatus: Record<string, number> = {}) => {
    const lp = twoLevels(true, contentStatus);
    return { ...lp, pathSummary: { ...lp.pathSummary, optionalNodes: ['c2'] } };
  };

  it('Next opens a course the learner already holds', () => {
    mockUseLearningPath.mockReturnValue(waivedNext());
    render(<LearningPathPlayerPage />);
    fireEvent.click(screen.getByText('learningPath.next'));
    expect(mockRouterPush).toHaveBeenCalledWith('/learning-path/lp1/course/c2/content/c2leaf1', 'none', 'replace');
  });

  it('does not move on by itself into a course the learner already holds', () => {
    vi.useFakeTimers();
    try {
      mockUseLearningPath.mockReturnValue(waivedNext({ leaf2: 1 }));
      const { rerender } = render(<LearningPathPlayerPage />);
      mockUseLearningPath.mockReturnValue(waivedNext({ leaf2: 2 }));
      rerender(<LearningPathPlayerPage />);
      vi.advanceTimersByTime(5000);
      expect(mockRouterPush).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not move on when reopening an item that is already complete', () => {
    vi.useFakeTimers();
    try {
      mockUseLearningPath.mockReturnValue(twoLevels(true, { leaf2: 2 }));
      render(<LearningPathPlayerPage />);
      vi.advanceTimersByTime(5000);
      expect(mockRouterPush).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  // The screen is the route's IonPage and the player inside is a plain box: a nested IonPage
  // took over as the route's page, so Ionic never hid this screen when Next opened the next item.
  it('is the route page itself and embeds the player as a plain box', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathPlayerPage />);
    expect(screen.getByTestId('ion-page')).toHaveClass('lp-player-page');
    expect(screen.getByTestId('content-player')).toHaveAttribute('data-embedded', 'true');
  });
});
