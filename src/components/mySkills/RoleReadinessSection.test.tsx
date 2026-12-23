import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import RoleReadinessSection from './RoleReadinessSection';
import type { CompetencyFrameworkMeta, Recommendation, RoleGap, SkillGap } from '../../types/skillServiceTypes';

vi.mock('@ionic/react', () => ({
  IonToast: ({ isOpen, message }: any) => (isOpen ? <div data-testid="ion-toast">{message}</div> : null),
  IonIcon: () => <span data-testid="ion-icon" />,
}));
vi.mock('./RoleReadiness.css', () => ({}));
vi.mock('./RoleHistorySheet', () => ({ RoleHistorySheet: () => <button data-testid="role-history-open" /> }));
// The sheet has its own tests; here it only has to hand back a pick.
vi.mock('./TargetRoleSheet', () => ({
  TargetRoleSheet: ({ onAdd }: { onAdd: (fw: string, code: string) => void }) => (
    <button type="button" data-testid="add-target-role" onClick={() => onAdd('rx', 'dispenser')} />
  ),
}));
let orgFrameworks: Array<{ id: string; name: string }> = [];
const frameworkNames: Record<string, string> = { fw: 'Nursing', rx: 'Pharmacy' };
vi.mock('../../hooks/useLearnerFrameworks', () => ({
  useFrameworkNames: () => (id: string) => frameworkNames[id] ?? id,
  useLearnerFrameworkSearch: () => ({ frameworks: orgFrameworks, isLoading: false, isError: false }),
}));

const t = (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${JSON.stringify(opts)}` : key);

const meta: CompetencyFrameworkMeta = {
  frameworkId: 'fw',
  tierLabels: [],
  depth: 3,
  leafSkills: ['a', 'b', 'c'],
  roles: { 'icu-nurse': ['a', 'b'], officer: ['a', 'c'], supervisor: ['b'] },
  roleNames: { 'icu-nurse': 'ICU Nurse', officer: 'Nursing Officer', supervisor: 'Supervisor', 'old-role': 'Old Role' },
  roleCodes: ['icu-nurse', 'officer', 'supervisor'],
};
vi.mock('../../hooks/useSkillProfile', () => ({
  useSkillProfile: () => ({ skills: [] }),
  useSkillFrameworks: (ids: string[]) => ({
    metas: Object.fromEntries(ids.filter((id) => id in allMetas).map((id) => [id, allMetas[id]])),
  }),
  // The role framework's own names; empty unless a test sets them.
  useSkillLabels: () => ({
    labelOf: (code: string) => (roleLabels[code] ? { name: roleLabels[code], resolved: true } : { name: code, resolved: false }),
    isLoading: false,
  }),
}));
let roleLabels: Record<string, string> = {};
const pharmacy: CompetencyFrameworkMeta = {
  ...meta,
  frameworkId: 'rx',
  roles: { dispenser: ['p'] },
  roleNames: { dispenser: 'Dispenser' },
  roleCodes: ['dispenser'],
};
const allMetas: Record<string, CompetencyFrameworkMeta> = { fw: meta, rx: pharmacy };

const roleGap = (role: string, over: Partial<RoleGap> = {}): RoleGap => ({
  role,
  frameworkId: 'fw',
  measurable: true,
  readiness: 50,
  required: 2,
  met: 1,
  outstanding: ['b'],
  held: ['a'],
  ...over,
});

let gapState: { gap?: SkillGap; isLoading: boolean; isError: boolean };
let recommendation: Recommendation | undefined;
const mutate = vi.fn();
const refetch = vi.fn();
const recommendFor = vi.fn();
vi.mock('../../hooks/useRoleReadiness', () => ({
  useSkillGap: () => ({ ...gapState, refetch }),
  useSkillRecommend: (fw: string | undefined, role: string | undefined) => {
    recommendFor(fw, role);
    return { recommendation };
  },
  useUpdateTargetRoles: () => ({ mutate, isPending: false }),
}));

const onOpenCandidate = vi.fn();
const labelOf = (code: string) => ({ name: `Skill ${code}`, resolved: true });
const renderSection = () => render(<RoleReadinessSection labelOf={labelOf} onOpenCandidate={onOpenCandidate} t={t} />);

beforeEach(() => {
  vi.clearAllMocks();
  gapState = {
    gap: { frameworkId: 'fw', current: roleGap('icu-nurse'), targets: [roleGap('officer', { outstanding: ['c'] })], resolved: true },
    isLoading: false,
    isError: false,
  };
  recommendation = undefined;
  roleLabels = {};
  orgFrameworks = [];
});

describe('RoleReadinessSection', () => {
  it('shows readiness for the assigned role and each target, with held and missing skills named', () => {
    renderSection();
    const assigned = screen.getByTestId('role-card-icu-nurse');
    expect(within(assigned).getByText('ICU Nurse')).toBeInTheDocument();
    expect(within(assigned).getByText('50%')).toBeInTheDocument();
    expect(within(assigned).getByText('Skill b')).toBeInTheDocument();
    expect(within(screen.getByTestId('role-card-icu-nurse-held')).getByText('Skill a')).toBeInTheDocument();
    expect(within(screen.getByTestId('role-card-officer')).getByText('Skill c')).toBeInTheDocument();
    expect(screen.queryByTestId('remove-role-icu-nurse')).not.toBeInTheDocument();
    // Role history sits at the foot of the assigned role card, not in the section header.
    expect(within(assigned).getByTestId('role-history-open')).toBeInTheDocument();
    expect(screen.getAllByTestId('role-history-open')).toHaveLength(1);
  });

  // The role's framework may be one the learner has nothing in, so the page's names miss it.
  it('names a role skill from the role\'s own framework first', () => {
    roleLabels = { c: 'Charting' };
    renderSection();
    expect(within(screen.getByTestId('role-card-officer')).getByText('Charting')).toBeInTheDocument();
    expect(within(screen.getByTestId('role-card-icu-nurse')).getByText('Skill b')).toBeInTheDocument();
  });

  // Same as "Skills you could gain next": one scrolling row, opened into a list by "View all".
  it('scrolls the role cards in one row until View all stacks them', () => {
    renderSection();
    const cards = screen.getByTestId('role-cards');
    expect(cards).toHaveClass('ms-roles-row');
    fireEvent.click(screen.getByTestId('role-cards-toggle'));
    expect(cards).toHaveClass('ms-roles-list');
    expect(screen.getByTestId('role-cards-toggle')).toHaveTextContent('mySkills.viewLess');
  });

  it("saves a picked target to the picked role's own framework", () => {
    renderSection();
    fireEvent.click(screen.getByTestId('add-target-role'));
    expect(mutate).toHaveBeenCalledWith({ frameworkId: 'rx', add: 'dispenser' }, expect.any(Object));
  });

  it("names each card's framework, and names a target from another framework from that one", () => {
    gapState.gap!.targets = [roleGap('dispenser', { frameworkId: 'rx', outstanding: ['p'] })];
    renderSection();
    expect(screen.getByTestId('role-card-icu-nurse-framework')).toHaveTextContent('Nursing');
    expect(within(screen.getByTestId('role-card-dispenser')).getByText('Dispenser')).toBeInTheDocument();
    expect(screen.getByTestId('role-card-dispenser-framework')).toHaveTextContent('Pharmacy');
  });

  it('removes a target and shows a toast when the save fails', () => {
    mutate.mockImplementation((_c: unknown, opts: { onError: () => void }) => opts.onError());
    renderSection();
    fireEvent.click(screen.getByTestId('remove-role-officer'));
    expect(mutate).toHaveBeenCalledWith({ frameworkId: 'fw', remove: 'officer' }, expect.any(Object));
    expect(screen.getByTestId('ion-toast')).toHaveTextContent('mySkills.roleSaveError');
  });

  it('says no role is assigned instead of showing 0%, and prompts for a target', () => {
    gapState.gap = { frameworkId: 'fw', targets: [], resolved: true };
    orgFrameworks = [{ id: 'fw', name: 'Nursing' }];
    renderSection();
    expect(screen.getByTestId('role-card-unassigned')).toHaveTextContent('mySkills.assignedUnset');
    // Past roles can exist without a current one, so the history stays reachable.
    expect(within(screen.getByTestId('role-card-unassigned')).getByTestId('role-history-open')).toBeInTheDocument();
    expect(screen.getByTestId('role-readiness-no-targets')).toBeInTheDocument();
  });

  it('badges a retired role and shows no score for a role it cannot measure', () => {
    gapState.gap = {
      frameworkId: 'fw',
      current: roleGap('old-role', { readiness: 100, met: 2, outstanding: [] }),
      targets: [roleGap('officer', { measurable: false, readiness: 0, required: 0, met: 0, outstanding: [] })],
      resolved: true,
    };
    renderSection();
    expect(within(screen.getByTestId('role-card-old-role')).getByText('mySkills.retired')).toBeInTheDocument();
    const officer = screen.getByTestId('role-card-officer');
    expect(within(officer).getByTestId('role-card-officer-unmeasurable')).toBeInTheDocument();
    expect(within(officer).queryByText('0%')).not.toBeInTheDocument();
  });

  it('lists next steps for the first role with gaps, switches role, and opens a candidate', () => {
    recommendation = {
      role: 'icu-nurse',
      frameworkId: 'fw',
      outstanding: ['b'],
      candidates: [
        { identifier: 'c1', name: 'Airway Basics', primaryCategory: 'Course', skills: ['b'], gapCovered: 1, alreadyHeld: 1, totalSkills: 2 },
      ],
    };
    renderSection();
    expect(recommendFor).toHaveBeenLastCalledWith('fw', 'icu-nurse');
    fireEvent.click(screen.getByTestId('next-step-c1'));
    expect(onOpenCandidate).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'c1' }));
    fireEvent.click(screen.getByTestId('role-option-fw:officer'));
    expect(recommendFor).toHaveBeenLastCalledWith('fw', 'officer');
  });

  it("asks for next steps in a target's own framework, and uses a picker past four roles", () => {
    recommendation = {
      role: 'dispenser',
      frameworkId: 'rx',
      outstanding: ['p'],
      candidates: [
        { identifier: 'c2', name: 'Dispensing 101', primaryCategory: 'Course', skills: ['p'], gapCovered: 1, alreadyHeld: 0, totalSkills: 1 },
      ],
    };
    gapState.gap!.targets = [
      roleGap('dispenser', { frameworkId: 'rx', outstanding: ['p'] }),
      roleGap('officer', { outstanding: ['c'] }),
      roleGap('supervisor'),
      roleGap('lead'),
    ];
    renderSection();
    const picker = screen.getByTestId('role-picker-dropdown');
    expect(within(picker).getByText('Dispenser · Pharmacy')).toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'rx:dispenser' } });
    expect(recommendFor).toHaveBeenLastCalledWith('rx', 'dispenser');
  });

  it('renders nothing while loading, or with no roles and no framework to pick from', () => {
    gapState = { isLoading: true, isError: false };
    const { container, unmount } = renderSection();
    expect(container.innerHTML).toBe('');
    unmount();
    gapState = { gap: { frameworkId: '', targets: [], resolved: false }, isLoading: false, isError: false };
    const second = renderSection();
    expect(second.container.innerHTML).toBe('');
    second.unmount();
    // with a framework in the org, a learner with no roles yet can still pick a target
    orgFrameworks = [{ id: 'rx', name: 'Pharmacy' }];
    renderSection();
    expect(screen.getByTestId('add-target-role')).toBeInTheDocument();
  });

  it('offers a retry when readiness cannot be read', () => {
    gapState = { isLoading: false, isError: true };
    renderSection();
    fireEvent.click(within(screen.getByTestId('role-readiness-error')).getByText('retry'));
    expect(refetch).toHaveBeenCalled();
  });
});
