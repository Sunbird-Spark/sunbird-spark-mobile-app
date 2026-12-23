import React, { type ReactNode } from 'react';
import { IonIcon } from '@ionic/react';
import { briefcaseOutline, flagOutline } from 'ionicons/icons';
import type { RoleCard, RoleKind } from '../../services/skill/roleReadiness';
import type { LPTFunction } from '../learningPath/lpTFunction';

interface RoleReadinessCardProps {
  kind: RoleKind;
  /** Undefined for the assigned slot when no admin has assigned a role yet. */
  card?: RoleCard;
  nameOf: (code: string) => string;
  /** Targets only - the assigned role is an admin's to change. */
  onRemove?: () => void;
  isRemoving?: boolean;
  /** Pinned to the card's bottom edge (the assigned card's role history link). */
  footer?: ReactNode;
  t: LPTFunction;
}

/**
 * Readiness for one role, ported from the portal's `components/mySkills/RoleReadinessCard.tsx`.
 *
 * Neither "no role assigned" nor "role cannot be measured" renders a percentage: either as 0% would
 * tell a qualified learner they are unqualified.
 */
interface SkillChipsProps {
  label: string;
  codes: string[];
  nameOf: (code: string) => string;
  tone: 'gained' | 'pending';
  testId: string;
}

const SkillChips: React.FC<SkillChipsProps> = ({ label, codes, nameOf, tone, testId }) =>
  codes.length === 0 ? null : (
    <>
      <p className="ms-role-card-needed">{label}</p>
      <div className="ms-role-card-chips" data-testid={testId}>
        {codes.map((code) => (
          <span key={code} className={`lp-skill-chip lp-skill-chip--${tone}`}>
            {nameOf(code)}
          </span>
        ))}
      </div>
    </>
  );

export const RoleReadinessCard: React.FC<RoleReadinessCardProps> = ({ kind, card, nameOf, onRemove, isRemoving, footer, t }) => {
  const gap = card?.gap;
  const complete = Boolean(gap?.measurable && gap.readiness === 100);
  const testId = card ? `role-card-${card.code}` : 'role-card-unassigned';

  return (
    <div className={`ms-role-card${complete ? ' ms-role-card--done' : ''}`} data-testid={testId}>
      <div className="ms-role-card-head">
        <span className="ms-role-card-icon" aria-hidden="true">
          <IonIcon icon={kind === 'assigned' ? briefcaseOutline : flagOutline} />
        </span>
        <span className="ms-role-card-kind">
          {t(kind === 'assigned' ? 'mySkills.assignedRole' : 'mySkills.targetRole')}
        </span>
        {card?.retired && <span className="ms-role-card-retired">{t('mySkills.retired')}</span>}
        {onRemove && card && (
          <button
            type="button"
            className="ms-role-card-remove"
            onClick={onRemove}
            disabled={isRemoving}
            aria-label={t('mySkills.removeTarget', { role: card.name })}
            data-testid={`remove-role-${card.code}`}
          >
            ×
          </button>
        )}
      </div>

      {!card || !gap ? (
        <p className="ms-role-card-note">{t('mySkills.assignedUnset')}</p>
      ) : (
        <>
          <p className="ms-role-card-name">{card.name}</p>
          {/* Many frameworks can hold roles of the same name: say which one this is. */}
          <p className="ms-role-card-framework" data-testid={`${testId}-framework`}>
            {card.frameworkName}
          </p>
          {!gap.measurable ? (
            <p className="ms-role-card-note" data-testid={`${testId}-unmeasurable`}>
              {t('mySkills.notMeasurable')}
            </p>
          ) : (
            <>
              <div className="ms-role-card-score">
                <span className={`ms-role-card-pct${complete ? ' ms-role-card-pct--done' : ''}`}>{gap.readiness}%</span>
                <span className="ms-role-card-met">{t('mySkills.metOf', { met: gap.met, required: gap.required })}</span>
              </div>
              <div className="ms-role-card-bar">
                <div
                  className={`ms-role-card-bar-fill${complete ? ' ms-role-card-bar-fill--done' : ''}`}
                  style={{ width: `${Math.min(100, Math.max(0, gap.readiness))}%` }}
                />
              </div>
              <SkillChips
                label={t('mySkills.alreadyHave')}
                codes={gap.held}
                nameOf={nameOf}
                tone="gained"
                testId={`${testId}-held`}
              />
              <SkillChips
                label={t('mySkills.stillNeeded')}
                codes={gap.outstanding}
                nameOf={nameOf}
                tone="pending"
                testId={`${testId}-outstanding`}
              />
            </>
          )}
        </>
      )}
      {footer && <div className="ms-role-card-footer">{footer}</div>}
    </div>
  );
};

export default RoleReadinessCard;
