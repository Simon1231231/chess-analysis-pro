import StockfishAPI from '../stockfish/api.js';

export class EngineSession {
  constructor(client, connect) {
    this.client = client;
    this.connect = connect;
    this.phase = 'idle';
    this.retries = 0;
  }

  publish(message) {
    if (!this.pending || this.closed) return;
    try { this.client.postMessage({id:this.pending.id, ...message}); }
    catch { this.close(); }
  }

  request(job) {
    this.pending = job;
    this.retries = 0;
    clearTimeout(this.idle);
    clearTimeout(this.retry);
    if (!this.port) this.start();
    else if (this.phase === 'search') this.stop();
    else if (this.phase === 'idle') this.configure();
    // Otherwise readyok or the stopped search's bestmove will drain the queue.
  }

  start() {
    if (!this.pending || this.closed) return;
    try {
      const port = this.port = this.connect();
      this.phase = 'uci';
      this.identified = false;
      this.api = new StockfishAPI({send: payload => port.postMessage(payload)});
      this.api.onInfo = lines => this.publish({type:'analysis', lines});
      this.api.onBestMove = best => {
        if (this.phase === 'search') {
          this.publish({type:'complete', lines:this.api.finalLines(best), best});
          this.pending = null;
        }
        this.phase = 'idle';
        clearTimeout(this.watchdog);
        if (this.pending) this.configure();
        else this.idle = setTimeout(() => this.release(), 30000);
      };
      port.onMessage.addListener(msg => {
        if (port !== this.port) return;
        try {
          if (msg.error) throw Error(msg.error);
          this.receive(msg.line);
        } catch (error) { this.fail(error.message); }
      });
      port.onDisconnect.addListener(() => {
        const error = chrome.runtime.lastError?.message;
        if (port === this.port) this.fail(error || 'Native host disconnected');
      });
      this.api.sendCommand('uci');
      this.arm();
    } catch (error) { this.fail(error.message); }
  }

  arm() {
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      if (this.phase === 'search' && !this.probing) {
        this.probing = true;
        try { this.api.sendCommand('isready'); this.arm(); }
        catch (error) { this.fail(error.message); }
      } else this.fail('Stockfish response timed out');
    }, 12000);
  }

  configure() {
    if (!this.pending) { this.release(); return; }
    this.phase = 'ready';
    this.config = this.pending.config;
    this.api.updateConfig(this.config);
    this.api.setOptions();
    this.api.sendCommand('isready');
    this.arm();
  }

  receive(line) {
    if (this.phase === 'uci') {
      if (line === 'id name Stockfish 19') this.identified = true;
      if (line === 'uciok') {
        if (!this.identified) throw Error('Expected Stockfish 19');
        this.configure();
      }
    } else if (this.phase === 'ready' && line === 'readyok') {
      if (this.config !== this.pending?.config) return this.configure();
      this.phase = 'search';
      this.probing = false;
      this.api.setPosition(this.pending.fen, this.pending.history);
      this.api.startEvaluation();
      this.arm();
    } else if (this.phase === 'search') {
      if (line === 'readyok') this.probing = false;
      this.api._handleResponse(line);
    } else if (this.phase === 'stopping' && line.startsWith('bestmove ')) {
      this.api._handleResponse(line);
    }
  }

  stop() {
    this.phase = 'stopping';
    this.api.stopEvaluation();
    this.arm();
  }

  cancel() {
    this.pending = null;
    clearTimeout(this.retry);
    if (this.phase === 'search') this.stop();
    else if (this.phase !== 'stopping') this.release();
  }

  release() {
    clearTimeout(this.retry);
    clearTimeout(this.watchdog);
    clearTimeout(this.idle);
    const port = this.port;
    this.port = null;
    this.phase = 'idle';
    port?.disconnect();
  }

  fail(error) {
    this.release();
    if (!this.pending || this.closed) return;
    if (++this.retries <= 2) {
      this.publish({type:'retry',error});
      this.retry = setTimeout(() => this.start(), 400*this.retries);
    } else {
      this.publish({type:'error',error});
      this.pending = null;
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    this.pending = null;
    this.release();
  }
}
