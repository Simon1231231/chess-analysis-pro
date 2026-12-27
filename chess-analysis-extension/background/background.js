/** Background Service Worker for Chess Analysis Extension - Stockfish Integration */

import '../config/default-settings.js';
import '../config/user-persistence.js';
import '../chesslogic/chess.js';
import '../chesslogic/board-state.js';
import { EngineSession } from './engine-session.js';

// State tracking
let lastActivityTime = Date.now();
const sessions = new Set();

/** Initialize background service worker */
async function initialize() {
  
  async function loadSettings() {
    return chessPreferences.get();
  }

  function setupMessageHandlers() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      switch (message.type) {
        case 'load_settings':
          loadSettings().then(settings => sendResponse({ success: true, settings }));
          return true;

        case 'restart':
          for (const session of sessions) {
            session.release();
            if (session.pending) session.start();
            else session.client.postMessage({ type:'refresh' });
          }
          sendResponse({ success: true });
          return true;

        case 'get_state': {
          const stockfishRunning = [...sessions].some(s => s.port && s.identified);
          const searching = [...sessions].some(s => s.phase === 'search');
          sendResponse({ stockfishRunning, searching, lastActivityTime, idleTime: Date.now() - lastActivityTime });
          break;
        }
        default:
          sendResponse({ error: 'Unknown message type' });
      }
    });
  }
  
  function setupEventListeners() {
    chrome.runtime.onSuspend.addListener(() => {
      for (const session of sessions) session.close();
    });
  }
  
  setupMessageHandlers();
  setupEventListeners();
  chrome.runtime.onConnect.addListener(client => {
    if (client.name !== 'analysis' || !client.sender.tab ||
        !/^https:\/\/(www\.chess\.com|chess\.com|lichess\.org)\//.test(client.sender.url)) {
      client.disconnect();
      return;
    }
    const session = new EngineSession(client, getStockfishPort);
    sessions.add(session);
    client.onDisconnect.addListener(() => {
      session.close();
      sessions.delete(session);
    });
    client.onMessage.addListener(message => {
      lastActivityTime = Date.now();
      try {
        if (message.type === 'cancel') return session.cancel();
        if (message.type !== 'analyse' || !Number.isSafeInteger(message.id)) throw Error('Invalid request');
        const settings = chessPreferences.normalize(message.settings);
        const position = PositionRules.validateRequest(message);
        // Infinite searches need a finite exit on terminal positions. A MultiPV
        // iteration can only contain as many lines as there are legal moves.
        const count = new ChessRules(position.fen).moves().length;
        if (!count) settings.depth = 1;
        settings.multiPV = Math.min(settings.multiPV, Math.max(1,count));
        session.request({ id:message.id, ...position, config:{
          threads:settings.threads, hashSize:settings.hash, depth:settings.depth,
          multiPV:settings.multiPV, pVMoves:settings.pvmoves
        }});
      } catch (error) {
        session.cancel();
        client.postMessage({type:'error',id:message.id,error:error.message});
      }
    });
  });
}

/** Get Stockfish port connection */
function getStockfishPort() {
  return chrome.runtime.connectNative('com.chessanalysis.stockfish');
}

// Register listeners synchronously on every MV3 worker wake.
initialize().catch(console.error);
