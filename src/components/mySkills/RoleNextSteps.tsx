import React from 'react';
import { IonIcon } from '@ionic/react';
import { chevronForward } from 'ionicons/icons';
import type { RankedCandidate } from '../../types/skillServiceTypes';
import type { LPTFunction } from '../learningPath/lpTFunction';

interface RoleNextStepsProps {
  candidates: RankedCandidate[];
  /** Roles with something still to earn; a switcher shows when there is more than one. */
  roles: string[];
  activeRole: string;
  roleName: (code: string) => string;
  onSelectRole: (code: string) => void;
  onOpen: (candidate: RankedCandidate) => void;
  t: LPTFunction;
}

/**
 * The courses and paths that close one role's gap, best first.
 *
 * ORDER IS THE SERVICE'S: its ranking accounts for waiving, which the client cannot see, so
 * re-sorting on `gapCovered` alone would quietly contradict it.
 */
export const RoleNextSteps: React.FC<RoleNextStepsProps> = ({
  candidates,
  roles,
  activeRole,
  roleName,
  onSelectRole,
  onOpen,
  t,
}) => (
  <div className="ms-role-next" data-testid="role-next-steps">
    <h3 className="ms-role-next-title">{t('mySkills.nextSteps', { role: roleName(activeRole) })}</h3>
    {roles.length > 1 && (
      <div className="ms-role-switch" role="tablist">
        {roles.map((code) => (
          <button
            key={code}
            type="button"
            role="tab"
            aria-selected={code === activeRole}
            className={`ms-role-switch-btn${code === activeRole ? ' ms-role-switch-btn--active' : ''}`}
            onClick={() => onSelectRole(code)}
            data-testid={`role-option-${code}`}
          >
            {roleName(code)}
          </button>
        ))}
      </div>
    )}
    {candidates.map((c) => (
      <button
        key={c.identifier}
        type="button"
        className="ms-role-next-item"
        onClick={() => onOpen(c)}
        data-testid={`next-step-${c.identifier}`}
      >
        <span className="ms-role-next-text">
          <span className="ms-role-next-name">{c.name}</span>
          <span className="ms-role-next-meta">
            {t('mySkills.covers', { covered: c.gapCovered, total: c.totalSkills })}
            {c.alreadyHeld > 0 ? ` · ${t('mySkills.alreadyHeld', { count: c.alreadyHeld })}` : ''}
          </span>
        </span>
        <IonIcon icon={chevronForward} className="ms-role-next-chevron" aria-hidden="true" />
      </button>
    ))}
  </div>
);

export default RoleNextSteps;
