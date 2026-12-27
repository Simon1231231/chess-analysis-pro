/** The page owns its board. Only the extension's panel and SVG are changed. */
class AnalysisPanel {
  constructor(parent, options) {
    this.parent = parent;
    this.options = options;
    const header = this.add(parent,'div','panel__header');
    this.title = this.add(header,'span','panel__title','Chess Analysis');
    const close = this.add(header,'button','panel__close','×');
    close.type = 'button';
    close.title = 'Hide panel · restore from extension settings';
    close.addEventListener('click', () => chessPreferences.setSetting('hidePanel',true));
    this.opening = this.add(parent,'div','opening');
    this.status = this.add(parent,'div','status-indicator');
    this.status.setAttribute('role','status');
    this.bar = this.add(parent,'div','eval-bar');
    this.bar.title = 'White expected score from Stockfish WDL, with draws counting half';
    this.fill = this.add(this.bar,'div','eval-bar__progress');
    this.label = this.add(this.bar,'div','eval-bar__value');
    this.lines = this.add(parent,'div','lines');
    this.progress = this.add(parent,'div','stat__label');
    this.note = this.add(parent,'div','warning');
    this.turn = this.add(parent,'div','turn');
    for (const [label,color] of [['White to move','w'],['Black to move','b']]) {
      const button = this.add(this.turn,'button','apply',label);
      button.addEventListener('click',() => {
        if (!options.supplyTurn(color)) this.note.textContent = 'That side cannot move in this position. Check the FEN.';
      });
    }
    this.details = this.add(parent,'details','position');
    this.add(this.details,'summary','','Position (FEN)');
    this.fen = this.add(this.details,'input','fen');
    this.fen.setAttribute('aria-label','Position FEN');
    this.fen.spellcheck = false;
    this.fen.placeholder = 'Paste the full FEN for this board';
    const apply = this.add(this.details,'button','apply','Use FEN');
    apply.addEventListener('click', () => {
      if (!options.supply(this.fen.value.trim())) this.note.textContent = 'Enter a legal FEN matching the pieces on this board.';
    });
    this.retry = this.add(parent,'button','apply','Retry analysis');
    this.retry.addEventListener('click',options.retry);
    this.retry.hidden = true;
    header.addEventListener('pointerdown', e => {
      if (e.target === close || e.button !== 0) return;
      const r = parent.getBoundingClientRect();
      header.setPointerCapture(e.pointerId);
      this.drag = [e.clientX-r.left,e.clientY-r.top];
    });
    header.addEventListener('pointermove', e => {
      if (this.drag) this.place(e.clientX-this.drag[0], e.clientY-this.drag[1]);
    });
    header.addEventListener('lostpointercapture', () => { this.drag = null; });
  }

  place(x,y) {
    const limit = (v, max) => Math.max(0, Math.min(v,max)) + 'px';
    Object.assign(this.parent.style,{right:'auto',left:limit(x,innerWidth-this.parent.offsetWidth),
      top:limit(y,innerHeight-this.parent.offsetHeight)});
  }

  add(parent,tag,style,text='') {
    const el = document.createElement(tag);
    if (style) el.className = 'chess-analysis-'+style;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  static score(line) {
    if (!line?.kind) return '—';
    if (line.kind === 'mate') return line.score === 0 ? 'Checkmate' : (line.score>0?'+':'−')+'M'+Math.abs(line.score);
    return (line.score>0?'+':'')+(line.score/100).toFixed(2);
  }

  display(settings, position, state) {
    this.parent.hidden = settings.hidePanel;
    this.parent.classList.toggle('light',settings.theme==='light' ||
      (settings.theme==='auto' && matchMedia('(prefers-color-scheme: light)').matches));
    this.opening.textContent = settings.opening ? position?.opening || '' : '';
    this.turn.hidden = !state.unknown && !position?.approximate;
    this.note.textContent = position?.approximate ? 'History unavailable. Castling, en passant and counters are assumed. Supply a FEN for full accuracy.' : '';
    if (this.position !== position?.fen) {
      this.position = position?.fen;
      this.fen.value = this.position || '';
    }
    this.status.textContent = state.status;
    this.retry.hidden = !state.failed;
    this.lines.replaceChildren();
    this.progress.textContent = '';
    this.bar.hidden = true;
    const first = state.lines?.[0];
    if (!first) return;
    if (settings.evalBar && first.whiteShare != null) {
      this.bar.hidden = false;
      this.fill.style.width = first.whiteShare + '%';
      this.label.textContent = `White  ${AnalysisPanel.score(first)}  ·  ${first.whiteShare.toFixed(1)}%`;
    }
    if (settings.progress && first.depth) {
      this.progress.textContent = `Depth ${first.depth}${settings.depth ? ' / '+settings.depth : ''}  ·  ${first.nps.toLocaleString()} nodes/s`;
    }
  }
}
