/**
 * Search Options Presets for Chess Analysis Extension
 * Contains predefined search configurations for different use cases
 */

const searchOptions = {
  /**
   * Fast analysis - Quick but less accurate
   */
  fast: {
    depth: 10,
    threads: 6,
    hash: 256,
    multiPV: 1
  },

  /**
   * Balanced analysis - Good quality and speed
   */
  balanced: {
    depth: 15,
    threads: 10,
    hash: 512,
    multiPV: 1
  },

  /**
   * High-quality analysis - Deep search with more threads
   */
  highQuality: {
    depth: 25,
    threads: 10,
    hash: 512,
    multiPV: 1
  },

  /**
   * Max quality - Full engine power
   */
  maximum: {
    depth: 0, // go infinite until cancelled
    opening: true,
    threads: 10,
    hash: 512,
    multiPV: 1
  },

  /**
   * Opening analysis - Very deep at root but less in endgame
   */
  openingAnalysis: {
    depth: 30,
    threads: 10,
    hash: 512,
    multiPV: 2
  },

  /**
   * Tactical analysis - Shallow but many lines
   */
  tactical: {
    depth: 12,
    threads: 8,
    hash: 384,
    multiPV: 3
  },

  /**
   * Quick check - Instant feedback
   */
  quickCheck: {
    depth: 5,
    threads: 6,
    hash: 128,
    multiPV: 1
  }
};

export default searchOptions;