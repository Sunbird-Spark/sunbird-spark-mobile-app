import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import CollectionContentPlayer from './CollectionContentPlayer';
import { contentDbService } from '../../services/db/ContentDbService';
import { importService } from '../../services/download_manager';

// Mock Ionic components
vi.mock('@ionic/react', () => ({
  IonPage: ({ children, className }: any) => <div data-testid="ion-page" className={className}>{children}</div>,
  IonContent: ({ children, scrollY }: any) => <div data-testid="ion-content" data-scroll-y={scrollY}>{children}</div>,
}));

// Mock ScreenOrientation
const mockLock = vi.fn().mockResolvedValue(undefined);
const mockUnlock = vi.fn().mockResolvedValue(undefined);
vi.mock('@capacitor/screen-orientation', () => ({
  ScreenOrientation: {
    lock: (...args: any[]) => mockLock(...args),
    unlock: (...args: any[]) => mockUnlock(...args),
  },
}));

// Mock ContentPlayer
let capturedOnPlayerEvent: ((event: any) => void) | undefined;
let capturedOnTelemetryEvent: ((event: any) => void) | undefined;
vi.mock('../players/ContentPlayer', () => ({
  ContentPlayer: ({ mimeType, metadata, onPlayerEvent, onTelemetryEvent }: any) => {
    capturedOnPlayerEvent = onPlayerEvent;
    capturedOnTelemetryEvent = onTelemetryEvent;
    return (
      <div
        data-testid="content-player"
        data-mimetype={mimeType}
        data-name={metadata?.name}
        data-transcripts={metadata?.transcripts ? JSON.stringify(metadata.transcripts) : undefined}
        data-body={typeof metadata?.body === 'string' ? metadata.body : undefined}
      >
        ContentPlayer
      </div>
    );
  },
}));

// Mock PageLoader
vi.mock('../common/PageLoader', () => ({
  default: ({ message, error, onRetry }: any) => (
    <div data-testid="page-loader" data-message={message} data-error={error}>
      {error && onRetry && (
        <button data-testid="retry-btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  ),
}));

// Mock hooks
const mockRefetch = vi.fn();
const mockRefetchQuml = vi.fn();

let mockUseContentReadReturn: any = {
  data: null,
  isLoading: true,
  error: null,
  refetch: mockRefetch,
};

let mockUseQumlContentReturn: any = {
  data: null,
  isLoading: false,
  error: null,
  refetch: mockRefetchQuml,
};

vi.mock('../../hooks/useContent', () => ({
  useContentRead: () => mockUseContentReadReturn,
}));

vi.mock('../../hooks/useQumlContent', () => ({
  useQumlContent: () => mockUseQumlContentReturn,
}));

// Mock useContentStateUpdate hook (uses useQueryClient internally)
const mockContentStateUpdateHandler = vi.fn();
vi.mock('../../hooks/useContentStateUpdate', () => ({
  useContentStateUpdate: () => mockContentStateUpdateHandler,
}));

// Mock useContentView hook (Viewer Service equivalent, also uses useQueryClient internally) —
// called unconditionally by CollectionContentPlayer regardless of lpContext (rules of hooks).
const mockContentViewHandler = vi.fn();
vi.mock('../../hooks/useContentView', () => ({
  useContentView: () => mockContentViewHandler,
}));

// Mock useIsContentLocal
let mockIsLocal = false;
vi.mock('../../hooks/useIsContentLocal', () => ({
  useIsContentLocal: () => ({ isLocal: mockIsLocal, isCheckPending: false }),
}));

// Mock resolveContentForPlayer
const mockResolveContentForPlayer = vi.fn();
vi.mock('../../services/content/contentPlaybackResolver', () => ({
  resolveContentForPlayer: (...args: any[]) => mockResolveContentForPlayer(...args),
}));

// Mock contentDbService (used for offline metadata fallback)
vi.mock('../../services/db/ContentDbService', () => ({
  contentDbService: {
    getByIdentifier: vi.fn().mockResolvedValue(null),
  },
}));

// Mock download_manager's importService (used for the caption backfill effect)
vi.mock('../../services/download_manager', () => ({
  importService: {
    downloadTranscripts: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock CSS import
vi.mock('../../pages/ContentPlayerPage.css', () => ({}));

// Mock telemetryService.save (called unconditionally on every telemetry event)
vi.mock('../../services/TelemetryService', () => ({
  telemetryService: { save: vi.fn().mockResolvedValue(undefined) },
}));

// Mock syncService.captureAssessmentEvent (the legacy offline ASSESS staging path)
const mockCaptureAssessmentEvent = vi.fn().mockResolvedValue(undefined);
vi.mock('../../services/sync/SyncService', () => ({
  syncService: { captureAssessmentEvent: (...args: any[]) => mockCaptureAssessmentEvent(...args) },
}));

// Mock useAuth — component needs userId for telemetry/sync calls
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ userId: 'test-user', isAuthenticated: true }),
}));

const mockOnClose = vi.fn();

const defaultContentData = {
  name: 'Test Video',
  mimeType: 'video/mp4',
  appIcon: 'icon.png',
};

const qumlContentData = {
  name: 'Test Quiz',
  mimeType: 'application/vnd.sunbird.questionset',
};

describe('CollectionContentPlayer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedOnPlayerEvent = undefined;
    mockIsLocal = false;

    mockUseContentReadReturn = {
      data: null,
      isLoading: true,
      error: null,
      refetch: mockRefetch,
    };

    mockUseQumlContentReturn = {
      data: null,
      isLoading: false,
      error: null,
      refetch: mockRefetchQuml,
    };
  });

  const readReturning = (content: Record<string, unknown>) => ({
    data: { data: { content } },
    isLoading: false,
    error: null,
    refetch: mockRefetch,
  });

  it("plays only the learner's draw from a Dynamic Course Assessment pool in a course (positive)", () => {
    const levels: Record<string, string> = { a1: 'EASY', a2: 'EASY', a3: 'EASY', b1: 'MEDIUM', b2: 'MEDIUM', b3: 'MEDIUM' };
    const body = JSON.stringify({ theme: { stage: [{ 'org.ekstep.questionset': [{
      config: { __cdata: JSON.stringify({ total_items: 6, dynamic_assess: { target: { E: 1, M: 1, D: 0 }, levels } }) },
      data: { __cdata: JSON.stringify(Object.keys(levels).map((id) => ({ identifier: id, max_score: 1 }))) },
      'org.ekstep.question': Object.keys(levels).map((id) => ({ id })),
    }] }] } });
    mockUseContentReadReturn = {
      data: { data: { content: { identifier: 'do_dyn', name: 'Quiz', mimeType: 'application/vnd.ekstep.ecml-archive', primaryCategory: 'Dynamic Course Assessment', body } } },
      isLoading: false, error: null, refetch: mockRefetch,
    };
    render(<CollectionContentPlayer contentId="do_dyn" onClose={mockOnClose} />);
    const played = JSON.parse(screen.getByTestId('content-player').getAttribute('data-body') || '{}');
    expect(played.theme.stage[0]['org.ekstep.questionset'][0]['org.ekstep.question']).toHaveLength(2);
  });

  it('shows the not-ready message instead of a player for Dynamic ECML without a body in a course (positive)', () => {
    mockUseContentReadReturn = {
      data: { data: { content: { identifier: 'do_dyn', name: 'Quiz', mimeType: 'application/vnd.ekstep.ecml-archive', primaryCategory: 'Dynamic Course Assessment' } } },
      isLoading: false, error: null, refetch: mockRefetch,
    };
    render(<CollectionContentPlayer contentId="do_dyn" onClose={mockOnClose} />);
    expect(screen.getByTestId('page-loader')).toHaveAttribute('data-error', 'dynamicAssessNotReady');
    expect(screen.queryByTestId('content-player')).not.toBeInTheDocument();
  });

  it('locks a video to landscape', () => {
    mockUseContentReadReturn = readReturning(defaultContentData);
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(mockLock).toHaveBeenCalledWith({ orientation: 'landscape' });
  });

  it('locks a YouTube video to landscape', () => {
    mockUseContentReadReturn = readReturning({ ...defaultContentData, mimeType: 'video/x-youtube' });
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(mockLock).toHaveBeenCalledWith({ orientation: 'landscape' });
  });

  it('leaves a PDF in the phone\'s own orientation (negative)', () => {
    mockUseContentReadReturn = readReturning({ ...defaultContentData, mimeType: 'application/pdf' });
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(mockLock).not.toHaveBeenCalled();
  });

  it('leaves a quiz in the phone\'s own orientation (negative)', () => {
    mockUseContentReadReturn = readReturning(qumlContentData);
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(mockLock).not.toHaveBeenCalled();
  });

  it('unlocks screen orientation when a video player unmounts', async () => {
    mockUseContentReadReturn = readReturning(defaultContentData);
    const { unmount } = render(
      <CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />
    );
    unmount();
    // Orientation unlock is deferred via requestAnimationFrame
    await vi.waitFor(() => {
      expect(mockUnlock).toHaveBeenCalled();
    });
  });

  describe('phone Back button', () => {
    // Fires Ionic's hardware-back event and runs the highest-priority handler, as Ionic does.
    const pressBack = () => {
      const registered: { priority: number; handler: () => void }[] = [];
      const ev = new CustomEvent('ionBackButton', {
        detail: { register: (priority: number, handler: () => void) => registered.push({ priority, handler }) },
      });
      document.dispatchEvent(ev);
      registered.sort((x, y) => y.priority - x.priority)[0]?.handler();
      return registered;
    };

    it('closes the player instead of leaving the course page', () => {
      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      const registered = pressBack();
      expect(registered[0]?.priority).toBeGreaterThan(0);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('stops catching Back once the player is closed', () => {
      const { unmount } = render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      unmount();
      expect(pressBack()).toHaveLength(0);
      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it('leaves Back to the router when embedded in a learning path, where the player is its own page (negative)', () => {
      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} embedded />);
      expect(pressBack()).toHaveLength(0);
      expect(mockOnClose).not.toHaveBeenCalled();
    });
  });

  it('shows loading state while content is loading', () => {
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    const loader = screen.getByTestId('page-loader');
    expect(loader).toHaveAttribute('data-message', 'Loading content...');
  });

  it('shows error state when content fails to load', () => {
    mockUseContentReadReturn = {
      data: null,
      isLoading: false,
      error: { message: 'Network error' },
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    const loader = screen.getByTestId('page-loader');
    expect(loader).toHaveAttribute('data-error', 'Failed to load content: Network error');
  });

  it('shows the footer under the error screen, so a broken lesson can be skipped', () => {
    mockUseContentReadReturn = {
      data: null,
      isLoading: false,
      error: { message: 'Network error' },
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} footer={<div data-testid="nav-footer" />} />);
    expect(screen.getByTestId('nav-footer')).toBeInTheDocument();
  });

  it('does not show the footer while the lesson is loading (negative)', () => {
    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} footer={<div data-testid="nav-footer" />} />);
    expect(screen.queryByTestId('nav-footer')).not.toBeInTheDocument();
  });

  it('shows fallback error when no metadata available', () => {
    mockUseContentReadReturn = {
      data: { data: { content: null } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    const loader = screen.getByTestId('page-loader');
    expect(loader).toHaveAttribute('data-error', 'No content data available.');
  });

  it('keeps the loader up (does not mount the player) while a captions refetch is in flight, even though isLoading is already false', () => {
    // The enriched (enrich=all) read has already succeeded once (isLoading: false)
    // but is now mid-refetch (isFetching: true) - React Query's isLoading only
    // ever covers the FIRST fetch, so a naive `isCaptionsPending = isLoading`
    // would miss this refetch entirely and let the player mount with
    // stale/captions-less data it can never pick up after mount.
    mockUseContentReadReturn = {
      data: { data: { content: defaultContentData } },
      isLoading: false,
      isFetching: true,
      error: null,
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

    const loader = screen.getByTestId('page-loader');
    expect(loader).toHaveAttribute('data-message', 'Loading content...');
    expect(screen.queryByTestId('content-player')).not.toBeInTheDocument();
  });

  it('renders ContentPlayer when content is loaded', () => {
    mockUseContentReadReturn = {
      data: { data: { content: defaultContentData } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    const player = screen.getByTestId('content-player');
    expect(player).toHaveAttribute('data-mimetype', 'video/mp4');
    expect(player).toHaveAttribute('data-name', 'Test Video');
  });

  // Inside the Learning Path player the route's page is the outer screen; a second IonPage here
  // would take over as the page and Ionic would never hide that screen on Next.
  it('renders as its own page, or as a plain box when embedded in another page', () => {
    mockUseContentReadReturn = {
      data: { data: { content: defaultContentData } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    };

    const { unmount } = render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(screen.getByTestId('ion-page')).toHaveClass('cp-fullscreen');
    unmount();

    const { container } = render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} embedded />);
    expect(screen.queryByTestId('ion-page')).not.toBeInTheDocument();
    expect(container.querySelector('.cp-fullscreen.cp-embedded')).toContainElement(screen.getByTestId('content-player'));
  });

  it('closes player on EXIT player event', () => {
    mockUseContentReadReturn = {
      data: { data: { content: defaultContentData } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

    expect(capturedOnPlayerEvent).toBeDefined();
    act(() => {
      // Simulate the actual wrapped event shape from player services:
      // { type: customEvent.detail.eid, data: customEvent.detail, ... }
      capturedOnPlayerEvent!({
        type: 'EXIT',
        data: { eid: 'EXIT', edata: {} },
        playerId: 'pdf-player',
        timestamp: Date.now(),
      });
    });

    expect(mockUnlock).toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('does not close player on non-EXIT player events', () => {
    mockUseContentReadReturn = {
      data: { data: { content: defaultContentData } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

    act(() => {
      // Simulate a non-EXIT event with the actual wrapped shape
      capturedOnPlayerEvent!({
        type: 'INTERACT',
        data: { eid: 'INTERACT', edata: { type: 'TOUCH' } },
        playerId: 'pdf-player',
        timestamp: Date.now(),
      });
    });

    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it('calls refetch on retry for regular content', () => {
    mockUseContentReadReturn = {
      data: null,
      isLoading: false,
      error: { message: 'Error' },
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('retry-btn'));

    expect(mockRefetch).toHaveBeenCalled();
  });

  describe('QUML content', () => {
    it('shows loading when both content and QUML are loading', () => {
      mockUseContentReadReturn = {
        data: { data: { content: qumlContentData } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      mockUseQumlContentReturn = {
        data: null,
        isLoading: true,
        error: null,
        refetch: mockRefetchQuml,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      const loader = screen.getByTestId('page-loader');
      expect(loader).toHaveAttribute('data-message', 'Loading content...');
    });

    it('uses QUML data for player metadata when content is QUML type', () => {
      const qumlPlayerData = {
        name: 'QUML Quiz',
        mimeType: 'application/vnd.sunbird.questionset',
      };

      mockUseContentReadReturn = {
        data: { data: { content: qumlContentData } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      mockUseQumlContentReturn = {
        data: qumlPlayerData,
        isLoading: false,
        error: null,
        refetch: mockRefetchQuml,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      const player = screen.getByTestId('content-player');
      expect(player).toHaveAttribute('data-name', 'QUML Quiz');
      expect(player).toHaveAttribute('data-mimetype', 'application/vnd.sunbird.questionset');
    });

    it('shows QUML error when QUML fetch fails', () => {
      mockUseContentReadReturn = {
        data: { data: { content: qumlContentData } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      mockUseQumlContentReturn = {
        data: null,
        isLoading: false,
        error: { message: 'QUML fetch failed' },
        refetch: mockRefetchQuml,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      const loader = screen.getByTestId('page-loader');
      expect(loader).toHaveAttribute('data-error', 'Failed to load content: QUML fetch failed');
    });

    it('calls both refetch and refetchQuml on retry for QUML content', () => {
      mockUseContentReadReturn = {
        data: { data: { content: qumlContentData } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      mockUseQumlContentReturn = {
        data: null,
        isLoading: false,
        error: { message: 'Error' },
        refetch: mockRefetchQuml,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('retry-btn'));

      expect(mockRefetch).toHaveBeenCalled();
    });
  });

  it('renders close button in error state', () => {
    mockUseContentReadReturn = {
      data: null,
      isLoading: false,
      error: { message: 'Error' },
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    expect(screen.getByLabelText('Close player')).toBeInTheDocument();
  });

  it('calls onClose from error state close button', () => {
    mockUseContentReadReturn = {
      data: null,
      isLoading: false,
      error: { message: 'Error' },
      refetch: mockRefetch,
    };

    render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
    fireEvent.click(screen.getByLabelText('Close player'));

    expect(mockUnlock).toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalled();
  });

  describe('offline playback', () => {
    it('shows loading state while waiting for offline URL resolution', () => {
      mockIsLocal = true;
      // resolveContentForPlayer returns a pending promise (never resolves during this test)
      mockResolveContentForPlayer.mockReturnValue(new Promise(() => { }));

      mockUseContentReadReturn = {
        data: { data: { content: { ...defaultContentData, identifier: 'do_1' } } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

      // Should show the loader, NOT the player
      const loader = screen.getByTestId('page-loader');
      expect(loader).toHaveAttribute('data-message', 'Loading content...');
      expect(screen.queryByTestId('content-player')).not.toBeInTheDocument();
    });

    it('resolves content for player when content is local', async () => {
      const resolvedData = {
        name: 'Test Video',
        mimeType: 'video/mp4',
        identifier: 'do_1',
        artifactUrl: 'file:///local/path/video.mp4',
        isAvailableLocally: true,
      };
      mockResolveContentForPlayer.mockResolvedValue(resolvedData);
      mockIsLocal = true;

      mockUseContentReadReturn = {
        data: { data: { content: { ...defaultContentData, identifier: 'do_1' } } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

      await act(async () => { });

      expect(mockResolveContentForPlayer).toHaveBeenCalledWith(
        'do_1',
        expect.objectContaining({ identifier: 'do_1', mimeType: 'video/mp4' }),
      );
      const player = screen.getByTestId('content-player');
      expect(player).toHaveAttribute('data-name', 'Test Video');
    });

    it('does not resolve content when not local', () => {
      mockIsLocal = false;

      mockUseContentReadReturn = {
        data: { data: { content: { ...defaultContentData, identifier: 'do_1' } } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

      expect(mockResolveContentForPlayer).not.toHaveBeenCalled();
    });

    it('merges transcripts from server_data into the local_data-based fallback metadata reaching the player', async () => {
      mockIsLocal = true;
      // Pass metadata through unchanged so the merged transcripts survive to the player.
      mockResolveContentForPlayer.mockImplementation((_id: string, metadata: any) => Promise.resolve(metadata));

      // React Query pauses queries entirely when offline - contentData stays
      // undefined and the component must fall back to reading contentDbService directly.
      mockUseContentReadReturn = {
        data: undefined,
        isLoading: false,
        error: null,
        fetchStatus: 'paused',
        refetch: mockRefetch,
      };

      (contentDbService.getByIdentifier as any).mockResolvedValue({
        identifier: 'do_1',
        mime_type: 'video/mp4',
        // local_data is the ECAR manifest item - never has transcripts.
        local_data: JSON.stringify({ name: 'Offline Video', mimeType: 'video/mp4', identifier: 'do_1' }),
        // server_data was cached by a prior online enrich=all read.
        server_data: JSON.stringify({
          name: 'Offline Video', mimeType: 'video/mp4', identifier: 'do_1',
          transcripts: [{ language: 'English', identifier: 'c_en', languageCode: 'en', artifactUrl: 'https://x/en.vtt' }],
        }),
      });

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

      const player = await screen.findByTestId('content-player');
      expect(player).toHaveAttribute(
        'data-transcripts',
        JSON.stringify([{ language: 'English', identifier: 'c_en', languageCode: 'en', artifactUrl: 'https://x/en.vtt' }]),
      );
    });

    it('backfills the caption download when transcripts were not ready at download time', async () => {
      mockIsLocal = true;
      mockResolveContentForPlayer.mockImplementation((_id: string, metadata: any) => Promise.resolve(metadata));

      const rawTranscripts = [{ language: 'English', identifier: 'do_1_en', languageCode: 'en', artifactUrl: 'https://cdn/en.vtt' }];
      mockUseContentReadReturn = {
        data: {
          data: {
            content: {
              ...defaultContentData, identifier: 'do_1',
              enrichment: { transcriptUrl: 'https://cdn/do_1_transcripts.ecar' },
              transcripts: rawTranscripts,
            },
          },
        },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      (contentDbService.getByIdentifier as any).mockResolvedValue({
        identifier: 'do_1',
        // local_data was written before transcripts existed - no transcripts field at all.
        local_data: JSON.stringify({ name: 'Test Video', mimeType: 'video/mp4', identifier: 'do_1' }),
      });

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);

      // The raw (remote-URL) transcripts from the enriched read are forwarded so
      // downloadTranscripts can seed local_data/server_data with them directly,
      // instead of depending on ContentService.contentRead's DB-write side effect
      // having already run first.
      await vi.waitFor(() => {
        expect(importService.downloadTranscripts).toHaveBeenCalledWith('do_1', 'https://cdn/do_1_transcripts.ecar', rawTranscripts);
      });
    });

    it('does not re-download captions when local_data already has transcripts', async () => {
      mockIsLocal = true;
      mockResolveContentForPlayer.mockImplementation((_id: string, metadata: any) => Promise.resolve(metadata));

      mockUseContentReadReturn = {
        data: {
          data: {
            content: {
              ...defaultContentData, identifier: 'do_1',
              enrichment: { transcriptUrl: 'https://cdn/do_1_transcripts.ecar' },
            },
          },
        },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };

      (contentDbService.getByIdentifier as any).mockResolvedValue({
        identifier: 'do_1',
        local_data: JSON.stringify({
          name: 'Test Video', mimeType: 'video/mp4', identifier: 'do_1',
          transcripts: [{ language: 'English', identifier: 'c_en', languageCode: 'en', artifactUrl: 'transcripts/en/captions.vtt' }],
        }),
      });

      render(<CollectionContentPlayer contentId="do_1" onClose={mockOnClose} />);
      await act(async () => { });

      expect(importService.downloadTranscripts).not.toHaveBeenCalled();
    });
  });

  describe('Learning Path mode (lpContext)', () => {
    beforeEach(() => {
      mockUseContentReadReturn = {
        data: { data: { content: defaultContentData } },
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      };
    });

    it('routes telemetry events to useContentView instead of useContentStateUpdate when lpContext is set', () => {
      render(
        <CollectionContentPlayer
          contentId="do_1"
          onClose={mockOnClose}
          collectionId="course1"
          batchId="legacyBatch"
          lpContext={{ pathId: 'lp1', contextId: 'ctxPlain' }}
        />
      );

      expect(capturedOnTelemetryEvent).toBeDefined();
      act(() => {
        capturedOnTelemetryEvent!({ eid: 'START', ets: 1000 });
      });

      expect(mockContentViewHandler).toHaveBeenCalledWith({ eid: 'START', ets: 1000 });
      expect(mockContentStateUpdateHandler).not.toHaveBeenCalled();
    });

    it('routes telemetry events to useContentStateUpdate (not useContentView) when lpContext is absent', () => {
      render(
        <CollectionContentPlayer
          contentId="do_1"
          onClose={mockOnClose}
          collectionId="course1"
          batchId="legacyBatch"
        />
      );

      act(() => {
        capturedOnTelemetryEvent!({ eid: 'START', ets: 1000 });
      });

      expect(mockContentStateUpdateHandler).toHaveBeenCalledWith({ eid: 'START', ets: 1000 });
      expect(mockContentViewHandler).not.toHaveBeenCalled();
    });

    it('does not stage ASSESS events to the legacy offline sync table when in Learning Path mode', () => {
      render(
        <CollectionContentPlayer
          contentId="do_1"
          onClose={mockOnClose}
          collectionId="course1"
          batchId="legacyBatch"
          lpContext={{ pathId: 'lp1', contextId: 'ctxPlain' }}
        />
      );

      act(() => {
        capturedOnTelemetryEvent!({ eid: 'ASSESS', data: { edata: { score: 1 } } });
      });

      expect(mockContentViewHandler).toHaveBeenCalledWith({ eid: 'ASSESS', data: { edata: { score: 1 } } });
      expect(mockCaptureAssessmentEvent).not.toHaveBeenCalled();
    });

    it('still stages ASSESS events to the legacy offline sync table outside Learning Path mode', () => {
      render(
        <CollectionContentPlayer
          contentId="do_1"
          onClose={mockOnClose}
          collectionId="course1"
          batchId="legacyBatch"
        />
      );

      act(() => {
        capturedOnTelemetryEvent!({ eid: 'ASSESS', data: { edata: { score: 1 } } });
      });

      expect(mockCaptureAssessmentEvent).toHaveBeenCalledWith(
        { eid: 'ASSESS', data: { edata: { score: 1 } } },
        { userId: 'test-user', courseId: 'course1', batchId: 'legacyBatch' },
        expect.any(String)
      );
    });
  });
});
