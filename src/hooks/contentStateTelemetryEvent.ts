import type { ConsumptionSummary } from '../services/course/contentProgressCalculator';

/** Telemetry callback receives the raw player detail (e.g. { eid, edata }), not { type, data }. */
export type TelemetryEvent = {
  eid?: string;
  type?: string;
  actor?: { id?: string };
  ets?: number;
  edata?: { summary?: ConsumptionSummary[]; score?: number | string; endpageseen?: boolean; [key: string]: unknown };
  summary?: ConsumptionSummary | ConsumptionSummary[];
  data?: string | {
    eid?: string;
    actor?: { id?: string };
    ets?: number;
    edata?: { summary?: ConsumptionSummary[]; score?: number | string; [key: string]: unknown };
    summary?: ConsumptionSummary | ConsumptionSummary[];
    score?: number | string;
    [key: string]: unknown;
  };
};

export const SCORM_MIME_TYPE = 'application/vnd.ekstep.scorm-archive';

/**
 * True for SCORM content, which reports scores as strings — the flag
 * `eventHasScore`/`normalizeScormAssessEvent` need. Call sites previously
 * hardcoded `false`, so the string-score path was never reachable.
 */
export function isScormMimeType(mimeType: string | undefined): boolean {
  return (mimeType ?? '').toLowerCase() === SCORM_MIME_TYPE;
}

/** True when a value is a real numeric score, coercing SCORM's string-typed API values (e.g. "95"). */
function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

function isNumericScore(value: unknown): boolean {
  if (typeof value === 'number') return !Number.isNaN(value);
  if (typeof value === 'string' && value.trim() !== '') return !Number.isNaN(Number.parseFloat(value));
  return false;
}

/**
 * True when the event carries a score (submit), e.g. ASSESS with edata.score
 * or summary score. `isScorm` selects the coercion rule — SCORM content
 * reports its score as a string (`"95"`), which a strict `typeof === 'number'`
 * check would miss.
 */
export function eventHasScore(event: TelemetryEvent | undefined, isScorm: boolean): boolean {
  if (!event) return false;
  const raw = event?.data ?? event;
  if (typeof raw === 'string') return false;
  const rawData = raw as Record<string, unknown>;
  const hasScore = (value: unknown): boolean =>
    isScorm ? isNumericScore(value) : typeof value === 'number' && !Number.isNaN(value);
  if (hasScore((rawData?.edata as { score?: unknown } | undefined)?.score)) return true;
  if (hasScore((rawData as { score?: unknown })?.score)) return true;
  const summary = (rawData?.edata as { summary?: unknown } | undefined)?.summary ?? (rawData as { summary?: unknown })?.summary;
  const arr = asArray(summary);
  return arr.some((s) => hasScore((s as ConsumptionSummary & { score?: unknown })?.score));
}

export function extractSummary(event: TelemetryEvent): ConsumptionSummary[] {
  const raw = event?.data ?? event;
  if (typeof raw === 'string') return [];
  const rawData = raw as { edata?: { summary?: unknown }; summary?: unknown };
  const rawSummary = (rawData?.edata?.summary ?? rawData?.summary) as
    | ConsumptionSummary
    | ConsumptionSummary[]
    | undefined;
  return asArray(rawSummary);
}

function toNumber(value: unknown): unknown {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return value;
}

/** Coerces a SCORM ASSESS event's string-typed score/maxscore into numbers before it is aggregated or sent on. */
export function normalizeScormAssessEvent(event: unknown): unknown {
  if (!event || typeof event !== 'object') return event;
  const e = event as Record<string, unknown>;
  const edata = e.edata as Record<string, unknown> | undefined;
  if (!edata) return event;
  const item = edata.item as Record<string, unknown> | undefined;
  return {
    ...e,
    edata: {
      ...edata,
      score: toNumber(edata.score),
      ...(item && { item: { ...item, maxscore: toNumber(item.maxscore) } }),
    },
  };
}

/**
 * Sum an attempt's accumulated ASSESS events into attempt totals.
 *
 * The Viewer Service's `/assessment/v1/submit` receives the raw ASSESS events,
 * but sending explicit totals alongside them means neither the service nor the
 * UI has to re-derive them. Mirrors how the legacy course service aggregates
 * `content/state/update` assessments: total score is the sum of `edata.score`
 * and total max is the sum of `edata.item.maxscore`.
 */
export function sumAssessEventTotals(events: unknown[]): { score: number; maxScore: number } {
  let score = 0;
  let maxScore = 0;
  events.forEach((event) => {
    if (!event || typeof event !== 'object') return;
    const edata = (event as { edata?: Record<string, unknown> }).edata;
    if (!edata) return;
    const eventScore = toNumber(edata.score);
    if (typeof eventScore === 'number') score += eventScore;
    const item = edata.item as { maxscore?: unknown } | undefined;
    const eventMax = toNumber(item?.maxscore);
    if (typeof eventMax === 'number') maxScore += eventMax;
  });
  return { score, maxScore };
}

/** The event's id, upper-cased ("START", "END", ...); '' for a raw string payload. */
export function eventIdOf(event: TelemetryEvent): string {
  const raw = event?.data ?? event;
  if (typeof raw === 'string') return '';
  return ((event?.eid ?? (event?.data as { eid?: string } | undefined)?.eid ?? event?.type ?? '') as string).toUpperCase();
}

/** A START event's timestamp, from its payload or the event itself. */
export function startTimestampOf(event: TelemetryEvent): number | undefined {
  const raw = event?.data ?? event;
  return (raw as { ets?: number } | undefined)?.ets ?? event?.ets;
}

/**
 * A QUML_SUMMARY's score, only once the learner has reached the end page. The player reports both as
 * strings in `edata.extra` (`[{ id: 'score', value: '20' }, ...]`); plain `edata` fields are read too.
 */
export function qumlSummaryScoreOf(event: TelemetryEvent): number | undefined {
  const raw = event?.data ?? event;
  const edata = (raw as { edata?: { score?: unknown; endpageseen?: unknown; extra?: unknown } })?.edata;
  const extra = Array.isArray(edata?.extra) ? (edata.extra as { id?: string; value?: unknown }[]) : [];
  const textOf = (id: 'score' | 'endpageseen'): string => {
    const value = extra.find((e) => e?.id === id)?.value ?? edata?.[id];
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
  };
  const score = Number.parseFloat(textOf('score'));
  const endPageSeen = textOf('endpageseen').toLowerCase() === 'true';
  return endPageSeen && Number.isFinite(score) ? score : undefined;
}

/** View/update's "timespent" (seconds): the END event's edata.duration, per the Viewer Service spec. */
export function endDurationOf(event: TelemetryEvent): number {
  const raw = event?.data ?? event;
  const duration = (raw as { edata?: { duration?: unknown } } | undefined)?.edata?.duration;
  return typeof duration === 'number' ? duration : 0;
}
