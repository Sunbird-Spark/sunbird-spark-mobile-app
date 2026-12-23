import React, { useState } from 'react';
import { formatRoleDate as formatDate, tenureLength, type RoleChangeActor, type RoleTimeline as Timeline } from '../../services/skill/roleHistory';
import type { LPTFunction } from '../learningPath/lpTFunction';
import './RoleHistory.css';

interface RoleTimelineProps {
  timeline: Timeline;
  roleName: (role: string, frameworkId: string) => string;
  actorLabel: (by: RoleChangeActor) => string;
  t: LPTFunction;
}


/**
 * The roles a learner held, LinkedIn-style - current one on top, marked Present. Ported from the
 * portal's `components/skillProfile/RoleTimeline.tsx`, without its goals list (admin-only there).
 */
export const RoleTimeline: React.FC<RoleTimelineProps> = ({ timeline, roleName, actorLabel, t }) => {
  // "Now" for the current role's length, read once: render must stay pure.
  const [now] = useState(() => Date.now());

  const duration = (from: number, to: number) => {
    const { days, years, months } = tenureLength(from, to);
    if (days) return t('mySkills.roleHistory.days', { count: days });
    return [
      years ? t('mySkills.roleHistory.years', { count: years }) : '',
      months ? t('mySkills.roleHistory.months', { count: months }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  return (
    <div className="rh-timeline" data-testid="role-timeline">
      {timeline.tenures.length === 0 ? (
        <p className="rh-empty" data-testid="role-timeline-no-role">
          {t('mySkills.roleHistory.noRole')}
        </p>
      ) : (
        <ol className="rh-tenures">
          {timeline.tenures.map((tenure) => {
            const current = tenure.to === undefined;
            const start = tenure.heldBeforeHistory
              ? t('mySkills.roleHistory.heldBefore', { date: formatDate(tenure.from) })
              : formatDate(tenure.from);
            const end = current ? t('mySkills.roleHistory.present') : formatDate(tenure.to as number);
            const by = actorLabel(tenure.by);
            return (
              <li
                key={`${tenure.frameworkId}-${tenure.role}-${tenure.from}`}
                className={`rh-tenure${current ? ' rh-tenure--current' : ''}`}
                data-testid="role-timeline-tenure"
              >
                <span className="rh-dot" aria-hidden="true" />
                <div className="rh-tenure-body">
                  <div className="rh-tenure-title">
                    <span className="rh-role">{roleName(tenure.role, tenure.frameworkId)}</span>
                    {current && <span className="rh-badge">{t('mySkills.roleHistory.current')}</span>}
                  </div>
                  <span className="rh-meta">
                    {start} – {end}
                    {!tenure.heldBeforeHistory && ` · ${duration(tenure.from, tenure.to ?? now)}`}
                  </span>
                  {by && <span className="rh-meta">{t('mySkills.roleHistory.assignedBy', { who: by })}</span>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

    </div>
  );
};

export default RoleTimeline;
