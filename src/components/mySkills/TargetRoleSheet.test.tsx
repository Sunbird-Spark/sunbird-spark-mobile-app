import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompetencyFrameworkMeta, RoleGap, SkillGap } from '../../types/skillServiceTypes';
import { TargetRoleSheet } from './TargetRoleSheet';

vi.mock('@ionic/react', () => ({
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="ion-modal">{children}</div> : null,
  IonSpinner: () => <div data-testid="spinner" />,
}));
vi.mock('./TargetRoleSheet.css', () => ({}));
// Debounce is a timing concern; the sheet's behaviour is tested on the settled value.
vi.mock('../../hooks/useDebounce', () => ({ default: <T,>(v: T) => v }));

let org: Array<{ id: string; name: string }> = [];
const searched = vi.fn();
vi.mock('../../hooks/useLearnerFrameworks', () => ({
  useLearnerFrameworkSearch: (q: string, enabled: boolean) => {
    searched(q, enabled);
    if (searchError) return { frameworks: [], isLoading: false, isError: true };
    return {
      frameworks: org.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())),
      isLoading: false,
      isError: false,
    };
  },
  useFrameworkNames: () => (id: string) => org.find((f) => f.id === id)?.name ?? id,
}));

const meta = (
  id: string,
  roles: Record<string, { name: string; skills: string[] }>,
): CompetencyFrameworkMeta => ({
  frameworkId: id,
  tierLabels: [],
  depth: 2,
  leafSkills: [],
  roles: Object.fromEntries(Object.entries(roles).map(([c, r]) => [c, r.skills])),
  roleNames: Object.fromEntries(Object.entries(roles).map(([c, r]) => [c, r.name])),
  roleCodes: Object.keys(roles),
});
const metas: Record<string, CompetencyFrameworkMeta> = {
  fw: meta('fw', {
    nurse: { name: 'Nurse', skills: ['a'] },
    officer: { name: 'Officer', skills: ['a'] },
    lead: { name: 'Lead', skills: ['c'] },
  }),
  rx: meta('rx', {
    officer: { name: 'Pharmacy Officer', skills: ['p'] },
    planner: { name: 'Planner', skills: ['q', 'r'] },
  }),
  empty: meta('empty', {}),
};
vi.mock('../../hooks/useSkillProfile', () => ({
  useSkillFrameworks: (ids: string[]) =>
    rolesError
      ? { metas: {}, isLoading: false, isError: true }
      : { metas: { [ids[0]!]: metas[ids[0]!] }, isLoading: false },
}));

const t = (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k);
const rg = (role: string, frameworkId: string): RoleGap => ({
  role,
  frameworkId,
  measurable: true,
  readiness: 0,
  required: 1,
  met: 0,
  outstanding: [],
  held: [],
});
const gap: SkillGap = {
  frameworkId: 'fw',
  current: rg('nurse', 'fw'),
  targets: [rg('officer', 'fw'), rg('officer', 'rx')],
  resolved: true,
};
const onAdd = vi.fn();
const openSheet = (homeFrameworkId: string | undefined = 'fw') => {
  render(
    <TargetRoleSheet
      gap={gap}
      {...(homeFrameworkId ? { homeFrameworkId } : {})}
      onAdd={onAdd}
      t={t}
    />,
  );
  fireEvent.click(screen.getByTestId('add-target-role'));
};

let searchError = false;
let rolesError = false;

beforeEach(() => {
  vi.clearAllMocks();
  searchError = false;
  rolesError = false;
  org = [
    { id: 'empty', name: 'Admin' },
    { id: 'fw', name: 'Nursing' },
    { id: 'rx', name: 'Pharmacy' },
  ];
});

describe('TargetRoleSheet', () => {
  it('searches for frameworks only once opened', () => {
    render(<TargetRoleSheet gap={gap} homeFrameworkId="fw" onAdd={onAdd} t={t} />);
    expect(searched).toHaveBeenLastCalledWith('', false);
    fireEvent.click(screen.getByTestId('add-target-role'));
    expect(searched).toHaveBeenLastCalledWith('', true);
  });

  it("pins the current role's framework first and counts each framework's targets", () => {
    openSheet();
    const rows = within(screen.getByTestId('target-picker-frameworks')).getAllByRole('button');
    expect(rows[0]).toHaveTextContent('Nursing');
    expect(rows[0]).toHaveTextContent('mySkills.targetPicker.yourFramework');
    expect(rows[2]).toHaveTextContent('targetCount {"count":1}');
  });

  it('opens a framework, marks the taken roles there, and adds a free one to that framework', () => {
    openSheet();
    fireEvent.click(screen.getByTestId('target-picker-framework-rx'));
    expect(screen.getByTestId('target-picker-role-officer')).toBeDisabled();
    expect(screen.getByTestId('target-picker-role-planner')).toHaveTextContent(
      'skillCount {"count":2}',
    );
    fireEvent.click(screen.getByTestId('target-picker-role-planner'));
    expect(onAdd).toHaveBeenCalledWith('rx', 'planner');
    expect(screen.queryByTestId('target-picker')).not.toBeInTheDocument();
  });

  it('marks the current role in its own framework and goes back to the frameworks', () => {
    openSheet();
    fireEvent.click(screen.getByTestId('target-picker-framework-fw'));
    expect(screen.getByTestId('target-picker-role-nurse')).toHaveTextContent(
      'mySkills.targetPicker.current',
    );
    expect(screen.getByTestId('target-picker-role-officer')).toHaveTextContent(
      'mySkills.targetPicker.added',
    );
    fireEvent.click(screen.getByTestId('target-picker-back'));
    expect(screen.getByTestId('target-picker-frameworks')).toBeInTheDocument();
  });

  it('filters frameworks and roles as the learner types, and says when nothing matches', () => {
    openSheet();
    fireEvent.change(screen.getByTestId('target-picker-framework-search'), {
      target: { value: 'zzz' },
    });
    expect(screen.getByText('mySkills.targetPicker.noFrameworks')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('target-picker-framework-search'), {
      target: { value: 'nurs' },
    });
    fireEvent.click(screen.getByTestId('target-picker-framework-fw'));
    fireEvent.change(screen.getByTestId('target-picker-role-search'), { target: { value: 'lea' } });
    expect(within(screen.getByTestId('target-picker-roles')).getAllByRole('button')).toHaveLength(
      1,
    );
    fireEvent.change(screen.getByTestId('target-picker-role-search'), { target: { value: 'zzz' } });
    expect(screen.getByText('mySkills.targetPicker.noRoleMatch')).toBeInTheDocument();
  });

  it('says so when a framework has no roles yet', () => {
    openSheet();
    fireEvent.click(screen.getByTestId('target-picker-framework-empty'));
    expect(screen.getByTestId('target-picker-no-roles')).toBeInTheDocument();
  });

  it('goes straight to the roles when the org has one framework, with no way back', () => {
    org = [{ id: 'fw', name: 'Nursing' }];
    openSheet(undefined);
    expect(screen.getByTestId('target-picker-roles')).toBeInTheDocument();
    expect(screen.queryByTestId('target-picker-back')).not.toBeInTheDocument();
  });

  it('closes from the close button', () => {
    openSheet();
    fireEvent.click(screen.getByLabelText('close'));
    expect(screen.queryByTestId('target-picker')).not.toBeInTheDocument();
  });

  // With no current role, the home framework is only the one the learner has most skills in.
  it("doesn't call a fallback framework the current role's, and pins it only if the org offers it", () => {
    const noRole: SkillGap = { frameworkId: '', targets: [], resolved: true };
    render(<TargetRoleSheet gap={noRole} homeFrameworkId="rx" onAdd={onAdd} t={t} />);
    fireEvent.click(screen.getByTestId('add-target-role'));
    expect(
      within(screen.getByTestId('target-picker-frameworks')).getAllByRole('button')[0],
    ).toHaveTextContent('Pharmacy');
    expect(screen.queryByText('mySkills.targetPicker.yourFramework')).not.toBeInTheDocument();
    cleanup();
    render(<TargetRoleSheet gap={noRole} homeFrameworkId="elsewhere" onAdd={onAdd} t={t} />);
    fireEvent.click(screen.getByTestId('add-target-role'));
    expect(screen.queryByTestId('target-picker-framework-elsewhere')).not.toBeInTheDocument();
  });

  it("shows the error, and doesn't jump into the home framework, when the search fails", () => {
    searchError = true;
    openSheet();
    expect(screen.getByText('mySkills.targetPicker.loadError')).toBeInTheDocument();
    expect(screen.queryByTestId('target-picker-roles')).not.toBeInTheDocument();
  });

  it("says a framework's roles failed to load, rather than that it has none", () => {
    rolesError = true;
    openSheet();
    fireEvent.click(screen.getByTestId('target-picker-framework-rx'));
    expect(screen.getByText('mySkills.targetPicker.rolesLoadError')).toBeInTheDocument();
    expect(screen.queryByTestId('target-picker-no-roles')).not.toBeInTheDocument();
  });

  it('greys out taken roles', () => {
    openSheet();
    fireEvent.click(screen.getByTestId('target-picker-framework-rx'));
    expect(screen.getByText('Pharmacy Officer')).toHaveClass(
      'trs-row-title',
      'trs-row-title--muted',
    );
  });
});
