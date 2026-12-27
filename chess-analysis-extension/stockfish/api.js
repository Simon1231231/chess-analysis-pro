/**
 * Stockfish API Wrapper for Chess Analysis Extension
 * Provides an interface to communicate with Stockfish engine via UCI protocol
 */

class StockfishAPI {
  constructor(options = {}) {
    this.options = options || {};
    
    // Default configuration
    this.config = {
      maxDepth: 40,
      depth: 15,
      threads: 10,
      hashSize: 512,
      pVMoves: 6,
      multiPV: 1
    };

    // Event listeners
    this.onBestMove = null;
    this.onInfo = null;
    this.onEval = null;
    this.onUCI_LimitReached = null;
    
    // State tracking
    this._positionSet = false;
    this._evaluated = false;
    this._currentPvMoves = [];
    this._currentPositionFen = '';
  }

  /**
   * Set UCI options for engine behavior
   */
  setOptions() {
    const key = [this.config.threads, this.config.hashSize, this.config.multiPV].join('/');
    if (key === this._configured) return;
    this.sendCommand(`setoption name Threads value ${this.config.threads}`);
    this.sendCommand(`setoption name Hash value ${this.config.hashSize}`);
    this.sendCommand(`setoption name MultiPV value ${this.config.multiPV}`);
    this.sendCommand('setoption name Skill Level value 20');
    this.sendCommand('setoption name UCI_LimitStrength value false');
    this.sendCommand('setoption name UCI_ShowWDL value true');
    this._configured = key;
  }

  /**
   * Send UCI command to engine
   */
  sendCommand(command) {
    this.options.send({ command: command.trim() });
  }

  /**
   * Set new game position
   */
  setPosition(fen, history) {
    this._positionSet = false;
    this._evaluated = false;
    
    // Clear any previous PV moves
    this._currentPvMoves = [];
    this._currentPositionFen = fen || '';

    // Send position command
    const position = history?.moves.length
      ? `${history.root} moves ${history.moves.join(' ')}` : fen;
    this.sendCommand(`position fen ${position}`);
    this._positionSet = true;
  }

  /** Start position evaluation */
  startEvaluation() {
    this._lines = new Map();
    this._evaluated = true;
    const goOptions = this.config.depth ? `depth ${this.config.depth}` : 'infinite';
    this.sendCommand(`go ${goOptions}`);
  }

  /**
   * Get current PV moves
   */
  getPVMoves() {
    const pvString = this._currentPvMoves.join(' ');
    
    return Promise.resolve(pvString);
  }

  /**
   * Reset evaluation (re-evaluate current position)
   */
  reset() {
    this._evaluated = false;
    this._currentPvMoves = [];
    return Promise.resolve({ status: 'reset' });
  }

  /**
   * Stop evaluation
   */
  stopEvaluation() {
    if (this._positionSet && this._evaluated) {
      this.sendCommand('stop');
      return;
    }
    return Promise.resolve({ status: 'not_evaluating' });
  }

  /**
   * Update configuration
   */
  updateConfig(config) {
    Object.assign(this.config, config);
    
    // Reset if needed
    if (this._evaluated) {
      this.stopEvaluation();
    }
    
    return Promise.resolve({ status: 'updated', config });
  }

  /**
   * Get current configuration
   */
  getConfig() {
    return { ...this.config };
  }

  /** Scores and WDL are relative to the side to move. Present everything from White's side. */
  _handleResponse(line) {
    if (line.startsWith('bestmove ')) {
      this._evaluated = false;
      const best = line.split(' ')[1];
      this.onBestMove?.(best === '(none)' || best === '0000' ? null : best);
      return;
    }
    const match = /^info depth (\d+).*?score (cp|mate) (-?\d+)\b/.exec(line);
    if (!match || /\b(upperbound|lowerbound)\b/.test(line)) return;
    const [, depth, kind, value] = match;
    const sign = this._currentPositionFen.split(' ')[1] === 'w' ? 1 : -1;
    const score = sign * Number(value);
    const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] || 1);
    const pv = line.split(' pv ')[1]?.trim().split(/\s+/).slice(0, this.config.pVMoves) || [];
    const wdl = line.match(/\bwdl (\d+) (\d+) (\d+)/);
    let whiteShare = null;
    if (kind === 'mate') whiteShare = (score > 0 || (score === 0 && sign < 0)) ? 100 : 0;
    else if (wdl) whiteShare = (Number(wdl[sign === 1 ? 1 : 3]) + Number(wdl[2]) / 2) / 10;
    const entry = { rank, depth: Number(depth), kind, score, whiteShare, pv,
      nps: Number(line.match(/\bnps (\d+)/)?.[1] || 0) };
    if (rank === 1) this._currentPvMoves = pv;
    this._lines.set(rank, entry);
    // Publish complete iterations only. Mixing two depths can duplicate candidates.
    const lines = [...this._lines.values()].sort((a,b) => a.rank-b.rank);
    if (lines.every(item => item.depth === entry.depth) && lines.length === this.config.multiPV) {
      this.onInfo?.(lines);
    }
  }

  finalLines(best) {
    const lines = [...this._lines.values()].sort((a,b) => a.rank-b.rank);
    if (!best) return lines.filter(item => !item.pv.length).slice(0,1);
    const chosen = lines.find(item => item.pv[0] === best);
    if (!chosen) return [{pv:[best], depth:0, whiteShare:null}];
    return [chosen, ...lines.filter(item => item !== chosen && item.depth === chosen.depth)];
  }
}

export default StockfishAPI;
