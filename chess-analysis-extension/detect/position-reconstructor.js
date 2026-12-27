/** Board-specific DOM adapters. All coordinates are relative to the playing surface. */
class PositionReconstructor {
  static orientation(board) {
    for (let node = board; node; node = node.parentElement) {
      const explicit = node.dataset.orientation || node.getAttribute('orientation');
      if (['black','white'].includes(explicit)) return explicit;
      if (node.matches('.flipped,.orientation-black,.board-flipped,[data-flipped="true"],[flipped]:not([flipped="false"])')) return 'black';
      if (node.matches('.orientation-white,[data-flipped="false"]')) return 'white';
    }
    const files = [...board.querySelectorAll('text,.coordinate')].filter(el => /^[ah]$/i.test(el.textContent.trim()));
    if (files.length) {
      const file = files[0], r = file.getBoundingClientRect(), b = board.getBoundingClientRect();
      if (r.width) return ((r.left < b.left+b.width/2) === (file.textContent.trim() === 'a')) ? 'white' : 'black';
    }
    return 'white';
  }

  static square(node, rect, orientation) {
    const square = node.className.match?.(/\bsquare-([1-8])([1-8])\b/);
    if (square) return String.fromCharCode(96+Number(square[1])) + square[2];
    if (/^[a-h][1-8]$/.test(node.dataset.square)) return node.dataset.square;
    const piece = node.getBoundingClientRect();
    const x = (piece.left + piece.width/2 - rect.left)*8/rect.width - .5;
    const y = (piece.top + piece.height/2 - rect.top)*8/rect.height - .5;
    if (Math.abs(x-Math.round(x)) > .12 || Math.abs(y-Math.round(y)) > .12) return null;
    const black = orientation === 'black';
    return String.fromCharCode((black ? 104 : 97) + (black ? -1 : 1)*Math.round(x)) +
      (black ? Math.round(y)+1 : 8-Math.round(y));
  }

  static placement(board, orientation, settled) {
    const pieces = new Map(), rect = board.getBoundingClientRect();
    const names = {king:'k',queen:'q',rook:'r',bishop:'b',knight:'n',pawn:'p'};
    let nodes = board.querySelectorAll('piece,.piece');
    if (!nodes.length && board.shadowRoot) nodes = board.shadowRoot.querySelectorAll('piece,.piece');
    if (!nodes.length) return undefined;
    for (const node of nodes) {
      // Piece-shaped decorations are not occupants. A moving real piece makes
      // this sample incomplete, not a position with that piece removed.
      if (node.closest('.ghost,.fading,.captured,.piece-preview,.piece-ghost,.drag-ghost,.clone,.promotion-window,[data-ghost="true"]')) continue;
      if (node.matches('.hint,.move-dest,.premove-dest,.legal-move') || node.parentElement?.closest('.highlight,.hint')) continue;
      if (!node.getClientRects().length) continue;
      const code = node.className.match?.(/\b([wb])([pnbrqk])\b/);
      const symbol = code?.[2] || names[[...node.classList].find(name => Object.hasOwn(names,name))];
      const white = code ? code[1] === 'w' : node.classList.contains('white');
      if (!symbol || (!code && !white && !node.classList.contains('black'))) continue;
      if (!settled && node.matches('.dragging,.anim,.animating,.dragged')) return null;
      const square = this.square(node, rect, orientation);
      if (!square) return null;
      const occupant = white ? symbol.toUpperCase() : symbol;
      // Exact clones collapse. Opposing occupants during a capture are ambiguous.
      if (pieces.has(square) && pieces.get(square) !== occupant) return null;
      pieces.set(square, occupant);
    }
    if (pieces.size < 2) return null;
    return BoardState.placement(pieces);
  }

  static moves() {
    const selectors = [
      '.analyse__moves move, .analyse__moves kwdb, .analyse__moves .move, .analyse__moves san',
      'wc-move-list [data-ply], move-list [data-ply], .move-list [data-ply], .play-controller-scrollable [data-ply]',
      '.move-list .node, .move-list .move-text-component, .vertical-move-list .node, .moves-list .move, .tview2 move'
    ];
    for (const selector of selectors) {
      const all = [...document.querySelectorAll(selector)].filter(n => !n.parentElement.closest(selector));
      if (!all.length) continue;
      const active = all.findIndex(n => n.matches('.active,.selected,.current,[aria-current="true"]') ||
        n.querySelector('.active,.selected') || n.closest('move.active,kwdb.active'));
      return all.slice(0,active < 0 ? 512 : active+1).map(node => {
        let san = node.dataset.san || node.querySelector('san')?.textContent || node.textContent;
        const glyphs = '♔♕♖♗♘♙♚♛♜♝♞♟';
        san = san.replace(/[♔-♟]/g, c => 'KQRBN KQRBN '[glyphs.indexOf(c)])
          .replace(/^\s*\d+\.+/,'').replace(/[\s?!]/g,'');
        const prefix = node.querySelector('[data-figurine]')?.dataset.figurine;
        if (prefix && /^[KQRBN]$/.test(prefix) && !san.startsWith(prefix)) san = prefix+san;
        return san.slice(0,18);
      });
    }
    return [];
  }

  static read(board, orientation, settled = false, previous = null, hadPieces = false) {
    let placement = this.placement(board, orientation, settled);
    if (placement === null) return null;
    // Once real pieces were seen, disappearance of the entire piece layer
    // must not revert the game to an old social-preview FEN.
    const visual = !!placement;
    const useMeta = !hadPieces;
    const wrap = board.closest('.cg-wrap,.board-wrapper,.analyse__board,.board-layout-chessboard');
    const candidates = [board.dataset.fen, board.getAttribute('fen'), wrap?.dataset.fen,
      board.closest('[data-fen]')?.dataset.fen,
      ...[...document.querySelectorAll('.analyse__underboard__fen input,.analyse__underboard input.copyable, .analyse__inputs input, input[name="fen" i], input[aria-label="FEN" i], input.fen, input[id*="fen" i], .fen input, input.copyable')].map(el => el.value),
      useMeta && document.querySelector('meta[property="og:game.fen"]')?.content];
    const raw = candidates.filter(s => s && s.length < 150).map(s => s.trim().replace(/\s+/g,' '))
      .filter(s => /^([prnbqkPRNBQK1-8]+\/){7}[prnbqkPRNBQK1-8]+(?: |$)/.test(s));
    if (!placement) placement = raw[0]?.split(' ')[0];
    if (!placement) return null;
    const fen = raw.find(value => value.startsWith(placement+' ') && value.split(' ').length === 6);
    const short = raw.find(value => value.startsWith(placement+' ') && value.split(' ').length === 4);
    const moves = this.moves();
    // Clocks, selections and highlight counts are hints only when loading
    // without history. A legal transition already determines whose turn it is.
    if (previous) return {placement, visual, fen, short, moves, root:board.dataset.initialFen};
    if (!fen && !moves.length && !board.dataset.turn && !board.dataset.sideToMove) {
      // The selected move may use a ply index without a textual SAN label.
      const current = document.querySelector('.move-list .selected[data-ply],wc-move-list .active[data-ply]');
      if (current && /^\d+$/.test(current.dataset.ply))
        return {placement, visual, moves, turn:Number(current.dataset.ply)%2?'b':'w'};
    }
    let turn = board.dataset.turn || wrap?.dataset.turn || board.dataset.sideToMove;
    if (!turn && !fen) {
      const active = document.querySelector('.rclock-bottom.running,.rclock-top.running,.clock-bottom.clock-player-turn,.clock-top.clock-player-turn');
      if (active) turn = active.matches('.rclock-bottom,.clock-bottom') === (orientation==='white') ? 'w':'b';
      // Selection and legal targets share .highlight on Chess.com.
      const last = [...board.querySelectorAll('square.last-move,.highlight.last-move,[data-test-element="last-move"]')];
      const ranks = placement.split('/').map(row => row.replace(/\d/g, n => ' '.repeat(Number(n))));
      if (!turn && last.length === 2) {
        const to = last.map(el => this.square(el, board.getBoundingClientRect(), orientation))
          .map(sq => sq && ranks[8-Number(sq[1])]?.[sq.charCodeAt(0)-97]).find(c => c && c !== ' ');
        if (to) turn = to === to.toUpperCase() ? 'b':'w';
      }
    }
    return {placement, visual, fen, short, moves, root:board.dataset.initialFen,
      turn:fen ? undefined : ({white:'w',black:'b',w:'w',b:'b'})[turn]};
  }
}
