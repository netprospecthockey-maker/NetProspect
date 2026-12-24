import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot} from '../build-site.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

const board=snapshot();
test('every public profile has a unique URL and documented 2027 eligibility',()=>{
  assert.ok(board.players.length>=253);
  assert.equal(new Set(board.players.map(p=>p.slug)).size,board.players.length);
  assert.ok(board.players.filter(p=>p.goalie).length>=23);
  assert.equal(board.players.filter(p=>p.proof.added==='2026-12-23'&&p.proof.source==='NHL').length,28);
  assert.equal(board.players.filter(p=>p.goalie&&p.proof.added==='2026-12-23'&&p.proof.source==='NHL').length,12);
  assert.deepEqual([...board.excluded],['Benjamin Veitch']);
  for(const p of board.players){
    const {dob,source,reentry}=p.proof;
    assert.ok(source==='NHL'||source.startsWith('https://www.eliteprospects.com/'),p.name);
    if(reentry)assert.equal(p.name,'Vladimir Selivanov');
    else assert.ok(dob>='2008-09-16'&&dob<='2009-09-15',p.name);

    if(p.stats?.svPct!=null)assert.ok(p.stats.svPct>0&&p.stats.svPct<=1);
  }
});
test('eligibility fails closed and respects both boundaries',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(fs.readFileSync('eligibility.js','utf8'),ctx);
  const eligible=dob=>vm.runInContext(`ELIGIBILITY_2027.sample={dob:'${dob}',source:'NHL'};eligible2027('sample')`,ctx);
  for(const day of ['2008-09-16','2009-09-15'])assert.equal(eligible(day),true);
  for(const day of ['2008-09-15','2009-09-16','2009-02-30',''])assert.equal(eligible(day),false);
  assert.equal(vm.runInContext("eligible2027('Unknown')",ctx),false);
});
test('seven lost acknowledgements reconcile against both files without overwriting new edits',{timeout:12000},async t=>{
  // Run the real API against a disposable working directory and queue.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'np-test-'));
  const launch=`const http=require('node:http'),listen=http.Server.prototype.listen;
    http.Server.prototype.listen=function(){return listen.call(this,0,'127.0.0.1',()=>process.send(this.address().port))};
    require(${JSON.stringify(path.resolve('server.js'))})`;
  const child=spawn(process.execPath,['-e',launch],{cwd:dir,env:{...process.env,TMPDIR:dir,TMP:dir,TEMP:dir},stdio:['ignore','ignore','inherit','ipc']});
  t.after(async()=>{if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}fs.rmSync(dir,{recursive:true,force:true});});
  const [port]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('Test server closed')})]);
  const players=Array.from({length:7},(_,i)=>({name:'Test '+i,skating:80+i,draftYearRatings:{skating:80+i,role:['Demo']}}));
  async function post(action,status=200){
    const res=await fetch(`http://127.0.0.1:${port}/api/player-overrides/${action}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({players})});
    assert.equal(res.status,status);
    return (await res.json()).verified;
  }
  const all=players.map(p=>p.name);
  assert.deepEqual(await post('commit'),all);
  assert.deepEqual(await post('check'),all);
  players[0].draftYearRatings.skating=91;
  assert.deepEqual(await post('check'),all.slice(1));
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'localPlayerOverrides.json')))['Test 0'].draftYearRatings.skating,80);
  fs.writeFileSync(path.join(dir,'localPlayerOverrides.js'),'incomplete');
  assert.deepEqual(await post('check'),[]);
  assert.deepEqual(await post('commit'),all);
  players.splice(1);
  const first=players[0];
  Object.assign(first,{_pendingSave:'first',_baseRevision:''});
  assert.deepEqual(await post('commit'),['Test 0']);
  assert.deepEqual(await post('commit'),['Test 0']);
  assert.deepEqual(await post('check'),['Test 0']);
  first.draftYearRatings.skating=95;
  await post('commit',409);
  first._pendingSave='second';
  await post('commit',409);
  const saved=()=>JSON.parse(fs.readFileSync(path.join(dir,'localPlayerOverrides.json')))['Test 0'];
  assert.equal(saved().draftYearRatings.skating,91);
  first._baseRevision='first';
  assert.deepEqual(await post('commit'),['Test 0']);
  assert.equal(saved()._ratingRevision,'second');
  assert.equal(saved().draftYearRatings.skating,95);
});

test('legacy draft markers reconcile against roster grades and preserve genuine edits',()=>{
  const ratings={skating:80,role:['Demo']};
  const players=Array.from({length:9},(_,i)=>({
    id:String(i),name:'Demo '+i,_localEdit:true,_pendingSave:'old-'+i,
    draftYearRatings:{...ratings},draftPreviousOverall:78
  }));
  const project=players.map(({name})=>({name,id:'seed',draftYearRatings:ratings,d1Ratings:ratings}));
  const journal=new Map();
  const ctx=vm.createContext({
    SEASON_RATINGS_VERSION:1,ATTRS:[['skating']],cleanRole:r=>r||[],DRAFT_RATING_REVIEW:{},
    LOCAL_PLAYER_OVERRIDES:{'Demo 7':{_ratingRevision:'current',draftPreviousOverall:79}},
    seedState:()=>({players:project}),window:{addEventListener(){}},
    crypto:{randomUUID:()=>'new-id'},
    localStorage:{setItem:(k,v)=>journal.set(k,v),removeItem:k=>journal.delete(k)}
  });
  vm.runInContext(fs.readFileSync('rating-sync.js','utf8'),ctx);
  players[6].draftYearRatings.skating=92;
  players[7].draftYearRatings.skating=89;
  players[8]._baseRevision='';
  const state={players,seasonRatingsVersion:1};
  assert.equal(ctx.reconcileLegacyRatings(state),true);
  for(const p of players.slice(0,6))assert.equal(p._pendingSave,undefined);
  assert.equal(players[6].id,'6');
  assert.equal(players[6].d1Ratings.skating,80);
  assert.equal(JSON.parse(journal.get('np-editor-2027/new-id')).draftYearRatings.skating,92);
  assert.equal(players[7]._pendingSave,'old-7');
  assert.equal(players[8]._pendingSave,'old-8');
  assert.equal(ctx.reconcileLegacyRatings(state),false);
});

test('film review merges with the editor watchlist once and leaves public lists alone',()=>{
  const saved=new Map([['np-watch-2027',JSON.stringify(['Landon Dupont'])]]);
  const start=local=>{
    const ctx=vm.createContext({
      state:board,PLAYER_EDITING_ENABLED:local,eligible2027:()=>true,
      localStorage:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)}
    });
    for(const file of ['filmGrades.js','prospects.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
    ctx.importFilmList();
    return JSON.parse(saved.get('np-watch-2027'));
  };
  assert.deepEqual(start(false),['Landon Dupont']);
  const names=start(true);
  assert.equal(names.length,28);
  assert.ok(names.includes('Landon Dupont')&&names.includes('Ben Harvey'));
  const batch=board.players.filter(p=>names.includes(p.name)&&p.name!=='Landon Dupont');
  assert.equal(batch.filter(p=>p.goalie).length,4);
  assert.ok(batch.every(p=>p.newGrade&&p.skills.length===6));
  const reduced=names.filter(name=>name!=='Ben Harvey');
  saved.set('np-watch-2027',JSON.stringify(reduced));
  assert.deepEqual(start(true),reduced);
});
