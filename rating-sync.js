// Each submitted edit has its own durable copy. Other tabs saving picks or
// updating the roster cache cannot erase an unacknowledged revision.
const editPrefix='np-editor-2027/';
const journalKey=p=>editPrefix+p._pendingSave;
const outstanding=()=>state.players.filter(p=>p._pendingSave);
let saveProblem='',saveQueue=Promise.resolve(),retryHandle,delay=4000;
const revisionOf=name=>LOCAL_PLAYER_OVERRIDES[name]?._ratingRevision||'';
// Earlier releases inferred an unsaved draft grade from draftPreviousOverall.
// That field is a change indicator, not a receipt. Compare the actual grades
// and notes once, including players whose grades come from the base roster.
function reconcileLegacyRatings(cache){
  if(cache.seasonRatingsVersion!==SEASON_RATINGS_VERSION)return false;
  const candidates=cache.players.filter(p=>p._baseRevision===undefined&&p._localEdit&&
    p.draftPreviousOverall!=null&&p.draftYearRatings&&!DRAFT_RATING_REVIEW[p.name]&&
    (p._pendingSave||LOCAL_PLAYER_OVERRIDES[p.name]?.draftPreviousOverall==null));
  if(!candidates.length)return false;
  const defaults=new Map(seedState().players.map(p=>[p.name,p]));
  const same=(a,b)=>a&&b&&ATTRS.every(([k])=>Number(a[k])===Number(b[k]))&&
    JSON.stringify(cleanRole(a.role))===JSON.stringify(cleanRole(b.role));
  let changed=false;
  for(const player of candidates){
    const project=defaults.get(player.name),stored=LOCAL_PLAYER_OVERRIDES[player.name];
    if(!project)continue;
    if(same(player.draftYearRatings,project.draftYearRatings)){
      // Only inferred markers can be retired this way. A real submitted
      // edit carries a base revision and still requires a two-file check.
      if(player._pendingSave)acknowledge(player);
      if(stored?._ratingRevision)player._ratingRevision=stored._ratingRevision;
      if(stored?.draftPreviousOverall==null)delete player.draftPreviousOverall;
      changed=true;
    }else if(!stored?._ratingRevision&&stored?.draftPreviousOverall==null&&
      same(project.draftYearRatings,project.d1Ratings)){
      // An older local draft rating has never made it to the project.
      // Keep the project's bio, production and locked baseline intact.
      const {draftYearRatings,draftPreviousOverall}=player;
      Object.assign(player,project,{id:player.id,draftYearRatings,draftPreviousOverall,_localEdit:true});
      stageEdit(player);
      changed=true;
    }else if(!player._pendingSave){
      // The board already has a separate draft grade. Keep both versions
      // available for review rather than letting a cache refresh replace it.
      player._pendingSave=uid();
      changed=true;
    }
  }
  return changed;
}
function stageEdit(player){
  const previous=player._pendingSave;
  if(!previous||player._baseRevision===undefined)player._baseRevision=player._ratingRevision??revisionOf(player.name);
  player._pendingSave=crypto.randomUUID?.()||uid()+uid();
  player._queuedAt=Date.now();
  // Keep only editable values in the request and retry journal.
  const fields='id name localProfile team draftTeam draftLeague statsTeam league pos shot height weight country headshot role games goals assists points ppg gaa svPct wins losses shutouts skating shooting iq ozone dzone phys previousOverall d1Ratings draftYearRatings draftPreviousOverall _pendingSave _baseRevision _queuedAt'.split(' ');
  const entry=Object.fromEntries(fields.filter(k=>player[k]!==undefined).map(k=>[k,player[k]]));
  try{
    localStorage.setItem(journalKey(player),JSON.stringify(entry));
    if(previous)localStorage.removeItem(editPrefix+previous);
  }catch{} // Full state storage is attempted as well.
}
function resumeEdits(){
  if(!PLAYER_EDITING_ENABLED)return;
  const saved=[];
  try{
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(editPrefix))){
      try{const item=JSON.parse(localStorage.getItem(key));if(item&&journalKey(item)===key)saved.push(item);}catch{}
    }
  }catch{}
  for(const edit of saved.sort((a,b)=>a._queuedAt-b._queuedAt)){
    let target=state.players.find(p=>p.name===edit.name);
    if(!target&&edit.localProfile&&registerLocalProfile(edit.name,edit.localProfile)){
      target={id:uid(),name:edit.name,dob:edit.localProfile.dob,source:edit.localProfile.source};
      state.players.push(target);
    }
    if(!target||target._queuedAt>edit._queuedAt)continue;
    // Reconcile against both project files even if the script already
    // contains the revision. The tab may have closed during the write.
    Object.assign(target,edit,{id:target.id,_localEdit:true});
  }
  if(saved.length)save();
  const pending=outstanding();
  if(pending.length){
    commitPlayerOverrides(pending,true).then(()=>retryPending());
  }
}
function acknowledge(player){
  try{localStorage.removeItem(journalKey(player));}catch{}
  if(player._baseRevision!==undefined)player._ratingRevision=player._pendingSave;
  delete player._pendingSave;
  delete player._baseRevision;
  delete player._queuedAt;
}
async function postLocalPlayerApi(path,body){
  if(!PLAYER_EDITING_ENABLED)return false;
  saveProblem='';
  const payload=JSON.stringify(body);
  // Static previews (including Live Server) cannot handle a commit. Contact
  // the local project service directly, even if the preview returns 200 HTML.
  const local='http://127.0.0.1:8787'+path;
  const endpoints=location.port==='8787'?[path]:[local,path];
  for(const url of endpoints){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:payload,
        signal:controller.signal,keepalive:new Blob([payload]).size<60000,cache:'no-store'});
      if(response.ok){
        const result=await response.json();
        if(result.ok===true&&Array.isArray(result.verified))return result;
        saveProblem='Restart the local save server';
      }else if([409,507,413,400].includes(response.status)){
        saveProblem=({409:'Newer edit on disk. Use Save All to review',507:'Disk full',413:'Edit too large',400:'Invalid player fields'})[response.status];
        if(response.status===409)return {verified:[],conflict:(await response.json()).revision};
        return false;
      }else if(![404,405,501].includes(response.status))saveProblem='Server returned '+response.status;
    }catch{}finally{clearTimeout(timeout);}
  }
  saveProblem||='Save service offline';
  return false;
}
function showSaveStatus(message,failed=Boolean(message)){
  const status=$('#codeSaveStatus'),button=$('#mCommitCode'),pending=outstanding();
  status.textContent=message;
  status.classList.toggle('failed',failed);
  button.textContent=pending.length?`Save All (${pending.length})`:'Save All to Code';
  button.title=pending.map(p=>p.name).join(', ');
}
function pendingSaveMessage(player){
  const pending=player?[player]:outstanding();
  if(!pending.length)return '';
  const where=_mem!==null?'Keep this tab open':'Saved in browser';
  const detail=saveProblem.startsWith('Newer')?saveProblem:
    pending.some(p=>p._baseRevision!==undefined)?(saveProblem||'Syncing')+'. Retrying automatically':'Use Save All to review';
  return where+'. '+detail+'.';
}
function retryPending(){
  clearTimeout(retryHandle);
  // Older, unversioned edits still need a manual Save All.
  const retry=outstanding().filter(p=>p._baseRevision!==undefined);
  if(retry.length)commitPlayerOverrides(retry);
}
function commitPlayerOverrides(players,checkOnly=false,manual=false){
  const requested=players.map(p=>[p,p._pendingSave]);
  saveQueue=saveQueue.then(async()=>{
    // Independent requests keep larger batches below the browser payload
    // limit and prevent one stale record from blocking every other player.
    let problem='',transient=false;
    for(const [player,revision] of requested){
      if(!revision||player._pendingSave!==revision)continue;
      let result=await postLocalPlayerApi('/api/player-overrides/'+(checkOnly?'check':'commit'),{players:[player]});
      if(player._pendingSave!==revision)continue;
      if(manual&&typeof result?.conflict==='string'&&
        confirm('A newer edit for '+player.name+' is already in the project. Replace it with your browser version? Cancel to leave the browser edit pending.')){
        player._baseRevision=result.conflict;
        stageEdit(player);
        save();
        const replacement=player._pendingSave;
        result=await postLocalPlayerApi('/api/player-overrides/commit',{players:[player]});
        if(player._pendingSave!==replacement)continue;
      }
      if(result?.verified.includes(player.name)){
        acknowledge(player);save();delay=4000;
      }else if(!checkOnly){
        problem=saveProblem||'Verification failed';
        if(player._baseRevision!==undefined&&!problem.startsWith('Newer'))transient=true;
      }
    }
    saveProblem=problem;
    if(transient){
      clearTimeout(retryHandle);
      retryHandle=setTimeout(retryPending,delay);
      delay=Math.min(60000,delay*2);
    }
    const ok=requested.every(([player])=>!player._pendingSave);
    const current=byId(mode==='edit'?editId:viewId);
    if(current&&requested.some(([p])=>p===current)&&$('#codeSaveStatus').textContent!=='Unsaved changes'){
      showSaveStatus(current._pendingSave?pendingSaveMessage(current):'✓ Saved to project files',!!current._pendingSave);
    }else if(mode==='view'&&current)showSaveStatus(current._pendingSave?pendingSaveMessage(current):'');
    return ok;
  }).catch(error=>{console.error(error);return false;});
  return saveQueue;
}
window.addEventListener('online',retryPending);
window.addEventListener('beforeunload',event=>{
  if(_mem!==null&&outstanding().length){
    event.preventDefault();event.returnValue='';
  }
});

