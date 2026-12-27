// Static checks plus deterministic rules tests. No network or third-party test driver required.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const ext=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.resolve(ext,f),'utf8');
const exists=f=>assert(fs.statSync(path.resolve(ext,f)).size>0,f);
const m=JSON.parse(read('manifest.json'));
assert.equal(m.manifest_version,3);
assert.deepEqual(m.permissions,['storage','nativeMessaging']);
assert.equal(m.background.type,'module');
assert(!m.native_messaging && !m.host_permissions);
const scripts=m.content_scripts.flatMap(s=>s.js);
const files=[...scripts,...m.content_scripts.flatMap(s=>s.css),m.action.default_popup,m.background.service_worker,
  ...Object.values(m.icons),...Object.values(m.action.default_icon)];
for(const file of files)exists(file);
for(const [size,f] of Object.entries(m.icons)){
  const png=fs.readFileSync(path.join(ext,f));
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  for(const off of [16,20])assert.equal(png.readUInt32BE(off),Number(size));
}
const id=crypto.createHash('sha256').update(Buffer.from(m.key,'base64')).digest('hex').slice(0,32)
  .replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)));
const host=JSON.parse(read('stockfish/win32-native-backend/native-messenger.json'));
assert.deepEqual(host.allowed_origins,['chrome-extension://'+id+'/']);
assert.equal(host.type,'stdio');
assert(read(m.background.service_worker).includes(host.name));
assert(read('stockfish/win32-native-backend/NativeMessenger.cs').includes(host.allowed_origins[0]));
assert(read('../setup.ps1').includes(host.name));
exists('../stockfish-windows-x86-64-universal.zip');
for(const [_,f] of read(m.action.default_popup).matchAll(/(?:src|href)="(?!https:)(.*?)"/g))exists('popup/'+f);
const all=fs.readdirSync(ext,{recursive:true}).filter(f=>/\.[cm]?js$/.test(f));
for(const file of all){
  const r=spawnSync(process.execPath,['--check',path.join(ext,file)],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  assert(!read(file).includes('\uFFFD'),file);
  for(const [_,ref] of read(file).matchAll(/^import .*?['"](\..*?)['"]/gm))exists(path.join(path.dirname(file),ref));
}
console.log(all.length+' JS files parsed, manifest, icons, popup, imports, host origin and required resources OK');
for(const file of scripts.filter(f=>f.startsWith('chesslogic/')))vm.runInThisContext(read(file),{filename:file});
const game=new ChessRules(),start=game.fen(),placement=g=>g.fen().split(' ')[0];
assert.equal(Object.keys(openingNames).length,3865);
function track(root,moves){
  const tracker=new PositionRules(),g=new ChessRules(root);
  let state=tracker.update({fen:root});
  assert(state,root);
  for(const move of moves){
    g.move(move);
    state=tracker.update({placement:placement(g)});
    assert(state,move);
    assert.equal(new ChessRules(state.fen).fen(),g.fen(),move);
    PositionRules.validateRequest(state);
  }
  assert.equal(state.history.moves.length,moves.length);
  return state;
}
assert.match(track(start,['e4']).fen,/ b KQkq e3 0 1$/);
assert.match(track(start,['e4','c5','Nf3','d6','d4','cxd4','Nxd4','Nf6','Nc3','a6']).opening,/Najdorf/);
assert.match(track(start,['e4','e5','Nf3','Nc6','Bb5','a6','Ba4','Nf6','O-O']).fen,/ b kq - 3 5$/);
assert.match(track('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',['O-O-O','O-O']).fen,/ w - - 2 2$/);
assert.match(track(start,['e4','a6','e5','d5','exd6']).fen,/p2P4/);
for(const piece of 'QRBN')assert(track('7k/P7/8/8/8/8/8/7K w - - 0 1',['a8='+piece]).fen.startsWith(piece));
assert(track('1r5k/P7/8/8/8/8/8/7K w - - 0 1',['axb8=Q+']).fen.startsWith('1Q'));
const t=new PositionRules();
assert.equal(t.update({placement:placement(game)}).fen,start);
game.move('e4');
const prev=t.update({placement:placement(game)});
game.move('e5');
t.update({placement:placement(game)});
assert.equal(t.update({placement:prev.placement}).fen,prev.fen);
const t2=new PositionRules();
assert.equal(t2.update({placement:placement(game)}),null);
assert(t2.update({placement:placement(game),turn:'w',allowPartial:true}).approximate);
assert.equal(t2.update({placement:placement(game),moves:['e4','e5']}).history.moves.length,2);
assert.equal(t2.update({placement:start.split(' ')[0]}).fen,start);
assert.equal(PositionRules.placement([['a1','K'],['a1','k']]),null);
for(const fen of [start+'\nquit',start.replace('KQkq','QQ'),start.replace('K','x'),
  '8/8/8/8/8/8/8/8 w - - 0 1','7k/7K/8/8/8/8/8/8 w - - 0 1','7k/8/8/8/8/8/8/7K w K - 0 1',
  start.replace(' - 0',' e6 0')])assert.equal(PositionRules.parse(fen),null,fen);
assert.throws(()=>PositionRules.validateRequest({fen:start,history:{root:start,moves:['e2e4']}}));
assert.throws(()=>PositionRules.validateRequest({fen:start,history:{root:start,moves:['quit']}}));
console.log('Rules, openings, move history, undo, ambiguity, reset, both castles, en passant, four promotions, capture promotion, invalid inputs OK');

