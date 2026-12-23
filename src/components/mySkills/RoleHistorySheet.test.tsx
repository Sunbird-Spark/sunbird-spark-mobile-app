import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RoleHistorySheet } from './RoleHistorySheet';
import { useRoleHistory } from '../../hooks/useRoleHistory';
import { useSkillFrameworks } from '../../hooks/useSkillProfile';
import type { RoleTimeline } from '../../services/skill/roleHistory';

vi.mock('@ionic/react', () => ({
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="ion-modal">{children}</div> : null,
  IonSpinner: () => <div data-testid="spinner" />,
}));
vi.mock('./RoleHistory.css', () => ({}));
vi.mock('../../hooks/useRoleHistory', () => ({ useRoleHistory: vi.fn() }));
vi.mock('../../hooks/useSkillProfile', () => ({ useSkillFrameworks: vi.fn() }));

const t = (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k);
const T0 = Date.parse('2026-12-09T09:59:31Z');
const timeline: RoleTimeline = {
  frameworkIds: ['fw'],
  tenures: [
    { frameworkId: 'fw', role: 'fqe', from: T0 + 1000, heldBeforeHistory: false, by: { kind: 'admin', userId: 'a1' } },
    { frameworkId: 'fw', role: 'old', from: T0, to: T0 + 1000, heldBeforeHistory: false, by: { kind: 'hrSystem' } },
  ],
  goals: [{ frameworkId: 'fw', role: 'react', change: 'added', on: T0, by: { kind: 'learner' } }],
};
const refetch = vi.fn();
const historyReturns = (over: Partial<ReturnType<typeof useRoleHistory>> = {}) =>
  vi.mocked(useRoleHistory).mockReturnValue({ timeline, isLoading: false, isError: false, refetch, ...over });

beforeEach(() => {
  vi.clearAllMocks();
  historyReturns();
  vi.mocked(useSkillFrameworks).mockReturnValue({
    metas: {
      fw: {
        frameworkId: 'fw', tierLabels: [], depth: 2, leafSkills: [], roles: {}, roleCodes: [],
        roleNames: { fqe: 'Frontend Quality Engineer', react: 'React Developer' },
      },
    },
    isLoading: false,
  } as unknown as ReturnType<typeof useSkillFrameworks>);
});

const open = () => {
  render(<RoleHistorySheet t={t} />);
  fireEvent.click(screen.getByTestId('role-history-open'));
};

describe('RoleHistorySheet', () => {
  it('says since when the current role has been held, with the sheet closed', () => {
    render(<RoleHistorySheet t={t} />);
    expect(screen.getByTestId('role-history-since')).toHaveTextContent('mySkills.roleHistory.since');
    expect(screen.queryByTestId('role-history-sheet')).not.toBeInTheDocument();
  });

  it('leaves out the since date when it is unknown or there is no current role', () => {
    const [current, past] = timeline.tenures as [RoleTimeline['tenures'][number], RoleTimeline['tenures'][number]];
    historyReturns({ timeline: { ...timeline, tenures: [{ ...current, heldBeforeHistory: true }, past] } });
    const { unmount } = render(<RoleHistorySheet t={t} />);
    expect(screen.queryByTestId('role-history-since')).not.toBeInTheDocument();
    unmount();
    historyReturns({ timeline: { ...timeline, tenures: [past] } });
    render(<RoleHistorySheet t={t} />);
    expect(screen.queryByTestId('role-history-since')).not.toBeInTheDocument();
    expect(screen.getByTestId('role-history-open')).toBeInTheDocument();
  });

  it('opens the timeline with role names, falling back to the code', () => {
    open();
    const sheet = screen.getByTestId('role-history-sheet');
    expect(sheet).toHaveTextContent('Frontend Quality Engineer');
    expect(sheet).toHaveTextContent('old');
  });

  it('credits changes without naming anyone', () => {
    open();
    const [current, past] = screen.getAllByTestId('role-timeline-tenure');
    expect(current).toHaveTextContent('mySkills.roleHistory.byOrganisation');
    expect(current).not.toHaveTextContent('a1');
    expect(past).toHaveTextContent('mySkills.roleHistory.byHrSystem');
  });

  it('leaves target-role (goal) changes out', () => {
    open();
    expect(screen.queryByTestId('role-timeline-goals-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('role-history-sheet')).not.toHaveTextContent('React Developer');
  });

  it('closes from the close button', () => {
    open();
    fireEvent.click(screen.getByLabelText('close'));
    expect(screen.queryByTestId('role-history-sheet')).not.toBeInTheDocument();
  });

  it('shows a spinner while loading and a retry on failure', () => {
    historyReturns({ timeline: undefined, isLoading: true });
    open();
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
    historyReturns({ timeline: undefined, isError: true });
    fireEvent.click(screen.getByLabelText('close'));
    fireEvent.click(screen.getByTestId('role-history-open'));
    fireEvent.click(screen.getByText('retry'));
    expect(refetch).toHaveBeenCalled();
  });
});
