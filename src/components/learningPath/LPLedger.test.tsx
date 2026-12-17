import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LPLedger from './LPLedger';
import type { LearningPathModel } from '../../types/learningPathTypes';

vi.mock('@ionic/react', () => ({
  IonAccordionGroup: ({ children, value }: any) => <div data-testid="accordion-group" data-value={value}>{children}</div>,
  IonAccordion: ({ children, disabled, value }: any) => (
    <div data-testid="accordion" data-disabled={disabled} data-value={value}>{children}</div>
  ),
  IonItem: ({ children, className }: any) => <div data-testid="item" className={className}>{children}</div>,
  IonLabel: ({ children }: any) => <div data-testid="label">{children}</div>,
}));

const t = (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${JSON.stringify(opts)}` : key);

const model: LearningPathModel = {
  identifier: 'lp1',
  name: 'Path A',
  policy: 'Fixed',
  priorAssessment: { identifier: 'prior1', name: 'Prior Check', leafNodesCount: 1, leafIds: ['q1'], skills: [], skillCodes: [], isAssessmentCourse: true },
  outcomeAssessment: { identifier: 'outcome1', name: 'Final Check', leafNodesCount: 1, leafIds: ['q2'], skills: [], skillCodes: [], isAssessmentCourse: true },
  levels: [
    {
      identifier: 'l1',
      name: 'Foundations',
      index: 0,
      skills: ['Skill A'],
      skillCodes: ['skill-a'],
      courses: [
        { identifier: 'c1', name: 'Course 1', leafNodesCount: 2, leafIds: ['r1', 'r2'], skills: ['Skill A'], skillCodes: ['skill-a'], isAssessmentCourse: false },
      ],
    },
  ],
  allSkills: ['Skill A'],
  allSkillCodes: ['skill-a'],
  courseTotal: 3,
  leafTotal: 4,
};

const baseProps = {
  model,
  levelProgress: [{ pct: 0, completed: 0, total: 2, doneCourses: 0 }],
  levelStatuses: ['notStarted' as const],
  priorProgress: null,
  priorDone: true,
  outcomeProgress: null,
  outcomeUnlocked: false,
  // The learner is enrolled in Course 1, which is what opens it.
  summaryByCollectionId: new Map([['c1', { userId: 'u1', active: true, status: 0, progress: 0, contentStatus: {} }]]),
  pathSummary: undefined,
  onOpenPrior: vi.fn(),
  onOpenOutcome: vi.fn(),
  onOpenLevel: vi.fn(),
  onOpenCourse: vi.fn(),
  t,
};

describe('LPLedger', () => {
  it('renders the prior and outcome assessment gate rows', () => {
    render(<LPLedger {...baseProps} />);
    expect(screen.getByText('Prior Check')).toBeInTheDocument();
    expect(screen.getByText('Final Check')).toBeInTheDocument();
  });

  it('always fires onOpenPrior when the prior row is clicked', () => {
    const onOpenPrior = vi.fn();
    render(<LPLedger {...baseProps} onOpenPrior={onOpenPrior} />);
    fireEvent.click(screen.getByText('Prior Check'));
    expect(onOpenPrior).toHaveBeenCalledTimes(1);
  });

  it('fires onOpenOutcome when the outcome row is clicked and unlocked', () => {
    const onOpenOutcome = vi.fn();
    render(<LPLedger {...baseProps} outcomeUnlocked onOpenOutcome={onOpenOutcome} />);
    fireEvent.click(screen.getByText('Final Check'));
    expect(onOpenOutcome).toHaveBeenCalledTimes(1);
  });

  it('does not fire onOpenOutcome when the outcome row is locked', () => {
    const onOpenOutcome = vi.fn();
    render(<LPLedger {...baseProps} outcomeUnlocked={false} onOpenOutcome={onOpenOutcome} />);
    fireEvent.click(screen.getByText('Final Check'));
    expect(onOpenOutcome).not.toHaveBeenCalled();
    expect(screen.getByText('learningPath.locked')).toBeInTheDocument();
  });

  // A locked level still opens so the learner can see which courses it holds; they just can't be opened.
  it('lets a locked level open and lists its courses as locked, with no level-detail link', () => {
    const onOpenCourse = vi.fn();
    render(<LPLedger {...baseProps} levelStatuses={['locked']} onOpenCourse={onOpenCourse} />);
    const accordions = screen.getAllByTestId('accordion');
    expect(accordions).toHaveLength(1);
    expect(accordions[0]).not.toHaveAttribute('data-disabled', 'true');
    expect(screen.getByText('Course 1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Course 1'));
    expect(onOpenCourse).not.toHaveBeenCalled();
    expect(screen.queryByText(/learningPath.openLevelDetail/)).not.toBeInTheDocument();
  });

  it('locks a course the learner is not enrolled in yet, even in an open level', () => {
    const onOpenCourse = vi.fn();
    render(
      <LPLedger {...baseProps} levelStatuses={['active']} summaryByCollectionId={new Map()} onOpenCourse={onOpenCourse} />
    );
    fireEvent.click(screen.getByText('Course 1'));
    expect(onOpenCourse).not.toHaveBeenCalled();
  });

  it('says "Enrol to start" on a locked level\'s courses before the learner joins', () => {
    render(<LPLedger {...baseProps} levelStatuses={['locked']} isEnrolled={false} />);
    expect(screen.getByText('learningPath.enrolToStart')).toBeInTheDocument();
  });

  it("renders each level's courses (via LPCourseRow) and skills, with real per-course progress", () => {
    render(<LPLedger {...baseProps} levelStatuses={['active']} levelProgress={[{ pct: 50, completed: 1, total: 2, doneCourses: 0 }]} />);
    expect(screen.getByText('Course 1')).toBeInTheDocument();
    // No name resolver given: the code is de-slugged rather than shown raw.
    expect(screen.getByText('Skill a')).toBeInTheDocument();
    // computeCourseProgress on an untouched summary map: 0 of 2 lessons (real, not the level's 50% average)
    expect(screen.getByText('learningPath.lessonCount:{"completed":0,"total":2}')).toBeInTheDocument();
  });

  // Same gained rule as My Skills: a chip is gained only when the skill profile holds the code.
  it('names level skills via skillName and marks the held ones gained', () => {
    render(
      <LPLedger
        {...baseProps}
        levelStatuses={['active']}
        heldCodes={new Set(['skill-a'])}
        skillName={(code) => (code === 'skill-a' ? 'Skill Alpha' : code)}
      />
    );
    expect(screen.getByText('Skill Alpha')).toHaveClass('lp-skill-chip--gained');
  });

  it('fires onOpenCourse with the course id and its first leaf id when a course row is clicked', () => {
    const onOpenCourse = vi.fn();
    render(<LPLedger {...baseProps} levelStatuses={['active']} onOpenCourse={onOpenCourse} />);
    fireEvent.click(screen.getByText('Course 1'));
    expect(onOpenCourse).toHaveBeenCalledWith('c1', 'r1');
  });

  it('puts Start on the row the learner is at, and tapping it runs that step', () => {
    const onOpen = vi.fn();
    render(<LPLedger {...baseProps} current={{ courseId: 'prior1', onOpen }} />);
    expect(screen.getAllByText('learningPath.start')).toHaveLength(1);
    fireEvent.click(screen.getByText('learningPath.start'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(baseProps.onOpenPrior).not.toHaveBeenCalled();
  });

  it('says Resume on a course under way and opens the level that holds it', () => {
    const second = { ...model.levels[0], identifier: 'l2', courses: [{ ...model.levels[0].courses[0], identifier: 'c2', name: 'Course 2' }] };
    const underWay = { userId: 'u1', active: true, status: 1, progress: 1, contentStatus: { r1: 2 } };
    render(
      <LPLedger
        {...baseProps}
        model={{ ...model, levels: [model.levels[0], second] }}
        levelStatuses={['completed', 'active']}
        summaryByCollectionId={new Map([['c2', underWay]])}
        current={{ courseId: 'c2', onOpen: vi.fn() }}
      />
    );
    expect(screen.getByText('learningPath.resume').closest('button')).toHaveTextContent('Course 2');
    expect(screen.getByTestId('accordion-group')).toHaveAttribute('data-value', 'l2');
  });

  it('fires onOpenLevel with the level id when "Open level detail" is clicked', () => {
    const onOpenLevel = vi.fn();
    render(<LPLedger {...baseProps} levelStatuses={['active']} onOpenLevel={onOpenLevel} />);
    fireEvent.click(screen.getByText('learningPath.openLevelDetail →'));
    expect(onOpenLevel).toHaveBeenCalledWith('l1');
  });

  it('does not render prior/outcome rows when the path has neither', () => {
    const noAssessModel: LearningPathModel = { ...model, priorAssessment: undefined, outcomeAssessment: undefined };
    render(<LPLedger {...baseProps} model={noAssessModel} />);
    expect(screen.queryByText('Prior Check')).not.toBeInTheDocument();
    expect(screen.queryByText('Final Check')).not.toBeInTheDocument();
  });

  it('does not render the outcome row when the model has no outcome assessment even if onOpenOutcome is provided', () => {
    const noOutcomeModel: LearningPathModel = { ...model, outcomeAssessment: undefined };
    render(<LPLedger {...baseProps} model={noOutcomeModel} />);
    expect(screen.queryByText('Final Check')).not.toBeInTheDocument();
  });

  it("shows the path's policy beside the Levels heading", () => {
    render(<LPLedger {...baseProps} />);
    expect(screen.getByText('learningPath.policy.fixed')).toBeInTheDocument();
  });

  it('marks each level by status: a tick when done, its number otherwise', () => {
    const twoLevels = {
      ...model,
      levels: [model.levels[0], { ...model.levels[0], identifier: 'l2', name: 'Advanced' }],
    };
    const { container } = render(
      <LPLedger
        {...baseProps}
        model={twoLevels}
        levelStatuses={['completed', 'notStarted']}
        levelProgress={[
          { pct: 100, completed: 2, total: 2, doneCourses: 1 },
          { pct: 0, completed: 0, total: 2, doneCourses: 0 },
        ]}
      />
    );
    const markers = container.querySelectorAll('.lp-ledger-level-header .lp-step-marker');
    expect(markers[0]).toHaveClass('lp-step-marker--done');
    expect(markers[1]).toHaveTextContent('2');
  });

  it('shows a level progress bar only while the level is under way', () => {
    const { container, rerender } = render(
      <LPLedger {...baseProps} levelStatuses={['active']} levelProgress={[{ pct: 50, completed: 1, total: 2, doneCourses: 0 }]} />
    );
    expect(container.querySelector('.lp-step-progress')).toHaveTextContent('50%');
    rerender(<LPLedger {...baseProps} levelStatuses={['completed']} levelProgress={[{ pct: 100, completed: 2, total: 2, doneCourses: 1 }]} />);
    expect(container.querySelector('.lp-step-progress')).not.toBeInTheDocument();
  });

  it('shows no bar on an untouched level (negative)', () => {
    const { container } = render(<LPLedger {...baseProps} levelStatuses={['notStarted']} />);
    expect(container.querySelector('.lp-step-progress')).not.toBeInTheDocument();
  });
});
