// Watchlist keys use names so seed migrations can safely replace internal IDs.
let watchOnly=false,filmOnly=false;
const watched=new Set();
try{
  for(const name of JSON.parse(localStorage.getItem('np-watch-2027')||'[]'))if(eligible2027(name))watched.add(name);
}catch{}
function watchStar(p,full=false){
  const saved=watched.has(p.name),action=saved?'Remove from watchlist':'Add to watchlist';
  return `<button type="button" data-watch aria-pressed="${saved}" aria-label="${action} · ${esc(p.name)}" title="${action}">${saved?'★':'☆'}${full?(saved?' Watching':' Watch'):''}</button>`;
}
// Import once per local editor. A removed player stays removed on reload.
// No reader of the published site receives the editor's watchlist.
function importFilmList(){
  if(!PLAYER_EDITING_ENABLED)return;
  const key='np-film-import-'+FILM_CLASS;
  try{
    if(localStorage.getItem(key))return;
    for(const p of state.players)if(isFilmProspect(p))watched.add(p.name);
    localStorage.setItem('np-watch-2027',JSON.stringify([...watched]));
    localStorage.setItem(key,'1');
  }catch{}
}
function updateWatchButton(){
  const filter=$('#filmFilter');
  filter.hidden=!PLAYER_EDITING_ENABLED;
  const list=state.players.filter(p=>isFilmProspect(p)&&watched.has(p.name));
  const goalies=list.filter(isGoalie).length;
  filter.textContent='Film review · '+list.length;
  filter.setAttribute('aria-pressed',String(filmOnly));
  $('#watchFilter').textContent=`${watchOnly?'★':'☆'} Watchlist · ${watched.size}`;
  $('#watchFilter').setAttribute('aria-pressed',String(watchOnly));
  $('#watchHint').textContent=filmOnly?`${list.length-goalies} skaters · ${goalies} goalies`:watchOnly?'Saved on this device · switch between skaters and goalies':'';
}
function toggleWatch(p){
  if(watched.has(p.name))watched.delete(p.name);else watched.add(p.name);
  renderPlayers();
  try{localStorage.setItem('np-watch-2027',JSON.stringify([...watched]));}
  catch{$('#watchHint').textContent='Watchlist available only in this tab';}
}
function stockGroup(){
  return state.players.map(p=>{
    const draft=playerForSeason(p,'draft'),base=playerForSeason(p,'d1');
    const change=showNewGrade(p)||needsGrade(base)||needsGrade(draft)?null:Math.round((overall(draft)-overall(base))*10)/10;
    return {...draft,_o:overall(draft),_delta:change,_base:formatOverall(base),_team:stockDraftTeam(p),_league:stockDraftLeague(p)};
  });
}
function stockRow(p){
  const d=p._delta;
  return `<button type="button" class="stock-row" data-id="${p.id}">${thumb(p,'stock-thumb')}
    <span class="stock-player"><strong>${esc(p.name)} ${flagFor(p.country)}</strong><small>${esc([p.pos,p._team,p._league].filter(Boolean).join(' · '))}</small></span>
    <span class="stock-scores"><b>${formatOverall(p)}</b><small>D-1 ${p._base}</small></span>
    <span class="stock-delta ${d>0?'up':d<0?'down':'flat'}">${d?(d>0?'+':'')+d.toFixed(1):showNewGrade(p)?'NEW':'—'}</span></button>`;
}
function homeUpdates(){
  const latest=stockGroup().filter(p=>p._delta).sort((a,b)=>Math.abs(b._delta)-Math.abs(a._delta))[0];
  const fresh=state.players.filter(isNewProspect);
  $('#homeUpdates').innerHTML=`${latest?`<button data-id="${latest.id}">Latest movers · ${esc(latest.name)} ${latest._delta>0?'+':''}${latest._delta.toFixed(1)}</button>`:''}
    ${fresh.length?`<button id="newClass">Newly added · ${fresh.length} prospects</button>`:''}
    <a href="/about/">About &amp; methodology</a><time>${BOARD_RELEASE}</time>`;
  const mover=$('#homeUpdates [data-id]');
  if(mover)mover.onclick=()=>openView(mover.dataset.id,'draft');
  if($('#newClass'))$('#newClass').onclick=()=>{$('.tab[data-view="board"]').click();$('#lBody .fresh')?.scrollIntoView({block:'center'});};
}
function cardViewHTML(p,season){
  const goalie=isGoalie(p),labels=goalie?GOALIE_ATTR_LABELS:LBL,empty=needsGrade(p),role=cleanRole(p.role);
  const team=season==='draft'?stockDraftTeam(p):p.statsTeam||p.team;
  const league=season==='draft'?stockDraftLeague(p):p.league;
  const photo=portraitFor(p),proof=ELIGIBILITY_2027[p.name];
  const stats=season==='draft'?draftYearProductionFor(p):p;
  const keys=goalie?['games','wins','gaa','svPct','shutouts']:['games','goals','assists','points','ppg'];
  const statLabels=goalie?['GP','W','GAA','SV%','SO']:['GP','G','A','PTS','P/GP'];
  const line=keys.map((key,i)=>{
    const value=stats?.[key],digits=key==='svPct'?3:['ppg','gaa'].includes(key)?2:0;
    return `<span><small>${statLabels[i]}</small><b>${hasStat(value)?Number(value).toFixed(digits):'—'}</b></span>`;
  }).join('');
  const portrait=photo?`<img src="${esc(photo)}" data-fallback-initials="${esc(initials(p.name))}" alt="${esc(p.name)}">`:`<div class="card-sweater"><span>${esc(initials(p.name))}</span></div>`;
  const names=p.name.split(' '),first=names.shift();
  return `<article class="hockey-file">
    <div class="trading-card">
      <div class="card-grade"><strong>${formatOverall(p)}</strong><small>${empty?'Unrated':'OVR'}</small><span>${esc(p.pos)}</span></div>
      <div class="portrait">${portrait}</div>
      <div class="nameplate"><span>${esc(first)}</span><strong style="font-size:${Math.min(13,158/Math.max(1,names.join(' ').length))}cqw">${esc(names.join(' '))}</strong></div>
    </div>
    <div class="report">
      <header>${teamMark(team,'table-team-mark',p.country)}<div><strong>${esc(team||'Club unavailable')}</strong>
        <small>${esc([league,p.height,p.weight,p.shot&&(goalie?'Catches ':'Shoots ')+p.shot].filter(Boolean).join(' · '))}</small><small class="card-origin">${flagFor(p.country)} ${esc(p.country)}</small></div></header>
      <div class="report-title"><b>${empty?'Evaluation pending':goalie?'Goalie attributes':tierOf(overall(p)).name.replace('Allstar','All-Star')}</b><span>${season==='draft'?'2026–27':'2025–26'}</span></div>
      <div class="meters">${ATTRS.map(([key])=>`<div class="skill-meter"><span>${labels[key]}</span><meter min="0" max="100" value="${empty?0:p[key]}" aria-label="${labels[key]}"></meter><b>${empty?'—':p[key]}</b></div>`).join('')}</div>
      <div class="card-line">${line}</div>
    </div>
    ${season==='draft'&&PLAYER_EDITING_ENABLED&&isFilmProspect(p)?`<div class="film-status"><b>Film review</b> Proposed ${overall({...p,...DRAFT_RATING_REVIEW[p.name].ratings}).toFixed(1)} · ${p._pendingSave?'Pending save':p._ratingRevision?'Manual grade '+formatOverall(p):'Awaiting review'}</div>`:''}
    ${role.length>1?`<details class="notes"><summary><b>${esc(role[0])}</b><span>Scout notes</span></summary><ul>${role.slice(1).map(note=>`<li>${esc(note)}</li>`).join('')}</ul></details>`:
      role.length?`<div class="notes"><b>${esc(role[0])}</b></div>`:''}
    <div class="card-actions">${watchStar(p,true)}<button id="compareCard">Compare</button><button id="shareCard">Copy link</button><button id="flipSeason">${season==='draft'?'View D-1':'Draft year'}</button></div>
    <details class="history"><summary>Season history &amp; team path</summary>
      <p class="evidence"><a href="${esc(proof.source==='NHL'?SCOUTING_LIST:proof.source)}" target="_blank" rel="noopener">Born ${proof.dob}</a> · ${proof.reentry?'2027 re-entry':'First eligible in 2027'}${photoCredit(p)}</p>
      ${seasonStatsHTML(p)}${teamPathHTML(p)}
    </details>
  </article>`;
}

function bindCard(p,season){
  const star=$('#cardEditor [data-watch]');
  star.onclick=()=>{toggleWatch(p);star.outerHTML=watchStar(p,true);bindCard(p,season);};
  $('#compareCard').onclick=()=>compareProspects(p,season);
  $('#flipSeason').onclick=()=>openView(p.id,season==='draft'?'d1':'draft');
  $('#shareCard').onclick=async e=>{
    const link=location.origin+'/prospects/'+playerSlug(p.name)+'/';
    try{await navigator.clipboard.writeText(link);e.target.textContent='Copied';}
    catch{window.prompt('Copy prospect link',link);}
  };
}
function compareProspects(first,season){
  const dialog=$('#playerCompare'),goalie=isGoalie(first),pool=state.players.filter(p=>isGoalie(p)===goalie);
  const sides=[first,pool.find(p=>p.id!==first.id&&watched.has(p.name))||pool.find(p=>p.id!==first.id)];
  if(!sides[1])return;
  const ordered=pool.slice().sort((a,b)=>a.name.localeCompare(b.name));
  function draw(){
    const pair=sides.map(p=>playerForSeason(p,season));
    const row=(label,values)=>`<div class="pair-line"><b>${esc(values[0]??'—')}</b><span>${esc(label)}</span><b>${esc(values[1]??'—')}</b></div>`;
    const statKeys=goalie?['games','gaa','svPct','wins','losses','shutouts']:['games','goals','assists','points','ppg'];
    $('#pairContent').innerHTML=`<div class="pair-choices">${pair.map((p,i)=>`<div>${thumb(p)}<select aria-label="Player ${i+1}">${ordered.filter(o=>o.id!==pair[1-i].id).map(o=>`<option value="${o.id}" ${o.id===p.id?'selected':''}>${esc(o.name)}</option>`).join('')}</select><small>${esc(p.pos)} · ${season==='draft'?esc(stockDraftTeam(p)):esc(p.statsTeam||p.team||'—')}</small></div>`).join('')}</div>
      <button id="pairSeason">${season==='draft'?'2026–27 · Show D-1':'2025–26 · Show draft year'}</button>
      ${row('Overall',pair.map(formatOverall))}
      ${ATTRS.map(([k])=>row((goalie?GOALIE_ATTR_LABELS:LBL)[k],pair.map(p=>needsGrade(p)?'—':p[k]))).join('')}
      ${statKeys.map(k=>row(P_LABELS[k],pair.map(p=>{const v=(season==='draft'?draftYearProductionFor(p):p)?.[k];return hasStat(v)?k==='svPct'?Number(v).toFixed(3):v:'—';}))).join('')}`;
    $$('#pairContent select').forEach((e,i)=>e.onchange=()=>{sides[i]=byId(e.value);draw();});
    $('#pairSeason').onclick=()=>{season=season==='draft'?'d1':'draft';draw();};
  }
  draw();dialog.showModal();
}
function setupProspects(){
  $('#boardDate').textContent=BOARD_RELEASE;
  updateWatchButton();
  $('#watchFilter').onclick=()=>{filmOnly=false;watchOnly=!watchOnly;renderPlayers();};
  $('#filmFilter').onclick=()=>{
    watchOnly=false;filmOnly=!filmOnly;
    if(filmOnly&&prospectSeasonView!=='draft')setProspectSeasonView('draft');
    else renderPlayers();
  };
  $('#comparePlayers').onclick=()=>{
    const p=byId($('#pBody tr[data-id]')?.dataset.id)||state.players.find(p=>isGoalie(p)===(pPlayerType==='goalie'));
    if(p)compareProspects(p,prospectSeasonView);
  };
  $('#playerCompare .x').onclick=()=>$('#playerCompare').close();
}
