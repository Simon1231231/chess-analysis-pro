/**
 * Error Handler Utility for Chess Analysis Extension
 * Handles errors gracefully and prevents crashes
 */

class ErrorHandler {
  constructor(options = {}) {
    this.maxHistorySize = options.maxHistorySize || 100;
    this.shouldReportToConsole = options.reportToConsole !== false;
    this.customErrorHandler = options.customErrorHandler;
    this.errorCallback = options.errorCallback;
    
    this.errorHistory = [];
    this.reset();
  }

  /**
   * Reset error handler state
   */
  reset() {
    this.errorCount = 0;
    this.hasFatalError = false;
    this.isRecovering = false;
  }

  /**
   * Handle an error with recovery logic
   */
  handle(error, context = '', ...args) {
    if (!error) return;

    const isRecoverable = this._isRecoverableError(error);
    
    if (isRecoverable) {
      this._handleRecoverableError(error, context);
    } else if (this._isFatalError(error)) {
      this._handleFatalError(error);
    }

    return this;
  }

  /**
   * Check if an error is recoverable
   */
  _isRecoverableError(error) {
    const errorMessage = error.message || '';
    const recoverablePatterns = [/network/i, /timeout/i, /disconnect/i];
    return recoverablePatterns.some(pattern => pattern.test(errorMessage));
  }

  /**
   * Handle recoverable errors with recovery logic
   */
  _handleRecoverableError(error, context) {
    this.errorCount++;
    this._addToHistory({
      type: 'recoverable',
      error: error.message,
      timestamp: Date.now(),
      context
    });

    if (!this.isRecovering && this.errorCount < 3) {
      this._attemptRecovery(context);
    } else {
      console.warn(`[Chess Analysis] ${context}: Stopping recovery attempts`);
      this.isRecovering = false;
      this.hasFatalError = true;
    }
  }

  /**
   * Handle fatal errors (don't recover)
   */
  _handleFatalError(error) {
    console.error(`[Chess Analysis] Fatal Error:`, error.message);
    this.hasFatalError = true;
    this.isRecovering = false;
  }

  /**
   * Attempt recovery from an error
   */
  _attemptRecovery(context) {
    if (this.isRecovering) return;

    this.isRecovering = true;
    console.log(`[Chess Analysis] Attempting recovery in ${context}...`);
    this._resetRecoveryState();
    
    if (typeof this.onRecover === 'function') {
      this.onRecover(context);
    }
  }

  /**
   * Reset recovery state
   */
  _resetRecoveryState() {
    this.isRecovering = false;
  }

  /**
   * Add error to history
   */
  _addToHistory(errorRecord) {
    this.errorHistory.unshift(errorRecord);
    if (this.errorHistory.length > this.maxHistorySize) {
      this.errorHistory.pop();
    }
  }

  /**
   * Get recent error history
   */
  getRecentErrors(limit = 5) {
    return this.errorHistory.slice(0, limit);
  }

  /**
   * Clear error history
   */
  clearHistory() {
    this.errorHistory = [];
    this.reset();
  }

  getState() {
    return {
      errorCount: this.errorCount,
      hasFatalError: this.hasFatalError,
      isRecovering: this.isRecovering
    };
  }
}

// Create default error handler instance
const errorHandler = new ErrorHandler();

// Export for browser usage
if (typeof window !== 'undefined') {
  window.CHESS_ANALYSIS_ERROR_HANDLER = errorHandler;
}

export default errorHandler;