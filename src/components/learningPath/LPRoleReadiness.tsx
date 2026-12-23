import React from 'react';
import type { LPTFunction } from './lpTFunction';
import type { RoleReadiness } from '../../services/learningPath/pathSkillStatus';

interface LPRoleReadinessProps {
  role: { name: string } & RoleReadiness;
  /** Heading copy: "Your progress toward {{role}}" once joined, "Prepares you for {{role}}" before. */
  titleKey?: string;
  /** Names the role's skills that no course here teaches. */
  skillName?: (code: string) => string;
  t: LPTFunction;
}

/**
 * The path's target role and how much of it the learner already holds. Shared by the joined
 * overview (inside the progress card) and the pre-join intro, so a learner sees what the path is
 * for before deciding to join.
 */
export const LPRoleReadiness: React.FC<LPRoleReadinessProps> = ({
  role,
  titleKey = 'learningPath.progressTowardRole',
  skillName,
  t,
}) => {
  const ready = role.readiness >= 100;
  return (
    <div className={`lp-progress-role${ready ? ' lp-progress-role--ready' : ''}`} data-testid="lp-progress-role">
      <div className="lp-progress-role-head">
        <span className="lp-progress-role-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
            <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          </svg>
        </span>
        <span className="lp-progress-role-title">{t(titleKey, { role: role.name })}</span>
        <span className="lp-progress-role-pct">{role.readiness}%</span>
      </div>
      <div className="lp-progress-bar-track">
        <div className="lp-progress-bar-fill" style={{ width: `${Math.min(100, Math.max(0, role.readiness))}%` }} />
      </div>
      <span className="lp-progress-role-met">{t('mySkills.metOf', { met: role.held, required: role.required })}</span>
      {/* The role needs these but nothing on this path teaches them - finishing here is not enough. */}
      {role.notTaught.length > 0 && (
        <p className="lp-progress-role-gap" data-testid="lp-progress-role-gap">
          {t('learningPath.notOnThisPath', { skills: role.notTaught.map((c) => (skillName ? skillName(c) : c)).join(', ') })}
        </p>
      )}
    </div>
  );
};

export default LPRoleReadiness;
