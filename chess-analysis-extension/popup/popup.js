/**
 * Chess Analysis Pro - Popup Logic
 */

import searchOptions from '../config/search-options.js';

(async () => {
  // DOM Elements
  const settingsToggle = document.getElementById('settingsToggle');
  const searchPanel = document.getElementById('searchPanel');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const depthRange = document.getElementById('depthRange');
  const threadsRange = document.getElementById('threadsRange');
  const hashRange = document.getElementById('hashRange');
  const depthValue = document.getElementById('depthValue');
  const threadsValue = document.getElementById('threadsValue');
  const hashValue = document.getElementById('hashValue');
  const arrowsToggle = document.getElementById('arrowsToggle');
  const bestMoveToggle = document.getElementById('bestMoveToggle');
  const progressToggle = document.getElementById('progressToggle');
  const evalBarToggle = document.getElementById('evalBarToggle');
  const themeSelect = document.getElementById('themeSelect');
  
  // State
  let currentSettings = {};
  const byId = id => document.getElementById(id);
  const multiPV = byId('multiPVRange'), pvMoves = byId('pvMovesRange');
  const openingToggle = byId('openingToggle'), panelToggle = byId('panelToggle');
  async function updateStatus() {
    const state = await chrome.runtime.sendMessage({type:'get_state'});
    byId('statusIndicator').textContent = !currentSettings.enabled ? 'Analysis paused' :
      state.searching ? '● Stockfish 19 searching' : state.stockfishRunning ? '● Stockfish 19 ready' : 'Engine idle';
    byId('statusText').textContent = 'Use on permitted analysis boards only. Max searches continuously until paused.';
    byId('enabledToggle').textContent = currentSettings.enabled ? 'Pause analysis' : 'Resume analysis';
  }

  // Initialize popup
  async function initPopup() {
    await loadSettings();
    setupEventListeners();
    updateDepthDisplay();
    updateThreadsDisplay();
    updateHashDisplay();
    
    await updateStatus();
  }

  // Load settings from storage
  async function loadSettings() {
    try {
      currentSettings = await chessPreferences.get();
      multiPV.value = currentSettings.multiPV;
      pvMoves.value = currentSettings.pvmoves;
      panelToggle.checked = !currentSettings.hidePanel;
      openingToggle.checked = currentSettings.opening;
      depthRange.value = currentSettings.depth;
      threadsRange.value = currentSettings.threads;
      hashRange.value = currentSettings.hash;
      arrowsToggle.checked = currentSettings.showArrows;
      bestMoveToggle.checked = currentSettings.bestMove;
      progressToggle.checked = currentSettings.progress;
      evalBarToggle.checked = currentSettings.evalBar;
      themeSelect.value = currentSettings.theme || 'dark';
      setSliderValues(currentSettings.depth,currentSettings.threads,currentSettings.hash);
      updateOtherValues();

    } catch (error) {
      console.error('[Popup] Error loading settings:', error);
    }
  }

  // Setup event listeners
  function setupEventListeners() {
    settingsToggle.addEventListener('click', () => {
      searchPanel.classList.toggle('hidden');
      byId('infoPanel').classList.toggle('hidden');
    });

    saveSettingsBtn.addEventListener('click', async () => {
      const newSettings = {
        depth: parseInt(depthRange.value),
        threads: parseInt(threadsRange.value),
        hash: parseInt(hashRange.value),
        showArrows: arrowsToggle.checked,
        opening: openingToggle.checked,
        hidePanel: !panelToggle.checked,
        multiPV: Number(multiPV.value),
        pvmoves: Number(pvMoves.value),
        bestMove: bestMoveToggle.checked,
        progress: progressToggle.checked,
        evalBar: evalBarToggle.checked,
        theme: themeSelect.value
      };
      if (await saveSettings(newSettings)) window.close();
    });

    byId('closeInfoBtn').addEventListener('click', () => settingsToggle.click());
    byId('enabledToggle').addEventListener('click',async () => {
      if (await chessPreferences.setSetting('enabled',!currentSettings.enabled)) {
        currentSettings.enabled = !currentSettings.enabled;
        await updateStatus();
      } else showNotification('Could not update analysis','error');
    });
    byId('restartBtn').addEventListener('click',async () => {
      await chrome.runtime.sendMessage({type:'restart'});
      await updateStatus();
    });
    clearCacheBtn.addEventListener('click', async () => {
      if (await chessPreferences.reset()) {
        await loadSettings();
        await updateStatus();
        showNotification('Defaults restored','info');
      }
    });

    searchPanel.addEventListener('input',markPreset);
    depthRange.addEventListener('input',updateDepthDisplay);
    threadsRange.addEventListener('input',updateThreadsDisplay);
    hashRange.addEventListener('input',updateHashDisplay);
    multiPV.addEventListener('input',updateOtherValues);
    pvMoves.addEventListener('input',updateOtherValues);

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const preset = searchOptions[e.currentTarget.dataset.preset];
        multiPV.value = preset.multiPV;
        if (preset.opening) openingToggle.checked = true;
        updateOtherValues();
        setSliderValues(preset.depth, preset.threads, preset.hash);
      });
    });

  }

  function markPreset() {
    for (const btn of document.querySelectorAll('.preset-btn')) {
      const p = searchOptions[btn.dataset.preset];
      const active = Number(depthRange.value) === p.depth && Number(hashRange.value) === p.hash &&
        Number(threadsRange.value) === p.threads && Number(multiPV.value) === p.multiPV &&
        (!p.opening || openingToggle.checked);
      btn.classList.toggle('btn-primary',active);
      btn.setAttribute('aria-pressed',String(active));
    }
  }

  function updateOtherValues() {
    byId('multiPVValue').textContent = multiPV.value;
    byId('pvMovesValue').textContent = pvMoves.value;
  }
  function updateDepthDisplay() { if (depthValue) depthValue.textContent = depthRange.value === '0' ? 'Continuous' : depthRange.value; }
  function updateThreadsDisplay() { if (threadsValue) threadsValue.textContent = threadsRange.value; }
  function updateHashDisplay() { if (hashValue) hashValue.textContent = hashRange.value; }

  function setSliderValues(depth, threads, hash) {
    depthRange.value = depth;
    threadsRange.value = threads;
    hashRange.value = hash;
    markPreset();
    updateDepthDisplay();
    updateThreadsDisplay();
    updateHashDisplay();
  }

  async function saveSettings(settings) {
    try {
      if (!await chessPreferences.save(settings)) throw Error('Storage write failed');
      return true;
    } catch (error) {
      console.error('[Popup] Error saving settings:', error);
      showNotification('Failed to save settings', 'error');
    }
  }

  function showNotification(message, type = 'info') {
    try {
      let icon = 'ℹ️', color = '#60a5fa';
      if (type === 'success') { icon = '✅'; color = '#4ade80'; }
      else if (type === 'error') { icon = '❌'; color = '#f87171'; }

      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
        background: rgba(30, 41, 59, 0.98); border: 1px solid ${color};
        color: white; padding: 12px 20px; border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3); font-size: 13px; z-index: 9999;
      `;

      notification.textContent = `${icon} ${message}`;
      
      document.body.appendChild(notification);
      
      setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 300);
      }, 3000);
    } catch (error) {
      console.error('[Popup] Error showing notification:', error);
    }
  }

  // Initialize when popup is opened
  document.addEventListener('DOMContentLoaded', initPopup);
})();