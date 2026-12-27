"""Windows integration tests. Run setup.ps1 -BuildOnly first."""
from pathlib import Path
import subprocess as sp, struct, json, time, threading, queue, os

runtime=Path(__file__).resolve().parents[2]/'native-runtime'
meta=json.loads((runtime/'native-messenger.json').read_text())
exe=runtime/meta['path']
assert sp.run([exe,'chrome-extension://invalid/']).returncode == 2
proc=sp.Popen([exe,meta['allowed_origins'][0]],stdin=sp.PIPE,stdout=sp.PIPE)
lines=queue.Queue()
def read():
    while header:=proc.stdout.read(4):
        size=struct.unpack('<I',header)[0]
        msg=json.loads(proc.stdout.read(size))
        lines.put(msg.get('line',msg.get('error')))
threading.Thread(target=read,daemon=True).start()
def send(command):
    body=json.dumps(dict(command=command)).encode()
    frame=struct.pack('<I',len(body))+body
    for part in (frame[:2],frame[2:7],frame[7:]):
        proc.stdin.write(part)
        proc.stdin.flush()
def until(prefix):
    received=[]
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
        line=lines.get(timeout=15)
        received.append(line)
        if line.startswith(prefix):return received
    raise TimeoutError(prefix)
try:
    send('uci')
    assert 'id name Stockfish 19' in until('uciok')
    print('Stockfish 19 + fragmented JSON frames OK')
    for bad in ['quit','isready\nquit','setoption name Threads value 900','setoption name Hash value 2048']:
        send(bad)
        until('Invalid analysis command')
    for opt in ['Threads value 10','Hash value 512','Skill Level value 20','UCI_LimitStrength value false','UCI_ShowWDL value true','MultiPV value 3']:
        send('setoption name '+opt)
    send('isready')
    until('readyok')
    send('position fen rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 moves e2e4')
    send('go infinite')
    results=until('info depth 9 ')
    send('stop')
    results+=until('bestmove ')
    assert any('multipv 3 score cp ' in s and ' wdl ' in s for s in results)
    print('10 threads / 512 MiB / MultiPV / stop OK',results[-1])
    send('position fen rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2')
    send('go depth 8')
    results=until('bestmove ')
    assert results[-1].startswith('bestmove d8h4') and any('score mate 1 ' in line for line in results)
    print('Fool’s mate OK',results[-1])
finally:
    proc.stdin.close()
    assert proc.wait(timeout=5)==0
    print('Host exited on EOF')
