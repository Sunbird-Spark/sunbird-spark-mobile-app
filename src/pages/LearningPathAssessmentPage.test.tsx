import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import LearningPathAssessmentPage from './LearningPathAssessmentPage';

const mockRouterPush = vi.fn();
const mockRouterGoBack = vi.fn();
vi.mock('@ionic/react', () => ({
  IonPage: ({ children, className }: any) => <div data-testid="ion-page" className={className}>{children}</div>,
  IonHeader: ({ children }: any) => <div data-testid="ion-header">{children}</div>,
  IonToolbar: ({ children }: any) => <div data-testid="ion-toolbar">{children}</div>,
  IonContent: ({ children }: any) => <div data-testid="ion-content">{children}</div>,
  useIonRouter: () => ({ push: mockRouterPush, goBack: mockRouterGoBack }),
}));

vi.mock('./LearningPathAssessmentPage.css', () => ({}));
vi.mock('../components/icons/CollectionIcons', () => ({ BackIcon: () => <span data-testid="back-icon" /> }));
vi.mock('../components/common/PageLoader', () => ({
  default: ({ message, error }: any) => (
    <div data-testid="page-loader">{message && <span>{message}</span>}{error && <span>{error}</span>}</div>
  ),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ pathId: 'lp1', contextId: undefined }),
  useLocation: () => ({ pathname: '/learning-path/lp1/prior', state: undefined }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const { mockUseLearningPath, mockUseAssessmentReadMap, mockUseStoredAssessmentScores } = vi.hoisted(() => ({
  mockUseLearningPath: vi.fn(),
  mockUseAssessmentReadMap: vi.fn(() => ({})),
  mockUseStoredAssessmentScores: vi.fn(() => ({})),
}));
vi.mock('../hooks/useLearningPath', () => ({ useLearningPath: mockUseLearningPath }));

vi.mock('../hooks/useQuestionCount', () => ({ useQuestionCount: () => 2 }));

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
vi.mock('../hooks/useAssessmentScores', () => ({
  useAssessmentReadMap: mockUseAssessmentReadMap,
  useStoredAssessmentScores: mockUseStoredAssessmentScores,
}));

const priorCourse = {
  identifier: 'prior1',
  name: 'Data readiness check',
  leafNodesCount: 1,
  leafIds: ['q1'],
  skills: ['Sql basics'],
  skillCodes: ['sql-basics', 'joins'],
  isAssessmentCourse: true,
  questionCount: 1,
};

function baseLp(overrides: Record<string, unknown> = {}) {
  return {
    model: { priorAssessment: priorCourse, outcomeAssessment: undefined, levels: [{ identifier: 'l1', name: 'L1' }] },
    policy: 'Diagnostic',
    outcomeState: { unlocked: false },
    enrollment: { effectiveContextId: 'ctx1' },
    pathSummary: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  };
}

describe('LearningPathAssessmentPage (prior variant)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePathSkills.mockReturnValue(pathSkills());
    mockUseAssessmentReadMap.mockReturnValue({});
    mockUseStoredAssessmentScores.mockReturnValue({});
  });

  it('shows the loading state', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ isLoading: true }));
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(screen.getByTestId('page-loader')).toBeInTheDocument();
  });

  it('shows not-found when the model has no matching assessment course', () => {
    mockUseLearningPath.mockReturnValue(baseLp({ model: { priorAssessment: undefined, outcomeAssessment: undefined, levels: [] } }));
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(screen.getByText('learningPath.notFound')).toBeInTheDocument();
  });

  it('renders the assessment title, question count and skills', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(screen.getByText('Data readiness check')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument(); // question count
    expect(screen.getByText('name:sql-basics')).toBeInTheDocument();
  });

  it('looks attempts up under the path, where the player saves them', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    mockUseAssessmentReadMap.mockReturnValue({ [priorCourse.leafIds[0]]: { score: 20, maxScore: 20, attempts: 3 } });
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(mockUseAssessmentReadMap).toHaveBeenCalledWith('lp1', 'ctx1', priorCourse.leafIds);
    expect(mockUseStoredAssessmentScores).toHaveBeenCalledWith('lp1');
    expect(screen.getByText('20/20')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  // "Skills assessed" marks a skill held only when the profile holds it - the My Skills rule.
  it('marks the assessed skills the learner already holds', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    mockUsePathSkills.mockReturnValue(pathSkills(['sql-basics']));
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(screen.getByText('name:sql-basics')).toHaveClass('lp-skill-chip--gained');
    expect(screen.getByText('name:joins')).not.toHaveClass('lp-skill-chip--gained');
  });

  it('is always unlocked for the prior variant, showing Start assessment', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathAssessmentPage variant="prior" />);
    expect(screen.getByText('learningPath.startAssessment')).toBeInTheDocument();
  });

  it('navigates to the player on Start assessment', () => {
    mockUseLearningPath.mockReturnValue(baseLp());
    render(<LearningPathAssessmentPage variant="prior" />);
    fireEvent.click(screen.getByText('learningPath.startAssessment'));
    expect(mockRouterPush).toHaveBeenCalledWith(
      '/learning-path/lp1/course/prior1/content/q1',
      'forward',
      'push'
    );
  });
});

describe('LearningPathAssessmentPage (outcome variant)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePathSkills.mockReturnValue(pathSkills());
    mockUseAssessmentReadMap.mockReturnValue({});
    mockUseStoredAssessmentScores.mockReturnValue({});
  });

  it('shows a locked note when the outcome is not yet unlocked', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({ model: { priorAssessment: undefined, outcomeAssessment: priorCourse, levels: [] }, outcomeState: { unlocked: false } })
    );
    render(<LearningPathAssessmentPage variant="outcome" />);
    expect(screen.getByText('learningPath.outcomeLocked')).toBeInTheDocument();
    expect(screen.queryByText('learningPath.startAssessment')).not.toBeInTheDocument();
  });

  it('shows Start assessment once the outcome is unlocked', () => {
    mockUseLearningPath.mockReturnValue(
      baseLp({ model: { priorAssessment: undefined, outcomeAssessment: priorCourse, levels: [] }, outcomeState: { unlocked: true } })
    );
    render(<LearningPathAssessmentPage variant="outcome" />);
    expect(screen.getByText('learningPath.startAssessment')).toBeInTheDocument();
  });
});
