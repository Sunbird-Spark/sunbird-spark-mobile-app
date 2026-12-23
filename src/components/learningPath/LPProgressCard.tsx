import React from 'react';
import type { LPTFunction } from './lpTFunction';
import LPRoleReadiness from './LPRoleReadiness';
import type { LearningPathModel } from '../../types/learningPathTypes';
import type { RoleReadiness } from '../../services/learningPath/pathSkillStatus';

interface LPProgressCardProps {
  model: LearningPathModel;
  progressPct: number;
  doneLevels: number;
  batchEndDate?: string;
  /**
   * Gained / (gained + pending) for this path by the My Skills rule (see `usePathSkills`), so
   * the number matches My Skills. Absent while the profile loads - the stat then shows scope.
   */
  skillCounts?: { held: number; total: number };
  /**
   * Readiness for the path's target role (see `usePathSkills`); omitted - and nothing role-related
   * shown - when the path names no role or the role requires no skills.
   */
  role?: { name: string } & RoleReadiness;
  /** Names the role's skills that no course here teaches. */
  skillName?: (code: string) => string;
  t: LPTFunction;
}

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Overview hero: one progress ring with the levels done and skills gained beside it, then the
 * target role's readiness. The old Policy / Levels / Courses grid is gone: the Levels list below
 * already shows them, and the policy sits beside that list's heading.
 */
export const LPProgressCard: React.FC<LPProgressCardProps> = ({ model, progressPct, doneLevels, batchEndDate, skillCounts, role, skillName, t }) => {
  const pct = Math.min(100, Math.max(0, progressPct));
  return (
    <div className="lp-progress-card">
      <div className="lp-hero">
        <div className="lp-hero-ring" data-testid="lp-progress-ring" data-pct={pct}>
          <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r={RING_R} className="lp-hero-ring-track" />
            <circle
              cx="32"
              cy="32"
              r={RING_R}
              className="lp-hero-ring-fill"
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C * (1 - pct / 100)}
              transform="rotate(-90 32 32)"
            />
          </svg>
          <span className="lp-hero-ring-pct">{progressPct}%</span>
        </div>
        <div className="lp-hero-text">
          <span className="lp-hero-headline">
            {t('learningPath.levelsDone', { done: doneLevels, total: model.levels.length })}
          </span>
          <span className="lp-hero-sub" data-testid="lp-progress-skills">
            {skillCounts
              ? t('learningPath.skillsGainedLabel', { gained: skillCounts.held, total: skillCounts.total })
              : `${model.allSkillCodes.length || model.allSkills.length} ${t('learningPath.skills')}`}
          </span>
          {batchEndDate && (
            <span className="lp-hero-sub">
              {t('learningPath.batchEndsOn', { date: new Date(batchEndDate).toLocaleDateString() })}
            </span>
          )}
        </div>
      </div>
      {role && <LPRoleReadiness role={role} skillName={skillName} t={t} />}
    </div>
  );
};

export default LPProgressCard;
