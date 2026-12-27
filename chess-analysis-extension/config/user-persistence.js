/**
 * User Persistence Module for Chess Analysis Extension
 * Handles storing and retrieving user preferences from chrome.storage
 */

const storageKey = 'chessanalysis_settings_v1';

class UserPersistence {
  constructor() {
    this.defaultSettings = {
      depth: chessDefaults.engine.defaultDepth,
      threads: chessDefaults.engine.threads,
      hash: chessDefaults.engine.hashSize,
      pvmoves: chessDefaults.engine.pVMoves,
      multiPV: chessDefaults.engine.multiPV,
      opening: true,
      enabled: true,
      bestMove: true,
      progress: true,
      evalBar: true,
      showArrows: true,
      evalFormat: 'auto',
      theme: 'dark',
      hidePanel: false
    };

    this._storage = chrome.storage.local;
  }

  normalize(input = {}) {
    const settings = { ...this.defaultSettings };
    for (const key of Object.keys(settings)) {
      if (typeof input[key] === typeof settings[key]) settings[key] = input[key];
    }
    for (const [k, min, max] of [
      ['depth', 0, chessDefaults.engine.maxDepth], ['threads', 1, 32],
      ['hash', 64, 1024], ['multiPV', 1, 5], ['pvmoves', 1, 12]
    ]) {
      settings[k] = Number.isInteger(settings[k])
        ? Math.max(min, Math.min(max, settings[k])) : this.defaultSettings[k];
    }
    if (!['light', 'dark', 'auto'].includes(settings.theme)) settings.theme = 'dark';
    return settings;
  }

  /**
   * Store user preferences
   */
  async save(settings) {
    const mergedSettings = this.normalize({ ...await this.get(), ...settings });
    
    try {
      await this._storage.set({ [storageKey]: mergedSettings });
      return true;
    } catch (error) {
      console.error('[Chess Analysis] Failed to save preferences:', error);
      return false;
    }
  }

  /**
   * Get stored user preferences
   */
  async get() {
    try {
      const result = await this._storage.get([storageKey, 'stockfishDepth', 'stockfishThreads',
        'stockfishHash', 'arrowsEnabled', 'bestMoveHighlight', 'progressBarVisible', 'evalBarVisible', 'theme']);
      return this.normalize(result[storageKey] || {
        depth: result.stockfishDepth, threads: result.stockfishThreads, hash: result.stockfishHash,
        showArrows: result.arrowsEnabled, bestMove: result.bestMoveHighlight,
        progress: result.progressBarVisible, evalBar: result.evalBarVisible, theme: result.theme
      });
    } catch (error) {
      console.error('[Chess Analysis] Failed to load preferences:', error);
      return this.defaultSettings;
    }
  }

  /**
   * Get a specific preference value
   */
  async getSetting(key, defaultValue = undefined) {
    try {
      return (await this.get())[key] ?? defaultValue;
    } catch (error) {
      console.error('[Chess Analysis] Failed to get setting:', error);
      return defaultValue;
    }
  }

  /**
   * Set a specific preference value
   */
  async setSetting(key, value) {
    try {
      return await this.save({ [key]: value });
    } catch (error) {
      console.error('[Chess Analysis] Failed to set setting:', error);
      return false;
    }
  }

  /**
   * Reset all preferences to defaults
   */
  async reset() {
    try {
      await this._storage.remove([storageKey, 'stockfishDepth', 'stockfishThreads', 'stockfishHash',
        'arrowsEnabled', 'bestMoveHighlight', 'progressBarVisible', 'evalBarVisible', 'theme']);
      return true;
    } catch (error) {
      console.error('[Chess Analysis] Failed to reset settings:', error);
      return false;
    }
  }

  /**
   * Get all stored settings
   */
  async getAll() {
    try {
      return await this.get();
    } catch (error) {
      console.error('[Chess Analysis] Failed to get all settings:', error);
      return this.defaultSettings;
    }
  }

  /**
   * Clear all stored data for this extension
   */
  async clear() {
    try {
      await this._storage.remove([storageKey, 'stockfishDepth', 'stockfishThreads', 'stockfishHash',
        'arrowsEnabled', 'bestMoveHighlight', 'progressBarVisible', 'evalBarVisible', 'theme']);
      return true;
    } catch (error) {
      console.error('[Chess Analysis] Failed to clear settings:', error);
      return false;
    }
  }
}

globalThis.chessPreferences = new UserPersistence();