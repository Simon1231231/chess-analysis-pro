/**
 * Position Event Handler for Chess Analysis Extension
 * Listens for position changes and triggers engine evaluation
 */

class PositionEventHandler {
  constructor(options = {}) {
    this.options = options || {};
    
    // Callbacks
    this.onPositionChange = null;
    this.onEvaluationComplete = null;
    this.onError = null;
    
    // State
    this._isProcessing = false;
    this._lastProcessedFen = '';
  }

  /**
   * Initialize event listeners
   */
  init() {
    this.options.detector.options.onPositionDetected = state => this._processPossiblePositionChange(state);
    this.options.detector.options.onPositionUnavailable = state => {
      this.cancel();
      this.options.onMissing?.(state);
    };
    this.options.detector.startDetection();
  }

  /**
   * Process a possible position change
   */
  _processPossiblePositionChange(state) {
    // Cancellation is reserved for explicit loss of the position, never a
    // transient observation. Confidence or orientation alone need no search.
    if (!state?.fen) return;
    const currentFen = state.fen;
    this.options.onLayout?.(state);
    if (currentFen !== this._lastProcessedFen) {
      
      if (this.onPositionChange) {
        try {
          this._isProcessing = true;
          this.onPositionChange(state);
          this._lastProcessedFen = currentFen;
          this.approximate = state.approximate;
        } catch (error) {
          console.error('[PositionEventHandler] Error in position change callback:', error);
          if (this.onError) this.onError(error);
        }
      }
    } else if (this.approximate !== state.approximate) {
      this.approximate = state.approximate;
      this.options.onMetadata?.(state);
    }
  }

  cancel() {
    if (this._isProcessing) this.options.onCancel?.();
    this._isProcessing = false;
    this._lastProcessedFen = '';
  }

  /**
   * Handle evaluation completion
   */
  _onEvaluationComplete(result) {
    this._isProcessing = false;
    
    if (this.onEvaluationComplete) {
      try {
        this.onEvaluationComplete(result);
      } catch (error) {
        console.error('[PositionEventHandler] Error in evaluation complete callback:', error);
        if (this.onError) this.onError(error);
      }
    }
  }

  /**
   * Cleanup resources
   */
  cleanup() {
    try {
      this.cancel();
      this.options.detector.cleanup();
    } catch (error) {
      console.error('[PositionEventHandler] Cleanup error:', error);
    }
  }

  /**
   * Get current state
   */
  getState() {
    return {
      isProcessing: this._isProcessing,
      lastProcessedFen: this._lastProcessedFen
    };
  }
}

