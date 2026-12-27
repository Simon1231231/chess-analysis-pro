/**
 * Default Settings for Chess Analysis Extension
 * Contains default configuration values and search parameters
 */

const defaultSettings = {
  /**
   * Stockfish Search Configuration
   */
  engine: {
    /** Max search depth (1-40, 0 = continuous) */
    maxDepth: 40,
    
    /** Default search depth for analysis */
    defaultDepth: 15,
    
    /** CPU threads to use (0 = all available) */
    threads: 10,
    
    /** Hash size in MB (64MB - 512MB recommended) */
    hashSize: 512,
    
    /** Number of principal variation lines to show */
    pVMoves: 6,
    
    /** Number of candidate moves (MultiPV) */
    multiPV: 1,
    
    /** Skill level for engine responses (0-20) */
    skillLevel: 20, // Full strength
    
    /** Maximum evaluation value to display */
    maxEvalDisplay: 10000,
    
    /** Minimum depth before showing results */
    minDepthForResults: 3
  },

  /**
   * Board Detection Settings
   */
  detection: {
    /** Time in ms between board detection attempts when visible */
    pollInterval: 350,
    
    /** Maximum time before stopping board detection polling */
    maxPollTime: 30000,
    
    /** Minimum element size to consider as board */
    minBoardSize: 200,
    
    /** Tolerance for piece position matching (pixels) */
    positionTolerance: 15,
    
    /** Enable MutationObserver for immediate detection */
    useMutationObserver: true,
    
    /** Timeout for MutationObserver callback */
    observerTimeout: 500
  },

  /**
   * UI Settings
   */
  ui: {
    /** Default panel position (left/right/bottom/overlay) */
    defaultPanelPosition: 'bottom',
    
    /** Initial analysis panel width in pixels */
    initialPanelWidth: 400,
    
    /** Default font size for analysis panel */
    defaultFontSize: 14,
    
    /** Show/hide arrows by default */
    showArrowsByDefault: true,
    
    /** Show/hide evaluation bar by default */
    showEvaluationBar: true,
    
    /** Enable/disable dark theme (auto for system preference) */
    theme: 'dark',
    
    /** Evaluation bar height in pixels */
    evalBarHeight: 80
  },

  /**
   * Display Settings
   */
  display: {
    /** Show evaluation text format ("cp", "st", "mate") */
    evalFormat: 'auto', // auto, cp, st, mate
    
    /** Show candidate moves arrows */
    showCandidateArrows: true,
    
    /** Highlight best move */
    highlightBestMove: true,
    
    /** Show search progress indicator */
    showSearchProgress: true,
    
    /** Max number of PV lines to display */
    maxPVLines: 6
  },

  /**
   * Performance Settings
   */
  performance: {
    /** Debounce delay for board updates (ms) */
    debounceDelay: 150,
    
    /** Throttle delay for search requests (ms) */
    throttleDelay: 300,
    
    /** Minimum time between searches to prevent flooding */
    minSearchInterval: 100,
    
    /** Enable aggressive CPU throttling when browser is in background */
    cpuThrottling: true
  },

  /**
   * Advanced Settings
   */
  advanced: {
    /** Enable verbose logging */
    verboseLogging: false,
    
    /** Enable memory leak prevention checks */
    enableLeakChecks: false,
    
    /** Show development tools in panel */
    showDevTools: false
  }
};

// Shared by the ordered MV3 content scripts, popup and module worker.
globalThis.chessDefaults = defaultSettings;