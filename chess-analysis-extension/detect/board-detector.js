/**
 * Board Detection Module for Chess Analysis Extension
 */

class BoardDetector {
  constructor(options = {}) {
    this.options = options || {};
    this.config = {
      pollInterval: 350,
      minBoardSize: 200,
      positionTolerance: 15,
      useMutationObserver: true,
      failureTimeout: 1500  // Only for unresolved samples, never delays a valid move
    };

    this._observer = null;
    this._pollingInterval = null;
    this._isDetecting = false;
    this.tracker = new BoardState();
    this._pointerDown = event => {
      if (event.button === 0 && this.board && event.composedPath().includes(this.board)) {
        this.pointer = event.pointerId;
      }
    };
    this._pointerEnd = event => {
      if (this.pointer == null || (event.pointerId != null && event.pointerId !== this.pointer)) return;
      if (event.type === 'pointermove' && event.buttons) return;
      if (event.type === 'blur' && event.target !== window) return;
      this.pointer = null;
      this._schedule();
    };
    this._schedule = () => {
      if (!this._isDetecting || this.timer) return;
      this.timer = setTimeout(() => {
        this.timer = null;
        this._checkForNewPosition();
      }, 45);
    };
    this._lastKnownFen = '';
    
    this.boardPatterns = {
      chesscom: ['wc-chess-board', 'chess-board', '.chess-board', '#board', '.board'],
      lichess: ['.analyse__board cg-board', '.main-board cg-board', 'cg-board']
    };
  }

  _setupMutationObserver() {
    if (this.config.useMutationObserver && typeof MutationObserver !== 'undefined') {
      try {
        const config = { childList: true, subtree: true, attributes: true,
          attributeFilter: ['class','style','data-fen','fen','data-turn','data-orientation','orientation','flipped'] };
        this._observer = new MutationObserver(records => {
          if (!this._isDetecting) return;
          if (records.some(({target,type}) =>
              !target.closest?.('#chess-analysis-overlay,.chess-analysis-arrow-overlay') &&
              (type === 'childList' || this.board?.contains(target) || target.contains(this.board) ||
               target.matches?.('move,kwdb,.node,.cg-wrap')))) this._schedule();
        });
        this._observer.observe(document.documentElement, config);
      } catch (error) {
        console.warn('[BoardDetector] MutationObserver failed:', error);
        this._enablePolling();
      }
    } else {
      this._enablePolling();
    }
  }

  _enablePolling() {
    if (this.config.pollingEnabled) return;
    this._pollingInterval = setInterval(() => {
      if (!this._isDetecting) return;
      this._checkForNewPosition();
    }, this.config.pollInterval);
    this.config.pollingEnabled = true;
  }

  _checkForNewPosition() {
    if (!chrome.runtime?.id) { this.options.onInvalidated?.(); return; }
    if (document.hidden) return;
    const boardElement = this._getCurrentBoardElement();
    const route = location.pathname + location.search;
    const now = performance.now();
    const samePage = this.route === route;
    if (samePage && this.board && !boardElement) {
      // A framework may briefly detach the board while flipping or resizing.
      this.absentSince ??= now;
      if (now - this.absentSince < this.config.failureTimeout) return;
    }
    this.absentSince = null;
    if (this.board !== boardElement || !samePage) {
      const anchor = boardElement?.closest('.cg-wrap') || boardElement;
      const rebind = !!(samePage && this.board && boardElement);
      if (!samePage || (!rebind && this.anchor !== anchor)) this.tracker.reset();
      this.anchor = anchor;
      this.route = route;
      this.board = boardElement;
      this.signature = '';
      this.pointer = null;
      if (!rebind) {
        this.failedSince = null;
        this.reported = null;
        this.input = null;
        this.hadPieces = false;
      }
      this.options.onBoardDetected?.(boardElement, rebind);
    }
    if (!boardElement) return;
    this.options.onLayout?.();
    // A held piece can pass precisely through a legal destination without
    // being dropped. Do not feed even a seemingly legal drag frame to chess.js.
    if (this.pointer != null && this.tracker.current) return;
    const orientation = this._detectOrientation(boardElement);
    const expired = this.failedSince != null && now - this.failedSince >= this.config.failureTimeout;
    let input, state, key;
    try {
      input = PositionReconstructor.read(boardElement, orientation, expired, this.tracker.current, this.hadPieces);
      if (input?.visual) this.hadPieces = true;
      if (input) {
        key = JSON.stringify([orientation, input]);
        if (this.signature === key) {
          this.failedSince = null;
          return;
        }
        state = this.tracker.update({...input,allowPartial:!this.tracker.current});
      }
    } catch (error) {
      if (this.failedSince == null) console.warn('[BoardDetector] Incomplete board sample',error);
    }
    if (!state) {
      // Invalid observations never become the deduplication key. Every observer
      // callback and fallback poll can recover, even with identical markup.
      this.failedSince ??= now;
      if (!expired && (this.tracker.current || !input?.placement)) return;
      const reason = input?.placement || 'unreadable';
      if (this.reported === reason) return;
      this.signature = '';
      this.reported = reason;
      this.input = input;
      this.orientation = orientation;
      this.options.onPositionUnavailable?.({orientation,placement:input?.placement});
      return;
    }
    this.failedSince = this.reported = null;
    this.signature = key;
    this.input = input;
    this.orientation = orientation;
    this._lastKnownFen = state.fen;
    this.options.onPositionDetected?.({...state, orientation});
  }

  supplyTurn(turn) {
    if (!this.input?.placement) return false;
    const state = this.tracker.update({placement:this.input.placement, turn, allowPartial:true});
    if (state) this.options.onPositionDetected?.({...state, orientation:this.orientation});
    return !!state;
  }

  supplyPosition(fen) {
    if (!this.input || !BoardState.parse(fen) || fen.split(' ')[0] !== this.input.placement) return false;
    const state = this.tracker.update({fen, placement:this.input.placement});
    if (state) this.options.onPositionDetected?.({...state, orientation:this.orientation});
    return !!state;
  }

  _detectOrientation(boardElement) {
    try {
      return PositionReconstructor.orientation(boardElement);
    } catch (error) {
      console.warn('[BoardDetector] Orientation detection failed:', error);
      return 'unknown';
    }
  }

  _getCurrentBoardElement() {
    const patterns = location.hostname === 'lichess.org' ? this.boardPatterns.lichess : this.boardPatterns.chesscom;
    let best = null, size = 0;
    for (const board of document.querySelectorAll(patterns.join(','))) {
      const {width,height} = board.getBoundingClientRect();
      if (width < this.config.minBoardSize || Math.abs(width-height)>width*.08 ||
          board.closest('.mini-board,.mini-game,[hidden]') || getComputedStyle(board).visibility === 'hidden') continue;
      if (!board.matches('cg-board,wc-chess-board,chess-board,[data-fen]') && !board.querySelector('.piece')) continue;
      if (width > size || (width === size && board.matches('cg-board,wc-chess-board,chess-board'))) {
        best = board;
        size = width;
      }
    }
    return best;
  }

  startDetection() {
    if (this._isDetecting) return Promise.resolve(this._lastKnownFen);
    this._isDetecting = true;
    this.listeners = new AbortController();
    const {signal} = this.listeners;
    window.addEventListener('pointerdown',this._pointerDown,{capture:true,signal});
    for (const type of ['pointerup','pointercancel','pointermove','dragend','blur']) {
      window.addEventListener(type,this._pointerEnd,{capture:true,passive:true,signal});
    }
    this._setupMutationObserver();
    this._enablePolling();
    this._checkForNewPosition();
    return Promise.resolve({ status: 'detecting' });
  }

  stopDetection() {
    this._isDetecting = false;
    this.listeners?.abort();
    this.pointer = this.failedSince = this.absentSince = this.reported = null;
    if (this._observer) try { this._observer.disconnect(); } catch (error) {}
    if (this._pollingInterval) clearInterval(this._pollingInterval);
    clearTimeout(this.timer);
    this.timer = null;
    this.signature = '';
    this.config.pollingEnabled = false;
    return Promise.resolve({ status: 'stopped' });
  }

  cleanup() {
    this.stopDetection();
    return Promise.resolve(true);
  }
}

