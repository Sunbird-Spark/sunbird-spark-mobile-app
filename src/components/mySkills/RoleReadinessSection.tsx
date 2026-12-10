import React, { useMemo, useState } from 'react';
import { IonToast } from '@ionic/react';
import { useSkillFrameworks, useSkillLabels, useSkillProfile } from '../../hooks/useSkillProfile';
import { useSkillGap, useSkillRecommend, useUpdateTargetRoles } from '../../hooks/useRoleReadiness';
import { addableRoles, buildRoleCards, pickRoleFramework } from '../../services/skill/roleReadiness';
import { RoleReadinessCard } from './RoleReadinessCard';
import { RoleNextSteps } from './RoleNextSteps';
import type { SkillLabel } from '../../services/skill';
import type { RankedCandidate } from '../../types/skillServiceTypes';
import type { LPTFunction } from '../learningPath/lpTFunction';
import './RoleReadiness.css';

interface RoleReadinessSectionProps {
  labelOf: (code: string, frameworkId?: string) => SkillLabel;
  onOpenCandidate: (candidate: RankedCandidate) => void;
  t: LPTFunction;
}

/**
 * How ready the learner is for the role an admin assigned them and the roles they aim for, and
 * what to take next. Ported from the portal's `components/mySkills/RoleReadinessSection.tsx`.
 *
 * Hidden when there is nothing to say: no assigned role, no targets, and no live role to aim at.
 */
export const RoleReadinessSection: React.FC<RoleReadinessSectionProps> = ({ labelOf, onOpenCandidate, t }) => {
  const { skills } = useSkillProfile();
  const { gap, isLoading, isError, refetch } = useSkillGap();
  const [saveFailed, setSaveFailed] = useState(false);
  // Cards scroll in one row, like "Skills you could gain next"; "View all" stacks them instead.
  const [showAll, setShowAll] = useState(false);

  const frameworkId = pickRoleFramework(gap?.frameworkId ?? '', skills);
  const { metas } = useSkillFrameworks(frameworkId ? [frameworkId] : []);
  const meta = frameworkId ? metas[frameworkId] : undefined;

  const cards = useMemo(() => buildRoleCards(gap, meta), [gap, meta]);
  const assigned = cards.find((c) => c.kind === 'assigned');
  const targets = cards.filter((c) => c.kind === 'target');
  const addable = addableRoles(meta, gap);
  const roleName = (code: string) => meta?.roleNames[code] ?? code;
  // The page's names cover only frameworks the learner already has skills or paths in; a role's
  // framework may be neither, so its names are loaded here and tried first (portal `f6a8ad84`).
  const { labelOf: roleLabelOf } = useSkillLabels(frameworkId ? [frameworkId] : []);
  const nameOf = (code: string) => {
    const own = roleLabelOf(code, frameworkId);
    return own.resolved ? own.name : labelOf(code, frameworkId).name;
  };

  // Next steps only make sense for a role with something still to earn.
  const actionable = cards.filter((c) => c.gap.measurable && c.gap.outstanding.length > 0).map((c) => c.code);
  const [selected, setSelected] = useState<string>();
  const activeRole = selected && actionable.includes(selected) ? selected : actionable[0];
  const { recommendation } = useSkillRecommend(frameworkId, activeRole);

  const update = useUpdateTargetRoles(frameworkId, gap);
  const change = (c: { add?: string; remove?: string }) => update.mutate(c, { onError: () => setSaveFailed(true) });

  if (isLoading) return null;
  if (isError) {
    return (
      <div className="ms-profile-error" role="alert" data-testid="role-readiness-error">
        <span className="ms-profile-error-text">{t('mySkills.rolesLoadError')}</span>
        <button type="button" className="ms-profile-error-retry" onClick={refetch}>
          {t('retry')}
        </button>
      </div>
    );
  }
  if (cards.length === 0 && addable.length === 0) return null;

  return (
    <section className="ms-roles" data-testid="role-readiness">
      <div className="ms-section-head">
        <div className="ms-section-head-text">
          <h2 className="ms-section-title">{t('mySkills.rolesTitle')}</h2>
          <p className="ms-section-subtitle">{t('mySkills.rolesSubtitle')}</p>
        </div>
        {targets.length > 0 && (
          <button
            type="button"
            className="ms-section-link"
            onClick={() => setShowAll((v) => !v)}
            data-testid="role-cards-toggle"
          >
            {showAll ? t('mySkills.viewLess') : t('mySkills.viewAll')}
          </button>
        )}
      </div>

      <div className={showAll ? 'ms-roles-list' : 'ms-roles-row'} data-testid="role-cards">
        <RoleReadinessCard kind="assigned" {...(assigned ? { card: assigned } : {})} nameOf={nameOf} t={t} />
        {targets.map((card) => (
          <RoleReadinessCard
            key={card.code}
            kind="target"
            card={card}
            nameOf={nameOf}
            onRemove={() => change({ remove: card.code })}
            isRemoving={update.isPending}
            t={t}
          />
        ))}
      </div>
      {targets.length === 0 && (
        <p className="ms-roles-hint" data-testid="role-readiness-no-targets">
          {t('mySkills.targetUnset')}
        </p>
      )}

      {addable.length > 0 && (
        <select
          className="ms-roles-add"
          value=""
          disabled={update.isPending}
          onChange={(e) => {
            if (e.target.value) change({ add: e.target.value });
          }}
          aria-label={t('mySkills.addTarget')}
          data-testid="add-target-role"
        >
          <option value="">{t('mySkills.addTarget')}</option>
          {addable.map((code) => (
            <option key={code} value={code}>
              {roleName(code)}
            </option>
          ))}
        </select>
      )}

      {activeRole && recommendation && recommendation.candidates.length > 0 && (
        <RoleNextSteps
          candidates={recommendation.candidates}
          roles={actionable}
          activeRole={activeRole}
          roleName={roleName}
          onSelectRole={setSelected}
          onOpen={onOpenCandidate}
          t={t}
        />
      )}

      <IonToast
        isOpen={saveFailed}
        message={t('mySkills.roleSaveError')}
        duration={4000}
        color="danger"
        position="bottom"
        onDidDismiss={() => setSaveFailed(false)}
      />
    </section>
  );
};

export default RoleReadinessSection;
