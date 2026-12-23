import React from 'react';
import type { LPTFunction } from './lpTFunction';
import type { LearningPathModel } from '../../types/learningPathTypes';
import type { RoleReadiness } from '../../services/learningPath/pathSkillStatus';
import LPRoleReadiness from './LPRoleReadiness';

interface LPPathIntroProps {
  model: LearningPathModel;
  /** The path's target role; omitted when the path names none (or it requires no skills). */
  role?: { name: string } & RoleReadiness;
  skillName?: (code: string) => string;
  t: LPTFunction;
}

/**
 * What a path is before the learner joins: its size, and the role it prepares them for with how
 * much of it they already hold. The Levels list below it shows the courses and skills.
 */
export const LPPathIntro: React.FC<LPPathIntroProps> = ({ model, role, skillName, t }) => (
  <div className="lp-progress-card lp-path-intro" data-testid="lp-path-intro">
    <div className="lp-path-intro-stats">
      <div className="lp-progress-stat">
        <span className="lp-progress-stat-label">{t('learningPath.levels')}</span>
        <span className="lp-progress-stat-value">{model.levels.length}</span>
      </div>
      <div className="lp-progress-stat">
        <span className="lp-progress-stat-label">{t('learningPath.courses')}</span>
        <span className="lp-progress-stat-value">{model.courseTotal}</span>
      </div>
      <div className="lp-progress-stat">
        <span className="lp-progress-stat-label">{t('learningPath.skills')}</span>
        <span className="lp-progress-stat-value">{model.allSkillCodes.length || model.allSkills.length}</span>
      </div>
    </div>
    {role && <LPRoleReadiness role={role} titleKey="learningPath.preparesForRole" skillName={skillName} t={t} />}
  </div>
);

export default LPPathIntro;
