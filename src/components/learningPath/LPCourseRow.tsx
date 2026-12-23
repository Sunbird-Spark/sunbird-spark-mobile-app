import React from 'react';
import type { LPCourseNode, LevelStatusKey } from '../../types/learningPathTypes';
import LPStatusBadge from './LPStatusBadge';
import type { LPTFunction } from './lpTFunction';

interface LPCourseRowProps {
  course: LPCourseNode;
  status: LevelStatusKey;
  /** Leaves completed, out of `total` — from `computeCourseProgress`. Falls back to deriving from `pct` when omitted (existing callers that only pass `pct`). */
  completed?: number;
  total?: number;
  pct: number;
  /**
   * Defaults to `false`. When `true` (the course was waived by a prior
   * assessment — see `computeCourseProgress`'s `optional` flag), "Optional"
   * is shown on the progress line under the name. The row stays fully
   * visible and openable either way — only progress denominators exclude it.
   */
  isOptional?: boolean;
  onClick?: () => void;
  /** Shown instead of the "Locked" badge on a locked row - e.g. "Enrol to start" before the learner joins. */
  lockedLabel?: string;
  /**
   * The Overview's step list: no CTA word or status pill. Status reads from a tick (done), the
   * percentage (under way) or a lock, followed by a chevron when the row opens.
   */
  compact?: boolean;
  /** Compact row only: a Start/Resume pill in place of the chevron, on the course the learner is at. */
  actionLabel?: string;
  t: LPTFunction;
}

const DONE: ReadonlySet<LevelStatusKey> = new Set(['completed', 'credited', 'waived']);

const CheckIcon = () => (
  <svg className="lp-course-row-check" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="currentColor" />
    <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const LockIcon = () => (
  <svg className="lp-course-row-lock" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
    <path d="M8 11V8a4 4 0 018 0v3" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const Chevron = () => (
  <svg className="lp-course-row-chevron" data-chevron width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Status → CTA label key, mirroring the portal's LedgerCourseRow. "Revisit" (not "Review") for a
 * finished course, since "Review" is taken by the authoring review/publish workflow. */
const CTA_KEY: Partial<Record<LevelStatusKey, string>> = {
  completed: 'learningPath.revisit',
  active: 'learningPath.resume',
  notStarted: 'learningPath.start',
};

/** A single course row inside a Level detail screen or the Overview ledger's expanded level body. */
/** Compact row's right side: the locked label or lock, a tick when done, and a chevron when it opens. */
const CompactProgress: React.FC<{
  disabled: boolean;
  done: boolean;
  lockedLabel?: string;
  canOpen: boolean;
  actionLabel?: string;
  t: LPTFunction;
}> = ({ disabled, done, lockedLabel, canOpen, actionLabel, t }) => {
  let marker: React.ReactNode = null;
  if (disabled) {
    marker = lockedLabel ? <span className="lp-course-row-locked-label">{lockedLabel}</span> : <LockIcon />;
  } else if (done) {
    marker = (
      <span className="lp-course-row-done" title={t('completed')}>
        <CheckIcon />
      </span>
    );
  }
  return (
    <div className="lp-course-row-progress">
      {marker}
      {!disabled && canOpen && (actionLabel ? <span className="lp-row-action">{actionLabel}</span> : <Chevron />)}
    </div>
  );
};

/** Full row's right side: the call to action, then the locked label or the status badge. */
const FullProgress: React.FC<{
  disabled: boolean;
  status: LevelStatusKey;
  ctaKey?: string;
  lockedLabel?: string;
  t: LPTFunction;
}> = ({ disabled, status, ctaKey, lockedLabel, t }) => (
  <div className="lp-course-row-progress">
    {!disabled && ctaKey && <span className="lp-course-row-cta">{t(ctaKey)}</span>}
    {disabled && lockedLabel ? (
      <span className="lp-course-row-locked-label">{lockedLabel}</span>
    ) : (
      <LPStatusBadge status={status} t={t} />
    )}
  </div>
);

export const LPCourseRow: React.FC<LPCourseRowProps> = ({
  course,
  status,
  completed,
  total,
  pct,
  isOptional = false,
  onClick,
  lockedLabel,
  compact = false,
  actionLabel,
  t,
}) => {
  const resolvedTotal = total ?? (course.leafIds.length || course.leafNodesCount || 0);
  const resolvedCompleted = completed ?? Math.round((pct / 100) * resolvedTotal);
  const disabled = status === 'locked';
  const done = DONE.has(status);
  const showProgress = resolvedTotal > 0 && !(compact && done);
  const open = disabled ? undefined : onClick;
  const className = `lp-course-row${compact ? ' lp-course-row--compact' : ''}${disabled ? ' lp-course-row--locked' : ''}`;
  const content = (
    <>
      <div className="lp-course-row-main">
        <div className="lp-course-row-name-row">
          <span className="lp-course-row-name">{course.name}</span>
          {course.isAssessmentCourse && (
            <span className="lp-course-row-badge">{t('learningPath.questionSetOnly')}</span>
          )}
        </div>
        {(showProgress || isOptional) && (
          <div className="lp-course-row-meta">
            {showProgress && <span>{t('learningPath.lessonCount', { completed: resolvedCompleted, total: resolvedTotal })}</span>}
            {showProgress && isOptional && <span aria-hidden="true"> · </span>}
            {isOptional && <span>{t('learningPath.optional')}</span>}
          </div>
        )}
      </div>
      {compact ? (
        <CompactProgress disabled={disabled} done={done} lockedLabel={lockedLabel} canOpen={Boolean(onClick)} actionLabel={actionLabel} t={t} />
      ) : (
        <FullProgress disabled={disabled} status={status} ctaKey={CTA_KEY[status]} lockedLabel={lockedLabel} t={t} />
      )}
    </>
  );
  // A row the learner can open is a real button; a locked or static row is plain content.
  return open ? (
    <button type="button" className={`ui-button-reset ${className}`} onClick={open}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
};

export default LPCourseRow;
