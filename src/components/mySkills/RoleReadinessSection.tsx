import React, { useMemo, useState } from 'react';
import { IonToast } from '@ionic/react';
import { useSkillFrameworks, useSkillLabels, useSkillProfile } from '../../hooks/useSkillProfile';
import { useSkillGap, useSkillRecommend, useUpdateTargetRoles } from '../../hooks/useRoleReadiness';
import { useFrameworkNames, useLearnerFrameworkSearch } from '../../hooks/useLearnerFrameworks';
import {
  buildRoleCards,
  gapFrameworkIds,
  pickRoleFramework,
  roleKey,
  type TargetChange,
} from '../../services/skill/roleReadiness';
import { RoleReadinessCard } from './RoleReadinessCard';
import { RoleNextSteps } from './RoleNextSteps';
import { RoleHistorySheet } from './RoleHistorySheet';
import { TargetRoleSheet } from './TargetRoleSheet';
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
 * Hidden when there is nothing to say: no assigned role, no targets, and no framework in the org
 * to take a target from.
 */
export const RoleReadinessSection: React.FC<RoleReadinessSectionProps> = ({ labelOf, onOpenCandidate, t }) => {
  const { skills } = useSkillProfile();
  const { gap, isLoading, isError, refetch } = useSkillGap();
  const [saveFailed, setSaveFailed] = useState(false);
  // Cards scroll in one row, like "Skills you could gain next"; "View all" stacks them instead.
  const [showAll, setShowAll] = useState(false);

  // Targets can come from any framework, so names and roles load for every framework in use.
  const frameworkIds = useMemo(() => gapFrameworkIds(gap), [gap]);
  const homeFrameworkId = pickRoleFramework(gap?.frameworkId ?? '', skills);
  const { metas } = useSkillFrameworks(frameworkIds);
  const frameworkName = useFrameworkNames(frameworkIds);
  const cards = useMemo(() => buildRoleCards(gap, metas, frameworkName), [gap, metas, frameworkName]);
  const assigned = cards.find((c) => c.kind === 'assigned');
  const targets = cards.filter((c) => c.kind === 'target');
  // Whether the org has any framework to take a target from, for a learner with no roles yet.
  const { frameworks } = useLearnerFrameworkSearch('', cards.length === 0);
  // The page's names cover only frameworks the learner already has skills or paths in; a role's
  // framework may be neither, so its names are loaded here and tried first (portal `f6a8ad84`).
  const { labelOf: roleLabelOf } = useSkillLabels(frameworkIds);
  const nameOf = (code: string, frameworkId: string) => {
    const own = roleLabelOf(code, frameworkId);
    return own.resolved ? own.name : labelOf(code, frameworkId).name;
  };

  // Next steps only make sense for a role with something still to earn. The same code can sit in
  // two frameworks, so roles are told apart by framework too.
  const actionable = cards.filter((c) => c.gap.measurable && c.gap.outstanding.length > 0);
  const byKey = new Map(actionable.map((c) => [roleKey(c.frameworkId, c.code), c]));
  const [selected, setSelected] = useState<string>();
  const active = (selected ? byKey.get(selected) : undefined) ?? actionable[0];
  const { recommendation } = useSkillRecommend(active?.frameworkId, active?.code);

  const update = useUpdateTargetRoles(gap);
  const change = (c: TargetChange) => update.mutate(c, { onError: () => setSaveFailed(true) });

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
  if (cards.length === 0 && frameworks.length === 0) return null;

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
        <RoleReadinessCard
          kind="assigned"
          {...(assigned ? { card: assigned } : {})}
          nameOf={(code) => nameOf(code, assigned?.frameworkId ?? '')}
          footer={<RoleHistorySheet t={t} />}
          t={t}
        />
        {targets.map((card) => (
          <RoleReadinessCard
            key={roleKey(card.frameworkId, card.code)}
            kind="target"
            card={card}
            nameOf={(code) => nameOf(code, card.frameworkId)}
            onRemove={() => change({ frameworkId: card.frameworkId, remove: card.code })}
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

      <TargetRoleSheet
        gap={gap}
        {...(homeFrameworkId ? { homeFrameworkId } : {})}
        onAdd={(frameworkId, code) => change({ frameworkId, add: code })}
        disabled={update.isPending}
        t={t}
      />

      {active && recommendation && recommendation.candidates.length > 0 && (
        <RoleNextSteps
          candidates={recommendation.candidates}
          roles={[...byKey.keys()]}
          activeRole={roleKey(active.frameworkId, active.code)}
          roleName={(key) => byKey.get(key)?.name ?? key}
          frameworkName={(key) => byKey.get(key)?.frameworkName ?? ''}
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
