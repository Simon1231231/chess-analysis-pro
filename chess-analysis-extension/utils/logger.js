/**
 * Logger Utility for Chess Analysis Extension
 * Provides console output with color-coded messages for different log levels
 */

const logger = {
  /**
   * Console colors for terminal output
   */
  colors: {
    reset: '\x1b[0m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[97m'
  },

  /**
   * Log levels for different message types
   */
  levels: {
    error: 'ERROR',
    warning: 'WARNING',
    info: 'INFO',
    debug: 'DEBUG',
    trace: 'TRACE'
  },

  /**
   * Current logging level (filter lower level messages)
   */
  level: 'info',

  /**
   * Log message with timestamp and level prefix
   * @param {string} level - Log level (error, warning, info, debug, trace)
   * @param {string} message - Message to log
   * @param {...*} args - Additional arguments for formatting
   */
  log(level, message, ...args) {
    if (!this._enabled()) return;

    const timestamp = new Date().toISOString();
    const formattedMessage = typeof message === 'string' ? message : JSON.stringify(message);
    const prefix = `[${timestamp}] [${logger.levels[level]}]`;
    
    console.log(`${prefix} ${formattedMessage}`, ...args);
  },

  /**
   * Log error messages in red
   */
  error(message, ...args) {
    this.log('error', message, ...args);
  },

  /**
   * Log warning messages in yellow
   */
  warn(message, ...args) {
    this.log('warning', message, ...args);
  },

  /**
   * Log informational messages in blue
   */
  info(message, ...args) {
    this.log('info', message, ...args);
  },

  /**
   * Log debug messages (default disabled in production)
   */
  debug(message, ...args) {
    if (this._enabled()) {
      this.log('debug', message, ...args);
    }
  },

  /**
   * Enable/disable logging
   */
  setEnabled(enabled) {
    this.enabled = enabled;
  },

  _enabled() {
    return this.enabled !== false && !globalThis.CHESS_ANALYSIS_DISABLE_LOGS;
  },

  /**
   * Flush all logs (for testing)
   */
  flush() {
    // In a real extension, this could store logs somewhere
    // For now, just clear any buffered logs
    console.clear();
  }
};

// Export for browser usage
if (typeof window !== 'undefined') {
  window.CHESS_ANALYSIS_LOGGER = logger;
}

export default logger;