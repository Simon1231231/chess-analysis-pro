// Run after install.bat. A fresh profile gets routed local HTML; Stockfish and native messaging are real.
const {chromium}=require('playwright-core'),path=require('node:path'),fs=require('node:fs'),
  vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('child_process');
const ext=path.resolve(__dirname,'..'),runtime=path.resolve(ext,'../native-runtime');
const id='kkpbnjoeogfijjaoeaalbcflhclcgdgm',origin='chrome-extension://'+id;
vm.runInThisContext(fs.readFileSync(path.join(ext,'chesslogic/chess.js'),'utf8'));
const start=new ChessRules().fen(), mate='rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2';
const placement=fen=>fen.split(' ')[0];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const chessUrl='https://www.chess.com/analysis',liUrl='https://lichess.org/analysis';
const shell=`<!DOCTYPE html><html><head><style>
body{height:1700px;background:#282c32} wc-chess-board,cg-board {display:block;position:relative;
margin:60px 40px;width:480px;height:480px;background:repeating-conic-gradient(#84a569 0 25%,#ebecd0 0 50%) 0 0/25% 25%}
piece,.piece{display:grid;place-items:center;position:absolute;top:0;left:0;width:12.5%;height:12.5%;font:44px "Segoe UI Symbol";color:#202124}
.white,.piece[class*=" w"]{color:white;text-shadow:0 1px 3px #111}
</style></head><body><div id="mount"></div></body></html>`;
function scopedProcesses(){
  const output=execFileSync('powershell.exe',['-NoProfile','-Command',
    "Get-Process -Name stockfish,native-messenger -ErrorAction SilentlyContinue | ForEach-Object { if ($_.Path) { Write-Output ($_.Id.ToString()+'|'+$_.Path) } }; exit 0"],{encoding:'utf8'});
  return output.trim().split(/\r?\n/).map(s=>s.split('|')).filter(([,p])=>p && path.dirname(p).toLowerCase()===runtime.toLowerCase());
}
async function mount(pg,fen,black=false,explicit=false){
  const pieces=new ChessRules(fen).board().flat().filter(Boolean);
  await pg.evaluate(({pieces,black,fen,explicit})=>{
    const li=location.host==='lichess.org';
    const target=document.querySelector('#mount');
    let board=target.querySelector('wc-chess-board,cg-board');
    if (!board) {
      target.innerHTML=li ? '<div class="analyse__board"><div class="cg-wrap"><cg-container><cg-board></cg-board></cg-container></div></div>' : '<wc-chess-board></wc-chess-board>';
      board=target.querySelector('wc-chess-board,cg-board');
    }
    if(li) board.closest('.cg-wrap').className='cg-wrap orientation-'+(black?'black':'white');
    else board.className=black?'board flipped':'board';
    if(explicit) board.dataset.fen=fen;
    else delete board.dataset.fen;
    const names={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
    board.replaceChildren(...pieces.map(({type,color,square})=>{
      const piece=document.createElement(li?'piece':'div');
      const f=square.charCodeAt(0)-97,r=8-Number(square[1]);
      piece.className=li ? (color==='w'?'white ':'black ')+names[type] : 'piece '+color+type+' square-'+(f+1)+square[1];
      piece.style.transform='translate('+(black?7-f:f)*100+'%,'+(black?7-r:r)*100+'%)';
      piece.textContent='♚♛♜♝♞♟'['kqrbnp'.indexOf(type)];
      return piece;
    }));
  },{pieces,fen,black,explicit});
}
async function reference(fen){
  const child=require('child_process').spawn(path.join(runtime,'stockfish.exe'),[],{windowsHide:true});
  const lines=require('node:readline').createInterface({input:child.stdout});
  const timer=setTimeout(()=>child.kill(),10000);
  child.stdin.write('uci\n');
  let score,pct;
  try {
    for await(const line of lines){
      if(line==='uciok')child.stdin.write('setoption name Hash value 64\nsetoption name UCI_ShowWDL value true\nisready\n');
      if(line==='readyok')child.stdin.write('position fen '+fen+'\ngo depth 8\n');
      const match=line.match(/depth 8 .*?score cp (-?\d+) wdl (\d+) (\d+) (\d+)/);
      if(match){
        score=(Number(match[1])>0?'+':'')+(Number(match[1])/100).toFixed(2);
        pct=(Number(match[2])+Number(match[3])/2)/10;
      }
      if(line.startsWith('bestmove '))return {score,pct,best:line.split(' ')[1]};
    }
    throw Error('No independent result');
  } finally {clearTimeout(timer);child.stdin.end('quit\n')}
}
async function main(){
  const c=await chromium.launchPersistentContext('',{executablePath:process.env.BROWSER || path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),headless:true,
    args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--disable-background-networking']});
  const errors=[];
  c.on('weberror',e=>errors.push(String(e.error())));
  c.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
  const pg=c.pages()[0],panel=pg.locator('#chess-analysis-overlay');
  pg.setDefaultTimeout(7500);
  const cli=()=>c.serviceWorkers().find(w=>w.url().startsWith(origin));
  async function settings(patch) {
    await cli().evaluate(async input=>{if(!await chessPreferences.save(input))throw Error('save failed')},patch);
  }
  async function current(fen) {
    await pg.waitForFunction(f=>document.querySelector('.chess-analysis-fen')?.value===f,fen);
  }
  async function complete() {
    await pg.waitForFunction(()=>/^(White to move|Black to move|Checkmate|Stalemate)$/.test(document.querySelector('[role=status]')?.textContent));
  }
  async function arrow(move,x,y,a,b){
    const sel='g[data-move="'+move+'"]';
    await pg.waitForSelector(sel);
    const data=await pg.locator(sel).evaluate(el=>{
      const line=el.querySelector('line'),pt=el.querySelector('polygon').points[0],m=el.getScreenCTM();
      const bounds=document.querySelector('wc-chess-board,cg-board').getBoundingClientRect();
      function project(x,y){
        const p=new DOMPoint(x,y).matrixTransform(m);
        return [(p.x-bounds.left)/bounds.width*8,(p.y-bounds.top)/bounds.height*8];
      }
      return [...project(line.x1.baseVal.value,line.y1.baseVal.value),...project(pt.x,pt.y)];
    });
    [x,y,a,b].forEach((v,i)=>assert(Math.abs(data[i]-v)<.01,JSON.stringify(data)));
  }
  try{
    const groundRoot=path.dirname(require.resolve('@lichess-org/chessground'));
    const css=fs.readFileSync(path.resolve(groundRoot,'../assets/chessground.base.css'),'utf8');
    await c.route(/^https?:/,r=>{
      const u=new URL(r.request().url());
      if (/^\/ground\/[a-zA-Z0-9._-]+\.js$/.test(u.pathname)) return r.fulfill({
        contentType:'text/javascript',path:path.join(groundRoot,path.basename(u.pathname))});
      if (u.pathname==='/analysis/ground') return r.fulfill({contentType:'text/html',body:
        `<!doctype html><style>${css} #ground{width:472px;height:472px;margin:17px}</style>
         <div class="analyse__board"><div id="ground"></div></div>
         <script type="module">import {Chessground} from "/ground/chessground.js";
         window.cg=Chessground(document.querySelector('#ground'),{animation:{enabled:true,duration:160}})</script>`});
      return r.fulfill({contentType:'text/html',body:shell});
    });
    await pg.goto(chessUrl);
    await wait(1000);
    const worker=cli()||await c.waitForEvent('serviceworker',{predicate:w=>w.url().startsWith(origin),timeout:5000});
    assert.equal(await worker.evaluate(()=>chrome.runtime.id),id);
    console.log('Browser',c.browser().version(),'worker and extension ID OK');
    const popup=await c.newPage();
    await popup.setViewportSize({width:355,height:580});
    await popup.goto(origin+'/popup/popup.html');
    await popup.click('[data-preset=maximum]');
    assert.equal(await popup.inputValue('#depthRange'),'0');
    assert.equal(await popup.inputValue('#threadsRange'),'10');
    assert.equal(await popup.inputValue('#hashRange'),'512');
    assert(await popup.isChecked('#openingToggle'));
    if(process.env.SHOTS)await popup.screenshot({path:path.resolve(process.env.SHOTS,'popup.png'),fullPage:true});
    await popup.click('[data-preset=quickCheck]');
    await popup.evaluate(()=>{for(const [id,n] of Object.entries({threadsRange:2,hashRange:64,multiPVRange:3,pvMovesRange:4})){
      const el=document.getElementById(id);el.value=n;el.dispatchEvent(new Event('input'));
    }});
    assert.equal(await popup.textContent('#threadsValue'),'2');
    assert.equal(await popup.textContent('#hashValue'),'64');
    await popup.click('#saveSettingsBtn');
    await wait(150);
    if(!popup.isClosed())await popup.close();
    const popup2=await c.newPage();
    await popup2.goto(origin+'/popup/popup.html');
    await popup2.waitForFunction(()=>document.querySelector('#multiPVRange').value==='3');
    assert.equal(await popup2.inputValue('#depthRange'),'5');
    assert.equal(await popup2.inputValue('#pvMovesRange'),'4');
    await popup2.close();
    await pg.bringToFront();
    console.log('Popup, Max preset, labels and persisted settings OK');
    await mount(pg,start);
    await current(start);
    await complete();
    assert.equal(await pg.locator('[data-move]').count(),3);
    const game=new ChessRules();
    game.move('e4');
    await mount(pg,game.fen());
    await current(game.fen().replace(' - 0 1',' e3 0 1'));
    game.move('c5');
    await mount(pg,game.fen());
    await current(game.fen().replace(' - 0 2',' c6 0 2'));
    await complete();
    assert.match(await panel.innerText(),/Sicilian Defense/);
    await mount(pg,mate,false,true);
    await current(mate);
    await complete();
    assert.match(await panel.innerText(),/Qh4#/);
    assert.match(await panel.innerText(),/−M1/);
    assert.equal(await pg.locator('.chess-analysis-eval-bar__progress').evaluate(el=>el.style.width),'0%');
    await arrow('d8h4',3.5,.5,7.5,4.5);
    if(process.env.SHOTS)await pg.screenshot({path:path.resolve(process.env.SHOTS,'board.png')});
    await mount(pg,mate,true,true);
    await wait(400);
    await arrow('d8h4',4.5,7.5,.5,3.5);
    await pg.evaluate(()=>{const b=document.querySelector('wc-chess-board');b.style.width=b.style.height='352px';scrollTo(0,40)});
    await wait(150);
    await arrow('d8h4',4.5,7.5,.5,3.5);
    console.log('Chess.com placement, move tracking, opening, MultiPV, mate, flip, resize, scroll OK');
    await pg.click('.chess-analysis-panel__close');
    await panel.waitFor({state:'hidden'});
    await settings({hidePanel:false,theme:'light',showArrows:false,evalBar:false});
    await panel.waitFor({state:'visible'});
    assert(await panel.evaluate(el=>el.classList.contains('light')));
    assert.equal(await pg.locator('[data-move]').count(),0);
    assert(!await pg.locator('.chess-analysis-eval-bar').isVisible());
    await settings({showArrows:true,evalBar:true,theme:'dark'});
    await pg.evaluate(()=>{history.pushState({},'','/analysis/game/2');document.querySelector('#mount').replaceChildren()});
    await panel.waitFor({state:'detached'});
    await mount(pg,start);
    await current(start);
    await complete();
    assert.equal(await pg.locator('.chess-analysis-arrow-overlay').count(),1);
    console.log('Hide, restore, appearance, SPA removal and replacement OK');
    await pg.goto(chessUrl+'?fen-manual');
    await mount(pg,mate);
    await pg.getByText('Black to move',{exact:true}).click();
    await complete();
    assert.match(await panel.innerText(),/History unavailable/);
    await pg.locator('.chess-analysis-position summary').click();
    await pg.locator('.chess-analysis-fen').fill(mate);
    await pg.getByText('Use FEN').click();
    await current(mate);
    await complete();
    assert.doesNotMatch(await panel.innerText(),/History unavailable/);
    await pg.goto(chessUrl+'?moves');
    await pg.evaluate(()=>{const list=document.createElement('div');list.className='move-list';
      list.innerHTML='<span class="node">f3</span><span class="node">e5</span><span class="node selected">g4</span><span class="node">Qh4#</span>';
      document.body.appendChild(list)});
    await mount(pg,mate);
    await current(mate);
    await complete();
    console.log('Missing history, manual turn/FEN and selected SAN move replay OK');
    await pg.goto(liUrl);
    await mount(pg,start,true);
    await current(start);
    await complete();
    const g=new ChessRules();
    for(const move of ['f3','e5','g4']){
      const m=g.move(move);
      await mount(pg,g.fen(),true);
      await current(m.isBigPawn()?g.fen().replace(' - 0 ',m.color==='w'?' g3 0 ':' e6 0 '):g.fen());
    }
    await complete();
    await arrow('d8h4',4.5,7.5,.5,3.5);
    g.move('Qh4#');
    await mount(pg,g.fen(),true);
    await current(g.fen());
    await complete();
    assert.match(await panel.innerText(),/Checkmate/);
    assert.equal(await pg.locator('[data-move]').count(),0);
    await pg.evaluate(f=>{document.querySelector('cg-board').replaceChildren();
      const box=document.createElement('div');box.className='analyse__underboard__fen';
      box.innerHTML='<input>';box.firstChild.value=f;document.body.appendChild(box)},start);
    await current(start);
    await complete();
    const stale='7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    await wait(150);
    await pg.evaluate(f=>{document.querySelector('.analyse__underboard__fen input').value=f},stale);
    await current(stale);
    await complete();
    assert.match(await panel.innerText(),/Stalemate/);
    console.log('Lichess black orientation, moves, terminal states and 350 ms property fallback OK');
    await settings({depth:0,multiPV:1});
    await mount(pg,start,false,true);
    await current(start);
    await pg.waitForSelector('[data-move]');
    const before=scopedProcesses().filter(([,p])=>p.endsWith('stockfish.exe'));
    assert.equal(before.length,1,'Expected a single project engine process');
    if(process.env.TEST_CRASH==='1'){
      // Scope the crash test to the exact executable built by this test installation.
      execFileSync('powershell.exe',['-NoProfile','-Command',
        "$p=Get-Process -Id "+Number(before[0][0])+";if($p.Path -ne '"+path.join(runtime,'stockfish.exe').replaceAll("'","''")+"'){throw 'wrong process'}; $p.Kill()"]);
      await wait(1800);
      const after=scopedProcesses().filter(([,p])=>p.endsWith('stockfish.exe'));
      assert.equal(after.length,1);
      assert.notEqual(after[0][0],before[0][0]);
      await pg.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('searching'));
      console.log('Actual engine termination and automatic restart OK');
    }
    for(let i=0;i<8;i++){
      await mount(pg,i%2?start:mate,false,true);
      await current(i%2?start:mate);
    }
    await mount(pg,mate,false,true);
    await current(mate);
    await settings({depth:7,multiPV:2});
    await complete();
    await arrow('d8h4',3.5,.5,7.5,4.5);
    assert.match(await panel.innerText(),/Depth 7 \/ 7/);
    await settings({enabled:false});
    await panel.waitFor({state:'detached'});
    await wait(900);
    assert.equal(scopedProcesses().length,0);
    await settings({enabled:true});
    await current(mate);
    await complete();
    assert.equal(await pg.locator('.chess-analysis-arrow-overlay').count(),1);
    console.log('Infinite search, rapid cancellation, final result, pause, resources, resume OK');
    await pg.goto(liUrl+'/ground');
    await current(start);
    await complete();
    const real=new ChessRules();
    for(const san of ['e4','a6','e5','d5','exd6']){
      const m=real.move(san);
      const fields=real.fen().split(' ');
      if(m.isBigPawn())fields[3]=m.to[0]+(m.color==='w'?'3':'6');
      await pg.evaluate(({fen,from,to})=>window.cg.set({fen,lastMove:[from,to]}),{fen:fields[0],from:m.from,to:m.to});
      await current(fields.join(' '));
    }
    await complete();
    await pg.evaluate(()=>window.cg.toggleOrientation());
    await wait(550);
    await current(real.fen());
    await complete();
    const candidate=await pg.locator('g[data-move]').last().getAttribute('data-move');
    const blackSq=s=>[104.5-s.charCodeAt(0),Number(s[1])-.5];
    await arrow(candidate,...blackSq(candidate),...blackSq(candidate.slice(2)));
    await settings({enabled:false});
    await panel.waitFor({state:'detached'});
    await settings({enabled:true});
    await current(real.fen());
    await complete();
    console.log('Official Chessground renderer, animated en passant, orientation remount and history across pause OK');
    await settings({enabled:false});
    await panel.waitFor({state:'detached'});
    const ref=await reference(start);
    await pg.goto(chessUrl);
    await mount(pg,start);
    await settings({enabled:true,threads:1,depth:8,multiPV:1});
    await current(start);
    await complete();
    assert.equal(await pg.locator('.chess-analysis-stat__value').textContent(),ref.score);
    assert.equal(await pg.locator('g[data-move]').first().getAttribute('data-move'),ref.best);
    const pct=parseFloat(await pg.locator('.chess-analysis-eval-bar__progress').evaluate(el=>el.style.width));
    assert(Math.abs(pct-ref.pct)<.001,JSON.stringify({ref,pct}));
    console.log('CP, WDL and best move match independent one-thread Stockfish run',ref);
    await settings({depth:0,multiPV:5});
    await mount(pg,stale,false,true);
    await current(stale);
    await complete();
    assert.match(await panel.innerText(),/Stalemate/);
    const one='7k/8/6K1/8/8/8/8/7R b - - 0 1';
    assert.equal(new ChessRules(one).moves().length,1);
    await mount(pg,one,false,true);
    await current(one);
    await pg.waitForSelector('g[data-move="h8g8"]');
    assert.equal(await pg.locator('g[data-move]').count(),1);
    console.log('Continuous mode on terminal and single-reply positions OK');
    if(process.env.TEST_IDLE==='1'){
      await settings({depth:5,multiPV:1});
      await complete();
      await wait(32500);
      assert.equal(scopedProcesses().length,0);
      await mount(pg,start,false,true);
      await current(start);
      await complete();
      console.log('Idle shutdown after 30 seconds and next-position recovery OK');
    }
    assert.deepEqual(errors,[]);
  }catch(error){
    console.log('errors',errors,'body',(await pg.locator('body').innerText()).slice(-800),'FEN',await pg.locator('.chess-analysis-fen').evaluateAll(nodes=>nodes.map(n=>n.value)));
    throw error;
  }finally{await c.close()}
  await wait(1000);
  assert.equal(scopedProcesses().length,0);
  console.log('Clean browser shutdown OK');
}
main().catch(e=>{console.error(e);process.exitCode=1});
