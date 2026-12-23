import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RoleTimeline } from './RoleTimeline';
import type { RoleChangeActor, RoleTimeline as Timeline } from '../../services/skill/roleHistory';

vi.mock('./RoleHistory.css', () => ({}));

const t = (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k);
const DAY = 86_400_000;
const T0 = Date.parse('2026-01-01T00:00:00Z');
const names: Record<string, string> = { qa: 'QA Engineer', lead: 'QA Lead', dev: 'Developer' };
const roleName = (r: string) => names[r] ?? r;
const actorLabel = (by: RoleChangeActor) => (by.kind === 'learner' ? 'you' : by.kind === 'admin' ? 'org' : '');

const timeline: Timeline = {
  frameworkIds: ['fw'],
  tenures: [
    { frameworkId: 'fw', role: 'lead', from: T0 + 457 * DAY, heldBeforeHistory: false, by: { kind: 'admin', userId: 'a1' } },
    { frameworkId: 'fw', role: 'qa', from: T0, to: T0 + 457 * DAY, heldBeforeHistory: false, by: { kind: 'hrSystem' } },
  ],
  goals: [
    { frameworkId: 'fw', role: 'dev', change: 'added', on: T0 + 10 * DAY, by: { kind: 'learner' } },
    { frameworkId: 'fw', role: 'lead', change: 'removed', on: T0 + 5 * DAY, by: { kind: 'learner' } },
  ],
};
const renderIt = (tl: Timeline = timeline) =>
  render(<RoleTimeline timeline={tl} roleName={roleName} actorLabel={actorLabel} t={t} />);

describe('RoleTimeline (mobile)', () => {
  it('lists roles newest first, only the open one current, with who assigned it', () => {
    renderIt();
    const [current, past] = screen.getAllByTestId('role-timeline-tenure');
    expect(current).toHaveTextContent('QA Lead');
    expect(current).toHaveTextContent('mySkills.roleHistory.present');
    expect(current).toHaveTextContent('mySkills.roleHistory.assignedBy {"who":"org"}');
    expect(past).toHaveTextContent('QA Engineer');
    expect(past).not.toHaveTextContent('mySkills.roleHistory.current');
    expect(past).toHaveTextContent('mySkills.roleHistory.years {"count":1}');
    expect(past).toHaveTextContent('mySkills.roleHistory.months {"count":3}');
    expect(past).not.toHaveTextContent('assignedBy');
  });

  it('claims no start or duration for a role held before history began', () => {
    renderIt({
      ...timeline,
      tenures: [{ frameworkId: 'fw', role: 'qa', from: T0, heldBeforeHistory: true, by: { kind: 'unknown' } }],
    });
    const row = screen.getByTestId('role-timeline-tenure');
    expect(row).toHaveTextContent('mySkills.roleHistory.heldBefore');
    expect(row).not.toHaveTextContent('mySkills.roleHistory.days');
  });

  it('leaves target-role (goal) changes out', () => {
    renderIt();
    expect(screen.queryByTestId('role-timeline-goals-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('role-timeline')).not.toHaveTextContent('Developer');
  });

  it('says so when no role was ever assigned', () => {
    renderIt({ tenures: [], goals: [], frameworkIds: [] });
    expect(screen.getByTestId('role-timeline-no-role')).toBeInTheDocument();
  });
});
