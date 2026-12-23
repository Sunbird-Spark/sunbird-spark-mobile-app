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
  /** Each role's framework: roles can come from many, and share names across them. */
  frameworkName?: (code: string) => string;
  onSelectRole: (code: string) => void;
  onOpen: (candidate: RankedCandidate) => void;
  t: LPTFunction;
}

/** Past this many roles the tabs wrap into a wall, so the phone's own picker takes over. */
export const MAX_ROLE_TABS = 4;

/** A tab's text: roles from different frameworks can share a name, and only then is it added. */
const tabLabel = (
  code: string,
  roles: string[],
  roleName: (code: string) => string,
  frameworkName?: (code: string) => string,
) => {
  const name = roleName(code);
  const clash = roles.filter((other) => roleName(other) === name).length > 1;
  return clash ? [name, frameworkName?.(code)].filter(Boolean).join(' · ') : name;
};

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
  frameworkName,
  onSelectRole,
  onOpen,
  t,
}) => (
  <div className="ms-role-next" data-testid="role-next-steps">
    <h3 className="ms-role-next-title">{t('mySkills.nextSteps', { role: roleName(activeRole) })}</h3>
    {roles.length > MAX_ROLE_TABS && (
      <select
        className="ms-role-switch-select"
        value={activeRole}
        onChange={(e) => onSelectRole(e.target.value)}
        aria-label={t('mySkills.nextStepsChoose')}
        data-testid="role-picker-dropdown"
      >
        {roles.map((code) => (
          <option key={code} value={code}>
            {[roleName(code), frameworkName?.(code)].filter(Boolean).join(' · ')}
          </option>
        ))}
      </select>
    )}
    {roles.length > 1 && roles.length <= MAX_ROLE_TABS && (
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
            {tabLabel(code, roles, roleName, frameworkName)}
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
