/**
 * Arrow Renderer for Chess Analysis Extension
 * Renders arrows on board to show candidate moves
 */

class ArrowRenderer {
  constructor(options = {}) {
    this.options = options || {};
    
    // Default configuration
    this.config = {
      showCandidateArrows: true,
      highlightBestMove: true,
      arrowColor: '#fff',
      arrowStrokeWidth: 13,
      arrowHeadLength: 34,
      arrowHeadWidth: 38,
      maxArrowsToShow: 5
    };

    // DOM references
    this._boardElement = null;
    this._arrowContainer = null;
    
    // SVG overlay for rendering arrows (injected into board)
    this._svgOverlay = null;
    
    // Track current arrows to clean up
    this._currentArrows = [];
  }

  /**
   * Initialize arrow renderer
   */
  init(boardElement) {
    try {
      this.cleanup();
      if (!boardElement) {
        return false;
      }

      // Create SVG overlay container
      this._createSvgOverlay(boardElement);
      
      this._boardElement = boardElement;
      this.layout = () => {
        if (!this._svgOverlay) return;
        const {left, top, width, height} = boardElement.getBoundingClientRect();
        const bounds = `${left},${top},${width},${height}`;
        if (this.bounds === bounds) return;
        this.bounds = bounds;
        Object.assign(this._svgOverlay.style, {
          left:left+'px', top:top+'px', width:width+'px', height:height+'px'
        });
      };
      this.resize = new ResizeObserver(this.layout);
      this.resize.observe(boardElement);
      window.addEventListener('scroll', this.layout, true);
      window.addEventListener('resize', this.layout);
      this.layout();
      return true;
    } catch (error) {
      console.error('[ArrowRenderer] Initialization failed:', error);
      return false;
    }
  }

  /**
   * Create SVG overlay for arrow rendering
   */
  _createSvgOverlay(boardElement) {
    try {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'chess-analysis-arrow-overlay');
      svg.setAttribute('style', 'position: fixed; pointer-events: none; z-index: 9998; display: block; max-width: none; overflow: hidden;');
      
      svg.setAttribute('viewBox','0 0 800 800');
      svg.setAttribute('preserveAspectRatio','none');
      svg.setAttribute('aria-hidden','true');
      // Add overlay group
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('id', 'arrow-layer');
      svg.appendChild(g);

      this._arrowContainer = g;
      document.body.appendChild(svg);
      this._svgOverlay = svg;
      
      return true;
    } catch (error) {
      console.error('[ArrowRenderer] Failed to create SVG overlay:', error);
      return false;
    }
  }

  /**
   * Render candidate move arrows
   */
  renderArrows(moves, bestMove = null) {
    try {
      this.clear();
      if (!this._svgOverlay || !this.config.showCandidateArrows) return [];

      const arrows = [];

      // Limit number of arrows
      moves = moves.slice(0, this.config.maxArrowsToShow);

      for (let i = 0; i < moves.length; i++) {
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moves[i])) continue;
        
        const arrow = this._createArrowElement(moves[i]);
        if (!arrow) continue;
        this._arrowContainer.prepend(arrow.group);
        arrows.push(arrow);
        
        // Store for cleanup
        this._currentArrows.push(arrow);
      }

      return arrows;
    } catch (error) {
      console.error('[ArrowRenderer] Error rendering arrows:', error);
      return [];
    }
  }

  /**
   * Create arrow SVG element
   */
  _createArrowElement(move) {
    try {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      
      const center = sq => {
        const x = (sq.charCodeAt(0)-97)*100 + 50, y = (8-Number(sq[1]))*100+50;
        return this.orientation === 'black' ? [800-x,800-y] : [x,y];
      };
      const [x,y] = center(move);
      const [a,b] = center(move.slice(2));
      const length = Math.hypot(a-x,b-y);
      const u = (a-x)/length, v = (b-y)/length;
      const h = this.config.arrowHeadWidth/2;
      const endX = a - u*this.config.arrowHeadLength;
      const endY = b - v*this.config.arrowHeadLength;
      const best = !this._currentArrows.length && this.config.highlightBestMove;
      const color = best ? '#4ade80' : ['#60a5fa','#fbbf24','#c084fc','#fb7185','#38bdf8'][this._currentArrows.length];
      group.setAttribute('data-move',move);
      // Main arrow line
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('stroke', color);
      line.setAttribute('x1',x);
      line.setAttribute('y1',y);
      line.setAttribute('x2',endX);
      line.setAttribute('y2',endY);
      line.setAttribute('stroke-linecap','round');
      line.setAttribute('stroke-width', this.config.arrowStrokeWidth);
      line.setAttribute('opacity', '0.8');
      group.appendChild(line);

      // Arrow head (polygon)
      const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      polygon.setAttribute('fill', color);
      polygon.setAttribute('points',`${a},${b} ${endX-v*h},${endY+u*h} ${endX+v*h},${endY-u*h}`);
      polygon.setAttribute('opacity', '0.9');
      group.appendChild(polygon);

      return {
        group: group,
        line: line,
        polygon: polygon,
        isBestMove: best
      };
    } catch (error) {
      console.error('[ArrowRenderer] Failed to create arrow:', error);
      return null;
    }
  }

  /**
   * Clear all arrows
   */
  clear() {
    try {
      if (this._svgOverlay && this._arrowContainer) {
        this._currentArrows.forEach(arrow => {
          this._removeArrowElement(arrow.group);
        });
        
        this._currentArrows = [];
      }
    } catch (error) {
      console.error('[ArrowRenderer] Error clearing arrows:', error);
    }
  }

  /**
   * Remove a single arrow element
   */
  _removeArrowElement(element) {
    if (element && element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }

  /**
   * Get current renderer state
   */
  getState() {
    return {
      hasOverlay: !!this._svgOverlay,
      showArrows: this.config.showCandidateArrows,
      arrowCount: this._currentArrows.length
    };
  }

  /**
   * Cleanup resources
   */
  cleanup() {
    try {
      this.clear();
      this.resize?.disconnect();
      if (this.layout) {
        window.removeEventListener('scroll',this.layout,true);
        window.removeEventListener('resize',this.layout);
      }
      this.layout = this.bounds = this._boardElement = this._arrowContainer = null;
      if (this._svgOverlay) {
        if (this._svgOverlay.parentNode) {
          this._svgOverlay.parentNode.removeChild(this._svgOverlay);
        }
        this._svgOverlay = null;
      }

    } catch (error) {
      console.error('[ArrowRenderer] Cleanup error:', error);
    }
  }
}

