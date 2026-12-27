/**
 * Content Script for Chess Analysis Extension
 * Board state extraction, event handling, and UI injection
 */

const extensionName = 'Chess Analysis';
const version = chrome.runtime.getManifest().version;

// DOM references
let boardElement = null;
let overlayElement = null;

// State
let isInitialized = false;
let evaluationResult = null;
let settings, panel, position, port, retryTimer;
let requestId = 0, reconnects = 0;
const arrows = new ArrowRenderer();
const detector = new BoardDetector({
  onBoardDetected: changeBoard,
  onLayout: () => arrows.layout?.(),
  onInvalidated: cleanup
});
const events = new PositionEventHandler({
  detector,
  onCancel: cancel,
  onMetadata: state => {
    position = state;
    updateOverlay(evaluationResult || {status:'Evaluating position…'});
  },
  onMissing: state => {
    position = null;
    evaluationResult = null;
    arrows.clear();
    updateOverlay({unknown:!!state.placement, status:state.placement ? 'History unavailable. Choose a side or enter the full FEN.' : 'Board unreadable. Checking for changes automatically…'});
  },
  onLayout: state => {
    if (arrows.orientation === state.orientation) return;
    arrows.orientation = state.orientation;
    if (evaluationResult) renderArrows();
  }
});
events.onPositionChange = handlePositionChange;
events.onEvaluationComplete = result => updateOverlay(result);

/**
 * Initialize content script
 */
async function init() {
  
  if (document.readyState === 'loading') {
    await new Promise(resolve => window.addEventListener('DOMContentLoaded', resolve));
  }

  try {
    if (isInitialized) return;
    settings = await chessPreferences.get();
    chrome.storage.onChanged.addListener(settingsChanged);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('resize', fitPanel);
    if (settings.enabled && !document.hidden) events.init();
    isInitialized = true;
    return true;
  } catch (error) {
    console.error('[ContentScript] Initialization failed:', error);
    return false;
  }
}

function fitPanel() {
  if (!overlayElement || overlayElement.hidden) return;
  const r = overlayElement.getBoundingClientRect();
  if (r.right > innerWidth || r.bottom > innerHeight) panel.place(r.left,r.top);
}

function changeBoard(board, rebind = false) {
  if (rebind && overlayElement?.isConnected) {
    boardElement = board;
    arrows.init(board);
    if (evaluationResult) renderArrows();
    return;
  }
  events.cancel();
  position = evaluationResult = null;
  arrows.cleanup();
  overlayElement?.remove();
  panel = overlayElement = null;
  boardElement = board;
  if (!boardElement) return;

  // Create overlay
  overlayElement = document.createElement('div');
  overlayElement.setAttribute('id', 'chess-analysis-overlay');
  overlayElement.className = 'chess-analysis-panel';
  document.body.appendChild(overlayElement);
  panel = new AnalysisPanel(overlayElement,{supplyTurn:turn => detector.supplyTurn(turn),supply:fen => detector.supplyPosition(fen), retry:refresh});
  panel.title.textContent = extensionName+' · Stockfish 19';
  updateOverlay({status:'Reading position…'});
  arrows.init(boardElement);
}

function connect() {
  if (port) return;
  const client = port = chrome.runtime.connect({name:'analysis'});
  client.onMessage.addListener(message => {
    if (client !== port) return;
    if (message.type === 'refresh') return refresh();
    if (message.id !== requestId || !position) return;
    if (message.type === 'retry') return updateOverlay({status:'Reconnecting to Stockfish…'});
    if (message.type === 'error') {
      evaluationResult = null;
      arrows.clear();
      events._onEvaluationComplete({status:message.error,failed:true});
      return;
    }
    reconnects = 0;
    evaluationResult = message;
    if (message.type === 'complete') events._onEvaluationComplete(message);
    else updateOverlay(message);
    renderArrows();
  });
  client.onDisconnect.addListener(() => {
    const reason = chrome.runtime.lastError?.message;
    if (client !== port) return;
    port = null;
    if (!events.getState().isProcessing || !position) return;
    if (++reconnects <= 2) retryTimer = setTimeout(refresh,500);
    else events._onEvaluationComplete({status:reason || 'Worker disconnected',failed:true});
  });
}

function cancel() {
  requestId++;
  clearTimeout(retryTimer);
  try { port?.postMessage({type:'cancel'}); } catch { port = null; }
}

/** Handle board change event */
function handlePositionChange(next) {
  position = next;
  evaluationResult = null;
  clearTimeout(retryTimer);
  arrows.clear();
  updateOverlay({status:'Evaluating position…'});
  try {
    connect();
    port.postMessage({type:'analyse', id:++requestId, fen:position.fen, history:position.history, settings});
  } catch (error) {
    events._onEvaluationComplete({status:error.message,failed:true});
  }
}

function refresh() {
  if (!position || document.hidden) return;
  events.cancel();
  events._processPossiblePositionChange(position);
}

/** Update overlay UI */
function updateOverlay(state) {
  if (!overlayElement) return;
  const turn = position?.fen.split(' ')[1] === 'w' ? 'White' : 'Black';
  const status = state.status || (state.type==='complete'
    ? (state.best ? turn+' to move' : new ChessRules(position.fen).isCheckmate() ? 'Checkmate' : 'Stalemate')
    : turn+' to move · searching…');
  if (status === 'Stalemate' && state.lines?.[0]) state.lines[0].whiteShare = 50;
  panel.display(settings,position,{...state,status});
  if (state.lines) renderEvaluationResult(state);
  fitPanel();
}

/** Render evaluation result */
function renderEvaluationResult(result) {
  result.lines.forEach((line,index) => {
    if (!line.pv.length) return;
    const game = new ChessRules(position.fen);
    const moves = [];
    for (const move of line.pv) {
      try { moves.push(formatMove(game.move(move))); } catch { break; }
    }
    const row = panel.add(panel.lines,'div','stat');
    panel.add(row,'span','stat__value',AnalysisPanel.score(line));
    panel.add(row,'span','variation',moves.join('  '));
    if (index===0 && settings.bestMove) row.classList.add('best');
  });
}

/** Format move notation */
function formatMove(move) {
  if (move.san) return move.san;
  let notation = '';
  if (move.piece && ['p', 'k', 'q', 'r', 'b', 'n'].includes(move.piece)) {
    const pieceMap = { p: '', k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N' };
    notation += pieceMap[move.piece];
  }
  notation += (move.column || '') + (move.row || '');
  return notation;
}

function renderArrows() {
  arrows.config.showCandidateArrows = settings.showArrows;
  arrows.config.highlightBestMove = settings.bestMove;
  arrows.renderArrows(evaluationResult?.lines.map(line => line.pv[0]).filter(Boolean) || []);
}

async function settingsChanged(changes, area) {
  if (area !== 'local' || !changes.chessanalysis_settings_v1) return;
  const before = settings;
  settings = await chessPreferences.get();
  if (before.enabled !== settings.enabled) return visibility();
  if (!panel) return;
  if (position && ['depth','threads','hash','multiPV','pvmoves'].some(k => settings[k] !== before[k])) return refresh();
  if (evaluationResult) { updateOverlay(evaluationResult); renderArrows(); }
  else {
    overlayElement.hidden = settings.hidePanel;
    panel.opening.textContent = settings.opening ? position?.opening || '' : '';
  }
}

function visibility() {
  if (settings.enabled && !document.hidden) {
    events.init();
  } else {
    events.cleanup();
    changeBoard(null);
    // Recreate the UI on resume but retain legal history for this board.
    detector.board = undefined;
    port?.disconnect();
    port = null;
  }
}

/** Cleanup */
function cleanup() {
  events.cleanup();
  detector.board = undefined;
  clearTimeout(retryTimer);
  changeBoard(null);
  port?.disconnect();
  port = null;
  try { chrome.storage.onChanged.removeListener(settingsChanged); } catch {}
  window.removeEventListener('resize',fitPanel);
  document.removeEventListener('visibilitychange',visibility);
  isInitialized = false;
}

init().catch(console.error);
window.addEventListener('pagehide',cleanup);
window.addEventListener('pageshow', event => { if (event.persisted) init().catch(console.error); });

// Export for other modules
window.ChessAnalysis = { version, init, cleanup };
