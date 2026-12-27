/**
 * Debounce Utility for Chess Analysis Extension
 * Prevents excessive function calls by delaying execution until a timeout period has passed
 */

const debounce = (() => {
  /**
   * Create a debounced version of a function
   * @param {Function} func - Function to debounce
   * @param {number} wait - Waiting time in milliseconds
   * @param {boolean} immediate - Whether to execute immediately on first call (false by default)
   * @returns {Function} Debounced function
   */
  return function(func, wait = 350, immediate = false) {
    let timeoutId, context, args;
    const debounced = function(...values) {
      context = this;
      args = values;
      clearTimeout(timeoutId);
      const later = () => {
        timeoutId = null;
        if (!immediate) {
          func.apply(context, args);
        }
      };

      const callNow = immediate && !timeoutId;
      timeoutId = setTimeout(later, wait);

      if (callNow) {
        func.apply(context, args);
      }

      return this;
    };

    // Allow disabling debouncing for testing
    if (globalThis.CHESS_ANALYSIS_DISABLE_DEBOUNCE !== true) {
      debounced.cancel = () => {
        clearTimeout(timeoutId);
        timeoutId = null;
      };

      debounced.flush = () => {
        if (!timeoutId) return;
        clearTimeout(timeoutId);
        timeoutId = null;
        if (!immediate) {
          func.apply(context, args);
        }
      };

      return debounced;
    }

    // If disabled, just execute immediately
    return function(...a) { func.apply(this, a); };
  };
})();

// Export for browser usage
if (typeof window !== 'undefined') {
  window.CHESS_ANALYSIS_DEBOUNCE = debounce;
}

export default debounce;