import React from 'react';
import { IonAccordion, IonAccordionGroup, IonItem, IonLabel } from '@ionic/react';
import type { LPTFunction } from './lpTFunction';
import type { LearningPathModel, LearningPathPolicy, LevelProgressInfo, LevelStatusKey, ProgressInfo } from '../../types/learningPathTypes';
import type { ViewerSummaryRecord } from '../../types/viewerServiceTypes';
import { computeCourseProgress, courseEntryLeaf } from '../../services/learningPath/learningPathProgress';
import { STATUS_LABEL_KEY } from './LPStatusBadge';
import LPStepMarker from './LPStepMarker';
import LPCourseRow from './LPCourseRow';
import { skillName as resolveName } from '../../services/skill/skillTree';

const deslug = (code: string) => resolveName(undefined, code);

const POLICY_LABEL_KEY: Record<LearningPathPolicy, string> = {
  Fixed: 'learningPath.policy.fixed',
  Diagnostic: 'learningPath.policy.diagnostic',
  PriorLearning: 'learningPath.policy.priorLearning',
};

type GateStatus = 'completed' | 'active' | 'notStarted' | 'locked';

/** A gate the learner can open is a real button; a locked one is plain text. */
const GateShell: React.FC<{ onOpen?: () => void; children: React.ReactNode }> = ({ onOpen, children }) =>
  onOpen ? (
    <button type="button" className="ui-button-reset lp-step lp-step--gate lp-step--clickable" onClick={onOpen}>
      {children}
    </button>
  ) : (
    <div className="lp-step lp-step--gate lp-step--disabled">{children}</div>
  );

/** A prior/outcome gate's status from its course progress. */
function gateStatusOf(done: boolean, progressStatus: string | undefined): GateStatus {
  if (done) return 'completed';
  return progressStatus === 'active' ? 'active' : 'notStarted';
}

/** A prior/outcome assessment, drawn as a step like the levels so the list reads as one sequence. */
const GateRow: React.FC<{
  label: string;
  name: string;
  status: GateStatus;
  onOpen?: () => void;
  /** Start/Resume pill, in place of the status, when this is where the learner is at. */
  actionLabel?: string;
  t: LPTFunction;
}> = ({ label, name, status, onOpen, actionLabel, t }) => (
  <GateShell onOpen={onOpen}>
    <LPStepMarker status={status} label="•" />
    <div className="lp-step-text">
      <span className="lp-step-eyebrow">{label}</span>
      <span className="lp-step-name">{name}</span>
    </div>
    {actionLabel ? (
      <span className="lp-row-action">{actionLabel}</span>
    ) : (
      <span className={`lp-step-status lp-step-status--${status}`}>{t(STATUS_LABEL_KEY[status])}</span>
    )}
  </GateShell>
);

/** The course or assessment the learner should do next, and what starting it does. */
export interface LPCurrentStep {
  courseId: string;
  onOpen: () => void;
}

interface LPLedgerProps {
  model: LearningPathModel;
  levelProgress: LevelProgressInfo[];
  levelStatuses: LevelStatusKey[];
  priorProgress: (ProgressInfo & { status: 'completed' | 'active' | 'notStarted' }) | null;
  priorDone: boolean;
  outcomeProgress: (ProgressInfo & { status: 'completed' | 'active' | 'notStarted' }) | null;
  outcomeUnlocked: boolean;
  /** Needed to compute each course's real progress (see `computeCourseProgress`) rather than a level-average guess. */
  summaryByCollectionId: Map<string, ViewerSummaryRecord>;
  pathSummary?: ViewerSummaryRecord;
  /** Always tappable — the prior assessment gate has no lock state of its own. */
  onOpenPrior: () => void;
  /** Only called when `outcomeUnlocked` — the row is inert until then. */
  onOpenOutcome?: () => void;
  /** Opens the Level detail screen for an unlocked level. */
  onOpenLevel: (levelId: string) => void;
  /** Opens the player at a course's first leaf. */
  onOpenCourse: (courseId: string, contentId: string) => void;
  /** Codes held from any source (skill profile) - the same "gained" set My Skills uses. */
  heldCodes?: ReadonlySet<string>;
  /** Display name for a skill code; defaults to the mapper's de-slugged label. */
  skillName?: (code: string) => string;
  /** Defaults to `true`. When `false`, a locked level's courses read "Enrol to start" rather than "Locked". */
  isEnrolled?: boolean;
  /** Its row carries the Start/Resume pill, and its level starts open. */
  current?: LPCurrentStep;
  t: LPTFunction;
}

/**
 * The Overview's ledger: an accordion listing the (optional) prior assessment
 * gate, every content Level with its courses, and the (optional) outcome
 * assessment gate — mirroring the desktop ledger table's rows, collapsed into
 * a single accordion column for a phone screen.
 *
 * Every row is tappable (mirrors the portal's `LedgerTable`/`LedgerLevelRow`/
 * `LedgerCourseRow`): the prior row always opens its gate, the outcome row
 * only once every level is 100%, a level's header expands/collapses its
 * courses (locked levels are inert), and each course row opens the player at
 * its first leaf, plus an explicit "Open level detail →" link for the full
 * Level screen.
 */
export const LPLedger: React.FC<LPLedgerProps> = ({
  model,
  levelProgress,
  levelStatuses,
  priorProgress,
  priorDone,
  outcomeProgress,
  outcomeUnlocked,
  summaryByCollectionId,
  pathSummary,
  onOpenPrior,
  onOpenOutcome,
  onOpenLevel,
  onOpenCourse,
  heldCodes,
  skillName,
  isEnrolled = true,
  current,
  t,
}) => {
  const isCurrent = (courseId: string) => current?.courseId === courseId;
  const actionLabelOf = (courseId: string, status: string | undefined) => {
    if (!isCurrent(courseId)) return undefined;
    return t(status === 'active' ? 'learningPath.resume' : 'learningPath.start');
  };
  const openLevel =
    model.levels.find((level) => level.courses.some((course) => isCurrent(course.identifier))) ?? model.levels[0];
  const outcomeIsCurrent = !!model.outcomeAssessment && isCurrent(model.outcomeAssessment.identifier);
  const openOutcome = outcomeIsCurrent ? current?.onOpen : onOpenOutcome;
  return (
    <div className="lp-ledger">
      <div className="lp-ledger-head">
        <h2 className="lp-section-title">{t('learningPath.ledgerTitle')}</h2>
        <span className="lp-ledger-policy">{t(POLICY_LABEL_KEY[model.policy])}</span>
      </div>

      {model.priorAssessment && (
        <GateRow
          label={t('learningPath.priorAssessment')}
          name={model.priorAssessment.name}
          status={gateStatusOf(priorDone, priorProgress?.status)}
          onOpen={isCurrent(model.priorAssessment.identifier) ? current?.onOpen : onOpenPrior}
          actionLabel={actionLabelOf(model.priorAssessment.identifier, priorProgress?.status)}
          t={t}
        />
      )}

      <IonAccordionGroup className="lp-ledger-accordion-group" value={openLevel?.identifier}>
        {model.levels.map((level, i) => {
          const progress = levelProgress[i];
          const status = levelStatuses[i];
          const locked = status === 'locked';
          const pct = progress?.pct ?? 0;
          // A bar only while a level is under way; done and untouched levels say it with the marker.
          const showBar = !locked && status !== 'completed' && pct > 0 && pct < 100;
          return (
            // A locked level still opens, so the learner can see which courses it holds (portal aa392395).
            <IonAccordion key={level.identifier} value={level.identifier} className="lp-step-accordion">
              <IonItem
                slot="header"
                className={`lp-ledger-level-header${locked ? ' lp-ledger-level-header--locked' : ''}`}
                lines="none"
              >
                <div className="lp-step" slot="start">
                  <LPStepMarker status={status} label={String(i + 1)} />
                </div>
                <IonLabel className="lp-step-label">
                  <span className="lp-step-eyebrow">{t('learningPath.levelN', { num: i + 1 })}</span>
                  <span className="lp-step-name">{level.name}</span>
                  {level.skillCodes.length > 0 && (
                    <span className="lp-ledger-level-skills">
                      {level.skillCodes.map((code) => {
                        const gained = heldCodes?.has(code) ?? false;
                        return (
                          <span
                            key={code}
                            className={`lp-skill-chip${gained ? ' lp-skill-chip--gained' : ''}`}
                            data-testid={gained ? 'skill-chip-gained' : undefined}
                          >
                            {(skillName ?? deslug)(code)}
                          </span>
                        );
                      })}
                    </span>
                  )}
                  {showBar && (
                    <span className="lp-step-progress">
                      <span className="lp-ledger-level-progress-track">
                        <span className="lp-ledger-level-progress-fill" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="lp-step-progress-pct">{pct}%</span>
                    </span>
                  )}
                </IonLabel>
              </IonItem>
              <div className="lp-ledger-level-body" slot="content">
                <div className="lp-ledger-level-courses">
                  {level.courses.map((course) => {
                    const courseProgress = computeCourseProgress(course, summaryByCollectionId, pathSummary);
                    return (
                      <LPCourseRow
                        key={course.identifier}
                        compact
                        course={course}
                        status={locked || !courseProgress.open ? 'locked' : courseProgress.status}
                        {...(locked && !isEnrolled ? { lockedLabel: t('learningPath.enrolToStart') } : {})}
                        completed={courseProgress.completed}
                        total={courseProgress.total}
                        pct={courseProgress.pct}
                        isOptional={courseProgress.optional}
                        actionLabel={actionLabelOf(course.identifier, courseProgress.status)}
                        onClick={
                          isCurrent(course.identifier)
                            ? current?.onOpen
                            : () => onOpenCourse(course.identifier, courseEntryLeaf(course, summaryByCollectionId, pathSummary))
                        }
                        t={t}
                      />
                    );
                  })}
                </div>
                {!locked && (
                  <button type="button" className="lp-ledger-open-level-btn" onClick={() => onOpenLevel(level.identifier)}>
                    {t('learningPath.openLevelDetail')} →
                  </button>
                )}
              </div>
            </IonAccordion>
          );
        })}
      </IonAccordionGroup>

      {model.outcomeAssessment && (
        <GateRow
          label={t('learningPath.outcomeAssessment')}
          name={model.outcomeAssessment.name}
          status={outcomeUnlocked ? gateStatusOf(outcomeProgress?.status === 'completed', outcomeProgress?.status) : 'locked'}
          onOpen={outcomeUnlocked ? openOutcome : undefined}
          actionLabel={outcomeUnlocked ? actionLabelOf(model.outcomeAssessment.identifier, outcomeProgress?.status) : undefined}
          t={t}
        />
      )}
    </div>
  );
};

export default LPLedger;
