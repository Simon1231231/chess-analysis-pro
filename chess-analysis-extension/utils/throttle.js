/**
 * Throttle Utility for Chess Analysis Extension
 * Limits the rate at which a function can be called
 */

const throttle = (() => {
  /**
   * Create a throttled version of a function
   * @param {Function} func - Function to throttle
   * @param {number} limit - Maximum calls within interval in milliseconds
   * @returns {Function} Throttled function
   */
  return function(func, limit = 350) {
    let lastCallTime = 0;
    const wait = limit;

    const throttled = function(...args) {
      if (globalThis.CHESS_ANALYSIS_DISABLE_THROTTLE) return func.apply(this, args);
      if (lastCallTime + wait <= Date.now()) {
        lastCallTime = Date.now();
        
        // Allow disabling throttling for testing
        if (globalThis.CHESS_ANALYSIS_DISABLE_THROTTLE !== true) {
          return func.apply(this, args);
        }
        return undefined;
      }
      
      return this;
    };

    // Set metadata on the function
    throttled.__func__ = func;
    throttled.__wait__ = wait;

    // Allow disabling throttling
    if (globalThis.CHESS_ANALYSIS_DISABLE_THROTTLE !== true) {
      throttled.cancel = () => {
        lastCallTime = 0; // Reset to call immediately
      };
    }

    return throttled;
  };
})();

// Export for browser usage
if (typeof window !== 'undefined') {
  window.CHESS_ANALYSIS_THROTTLE = throttle;
}

export default throttle;