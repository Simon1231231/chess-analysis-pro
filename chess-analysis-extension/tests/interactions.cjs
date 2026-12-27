// Isolated Brave profile, local board pages, unmodified extension and installed Stockfish.
// Dependencies: playwright-core 1.56.1, @lichess-org/chessground 10.5.0. No live games.
const {chromium} = require('playwright-core');
const path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const assert = require('node:assert/strict');
const ext = process.env.EXT || path.resolve(__dirname,'..');
const brave = process.env.BROWSER || path.join(process.env.ProgramFiles,'BraveSoftware/Brave-Browser/Application/brave.exe');
const groundRoot = path.dirname(require.resolve('@lichess-org/chessground'));
const css = fs.readFileSync(path.resolve(groundRoot,'../assets/chessground.base.css'),'utf8');
vm.runInThisContext(fs.readFileSync(path.join(ext,'chesslogic/chess.js'),'utf8'));
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const id = 'kkpbnjoeogfijjaoeaalbcflhclcgdgm';

// Both pages get the same legal positions. Chessground handles real mouse events.
// The Chess.com fixture models square classes, transient drag state and highlights.
function fixture() {
  const root = document.querySelector('#fixture');
  const board = document.querySelector('wc-chess-board');
  const coords = sq => [sq.charCodeAt(0)-97,8-Number(sq[1])];
  const classFor = sq => 'square-'+(coords(sq)[0]+1)+sq[1];
  let black = false;
  function place(el,sq) {
    const [x,y] = coords(sq);
    el.style.transform = 'translate('+(black?7-x:x)*100+'%,'+(black?7-y:y)*100+'%)';
  }
  window.show = ({pieces,fen,last,explicit,history}) => {
    const b = board || root;
    if (explicit) b.dataset.fen=fen;
    else delete b.dataset.fen;
    document.querySelector('.move-list')?.remove();
    if (history) {
      const list=document.createElement('div');
      list.className='move-list';
      for(const m of history) {
        const node=document.createElement('span');
        node.className='node';
        node.textContent=m;
        list.append(node);
      }
      document.body.append(list);
    }
    if (!board) {
      window.cg.set({fen:fen.split(' ')[0],turnColor:fen.split(' ')[1]==='w'?'white':'black',lastMove:last,
        movable:{free:false,color:'both',dests:new Map([['g1',['f3','h3','e2']]])}});
      return;
    }
    board.replaceChildren(...pieces.map(({square,type,color})=>{
      const el = document.createElement('div');
      el.className='piece '+color+type+' '+classFor(square);
      place(el,square);
      return el;
    }));
  };
  window.flip = () => {
    black=!black;
    if (!board) return window.cg.toggleOrientation();
    board.classList.toggle('flipped',black);
    for(const piece of board.querySelectorAll('.piece')) {
      const [,x,y]=piece.className.match(/square-(\d)(\d)/);
      place(piece,String.fromCharCode(96+Number(x))+y);
    }
  };
  if (!board) return;
  let active, selected=false;
  board.addEventListener('pointerdown',e=>{
    if(!e.target.matches('.wn.square-71'))return;
    active=e.target;
    active.classList.add('dragging');
    selected=!selected;
    board.querySelectorAll('.highlight,.hint').forEach(n=>n.remove());
    if(selected) {
      for (const sq of ['g1','f3','h3','e2']) {
        const n=document.createElement('div');
        n.className=(sq==='g1'||sq==='f3'?'highlight ':'hint ')+classFor(sq);
        place(n,sq);board.append(n);
      }
    }
  });
  document.addEventListener('pointermove',e=>{
    if(!active)return;
    const rect=board.getBoundingClientRect();
    active.style.transform='translate('+(e.clientX-rect.x-rect.width/16)+'px,'+(e.clientY-rect.y-rect.width/16)+'px)';
  });
  document.addEventListener('pointerup',e=>{
    if(!active)return;
    const rect=board.getBoundingClientRect();
    const legal=Math.floor(8*(e.clientX-rect.x)/rect.width)===5 && Math.floor(8*(e.clientY-rect.y)/rect.height)===5;
    active.classList.remove('dragging');
    if(legal)active.classList.replace('square-71','square-63');
    place(active,legal?'f3':'g1');
    active=null;
  });
}

function pageHtml(li) {
  return `<!doctype html><style>${css}
    #fixture {width:480px;height:480px;margin:20px;position:relative}
    wc-chess-board {display:block;width:100%;height:100%;position:relative}
    .piece,.hint,.highlight {position:absolute;width:12.5%;height:12.5%;left:0;top:0}
    .hint,.highlight {pointer-events:none}
  </style><div class="analyse__board"><div id="fixture">${li?'':'<wc-chess-board></wc-chess-board>'}</div></div>
  <script type="module">${li?`import {Chessground} from "/ground/chessground.js";
    window.cg=Chessground(document.querySelector('#fixture'),{animation:{enabled:true,duration:150}});`:''}
  (${fixture.toString()})();</script>`;
}

async function main(){
  const ctx=await chromium.launchPersistentContext('',{executablePath:brave,headless:true,
    args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--disable-background-networking']});
  const p=ctx.pages()[0],errors=[];
  p.setDefaultTimeout(6500);
  ctx.on('weberror',e=>errors.push(String(e.error())));
  ctx.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try {
    await ctx.route(/^https?:/,r=>{
      const u=new URL(r.request().url());
      if(/^\/ground\/[a-zA-Z0-9._-]+\.js$/.test(u.pathname))return r.fulfill({
        contentType:'text/javascript',path:path.join(groundRoot,path.basename(u.pathname))});
      return r.fulfill({contentType:'text/html',body:pageHtml(u.host==='lichess.org')});
    });
    const isWorker=w=>w.url().startsWith('chrome-extension://'+id+'/');
    const worker=ctx.serviceWorkers().find(isWorker)||await ctx.waitForEvent('serviceworker',{predicate:isWorker});
    for(let i=0;i<60 && !await worker.evaluate(()=>!!globalThis.chessPreferences);i++)await wait(60);
    await worker.evaluate(async()=>{
      await chessPreferences.save({depth:7,multiPV:2,threads:2,hash:64});
      globalThis.traffic=[];
      chrome.runtime.onConnect.addListener(port=>{
        if(port.name!=='analysis')return;
        port.onMessage.addListener(({type,fen,id})=>traffic.push({type,fen,id}));
        port.onDisconnect.addListener(()=>traffic.push({type:'disconnect'}));
      });
    });
    const traffic=()=>worker.evaluate(()=>traffic.slice());
    const mark=async()=>(await traffic()).length;
    const since=async n=>(await traffic()).slice(n);
    console.log(path.basename(brave),ctx.browser().version(),'passive worker message counter installed');
    for (const site of ['www.chess.com','lichess.org']){
      const li=site==='lichess.org';
      const url='https://'+site+'/analysis';
      const board=p.locator('wc-chess-board,cg-board').first();
      const panel=p.locator('#chess-analysis-overlay');
      const game=new ChessRules();
      let expected=game.fen(), last;
      function play(san){
        const move=game.move(san);
        const fields=game.fen().split(' ');
        if(move.isBigPawn())fields[3]=move.to[0]+(move.color==='w'?'3':'6');
        expected=fields.join(' ');
        last=[move.from,move.to];
      }
      async function draw(explicit=false,history=false){
        await p.evaluate(input=>window.show(input),{pieces:game.board().flat().filter(Boolean),fen:expected,last,
          explicit,history:history?game.history():null});
      }
      async function ready(infinite=false){
        await p.waitForFunction(({fen,infinite})=>{
          const status=document.querySelector('[role=status]')?.textContent || '';
          return document.querySelector('.chess-analysis-fen')?.value===fen &&
            (infinite?status.includes('searching'):/^(White|Black) to move$/.test(status)) &&
            document.querySelectorAll('#arrow-layer [data-move]').length===2;
        },{fen:expected,infinite});
        const legal=new Set(game.moves({verbose:true}).map(m=>m.lan));
        const arrows=await p.locator('#arrow-layer [data-move]').evaluateAll(els=>els.map(e=>e.dataset.move));
        assert(arrows.every(m=>legal.has(m)),JSON.stringify({expected,arrows}));
      }
      async function moved(n){
        await ready();
        const messages=await since(n);
        assert.deepEqual(messages.map(m=>[m.type,m.fen]),[['analyse',expected]],JSON.stringify(messages));
      }
      async function point(sq){
        const r=await board.boundingBox();
        return [r.x+(sq.charCodeAt(0)-96.5)*r.width/8,r.y+(8.5-Number(sq[1]))*r.height/8];
      }
      async function monitor(){
        await p.evaluate(()=>{
          window.lost=[];
          window.watch?.disconnect();
          window.watch=new MutationObserver(()=>{
            const fen=document.querySelector('.chess-analysis-fen')?.value;
            const status=document.querySelector('[role=status]')?.textContent;
            if(!fen||!document.querySelector('#arrow-layer [data-move]')||
               !document.querySelector('.chess-analysis-variation')||/waiting|evaluating|unavailable|unreadable/i.test(status))
              window.lost.push(status);
          });
          window.watch.observe(document.body,{childList:true,subtree:true,characterData:true});
        });
      }
      async function uninterrupted(n){
        assert.deepEqual(await since(n),[],'unexpected worker message during selection');
        assert.deepEqual(await p.evaluate(()=>{window.watch.disconnect();return window.lost}),[]);
      }

      await p.goto(url);
      await draw();
      await ready();
      for(const san of ['e4','c5']){
        const n=await mark();
        play(san);await draw();await moved(n);
      }
      assert.match(await panel.innerText(),/Sicilian Defense/);
      console.log(site,'1–2. Initial board, e4 c5 OK');
      const g1=await point('g1'),f3=await point('f3');
      let n=await mark();
      await monitor();
      const initial=await panel.innerText();
      for(let i=0;i<6;i++) {
        await p.mouse.click(...g1,{delay:85});
        await wait(85);
        if(!i)assert(await p.locator(li?'square.move-dest':'.hint').count()>0,'no legal targets');
      }
      await p.mouse.move(...g1);await p.mouse.down();
      await p.mouse.move(...f3,{steps:5});
      await wait(2100);
      assert(await p.locator('.dragging').count()>0);
      assert.equal(await panel.innerText(),initial);
      await p.mouse.move(...g1);await p.mouse.up();await wait(250);
      assert.equal(await panel.innerText(),initial);
      await uninterrupted(n);
      console.log(site,'3–5. Knight, six clicks, legal targets and 2.1 s drag over legal square, cancel OK');
      n=await mark();
      await monitor();
      await board.evaluate(el=>{
        const knight=el.querySelector('.wn.square-71,piece.white.knight');
        const ghost=knight.cloneNode();ghost.classList.add('ghost');
        ghost.style.transform='translate(0%,0%)';
        const copy=knight.cloneNode();copy.classList.add('test-clone');
        el.append(ghost,copy);
        window.artifacts=[ghost,copy];
      });
      await wait(450);
      await board.evaluate(el=>{
        window.artifacts.forEach(e=>e.remove());
        const piece=el.querySelector('.wn.square-71,piece.white.knight');
        piece.classList.add('animating');
        setTimeout(()=>piece.classList.remove('animating'),170);
      });
      await wait(300);
      await board.evaluate(el=>{
        const piece=el.querySelector('.wn.square-71,piece.white.knight');
        piece.remove();setTimeout(()=>el.append(piece),320);
      });
      await wait(480);
      await uninterrupted(n);
      console.log(site,'Ghost, duplicate, animation and temporarily detached piece OK');
      n=await mark();
      await p.mouse.move(...g1);await p.mouse.down();await p.mouse.move(...f3,{steps:6});await wait(120);
      await p.mouse.up();play('Nf3');await moved(n);
      for(const san of ['d6','d4','cxd4','Nxd4']){
        n=await mark();play(san);await draw();await moved(n);
      }
      console.log(site,'6–8. Drop, opponent transition and captures OK');
      await p.reload();
      await draw(false,true);await ready();
      n=await mark();
      await p.evaluate(()=>window.flip());await wait(420);
      await p.locator('#fixture').evaluate(el=>{el.style.width=el.style.height='352px'});
      await wait(350);await ready();
      const coords=await p.evaluate(()=>{
        const g=document.querySelector('#arrow-layer [data-move]'),line=g.querySelector('line');
        const r=document.querySelector('wc-chess-board,cg-board').getBoundingClientRect();
        const m=g.getScreenCTM(),start=new DOMPoint(line.x1.baseVal.value,line.y1.baseVal.value).matrixTransform(m);
        return [(start.x-r.left)/r.width*8,(start.y-r.top)/r.height*8,g.dataset.move];
      });
      assert(Math.abs(coords[0]-(104.5-coords[2].charCodeAt(0)))<.02 && Math.abs(coords[1]-(Number(coords[2][1])-.5))<.02);
      assert.deepEqual(await since(n),[]);
      await p.evaluate(()=>window.flip());await wait(300);
      console.log(site,'9–10. Midgame reload with move history, flip, resize, arrow alignment OK');
      for(const [root,san] of [['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1','O-O'],
        ['7k/P7/8/8/8/8/8/7K w - - 0 1','a8=Q+']]){
        game.load(root);expected=root;last=undefined;
        await draw(true);await ready();
        n=await mark();play(san);await draw();await moved(n);
      }
      console.log(site,'8. Castling and promotion without destination FEN OK');
      game.reset();expected=game.fen();last=undefined;
      await draw();await ready();
      n=await mark();
      play('e4');play('c5');await draw();await moved(n);
      assert.match(await panel.innerText(),/Sicilian Defense/);
      console.log(site,'11. Two plies in one render without FEN or moves OK');
      game.reset();expected=game.fen();last=undefined;
      await draw();await ready();
      n=await mark();
      for(const san of ['e4','c5','Nf3','d6','d4','cxd4','Nxd4']){play(san);await draw(false,true)}
      await ready();await wait(350);
      const rapid=await since(n);
      assert.equal(rapid.at(-1).fen,expected);
      assert(rapid.every(m=>m.type==='analyse'));
      console.log(site,'11. Rapid seven-ply sequence, correct final position OK');
      await worker.evaluate(()=>chessPreferences.save({depth:0}));
      await ready(true);
      n=await mark();await monitor();
      await board.evaluate(el=>{
        const pawn=el.querySelector('.wp,piece.white.pawn');
        pawn.classList.add('dragging');
        setTimeout(()=>pawn.classList.remove('dragging'),360);
      });
      await wait(800);
      await ready(true);await uninterrupted(n);
      await board.evaluate(el=>{
        window.removed=el.querySelector('.wk,piece.white.king');
        window.removed.remove();
      });
      await p.waitForFunction(()=>!document.querySelector('#arrow-layer [data-move]') &&
        !document.querySelector('.chess-analysis-fen')?.value && /unavailable|unreadable/i.test(document.querySelector('[role=status]')?.textContent),null,{timeout:3500});
      assert.deepEqual((await since(n)).map(m=>m.type),['cancel']);
      await board.evaluate(el=>el.append(window.removed));
      await ready(true);
      assert.deepEqual((await since(n)).map(m=>m.type),['cancel','analyse']);
      await worker.evaluate(()=>chessPreferences.save({depth:7}));await ready();
      console.log(site,'Continuous engine uninterrupted, prolonged invalidation, one cancellation and recovery OK');
      await p.goto('about:blank');await wait(120);
    }
    assert.deepEqual(errors,[]);
  } catch(e) {
    console.error(await p.locator('[role=status]').allTextContents(),await p.locator('.chess-analysis-fen').evaluateAll(ns=>ns.map(n=>n.value)),errors);
    throw e;
  } finally {await ctx.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
