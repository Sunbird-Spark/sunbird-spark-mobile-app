import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { IonPage, IonContent } from '@ionic/react';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { ContentPlayer } from '../players/ContentPlayer';
import { useContentRead } from '../../hooks/useContent';
import { useQumlContent } from '../../hooks/useQumlContent';
import { useContentStateUpdate } from '../../hooks/useContentStateUpdate';
import { useContentView } from '../../hooks/useContentView';
import { useIsContentLocal } from '../../hooks/useIsContentLocal';
import { buildCollectionCdata, buildObjectRollup } from '../../services/course/collectionTelemetryContext';
import { resolveContentForPlayer } from '../../services/content/contentPlaybackResolver';
import { contentDbService } from '../../services/db/ContentDbService';
import { mergeTranscriptsFromServerData } from '../../services/ContentService';
import { useTranslation } from 'react-i18next';
import { dynamicAssessForLearner, isDynamicAssessUnavailable } from '../../services/players/dynamicAssessSubset';
import { importService } from '../../services/download_manager';
import type { HierarchyContentNode } from '../../types/collectionTypes';
import PageLoader from '../common/PageLoader';
import { telemetryService } from '../../services/TelemetryService';
import { syncService } from '../../services/sync/SyncService';
import { useAuth } from '../../contexts/AuthContext';

const QUML_MIME_TYPES = [
  'application/vnd.sunbird.questionset',
  'application/vnd.sunbird.question',
];

interface CollectionContentPlayerProps {
  contentId: string;
  onClose: () => void;
  collectionId?: string;
  batchId?: string;
  hierarchyRoot?: HierarchyContentNode;
  isEnrolled?: boolean;
  isBatchEnded?: boolean;
  currentContentStatus?: number;
  /** A6: When true (creator/mentor viewing own course), skip all progress/state API calls. */
  skipContentStateUpdate?: boolean;
  /**
   * Set when this content is being played as part of a Learning Path. Routes
   * progress through the Viewer Service (`useContentView`) instead of the
   * legacy `content/state/update` (`useContentStateUpdate`).
   *
   * Per the Viewer Service wire contract, writes target the Learning Path
   * ROOT's own record — `collectionId: pathId` + the PLAIN batch `contextId`
   * — not the inner course's composite `<lpContextId>:<courseId>` context.
   * `contentStatus` is leaf-keyed and `getCourseContentStatus` merges it in
   * regardless of which course the leaf belongs to, so writing to the root
   * record alone is sufficient for level/course progress to update.
   */
  lpContext?: { pathId: string; contextId: string };
  /**
   * Rendered inside another page (the Learning Path player) rather than as the route's page.
   * Then the shell is a plain element, not an <IonPage>: Ionic keeps whichever IonPage registered
   * last as the route's page, so an inner IonPage took over from the Learning Path screen and
   * Ionic never hid that screen on Next - the next item opened off-screen below the old one.
   */
  embedded?: boolean;
  /** Rendered under the player (and under the error screen), e.g. the course's Previous / Next bar. */
  footer?: React.ReactNode;
}

/** Payload of Ionic's `ionBackButton` event: handlers register with a priority; the highest runs. */
interface IonBackButtonDetail {
  register: (priority: number, handler: (processNextHandler: () => void) => void) => void;
}

/** The player's outer shell: the route's IonPage, or a plain fill-the-parent box when embedded. */
const PlayerShell: React.FC<{ embedded: boolean; children: React.ReactNode }> = ({ embedded, children }) =>
  embedded ? (
    <div className="cp-fullscreen cp-embedded">{children}</div>
  ) : (
    <IonPage className="cp-fullscreen">{children}</IonPage>
  );

const CollectionContentPlayer: React.FC<CollectionContentPlayerProps> = ({
  contentId,
  onClose,
  collectionId,
  batchId,
  hierarchyRoot,
  isEnrolled = false,
  isBatchEnded = false,
  embedded = false,
  footer,
  currentContentStatus,
  skipContentStateUpdate = false,
  lpContext,
}) => {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const { data, isLoading, error, refetch, fetchStatus } = useContentRead(contentId);
  const contentData = data?.data?.content;
  const isQumlContent = QUML_MIME_TYPES.includes(contentData?.mimeType);
  const isVideoContent = !!contentData?.mimeType?.startsWith('video/');

  const {
    data: qumlData,
    isLoading: isQumlLoading,
    error: qumlError,
    refetch: refetchQuml,
  } = useQumlContent(contentId, { enabled: isQumlContent });

  // enrich=all (transcripts) is only fetched for actual video content - fired
  // as a second read (mimeType isn't known until the base read above
  // resolves), and only blocks the player mount below (isCaptionsPending).
  // The player web component reads its config once on mount and doesn't
  // detect prop changes (see isResolving comment below), so transcripts must
  // be ready BEFORE render, same as the offline URL resolution already does.
  const {
    data: enrichedVideoData,
    isLoading: isEnrichedVideoLoading,
    isFetching: isEnrichedVideoFetching,
  } = useContentRead(contentId, { enrichTranscripts: true, enabled: isVideoContent });
  // isLoading only covers the FIRST fetch (React Query: isPending && isFetching) -
  // once this query has succeeded once, isLoading goes false even while a later
  // refetch is still in flight. Checking isFetching too closes that gap - otherwise
  // the player could mount mid-refetch with stale/captions-less data it will never
  // pick up (it reads config once on mount, see the comment above).
  const isCaptionsPending = isVideoContent && (isEnrichedVideoLoading || isEnrichedVideoFetching);

  const { isLocal, isCheckPending: isLocalCheckPending } = useIsContentLocal(contentId, { includeParentVisibility: true });

  // API is unavailable when:
  // 1. Query errored (network failure after retries)
  // 2. Query paused by React Query (networkMode:'online' detects offline)
  // 3. Query completed (idle) but returned no content data (e.g. empty response,
  //    Capacitor HTTP silent failure, or response without expected structure)
  const isApiUnavailable = !!error || fetchStatus === 'paused'
    || (!isLoading && !contentData && fetchStatus === 'idle');

  // Offline fallback: when the API is unavailable but content is downloaded locally,
  // load metadata from the ContentDb local_data field (saved during import).
  const [localFallbackMeta, setLocalFallbackMeta] = useState<Record<string, unknown> | null>(null);

  // Resolve URLs to local filesystem paths when content is downloaded.
  const [resolvedMetadata, setResolvedMetadata] = useState<{ id: string; data: Record<string, unknown> } | null>(null);

  // Reset stale fallback/resolved state when navigating to a different content item.
  // Without this, rawPlayerMetadata could briefly reuse the previous content's local data.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setLocalFallbackMeta(null);
    setResolvedMetadata(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [contentId]);

  useEffect(() => {
    if (!isLocal || !isApiUnavailable || contentData) return;

    let cancelled = false;

    contentDbService.getByIdentifier(contentId).then((entry) => {
      if (cancelled) {
        return;
      }

      if (!entry?.local_data) {
        return;
      }

      try {
        const parsed = JSON.parse(entry.local_data);
        parsed.identifier = entry.identifier;
        if (!parsed.mimeType && entry.mime_type) parsed.mimeType = entry.mime_type;
        if (!parsed.contentType && entry.content_type) parsed.contentType = entry.content_type;
        if (!parsed.primaryCategory && entry.primary_category) parsed.primaryCategory = entry.primary_category;
        mergeTranscriptsFromServerData(parsed, entry.server_data);
        if (!cancelled) setLocalFallbackMeta(parsed);
      } catch (e) {
        console.error('[CollectionContentPlayer] Failed to parse local_data for', contentId, e);
      }
    }).catch((e) => {
      console.error('[CollectionContentPlayer] DB lookup failed for', contentId, e);
    });

    return () => { cancelled = true; };
  }, [contentId, isLocal, isApiUnavailable, contentData]);

  // Backfill: transcripts are generated asynchronously, sometimes a few minutes
  // after the content goes Live - so the enrich=all read at download time can
  // legitimately have no transcriptUrl yet. Whenever a fresh enriched read comes
  // back with one for content that's already downloaded, and no local transcripts
  // were ever captured, retry the caption download in the background so captions
  // still end up available offline without requiring a full re-download.
  useEffect(() => {
    const enrichedContent = enrichedVideoData?.data?.content as
      { enrichment?: { transcriptUrl?: string }; transcripts?: Record<string, unknown>[] } | undefined;
    const transcriptUrl = enrichedContent?.enrichment?.transcriptUrl;
    if (!contentId || !isLocal || !isVideoContent || !transcriptUrl) return;
    let cancelled = false;
    contentDbService.getByIdentifier(contentId).then((entry) => {
      if (cancelled || !entry?.local_data) return;
      try {
        const parsed = JSON.parse(entry.local_data);
        const needsBackfill = !Array.isArray(parsed.transcripts) || parsed.transcripts.length === 0;
        if (needsBackfill) {
          importService.downloadTranscripts(contentId, transcriptUrl, enrichedContent?.transcripts).catch((err) => {
            console.warn('[CollectionContentPlayer] Backfill transcript download failed:', err);
          });
        }
      } catch { /* ignore parse errors */ }
    });
    return () => { cancelled = true; };
  }, [contentId, isLocal, isVideoContent, enrichedVideoData]);

  const apiMetadata = isQumlContent
    ? qumlData
    : (isVideoContent ? (enrichedVideoData?.data?.content ?? contentData) : contentData);
  const rawPlayerMetadata = apiMetadata ?? localFallbackMeta;
  const playerIsLoading = isLoading || (isQumlContent && isQumlLoading);
  // Don't show API error if we have local fallback data
  const playerError = rawPlayerMetadata ? null : (error || (isQumlContent ? qumlError : null));
  const mimeType = rawPlayerMetadata?.mimeType;

  // Resolve URLs to local filesystem paths when content is downloaded.
  useEffect(() => {
    if (!rawPlayerMetadata?.identifier || !isLocal) {
      return;
    }
    let cancelled = false;

    resolveContentForPlayer(rawPlayerMetadata.identifier, rawPlayerMetadata).then((resolved) => {
      if (cancelled) return;
      setResolvedMetadata({ id: rawPlayerMetadata.identifier, data: resolved });
    }).catch((e) => {
      console.error('[CollectionContentPlayer] Failed to resolve local URLs for', contentId, e);
    });

    return () => { cancelled = true; };
  }, [rawPlayerMetadata, isLocal]);

  const playerMetadata = (isLocal && resolvedMetadata != null && resolvedMetadata.id === rawPlayerMetadata?.identifier)
    ? resolvedMetadata.data
    : rawPlayerMetadata;
  // Dynamic Assess ECML: trim the pool to this learner's draw after resolving, since offline bodies are only loaded there (QuML draws in useQumlContent).
  const playableMetadata = useMemo(
    () => (isQumlContent ? playerMetadata : dynamicAssessForLearner(playerMetadata, userId)),
    [isQumlContent, playerMetadata, userId],
  );
  // Dynamic content with nothing to draw shows an error instead of a player that could fall back to the full pool.
  const dynamicAssessNotReady = isDynamicAssessUnavailable(playableMetadata);

  // Videos (incl. YouTube) play in landscape. Everything else (PDF, epub, quizzes, HTML) follows the
  // phone's own rotation: reading a PDF or answering a quiz sideways on a phone is worse, not better.
  useEffect(() => {
    if (!isVideoContent) return undefined;
    ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => { });

    return () => {
      // Defer unlock to the next frame so the player DOM element is fully removed first.
      // Immediate unlock triggers orientation change/resize during player teardown,
      // which causes crashes in libraries like epub.js or PDF.js.
      requestAnimationFrame(() => {
        ScreenOrientation.unlock().catch(() => { });
      });
    };
  }, [isVideoContent]);

  const handleClose = useCallback(() => {
    ScreenOrientation.unlock().catch(() => { });
    onClose();
  }, [onClose]);

  // On the course page the player opens inside the page rather than as its own route, so the
  // phone's Back would skip it and leave the course. Catch Back while it is open and close the
  // player instead. (Embedded in a learning path, the player is its own route: Back already works.)
  useEffect(() => {
    if (embedded) return undefined;
    const onHardwareBack = (ev: Event) => {
      // Above the router's navigation (0), below overlays such as modals (100).
      (ev as CustomEvent<IonBackButtonDetail>).detail.register(10, () => handleClose());
    };
    document.addEventListener('ionBackButton', onHardwareBack);
    return () => document.removeEventListener('ionBackButton', onHardwareBack);
  }, [embedded, handleClose]);

  const handleRetry = useCallback(() => {
    refetch();
    if (isQumlContent) {
      refetchQuml();
    }
  }, [refetch, refetchQuml, isQumlContent]);

  // Build telemetry context for the player.
  // Exclude batch data when the batch has ended — the backend rejects
  // progress updates for expired batches, so tagging telemetry with a
  // stale batchId would cause sync errors.
  const cdata = useMemo(
    () => buildCollectionCdata(collectionId, isBatchEnded ? undefined : batchId),
    [collectionId, batchId, isBatchEnded],
  );

  const objectRollup = useMemo(
    () => buildObjectRollup(hierarchyRoot, contentId),
    [hierarchyRoot, contentId],
  );

  // Stable attempt_id for the current play session — regenerated on every START event
  // so that all ASSESS events within one attempt share one ID, and a second offline
  // attempt generates a distinct ID that survives as a separate sync group.
  const attemptIdRef = useRef<string>(uuidv4());

  // Content state update hook — bridges telemetry events to the legacy
  // content/state/update API. Called unconditionally (rules of hooks) even in
  // Learning Path mode, but disabled via skipContentStateUpdate so it never
  // writes — useContentView (below) owns progress writes in that case.
  const handleTelemetryStateUpdate = useContentStateUpdate({
    collectionId,
    contentId,
    effectiveBatchId: batchId,
    isEnrolledInCurrentBatch: isEnrolled,
    isBatchEnded,
    mimeType,
    currentContentStatus,
    skipContentStateUpdate: skipContentStateUpdate || !!lpContext,
    contentType: playerMetadata?.contentType
  });

  // Viewer Service equivalent — bridges telemetry events to /view/v1/* +
  // /assessment/v1/submit for Learning Path content. Called unconditionally
  // (rules of hooks) even outside Learning Path mode, but disabled via
  // skipContentStateUpdate so it never writes when lpContext is unset.
  const handleContentViewUpdate = useContentView({
    collectionId: lpContext?.pathId,
    contentId,
    contextId: lpContext?.contextId,
    isEnrolledInCurrentBatch: isEnrolled,
    isBatchEnded,
    mimeType,
    currentContentStatus,
    skipContentStateUpdate: skipContentStateUpdate || !lpContext,
    contentType: playerMetadata?.contentType,
  });

  const handleTelemetryEvent = useCallback((event: any) => {
    void telemetryService.save(event);
    // Learning Path progress is Viewer-Service-backed and online-only (v1) — routed
    // through useContentView instead of the legacy content/state/update path.
    if (lpContext) {
      handleContentViewUpdate(event);
    } else {
      handleTelemetryStateUpdate(event);
    }

    const eid = (event?.eid ?? event?.edata?.type ?? '').toUpperCase();

    // Each START marks a new play session — always generate a fresh attempt_id.
    // This ensures close-and-reopen and crash-and-restart both produce a new
    // attempt, preventing duplicate question answers within the same attempt_id.
    if (eid === 'START') {
      attemptIdRef.current = uuidv4();
    }

    // Persist ASSESS events to the course_assessment staging table so they survive
    // app crashes and can be synced later (offline-safe path). Learning Path is
    // online-only for v1 and writes via the Viewer Service, not this legacy
    // staging table — skip it in lpContext mode.
    if (!lpContext && eid === 'ASSESS' && collectionId && batchId && userId) {
      void syncService.captureAssessmentEvent(event, {
        userId,
        courseId: collectionId,
        batchId,
      }, attemptIdRef.current);
    }
  }, [handleTelemetryStateUpdate, handleContentViewUpdate, lpContext, collectionId, batchId, userId]);

  const handlePlayerEvent = useCallback((event: any) => {
    // Player services wrap events as: { type: customEvent.detail.eid, data: customEvent.detail, ... }
    // So EXIT events arrive with event.type === 'EXIT' and event.data.eid === 'EXIT'
    const eid = ((
      event?.data?.edata?.type
      ?? event?.eid
      ?? event?.data?.eid
      ?? event?.data?.type
      ?? event?.type
    ) ?? '').toUpperCase();
    if (eid === 'EXIT') {
      handleClose();
      return;
    }
    // Some players (e.g. PdfPlayer - see ContentPlayer's own comment on this
    // exact split) only ever emit their real START/END via onPlayerEvent, never
    // onTelemetryEvent. Without forwarding here, those contents' progress never
    // reaches useContentView/useContentStateUpdate - the rating dialog still
    // fires (ContentPlayer wires its timer to both channels) which makes the
    // gap easy to miss, but view/state writes and the optimistic cache patch
    // never happen, so level/course progress silently never updates.
    handleTelemetryEvent(event);
  }, [handleClose, handleTelemetryEvent]);

  // Build contentMeta for rating dialog telemetry
  const contentMeta = useMemo(() => {
    if (!playerMetadata?.identifier) return undefined;
    return {
      id: playerMetadata.identifier,
      type: playerMetadata.contentType || 'Content',
      ver: String(playerMetadata.pkgVersion || '1'),
    };
  }, [playerMetadata]);

  // Wait for offline URL resolution to complete before mounting the player.
  // Player web components read config once on mount and don't detect prop changes,
  // so we must have the resolved local URLs ready BEFORE the player renders.
  //
  // isLocalCheckPending: still doing the initial DB query — don't show error yet.
  // isLocalFallbackPending: API unavailable, content is local, but fallback metadata
  //   hasn't loaded from DB yet — keep showing the loader instead of flashing an error.
  // isResolving: DB confirmed local but URL rewriting hasn't finished yet.
  const isLocalFallbackPending = isLocal && isApiUnavailable && !contentData && !localFallbackMeta;
  const isResolving = isLocal && (resolvedMetadata == null || resolvedMetadata.id !== rawPlayerMetadata?.identifier) && !!rawPlayerMetadata?.identifier;

  if (playerIsLoading || isLocalCheckPending || isLocalFallbackPending || isResolving || isCaptionsPending) {
    return (
      <PlayerShell embedded={embedded}>
        <IonContent scrollY={false}>
          <PageLoader message="Loading content..." />
        </IonContent>
      </PlayerShell>
    );
  }

  if (playerError || !playerMetadata || !mimeType || dynamicAssessNotReady) {
    return (
      <PlayerShell embedded={embedded}>
        <div
          role="button"
          tabIndex={0}
          aria-label="Close player"
          className="cp-close-button-wrapper"
          onClick={handleClose}
          onKeyDown={(e) => { if (e.key === 'Enter') handleClose(); if (e.key === ' ') { e.preventDefault(); handleClose(); } }}
          style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 100, padding: '10px' }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </div>
        <IonContent scrollY={false}>
          <PageLoader
            error={playerError ? `Failed to load content: ${playerError.message}` : (dynamicAssessNotReady ? t('dynamicAssessNotReady') : 'No content data available.')}
            onRetry={handleRetry}
          />
        </IonContent>
        {footer}
      </PlayerShell>
    );
  };

  return (
    <PlayerShell embedded={embedded}>
      <IonContent scrollY={false}>
        <div className="cp-player-fullscreen-container">
          <ContentPlayer
            mimeType={mimeType}
            metadata={playableMetadata}
            cdata={cdata}
            objectRollup={objectRollup}
            onPlayerEvent={handlePlayerEvent}
            onTelemetryEvent={handleTelemetryEvent}
            contentMeta={contentMeta}
          />
        </div>
      </IonContent>
      {footer}
    </PlayerShell>
  );
};

export default CollectionContentPlayer;
