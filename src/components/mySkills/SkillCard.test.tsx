import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SkillCard from './SkillCard';
import type { MySkillEntry } from '../../services/skill/mySkills';

vi.mock('@ionic/react', () => ({ IonIcon: () => <span /> }));

const t = (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${JSON.stringify(opts)}` : key);

const gained: MySkillEntry = {
  code: 'hand-hygiene',
  frameworkId: 'fw',
  gained: true,
  source: 'course',
  gainedAt: Date.UTC(2026, 8, 2),
  evidence: [
    { evidenceId: 'e1', sourceType: 'ASSESSMENT', sourceId: 'do_assess', score: 8, maxScore: 10, revoked: false },
  ],
  paths: [{ pathId: 'lp1', contextId: 'b1', pathName: 'ICU Nurse Induction' }],
};
const pending: MySkillEntry = {
  code: 'sterile-field',
  gained: false,
  evidence: [],
  paths: [{ pathId: 'lp1', contextId: 'b1', pathName: 'ICU Nurse Induction' }],
};
const label = { name: 'Hand Hygiene', group: 'Infection Prevention', resolved: true };

describe('SkillCard', () => {
  it('shows the name, group label and gained status - without a source label', () => {
    render(<SkillCard entry={gained} label={label} isExpanded={false} onToggle={vi.fn()} onOpenPath={vi.fn()} t={t} />);
    expect(screen.getByText('Hand Hygiene')).toBeInTheDocument();
    expect(screen.getByText('Infection Prevention')).toBeInTheDocument();
    expect(screen.getByText('mySkills.gained')).toBeInTheDocument();
    expect(screen.queryByText('mySkills.source.course')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skill-card-details')).not.toBeInTheDocument();
  });

  it('shows "How I earned this" evidence and the paths that also teach it when expanded', () => {
    const onOpenPath = vi.fn();
    render(<SkillCard entry={gained} label={label} isExpanded onToggle={vi.fn()} onOpenPath={onOpenPath} t={t} />);
    expect(screen.getByText('mySkills.howEarned')).toBeInTheDocument();
    expect(screen.getByText('mySkills.source.assessment')).toBeInTheDocument();
    expect(screen.queryByText('8/10')).not.toBeInTheDocument();
    expect(screen.queryByText('do_assess')).not.toBeInTheDocument();
    expect(screen.getByText('mySkills.alsoTaughtIn')).toBeInTheDocument();
    fireEvent.click(screen.getByText('ICU Nurse Induction'));
    expect(onOpenPath).toHaveBeenCalledWith(gained.paths[0]);
  });

  it('shows the path an assessment was earned in as its own link, not under "also taught in"', () => {
    const icu = { pathId: 'lp1', contextId: 'b1', pathName: 'ICU Nurse Induction' };
    const entry: MySkillEntry = {
      ...gained,
      evidence: [{ evidenceId: 'e1', sourceType: 'ASSESSMENT', sourceId: 'do_assess', sourcePath: icu, revoked: false }],
      paths: [],
    };
    const onOpenPath = vi.fn();
    render(<SkillCard entry={entry} label={label} isExpanded onToggle={vi.fn()} onOpenPath={onOpenPath} t={t} />);
    expect(screen.getByTestId('skill-evidence-path')).toHaveTextContent('mySkills.earnedIn');
    expect(screen.queryByText('mySkills.alsoTaughtIn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('ICU Nurse Induction'));
    expect(onOpenPath).toHaveBeenCalledWith(icu);
  });

  it('shows one row - the course in its path - when the path and a level also gave the skill', () => {
    const path = { pathId: 'do_lp', contextId: 'b1', pathName: 'Continental Chef Path' };
    const entry: MySkillEntry = {
      ...gained,
      evidence: [
        { evidenceId: 'e1', sourceType: 'LEARNING_PATH', sourceId: 'do_lp', sourcePath: path, revoked: false },
        { evidenceId: 'e2', sourceType: 'COURSE', sourceId: 'do_level', sourceName: 'Italian Level', sourcePath: path, fromContainer: true, revoked: false },
        { evidenceId: 'e3', sourceType: 'COURSE', sourceId: 'do_c', sourceName: 'Italian Cuisine Basics', sourcePath: path, revoked: false },
      ],
      paths: [],
    };
    render(<SkillCard entry={entry} label={label} isExpanded onToggle={vi.fn()} onOpenPath={vi.fn()} t={t} />);
    const rows = screen.getByTestId('skill-evidence').querySelectorAll('li');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Italian Cuisine Basics');
    expect(rows[0]).toHaveTextContent('Continental Chef Path');
    expect(screen.queryByText('Italian Level')).not.toBeInTheDocument();
  });

  it('keeps an outside certificate id, and names a known source', () => {
    const entry: MySkillEntry = {
      ...gained,
      evidence: [
        { evidenceId: 'e1', sourceType: 'EXTERNAL', sourceId: 'nrp-cert-42', revoked: false },
        { evidenceId: 'e2', sourceType: 'COURSE', sourceId: 'do_c', sourceName: 'usf skill test', revoked: false },
      ],
    };
    render(<SkillCard entry={entry} label={label} isExpanded onToggle={vi.fn()} onOpenPath={vi.fn()} t={t} />);
    expect(screen.getByText('nrp-cert-42')).toBeInTheDocument();
    expect(screen.getByText('usf skill test')).toBeInTheDocument();
  });

  // The header already says "Course · 2 Sep": the row says only what it does not.
  // Every row carries its own kind and date, so an unnamed source never shows as a bare "Course".
  it('labels every evidence row with its kind and date, even when the source has no name', () => {
    const entry: MySkillEntry = {
      ...gained,
      evidence: [
        { evidenceId: 'e1', sourceType: 'COURSE', sourceId: 'do_c', sourceName: 'usf skill test', occurredOn: gained.gainedAt, revoked: false },
        { evidenceId: 'e2', sourceType: 'COURSE', sourceId: 'do_unknown', occurredOn: gained.gainedAt, revoked: false },
      ],
    };
    render(<SkillCard entry={entry} label={label} isExpanded onToggle={vi.fn()} onOpenPath={vi.fn()} t={t} />);
    const date = new Date(gained.gainedAt ?? 0).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
    const rows = screen.getByTestId('skill-evidence').querySelectorAll('li');
    expect(rows).toHaveLength(2);
    rows.forEach((row) => {
      expect(row).toHaveTextContent('mySkills.source.course');
      expect(row).toHaveTextContent(date);
    });
    expect(rows[0]).toHaveTextContent('usf skill test');
    expect(rows[1]).not.toHaveTextContent('do_unknown');
  });

  it('names a path that proved the skill by its own link, not "in" itself', () => {
    const onOpenPath = vi.fn();
    const icu = { pathId: 'do_lp', pathName: 'ICU Induction' };
    const entry: MySkillEntry = {
      ...gained,
      evidence: [{ evidenceId: 'e1', sourceType: 'LEARNING_PATH', sourceId: 'do_lp', sourcePath: icu, revoked: false }],
    };
    render(<SkillCard entry={entry} label={label} isExpanded onToggle={vi.fn()} onOpenPath={onOpenPath} t={t} />);
    expect(screen.queryByTestId('skill-evidence-path')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('ICU Induction'));
    expect(onOpenPath).toHaveBeenCalledWith(icu);
  });

  it('lists the paths a pending skill is still to do in', () => {
    render(
      <SkillCard entry={pending} label={{ name: 'Sterile field', resolved: false }} isExpanded onToggle={vi.fn()} onOpenPath={vi.fn()} t={t} />
    );
    expect(screen.getByTestId('skill-card-pending')).toBeInTheDocument();
    expect(screen.getByText('mySkills.pathCount:{"count":1}')).toBeInTheDocument();
    expect(screen.getByText('mySkills.stillToDoIn')).toBeInTheDocument();
    expect(screen.queryByText('mySkills.howEarned')).not.toBeInTheDocument();
  });

  it('toggles on tap', () => {
    const onToggle = vi.fn();
    render(<SkillCard entry={gained} label={label} isExpanded={false} onToggle={onToggle} onOpenPath={vi.fn()} t={t} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(onToggle).toHaveBeenCalled();
  });
});
