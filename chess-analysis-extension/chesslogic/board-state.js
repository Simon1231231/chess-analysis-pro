/** Standard chess positions shared with the service worker. Never send page text to UCI. */
class BoardState {
  constructor() { this.reset(); }

  reset() {
    this.current = null;
    this.timeline = [];
  }

  static parse(fen) {
    if (typeof fen !== 'string' || fen.length > 110 ||
        !/^([prnbqkPRNBQK1-8]{1,8}\/){7}[prnbqkPRNBQK1-8]{1,8} [wb] (-|K?Q?k?q?) (-|[a-h][36]) \d{1,5} [1-9]\d{0,4}$/.test(fen)) return null;
    try {
      const game = new ChessRules(fen);
      const [placement, turn, rights, ep] = fen.split(' ');
      const pieces = game.board().flat().filter(Boolean);
      if (game.fen().split(' ')[0] !== placement || !rights) return null;
      for (const color of ['w','b']) {
        const side = pieces.filter(p => p.color === color);
        if (side.length > 16 || side.filter(p => p.type === 'p').length > 8) return null;
        const king = side.find(p => p.type === 'k');
        if (!king || (color !== turn && game.isAttacked(king.square, turn))) return null;
        const rank = color === 'w' ? '1' : '8';
        for (const [right, file] of [['k','h'],['q','a']]) {
          if (rights.includes(color === 'w' ? right.toUpperCase() : right)) {
            const rook = game.get(file + rank);
            if (king.square !== 'e' + rank || rook?.color !== color || rook.type !== 'r') return null;
          }
        }
      }
      if (ep !== '-') {
        const pawn = game.get(ep[0] + (turn === 'w' ? '5' : '4'));
        if (game.get(ep) || pawn?.type !== 'p' || pawn.color === turn) return null;
      }
      return game;
    } catch { return null; }
  }

  static validateRequest({fen,history}) {
    const end = BoardState.parse(fen);
    if (!end) throw Error('Invalid chess position');
    if (!history?.moves?.length) return {fen};
    if (!Array.isArray(history.moves) || history.moves.length > 512) throw Error('Invalid move list');
    const game = BoardState.parse(history.root);
    if (!game) throw Error('Invalid initial position');
    for (const move of history.moves) {
      if (typeof move !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) throw Error('Invalid move');
      game.move({from:move.slice(0,2), to:move.slice(2,4), promotion:move[4]});
    }
    if (game.fen() !== end.fen()) throw Error('Position and move list disagree');
    return {fen, history};
  }

  static placement(pieces) {
    const ranks = Array.from({length:8}, () => Array(8).fill('1'));
    for (const [square, piece] of pieces) {
      if (!/^[a-h][1-8]$/.test(square) || !/^[prnbqkPRNBQK]$/.test(piece)) return null;
      const row = ranks[8 - Number(square[1])], col = square.charCodeAt(0)-97;
      if (row[col] !== '1') return null;
      row[col] = piece;
    }
    return ranks.map(row => row.join('').replace(/1+/g, run => run.length)).join('/');
  }

  static snapshot(game, previous, move, fen = game.fen()) {
    const fields = fen.split(' ');
    // FEN records the target of every two-square pawn advance, even if uncapturable.
    if (move?.isBigPawn()) fields[3] = move.to[0] + (move.color === 'w' ? '3' : '6');
    const moves = move ? previous.history.moves.concat(move.lan) : [];
    const opening = openingNames[game.fen().split(' ').slice(0,4).join(' ')] || previous?.opening || '';
    return { fen:fields.join(' '), placement:fields[0], opening,
      approximate: previous?.approximate || false,
      history: moves.length > 512 ? {root:fields.join(' '), moves:[]}
        : {root:previous?.history.root || fields.join(' '), moves} };
  }

  remember(next) {
    if (!next) return null;
    if (this.current?.fen !== next.fen) {
      this.timeline.push(next);
      if (this.timeline.length > 120) this.timeline.shift();
    }
    this.current = next;
    return next;
  }

  replay(moves, placement, root) {
    if (!moves?.length || moves.length > 512) return null;
    const game = root ? BoardState.parse(root) : new ChessRules();
    if (!game) return null;
    let state = BoardState.snapshot(game);
    try {
      for (const san of moves) {
        const move = game.move(san);
        state = BoardState.snapshot(game, state, move);
      }
      if (state.placement === placement) return state;
    } catch { /* The page may be mid-animation or showing a variation. */ }
    return null;
  }

  // The opponent can reply before the first move's animation finishes.
  // Search only from changed source squares and accept a unique legal pair.
  recoverPair(placement) {
    const game = new ChessRules(this.current.fen);
    const target = BoardState.parse(`${placement} ${game.turn()} - - 0 1`);
    if (!target) return null;
    const left = game.board().flat().filter(p => p && target.get(p.square)?.color !== p.color);
    if (!left.some(p => p.color === 'w') || !left.some(p => p.color === 'b') || left.length > 6) return null;
    let match = null;
    for (const piece of left) {
      if (piece.color !== game.turn()) continue;
      for (const first of game.moves({square:piece.square,verbose:true})) {
        const to = target.get(first.to);
        if (!to && !first.isBigPawn()) continue;
        if (to?.color === first.color && to.type !== (first.promotion || first.piece)) continue;
        game.move(first);
        const replies = game.moves({verbose:true}).filter(m => m.after.split(' ')[0] === placement);
        for (const reply of replies) {
          if (match) return null;
          const middle = BoardState.snapshot(game, this.current, first);
          game.move(reply);
          match = BoardState.snapshot(game, middle, reply);
          game.undo();
        }
        game.undo();
      }
    }
    return match;
  }

  update({placement, fen, short, moves, root, turn, allowPartial = false}) {
    const exact = BoardState.parse(fen);
    if (!placement && exact) placement = fen.split(' ')[0];
    if (!placement) return null;
    if (!exact && short) turn = short.split(' ')[1];
    const explicit = exact && fen.startsWith(placement + ' ') ? exact : null;
    const agrees = state => state && (!turn || turn === state.fen.split(' ')[1])
      && (!explicit || new ChessRules(state.fen).fen() === explicit.fen());
    if (this.current?.placement === placement && agrees(this.current) &&
        !(moves?.length && this.current.history.moves.length !== moves.length) &&
        !(this.current.approximate && (explicit || moves?.length))) return this.current;

    if (this.current && this.current.placement !== placement) {
      const game = new ChessRules(this.current.fen);
      const next = game.moves({verbose:true}).find(m => m.after.split(' ')[0] === placement);
      if (next) {
        const played = game.move(next);
        const state = BoardState.snapshot(game, this.current, played);
        if (agrees(state) && !(state.approximate && explicit)) return this.remember(state);
      }
    }
    const start = new ChessRules();
    const replay = this.replay(moves, placement, root);
    if (agrees(replay)) return this.remember(replay);
    if (placement === start.fen().split(' ')[0] && (!explicit || explicit.fen() === start.fen()) && turn !== 'b') {
      this.reset();
      return this.remember(BoardState.snapshot(start));
    }
    // A page may be opened immediately after the first move.
    const first = start.moves({verbose:true}).find(m => m.after.split(' ')[0] === placement);
    if (first) {
      const initial = BoardState.snapshot(start);
      const state = BoardState.snapshot(start, initial, start.move(first));
      if (agrees(state)) return this.remember(state);
    }
    if (this.current?.placement === placement && agrees(this.current) && !this.current.approximate)
      return this.current;
    const old = this.timeline.findLast(s => s.placement === placement && agrees(s) && !s.approximate);
    if (old) return this.remember(old);
    if (explicit) return this.remember(BoardState.snapshot(explicit, null, null, fen));
    if (this.current && this.current.placement !== placement && !moves?.length) {
      const pair = this.recoverPair(placement);
      if (agrees(pair)) return this.remember(pair);
    }
    if (turn && allowPartial) {
      const partial = BoardState.parse(short ? short+' 0 1' : `${placement} ${turn} - - 0 1`);
      if (partial) return this.remember({...BoardState.snapshot(partial), approximate:true});
    }
    return null;
  }
}
globalThis.PositionRules = BoardState;
