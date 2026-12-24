document.addEventListener('error',event=>{
  const image=event.target;if(!(image instanceof HTMLImageElement))return;
  if(image.dataset.fallbackInitials!==undefined){
    const replacement=document.createElement(image.id==='ceImg'?'div':'span');
    if(image.id)replacement.id=image.id;
    replacement.className=image.id==='ceImg'?'ph':image.className;
    replacement.textContent=image.dataset.fallbackInitials;
    image.replaceWith(replacement);
  }else if(image.dataset.removeOnError!==undefined)image.remove();
},true);
function load(){ const raw=rawGet(); let migrated=false;
  if(raw){ try{state=JSON.parse(raw);}catch(e){state=seedState();} } else state=seedState();
  const pending=new Map();
  if(raw&&PLAYER_EDITING_ENABLED){
    migrated=reconcileLegacyRatings(state)||migrated;
    for(const player of state.players)if(player._pendingSave)pending.set(player.name,{...player});
  }
  if(state.seedVersion!==SEED_VERSION){
    const have=new Map(state.players.map(p=>[(p.name||'').trim().toLowerCase(),p]));
    seedState().players.forEach(sp=>{
      const key=(sp.name||'').trim().toLowerCase(),existing=have.get(key);
      if(!existing){const added={id:uid(),...sp};state.players.push(added);have.set(key,added);return;}
      const isEp2027Import=(sp.hlinka2026||sp.league==='U18 Nationell'||['Nathaniel Chizik','Ben Geiger','Braden Horton','Freddie Schneider'].includes(sp.name))&&/^https:\/\/www\.eliteprospects\.com\/player\//.test(sp.source||'');
      if(isEp2027Import){
        // Ratings are deliberately excluded: locally edited scouting grades are authoritative.
        ['team','draftTeam','draftLeague','statsTeam','league','pos','country','shot','height','weight','dob','birthplace','games','goals','assists','points','ppg','source','statLines'].forEach(field=>{existing[field]=sp[field];});
        if(sp.headshot)existing.headshot=sp.headshot;
      }
    });
    state.seedVersion=SEED_VERSION; migrated=true;
  }
  const migrateCountries=state.countryDataVersion!==COUNTRY_DATA_VERSION,migratePoints=state.pointStatsVersion!==POINT_STATS_VERSION,migrateBios=state.bioDataVersion!==BIO_DATA_VERSION,migrateStatLines=state.statLinesVersion!==STAT_LINES_VERSION,migrateGoalieGrades=state.goalieGradesVersion!==GOALIE_GRADES_VERSION,migrateDefaultGrades=state.defaultGradeVersion!==DEFAULT_GRADE_VERSION;
  if(state.recoveredU18RatingsVersion!==RECOVERED_U18_RATINGS_VERSION){
    state.players.forEach(player=>{const recovered=RECOVERED_U18_RATINGS[player.name];if(recovered){Object.assign(player,recovered);player._localEdit=true;player.previousOverall=overall(player);}});
    state.recoveredU18RatingsVersion=RECOVERED_U18_RATINGS_VERSION;migrated=true;
  }
  if(state.draftTeamDataVersion!==DRAFT_TEAM_DATA_VERSION){
    state.players.forEach(player=>Object.assign(player,verifiedDraftTeamDataFor(player)));
    state.draftTeamDataVersion=DRAFT_TEAM_DATA_VERSION;migrated=true;
  }
  if(state.codePlayerRatingFingerprint!==CODE_PLAYER_RATING_FINGERPRINT){
    const overrides=typeof LOCAL_PLAYER_OVERRIDES==='object'&&LOCAL_PLAYER_OVERRIDES?LOCAL_PLAYER_OVERRIDES:{};
    state.players.forEach(player=>{
      if(pending.has(player.name))return;
      const override=codeBackedRatingOverride(player.name,overrides[player.name]||{});
      if(overrides[player.name]||DRAFT_RATING_REVIEW[player.name])applyCodeBackedRatings(player,override);
    });
    state.codePlayerRatingFingerprint=CODE_PLAYER_RATING_FINGERPRINT;migrated=true;
  }
  state.players.forEach(player=>{
    const name=PLAYER_NAME_CORRECTIONS[player.name]||player.name,sourceRatings=SOURCE_RATINGS_BY_PLAYER[name];
    if(sourceRatings&&!player._localEdit&&ATTRS.some(([key])=>Number(player[key])!==sourceRatings[key])){Object.assign(player,sourceRatings);migrated=true;}
  });
  state.players.forEach(p=>{ if(!p.id)p.id=uid(); const correctedName=PLAYER_NAME_CORRECTIONS[p.name];if(correctedName){p.name=correctedName;migrated=true;} const country=migrateCountries&&(COUNTRY_BY_PLAYER[p.name]||SEED_COUNTRY_BY_PLAYER[p.name]); if(country&&p.country!==country){p.country=country;migrated=true;} const bio=migrateBios&&EP_BIOS[p.name]; if(bio){const{photo,...facts}=bio;Object.assign(p,facts);if(!p.headshot&&photo)p.headshot=photo;migrated=true;} const stats=migratePoints&&POINT_STATS[p.name]; if(stats){const{team:rawStatsTeam,...production}=stats;Object.assign(p,production);p.statsTeam=cleanTeamName(rawStatsTeam)||p.statsTeam||'';p.team=SEED_TEAM_BY_PLAYER[p.name]||p.team||p.statsTeam;migrated=true;} const role=cleanRole(p.role); if(JSON.stringify(role)!==JSON.stringify(p.role)){p.role=role;migrated=true;} if(p.name==='Hampus Zirath'&&!p.headshot){p.headshot=HAMPUS_ZIRATH_PHOTO;migrated=true;} if(p.headshot==null)p.headshot='';
    const cleanTeam=cleanTeamName(p.team);if(cleanTeam!==p.team){p.team=cleanTeam;migrated=true;}
    const refreshedLines=(typeof POINT_STAT_LINES==='object'&&POINT_STAT_LINES[p.name])||VERIFIED_STAT_LINES[p.name];if(migrateStatLines&&refreshedLines){p.statLines=refreshedLines;migrated=true;}
    const goalieGrades=migrateGoalieGrades&&GOALIE_GRADES[p.name];if(goalieGrades){Object.assign(p,goalieGrades);p.previousOverall=overall(p);migrated=true;}
    const defaultGrades=migrateDefaultGrades&&DEFAULT_GRADE_OVERRIDES[p.name],stillDefault=ATTRS.every(([key])=>Number(p[key])===75);if(defaultGrades&&stillDefault){Object.assign(p,defaultGrades);p.role=[];p.previousOverall=overall(p);migrated=true;}
    if(!Number.isFinite(Number(p.previousOverall))){p.previousOverall=overall(p);migrated=true;} });
  const artym=state.players.filter(p=>p.name==='Artyom Mate');
  if(artym.length>1){
    const keep=artym.find(p=>p.country)||artym[0];
    state.players=state.players.filter(p=>p.name!=='Artyom Mate'||p===keep);
    migrated=true;
  }
  const braidenRows=state.players.filter(p=>p.name==='Braiden Scuderi');
  if(braidenRows.length>1){
    const keep=braidenRows.find(p=>p.country==='USA')||braidenRows.find(p=>p.country)||braidenRows[0];
    state.players=state.players.filter(p=>p.name!=='Braiden Scuderi'||p===keep);
    migrated=true;
  }
  if(migrateCountries){state.countryDataVersion=COUNTRY_DATA_VERSION;migrated=true;}
  if(migratePoints){state.pointStatsVersion=POINT_STATS_VERSION;migrated=true;}
  if(migrateBios){state.bioDataVersion=BIO_DATA_VERSION;migrated=true;}
  if(migrateStatLines){state.statLinesVersion=STAT_LINES_VERSION;migrated=true;}
  if(migrateGoalieGrades){state.goalieGradesVersion=GOALIE_GRADES_VERSION;migrated=true;}
  if(migrateDefaultGrades){state.defaultGradeVersion=DEFAULT_GRADE_VERSION;migrated=true;}
  if(state.canonicalRankingsVersion!==CANONICAL_RANKINGS_VERSION){
    const canonical=seedState(),oldIdToName=new Map(state.players.map(player=>[player.id,player.name])),newNameToId=new Map(canonical.players.map(player=>[player.name,player.id]));
    const previousDraft=state.draft||{rounds:1,teams:[],picks:{}},remappedPicks={};
    Object.entries(previousDraft.picks||{}).forEach(([slot,id])=>{const name=oldIdToName.get(id),nextId=newNameToId.get(name);if(nextId)remappedPicks[slot]=nextId;});
    state.players=canonical.players;
    state.draft={...previousDraft,rounds:previousDraft.rounds||1,teams:Array.isArray(previousDraft.teams)?previousDraft.teams:[],picks:remappedPicks};
    state.seedVersion=SEED_VERSION;
    state.canonicalRankingsVersion=CANONICAL_RANKINGS_VERSION;
    migrated=true;
  }
  const resetDraftYearRatings=state.seasonRatingsVersion!==SEASON_RATINGS_VERSION;
  if(resetDraftYearRatings||state.players.some(player=>!player.d1Ratings||!player.draftYearRatings)){
    state.players.forEach(player=>{
      if(!player.d1Ratings)player.d1Ratings=ratingSnapshot(player);
      if(resetDraftYearRatings||!player.draftYearRatings)player.draftYearRatings={...player.d1Ratings,role:cleanRole(player.d1Ratings.role)};
      if(resetDraftYearRatings)delete player.draftPreviousOverall;
    });
    state.seasonRatingsVersion=SEASON_RATINGS_VERSION;migrated=true;
  }
  // A changed ratings file or rebuilt roster must not replace a pending browser edit.
  for(const edit of pending.values()){
    const current=state.players.find(player=>player.name===edit.name);
    if(current)Object.assign(current,edit,{id:current.id,_localEdit:true});
    else state.players.push(edit);
  }
  if(!state.draft)state.draft={rounds:1,teams:[],picks:{}}; if(!state.draft.picks)state.draft.picks={}; if(!Array.isArray(state.draft.teams)){state.draft.teams=[];migrated=true;}
  for(const player of state.players)if(player.localProfile)registerLocalProfile(player.name,player.localProfile);
  for(const seed of SEED_PLAYERS.filter(p=>p.localProfile)){
    if(!state.players.some(p=>p.name===seed.name)){state.players.push({...seed,id:uid()});migrated=true;}
  }
  const held=state.players.filter(p=>!eligible2027(p.name));
  if(held.length){
    state.heldPlayers=[...(state.heldPlayers||[]),...held];
    state.players=state.players.filter(p=>eligible2027(p.name));
    migrated=true;
  }
  for(const p of state.players)p.dob=ELIGIBILITY_2027[p.name].dob;
  if(migrated) save(); }
const save=()=>rawSet(JSON.stringify(state));
const byId=id=>state.players.find(p=>p.id===id);

$$('.tab').forEach(t=>t.onclick=()=>{
  $$('.tab').forEach(x=>x.classList.remove('active')); t.classList.add('active');
  $$('.view').forEach(v=>v.classList.remove('active')); $('#view-'+t.dataset.view).classList.add('active');
  if(t.dataset.view==='players')renderPlayers();
  if(t.dataset.view==='home')renderHome(); if(t.dataset.view==='draft2026')renderDraft2026(); if(t.dataset.view==='board')renderBoard(); if(t.dataset.view==='stock')renderStock(); if(t.dataset.view==='forum')renderForum(); if(t.dataset.view==='draft')renderDraft();
});
$$('[data-go]').forEach(b=>b.onclick=()=>{ const tab=$(`.tab[data-view="${b.dataset.go}"]`); if(tab)tab.click(); });
const segOn=(sel,btn)=>{ $$(sel+' button').forEach(b=>b.classList.remove('on')); btn.classList.add('on'); };
const POSITION_FILTERS=['C','LW','RW','D','G'];
const posMatch=(p,f)=>f==='all'?true:f==='F'?(!isD(p.pos)&&!positionTokens(p.pos).includes('G')):positionTokens(p.pos).includes(f);

const heightInches=h=>{const m=String(h||'').match(/(\d+)\D+(\d+)/);return m?(+m[1]*12)+(+m[2]):0;};
const weightLbs=w=>Number(String(w||'').match(/\d+/)?.[0]||0);
const PROSPECT_PRODUCTION_KEYS=['games','goals','assists','points','ppg','gaa','svPct','wins','losses','shutouts'];
const P_NUMERIC=['height','weight','games','goals','assists','points','ppg','gaa','svPct','wins','losses','shutouts','ovr'];
const P_VALUES=['country','pos','shot','league','team','tier'];
const P_LABELS={player:'Player',country:'Nationality',pos:'Position',shot:'Shoots / catches',height:'Height',weight:'Weight',league:'League',team:'Team',games:'Games played',goals:'Goals',assists:'Assists',points:'Points',ppg:'Points per game',gaa:'Goals-against average',svPct:'Save percentage',wins:'Wins',losses:'Losses',shutouts:'Shutouts',ovr:'Overall',tier:'Tier'};
let pTableFilters={player:'',...Object.fromEntries(P_VALUES.map(k=>[k,''])),...Object.fromEntries(P_NUMERIC.map(k=>[k,{min:'',max:''}]))},pTableSort={key:'ovr',dir:'desc'},pOpenColumn=null,pPlayerType='skater',prospectSeasonView='draft';
const prospectSeasonLabel=()=>prospectSeasonView==='draft'?'Draft year':'D-1 year';
function renderDraftPointsUpdate(){
  const updatedAt=typeof DRAFT_YEAR_STATS_META==='object' ? DRAFT_YEAR_STATS_META?.updatedAt : null;
  if(!updatedAt)return;
  const date=new Date(updatedAt);
  if(Number.isNaN(date.getTime()))return;

  const label=$('#draftPointsUpdate');
  const time=label.querySelector('time');
  time.dateTime=date.toISOString();
  time.textContent=new Intl.DateTimeFormat('en-CA',{
    dateStyle:'long',
    timeZone:'America/Toronto'
  }).format(date);
  label.hidden=false;
}
function prospectTeamFor(p){return prospectSeasonView==='draft'?(draftYearProductionFor(p)?.team||prospectDraftTeamFor(p)):(p.statsTeam||p.team||'');}
function prospectLeagueFor(p){const team=prospectTeamFor(p);return prospectSeasonView==='draft'?(draftYearProductionFor(p)?.league||p.draftLeague||leagueForTeam(team,p.country)||''):(p.league||leagueForTeam(team,p.country)||'');}
function prospectStatFor(p,key){if(prospectSeasonView==='draft'&&PROSPECT_PRODUCTION_KEYS.includes(key))return draftYearProductionFor(p)?.[key]??'';return p[key];}
function syncProspectSeasonToggles(){
  $$('#prospectSeasonToggle [data-prospect-season], #leaderSeasonToggle [data-prospect-season]').forEach(btn=>btn.classList.toggle('on',btn.dataset.prospectSeason===prospectSeasonView));
  const rankHead=$('#leaderRankHead');if(rankHead)rankHead.innerHTML=prospectSeasonView==='draft'?'Rank <small>Δ D-1</small>':'Rank';
}
function setProspectSeasonView(view){
  prospectSeasonView=view==='draft'?'draft':'d1';
  pTableFilters.team='';pTableFilters.league='';
  PROSPECT_PRODUCTION_KEYS.forEach(key=>{if(pTableFilters[key])pTableFilters[key]={min:'',max:''};});
  closePlayerMenu();closeLeaderMenu();syncProspectSeasonToggles();renderPlayers();if($('#view-board').classList.contains('active'))renderBoard();
}
const pHeaderButton=(key,label,cls='')=>`<th class="${cls}"${key==='player'?' colspan="2"':''}><button class="th-filter p-th-filter" data-pcol="${key}">${label} <span${key==='player'?' class="header-icon"':''}>↕</span></button></th>`;
function renderPlayerTableFrame(){
  const goalie=pPlayerType==='goalie';
  $('#pCols').innerHTML=goalie?'<col class="p-photo"><col class="p-player"><col class="p-country"><col class="p-shot"><col class="p-height"><col class="p-weight"><col class="p-league"><col class="p-team"><col class="p-games"><col class="p-gaa"><col class="p-svpct"><col class="p-wins"><col class="p-losses"><col class="p-shutouts"><col class="p-overall"><col class="p-tier">':'<col class="p-photo"><col class="p-player"><col class="p-country"><col class="p-position"><col class="p-shot"><col class="p-height"><col class="p-weight"><col class="p-league"><col class="p-team"><col class="p-games"><col class="p-goals"><col class="p-assists"><col class="p-points"><col class="p-ppg"><col class="p-overall"><col class="p-tier">';
  const shared=`${pHeaderButton('player','Player')} ${pHeaderButton('country','Nationality')} ${goalie?'':pHeaderButton('pos','Position')} ${pHeaderButton('shot',goalie?'Catches':'Shoots','c')} ${pHeaderButton('height','Height','c')} ${pHeaderButton('weight','Weight','c')} ${pHeaderButton('league','League')} ${pHeaderButton('team',prospectSeasonView==='draft'?'Draft Year Team':'D-1 Team')} ${pHeaderButton('games',prospectSeasonView==='draft'?'Draft GP':'D-1 GP','c')}`;
  const production=goalie?`${pHeaderButton('gaa','Goals-Against Average','c')} ${pHeaderButton('svPct','Save Percentage','c')} ${pHeaderButton('wins','Wins','c')} ${pHeaderButton('losses','Losses','c')} ${pHeaderButton('shutouts','Shutouts','c')}`:`${pHeaderButton('goals','Goals','c')} ${pHeaderButton('assists','Assists','c')} ${pHeaderButton('points','Points','c')} ${pHeaderButton('ppg','Points / Game','c')}`;
  $('#pHead').innerHTML=`<tr>${shared}${production}${pHeaderButton('ovr','Overall','c')}${pHeaderButton('tier','Tier')}</tr>`;
  $$('.players-table .p-th-filter').forEach(btn=>btn.onclick=e=>{e.stopPropagation();if(pOpenColumn===btn.dataset.pcol){closePlayerMenu();return;}renderPlayerMenu(btn.dataset.pcol,btn);});
}
function pColumnValue(p,key){if(key==='ovr')return p._o;if(key==='tier')return needsGrade(p)?'Unrated':tierOf(p._o).name;if(key==='height')return heightInches(p.height);if(key==='weight')return weightLbs(p.weight);if(key==='player')return p.name;if(key==='league')return prospectLeagueFor(p);if(key==='team')return prospectTeamFor(p);if(PROSPECT_PRODUCTION_KEYS.includes(key))return prospectStatFor(p,key);return p[key]; }
function pFilterValues(key){ if(key==='country')return [...new Set(state.players.flatMap(p=>String(p.country||'').split(/\s*\/\s*/)).filter(Boolean))].sort(); if(key==='pos')return POSITION_FILTERS.filter(pos=>state.players.some(p=>positionTokens(p.pos).includes(pos))); if(key==='tier')return TIERS.map(t=>t.name); return [...new Set(state.players.map(p=>pColumnValue(p,key)).filter(Boolean))].sort(); }
function updatePlayerHeaders(){ $$('.players-table .p-th-filter').forEach(btn=>{const key=btn.dataset.pcol,active=pTableSort&&pTableSort.key===key,filtered=P_NUMERIC.includes(key)?(pTableFilters[key].min!==''||pTableFilters[key].max!==''):pTableFilters[key]!=='';btn.classList.toggle('active',active);btn.classList.toggle('filtered',filtered);const icon=btn.querySelector('span');if(key==='player'&&!active)icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4 4"></path></svg>';else icon.textContent=active?(pTableSort.dir==='asc'?'↑':'↓'):'↕';}); }
function closePlayerMenu(){ $('#pColumnMenu').hidden=true;pOpenColumn=null; }
function renderPlayerMenu(key,anchor){
  const menu=$('#pColumnMenu'),numeric=P_NUMERIC.includes(key),valueColumn=P_VALUES.includes(key);
  const filter=key==='player'?`<label>Contains<input id="pTextFilter" type="text" value="${esc(pTableFilters.player)}" placeholder="Search player name"></label>`:valueColumn?`<label>Show<select id="pValueFilter"><option value="">All values</option>${pFilterValues(key).map(v=>`<option value="${esc(v)}" ${pTableFilters[key]===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`:`<div class="column-range"><label>Minimum<input id="pMinFilter" type="number" value="${pTableFilters[key].min}" placeholder="Any"></label><label>Maximum<input id="pMaxFilter" type="number" value="${pTableFilters[key].max}" placeholder="Any"></label></div>`;
  const label=key==='team'?`${prospectSeasonLabel()} team`:P_LABELS[key];
  menu.innerHTML=`<div class="column-menu-head"><strong>${label}</strong><button id="pMenuClose">×</button></div><div class="column-sort"><button data-psort="asc">↑ Sort ascending</button><button data-psort="desc">↓ Sort descending</button></div><div class="column-menu-filter">${filter}</div><button class="column-clear" id="pClearColumn">Clear ${label} filter</button>${pTableSort?'<button class="column-clear clear-sort" id="pClearSort">Clear table sorting</button>':''}`;
  const rect=anchor.getBoundingClientRect();menu.style.left=Math.min(rect.left,window.innerWidth-255)+'px';menu.style.top=(rect.bottom+5)+'px';menu.hidden=false;pOpenColumn=key;menu.onclick=e=>e.stopPropagation();$('#pMenuClose').onclick=closePlayerMenu;
  $$('#pColumnMenu [data-psort]').forEach(b=>b.onclick=()=>{pTableSort={key,dir:b.dataset.psort};updatePlayerHeaders();renderPlayers();closePlayerMenu();});
  const text=$('#pTextFilter'),select=$('#pValueFilter'),min=$('#pMinFilter'),max=$('#pMaxFilter');if(text)text.oninput=()=>{pTableFilters.player=text.value;renderPlayers();};if(select)select.onchange=()=>{pTableFilters[key]=select.value;renderPlayers();};if(min)min.oninput=()=>{pTableFilters[key].min=min.value;renderPlayers();};if(max)max.oninput=()=>{pTableFilters[key].max=max.value;renderPlayers();};
  $('#pClearColumn').onclick=()=>{if(numeric)pTableFilters[key]={min:'',max:''};else pTableFilters[key]='';renderPlayers();renderPlayerMenu(key,anchor);};setTimeout(()=>{const focus=$('#pTextFilter')||$('#pValueFilter')||$('#pMinFilter');if(focus)focus.focus();},0);
  const clearSort=$('#pClearSort');if(clearSort)clearSort.onclick=()=>{pTableSort=null;renderPlayers();closePlayerMenu();};
}
document.addEventListener('click',e=>{if(!$('#pColumnMenu').hidden&&!e.target.closest('#pColumnMenu'))closePlayerMenu();});
function renderPlayers(){
  updateWatchButton();
  renderPlayerTableFrame();
  syncProspectSeasonToggles();
  let list=state.players.filter(p=>filmOnly?isFilmProspect(p)&&watched.has(p.name):!watchOnly||watched.has(p.name)).map(p=>({...playerForSeason(p,prospectSeasonView),_o:overallForSeason(p,prospectSeasonView)})).filter(p=>pPlayerType==='goalie'?isGoalie(p):!isGoalie(p));const q=pTableFilters.player.trim().toLowerCase();
  list=list.filter(p=>(!q||p.name.toLowerCase().includes(q))&&P_VALUES.every(k=>{if(!pTableFilters[k])return true;if(k==='country')return String(p.country||'').split(/\s*\/\s*/).includes(pTableFilters[k]);if(k==='pos')return positionTokens(p.pos).includes(pTableFilters[k]);return String(pColumnValue(p,k))===pTableFilters[k];})&&P_NUMERIC.every(k=>{const f=pTableFilters[k],v=pColumnValue(p,k),missing=PROSPECT_PRODUCTION_KEYS.includes(k)&&!hasStat(v);if((f.min!==''||f.max!=='')&&missing)return false;return(f.min===''||Number(v)>=+f.min)&&(f.max===''||Number(v)<=+f.max);}));
  if(pTableSort)list.sort((a,b)=>{const av=pColumnValue(a,pTableSort.key),bv=pColumnValue(b,pTableSort.key),am=av===''||av==null,bm=bv===''||bv==null;if(am!==bm)return am?1:-1;const cmp=P_NUMERIC.includes(pTableSort.key)?Number(av)-Number(bv):String(av).localeCompare(String(bv));return pTableSort.dir==='asc'?cmp:-cmp;});
  updatePlayerHeaders();$('#pCount').textContent=`${list.length} ${list.length===1?'player':'players'}`;
  const b=$('#pBody');
  if(!list.length){ b.innerHTML=`<tr><td colspan="16" class="empty">No prospects match the current table filters.</td></tr>`; return; }
  b.innerHTML=list.map(p=>{ const t=needsGrade(p)?{name:"Unrated",color:"#e1eaf3"}:tierOf(p._o),goalie=isGoalie(p),seasonTeam=prospectTeamFor(p),seasonLeague=prospectLeagueFor(p);
    return `<tr data-id="${p.id}">
      <td style="width:48px">${thumb(p)}</td>
      <td><div class="pl"><div><div class="nm">${watchStar(p)}<a href="/prospects/${playerSlug(p.name)}/">${esc(p.name)}</a></div></div></div></td>
      <td><span class="nation-cell" title="${esc(p.country||'')}"><b>${flagFor(p.country)||'—'}</b><small>${esc(p.country||'')}</small></span></td>
      ${goalie?'':`<td><span class="posbadge">${esc(p.pos||'—')}</span></td>`}
      <td class="c">${esc(p.shot||'—')}</td><td class="c tnum">${esc(p.height||'—')}</td><td class="c tnum">${esc(p.weight||'—')}</td>
      <td><span class="prospect-league-cell">${seasonLeague?leagueMark(seasonLeague,'table-league-mark'):''}<span>${esc(seasonLeague||'—')}</span></span></td>
      <td><span class="team-cell">${teamMark(seasonTeam,'table-team-mark',p.country)}<span>${esc(seasonTeam||'')}</span></span></td>
      <td class="c statnum tnum">${showStat(prospectStatFor(p,'games'))}</td>${goalie?`<td class="c statnum tnum">${showStat(prospectStatFor(p,'gaa'),2)}</td><td class="c statnum strong tnum">${hasStat(prospectStatFor(p,'svPct'))?Number(prospectStatFor(p,'svPct')).toFixed(3).replace(/^0/,''):''}</td><td class="c statnum tnum">${showStat(prospectStatFor(p,'wins'))}</td><td class="c statnum tnum">${showStat(prospectStatFor(p,'losses'))}</td><td class="c statnum tnum">${showStat(prospectStatFor(p,'shutouts'))}</td>`:`<td class="c statnum tnum">${showStat(prospectStatFor(p,'goals'))}</td><td class="c statnum tnum">${showStat(prospectStatFor(p,'assists'))}</td><td class="c statnum strong tnum">${showStat(prospectStatFor(p,'points'))}</td><td class="c statnum tnum">${showStat(prospectStatFor(p,'ppg'),2)}</td>`}
      <td class="c"><span class="ovrn tnum">${formatOverall(p)}</span></td>
      <td class="tier-cell"><span class="chip" style="background:${t.color}">${t.name}</span></td>
    </tr>`; }).join('');
  $$('#pBody tr[data-id]').forEach(tr=>tr.onclick=e=>{
    if(e.metaKey||e.ctrlKey)return;
    e.preventDefault();
    if(e.target.closest('[data-watch]'))return toggleWatch(byId(tr.dataset.id));
    openView(tr.dataset.id);
  });
  hydrateTeamLogos($('#pBody'));
}
$('#playerTypeToggle').onclick=e=>{const btn=e.target.closest('[data-type]');if(!btn)return;pPlayerType=btn.dataset.type;segOn('#playerTypeToggle',btn);pTableFilters={player:'',...Object.fromEntries(P_VALUES.map(k=>[k,''])),...Object.fromEntries(P_NUMERIC.map(k=>[k,{min:'',max:''}]))};pTableSort={key:'ovr',dir:'desc'};closePlayerMenu();renderPlayers();};
$$('#prospectSeasonToggle, #leaderSeasonToggle').forEach(toggle=>toggle.addEventListener('click',e=>{const btn=e.target.closest('[data-prospect-season]');if(btn)setProspectSeasonView(btn.dataset.prospectSeason);}));

let stockSearch='',stockPosition='all',stockLeague='all',stockExpanded=false;
const stockDraftTeam=p=>draftYearProductionFor(p)?.team||prospectDraftTeamFor(p)||'';
const stockDraftLeague=p=>draftYearProductionFor(p)?.league||p.draftLeague||leagueForTeam(stockDraftTeam(p),p.country)||'';
function renderStock(){
  const reviewed=stockGroup();
  const leagues=[...new Set(reviewed.map(player=>player._league).filter(Boolean))].sort(),leagueSelect=$('#stockLeague');
  if(leagueSelect){leagueSelect.innerHTML='<option value="all">All leagues</option>'+leagues.map(league=>`<option value="${esc(league)}" ${stockLeague===league?'selected':''}>${esc(league)}</option>`).join('');if(stockLeague!=='all'&&!leagues.includes(stockLeague))stockLeague='all';leagueSelect.value=stockLeague;}
  const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const query=normalize(stockSearch.trim());
  const matches=reviewed.filter(player=>(stockPosition==='all'||(stockPosition==='F'?!isD(player.pos)&&!isGoalie(player):positionTokens(player.pos).includes(stockPosition)))&&(stockLeague==='all'||player._league===stockLeague)&&(!query||normalize(`${player.name} ${player._team} ${player._league} ${player.country}`).includes(query)));
  const movers=matches.filter(p=>p._delta!==null && p._delta!==0);
  const row=stockRow;
  $('#stockMatches').textContent='All matching prospects · '+matches.length;
  $('#stockPlayers').innerHTML=matches.sort((a,b)=>b._o-a._o).map(row).join('')||'<p>No matching prospects. Try another league or position.</p>';
  const allRisers=movers.filter(p=>p._delta>0).sort((a,b)=>b._delta-a._delta||b._o-a._o),allFallers=movers.filter(p=>p._delta<0).sort((a,b)=>a._delta-b._delta||b._o-a._o),risers=stockExpanded?allRisers:allRisers.slice(0,10),fallers=stockExpanded?allFallers:allFallers.slice(0,10);
  for(const [id,rows] of [['risers',risers],['fallers',fallers]])$('#'+id).closest('.stock-card').hidden=!rows.length;
  $('.stock-grid').hidden=!movers.length;
  $('#risers').innerHTML=risers.map(row).join('');
  $('#fallers').innerHTML=fallers.map(row).join('');
  $('#stockSummary').textContent=`${allRisers.length} riser${allRisers.length===1?'':'s'} · ${allFallers.length} faller${allFallers.length===1?'':'s'}`;
  const scope=$('#stockScopeToggle');scope.textContent=stockExpanded?'Show top 10':'Show all movers';scope.hidden=allRisers.length<=10&&allFallers.length<=10;
  $$('#view-stock [data-id]').forEach(button=>button.onclick=()=>openView(button.dataset.id,'draft'));
}
$('#stockSearch').oninput=event=>{stockSearch=event.target.value;renderStock();};
$('#stockPosition').onchange=event=>{stockPosition=event.target.value;renderStock();};
$('#stockLeague').onchange=event=>{stockLeague=event.target.value;renderStock();};
$('#stockScopeToggle').onclick=()=>{stockExpanded=!stockExpanded;renderStock();};

function renderHome(){
  homeUpdates();
  const counts={};state.players.forEach(p=>String(p.country||'').split(/\s*\/\s*/).filter(Boolean).forEach(country=>counts[country]=(counts[country]||0)+1));
  const countries=Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),max=countries[0]?.[1]||1;
  $('#homeProspectCount').textContent=state.players.length;
  $('#homeCountryCount').textContent=countries.length;
  $('#homeCountryBars').innerHTML=countries.map(([country,count])=>`<button data-country="${esc(country)}" style="--country-share:${Math.max(7,count/max*100).toFixed(1)}%" aria-label="Show ${count} players from ${esc(country)}"><span>${flagFor(country)} ${esc(country)}</span><i><b></b></i><strong>${count}</strong></button>`).join('');
  $$('#homeCountryBars [data-country]').forEach(btn=>btn.onclick=()=>filterPlayersByCountry(btn.dataset.country));
}
function filterPlayersByCountry(country){
  pTableFilters.country=country;
  const tab=$('.tab[data-view="players"]'); if(tab)tab.click(); renderPlayers();
}

let draft26Sort={key:'pick',dir:'asc'},draft26OpenColumn=null,draft26SeasonView='draft';
const D26_NUMERIC=['pick','round','games','goals','assists','points','ppg','gaa','svPct'];
const D26_VALUES=['country','position','nhlTeam','team','league'];
const D26_LABELS={pick:'Pick',round:'Round',player:'Player',country:'Nationality',position:'Position',nhlTeam:'Drafted by',team:'2025–26 club',league:'League',games:'Games played',goals:'Goals',assists:'Assists',points:'Points',ppg:'Points per game',gaa:'Goals-against average',svPct:'Save percentage'};
let draft26Filters={player:'',position:'',nhlTeam:'',team:'',league:'',country:'',...Object.fromEntries(D26_NUMERIC.map(k=>[k,{min:'',max:''}]))};
const draft26Country=player=>DRAFT_2026_COUNTRIES?.[player.pick]||'';
const draft26Value=(player,key)=>key==='country'?draft26Country(player):(player[key]??'');
const draft26Label=key=>key==='team'&&draft26SeasonView==='d1'?'D-1 club':D26_LABELS[key];
const draft26D1Rows=()=>typeof DRAFT_2026_D1_DATA!=='undefined'&&Array.isArray(DRAFT_2026_D1_DATA)?DRAFT_2026_D1_DATA:[];
const draft26D1Map=()=>new Map(draft26D1Rows().flatMap(row=>[[`pick:${row.pick}`,row],[`player:${String(row.player||'').toLowerCase()}`,row]]));
const draft26FirstValue=value=>String(value||'').split(/\s*\/\s*/).find(Boolean)||'';
const draft26LogoTeam=d1=>{
  if(d1?.logoTeam)return d1.logoTeam;
  const lines=Array.isArray(d1?.lines)?d1.lines:[];
  return (lines.find(line=>line.team&&!/\b(all|u1[6789]|u20)\b/i.test(line.team)&&!/(Canada|USA|Sweden|Finland|Czechia|Russia|Slovakia|Latvia|Denmark|Germany|Norway|Switzerland|Belarus|Hungary|Lithuania|Moldova)\s+U\d+/i.test(line.team))||lines.find(line=>line.team)||{}).team||d1?.team||'';
};
function draft26DisplayRow(player,d1Map=draft26D1Map()){
  if(draft26SeasonView!=='d1')return player;
  const d1=d1Map.get(`pick:${player.pick}`)||d1Map.get(`player:${String(player.player||'').toLowerCase()}`);
  return {...player,team:d1?.team||'',logoTeam:d1?draft26LogoTeam(d1):'',league:d1?.league||'',games:d1?.games??'',goals:d1?.goals??'',assists:d1?.assists??'',points:d1?.points??'',ppg:d1?.ppg??'',gaa:d1?.gaa??'',svPct:d1?.svPct??'',_d1Missing:!d1};
}
const DRAFT26_LEAGUE_LOGOS={OHL:'assets/leagues/ohl.png',WHL:'assets/leagues/whl.gif',USHL:'assets/leagues/ushl.png',QMJHL:'assets/leagues/qmjhl.png',NCAA:'assets/leagues/ncaa.svg',NTDP:'assets/teams/u-s-national-u18-team.gif',SHL:'assets/leagues/shl.svg',Liiga:'assets/leagues/liiga.svg',HockeyAllsvenskan:'assets/leagues/hockeyallsvenskan.svg','HockeyAllsv...':'assets/leagues/hockeyallsvenskan.svg',NAHL:'assets/leagues/nahl.svg',KHL:'assets/leagues/khl.png',GOJHL:'assets/leagues/gojhl.png'};
const DRAFT26_LEAGUE_COUNTRIES={OHL:'Canada',WHL:'Canada',QMJHL:'Canada',USHL:'USA',MHL:'Russia','U20 Nationell':'Sweden','J20 Nationell':'Sweden','J18 Region':'Sweden','J18 Nationell':'Sweden','J18 Div.1':'Sweden','U20 SM-sarja':'Finland','U18 SM-sarja':'Finland','U20 Mestis':'Finland','U18 Mestis':'Finland',NTDP:'USA','USHS-Prep':'USA','USHS-MN':'USA',Liiga:'Finland',Slovakia:'Slovakia','Slovakia U18':'Slovakia','Slovakia U20':'Slovakia','Czechia U17':'Czechia','Czechia U20':'Czechia',HockeyAllsvenskan:'Sweden','HockeyAllsv...':'Sweden',VHL:'Russia',KHL:'Russia',PHC:'Russia',NL:'Switzerland',NAHL:'USA',BCHL:'Canada',AJHL:'Canada',CCHL:'Canada',OJHL:'Canada',QM18AAA:'Canada','AEHL U18':'Canada','SMAAAHL':'Canada','CSSHL U18':'Canada','U18 AAA':'Canada','16U AAA':'USA','18U AAA':'USA','AYHL 16U':'USA','BEAST 18U':'USA',MPHL:'USA',UMHSEHL:'USA','Steel Icebreaker U16':'USA','Russia U17':'Russia','Russia U18':'Russia','Belarus Vysshaya':'Belarus','Belarus U18':'Belarus','WJC-18 D1A':'Denmark','U20-Elit':'Switzerland',GOJHL:'Canada','Division 2':'Sweden',Denmark:'Denmark',Latvia:'Latvia',Czechia:'Czechia'};
const leagueMark=(league,cls='')=>{const logo=DRAFT26_LEAGUE_LOGOS[league],fallback=flagFor(DRAFT26_LEAGUE_COUNTRIES[league]);return `<span class="league-mark ${cls} ${!logo&&fallback?'flag-mark':''}" aria-hidden="true"><i>${fallback||esc(String(league||'—').replace(/[^A-Za-z0-9]/g,'').slice(0,4))}</i>${logo?`<img src="${esc(logo)}" alt="" loading="lazy" data-remove-on-error>`:''}</span>`;};
const draft26Portrait=player=>{const source=/^No selection/i.test(player.player)?'':((typeof DRAFT_2026_HEADSHOTS==='object'&&DRAFT_2026_HEADSHOTS[player.player])||(typeof DRAFT_2026_HEADSHOTS_BY_PICK==='object'&&DRAFT_2026_HEADSHOTS_BY_PICK[player.pick])||'');return `<span class="draft26-photo" aria-hidden="true"><i>${esc(initials(player.player))}</i>${source?`<img src="${esc(source)}" alt="" loading="lazy" decoding="async" data-remove-on-error>`:''}</span>`;};
const draft26PlayerCell=player=>{const profile=typeof DRAFT_2026_PROFILES_BY_PICK==='object'?DRAFT_2026_PROFILES_BY_PICK[player.pick]:null,content=`${draft26Portrait(player)}<strong>${esc(player.player)}</strong>`;return profile?`<a class="draft26-player" href="${esc(profile.url)}" target="_blank" rel="noopener" title="Photo: ${esc(profile.credit)} · Elite Prospects profile">${content}</a>`:`<span class="draft26-player">${content}</span>`;};
const DRAFT26_NATIONS=[['Canada',71,'can'],['USA',54,'usa'],['Russia',26,'rus'],['Sweden',24,'swe'],['Czechia',13,'cze'],['Finland',13,'fin'],['Slovakia',8,'svk'],['Latvia',4,'lva'],['Belarus',3,'blr'],['Denmark',1,'dnk'],['Germany',1,'deu'],['Hungary',1,'hun'],['Lithuania',1,'ltu'],['Moldova',1,'mda'],['Norway',1,'nor'],['Switzerland',1,'che']];
const DRAFT26_LEAGUES=[['OHL',45,'ohl'],['WHL',37,'whl'],['USHL',25,'ushl'],['QMJHL',20,'qmjhl'],['MHL',16,'mhl'],['U20 Nationell',16,'u20-nationell'],['U20 SM-sarja',12,'u20-sm-sarja'],['NCAA',11,'ncaa'],['NTDP',9,'ntdp'],['SHL',5,'shl'],['USHS-Prep',4,'ushs-prep'],['Liiga',3,'liiga'],['Slovakia',3,'slovakia'],['Czechia U20',2,'czechia-u20'],['HockeyAllsvenskan',2,'hockeyallsvenskan'],['USHS-MN',2,'ushs-mn'],['VHL',2,'vhl'],['KHL',1,'khl'],['PHC',1,'phc'],['NL',1,'nl'],['NAHL',1,'nahl'],['U18 AAA',1,'u18-aaa'],['GOJHL',1,'gojhl'],['Division 2',1,'division-2'],['Denmark',1,'denmark'],['Latvia',1,'latvia'],['Czechia',1,'czechia']];
let draft26BreakdownOpen={country:false,league:false};
const draft26LeagueTokens=value=>String(value||'').split(/\s*\/\s*/).map(item=>item.trim()).filter(Boolean);
function draft26LeagueBreakdown(){
  const counts={},d1Map=draft26D1Map();
  DRAFT_2026_DATA.map(player=>draft26DisplayRow(player,d1Map)).forEach(player=>draft26LeagueTokens(player.league).forEach(league=>counts[league]=(counts[league]||0)+1));
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
function renderDraft26Breakdown(){
  const allLeagues=draft26LeagueBreakdown(),nationList=$('#draft26Nations'),leagueList=$('#draft26Leagues');
  nationList.innerHTML=DRAFT26_NATIONS.map(([label,count])=>`<button type="button" data-d26-country="${esc(label)}"><b class="draft26-chip-flag">${flagFor(label)}</b><span>${esc(label)}</span><strong>${count}</strong><small>${count===1?'plr':'plrs'}</small></button>`).join('');
  leagueList.innerHTML=allLeagues.map(([label,count])=>`<button type="button" data-d26-league="${esc(label)}">${leagueMark(label,'chip-league-mark')}<span>${esc(label)}</span><strong>${count}</strong><small>${count===1?'plr':'plrs'}</small></button>`).join('');
  [['country','#draft26CountryToggle',nationList,'Country breakdown','players drafted per nation'],['league','#draft26LeagueToggle',leagueList,'League breakdown','players drafted per league']].forEach(([key,selector,list,title,description])=>{const button=$(selector),open=draft26BreakdownOpen[key];list.hidden=!open;button.setAttribute('aria-expanded',String(open));button.innerHTML=`<span>${title}</span><strong>${open?'Hide':'View'} ${description}</strong><b>${open?'−':'＋'}</b>`;button.onclick=()=>{draft26BreakdownOpen[key]=!open;renderDraft26Breakdown();renderDraft2026();};});
  $$('#draft26Nations [data-d26-country]').forEach(button=>button.onclick=()=>{draft26Filters.country=draft26Filters.country===button.dataset.d26Country?'':button.dataset.d26Country;renderDraft2026();});
  $$('#draft26Leagues [data-d26-league]').forEach(button=>button.onclick=()=>{draft26Filters.league=draft26Filters.league===button.dataset.d26League?'':button.dataset.d26League;renderDraft2026();});
}
const draft26FilterValues=key=>{const d1Map=draft26D1Map();return [...new Set(DRAFT_2026_DATA.map(p=>draft26Value(draft26DisplayRow(p,d1Map),key)).filter(v=>v!==''&&v!=null))].sort((a,b)=>String(a).localeCompare(String(b)));};
function updateDraft26Headers(){
  $$('#view-draft2026 [data-d26-sort]').forEach(button=>{const key=button.dataset.d26Sort,active=draft26Sort.key===key,filtered=D26_NUMERIC.includes(key)?(draft26Filters[key].min!==''||draft26Filters[key].max!==''):draft26Filters[key]!=='';button.classList.add('th-filter','d26-th-filter');button.classList.toggle('active',active);button.classList.toggle('filtered',filtered);let icon=button.querySelector('span');if(!icon){icon=document.createElement('span');button.appendChild(icon);}icon.textContent=active?(draft26Sort.dir==='asc'?'↑':'↓'):'↕';});
}
function closeDraft26Menu(){$('#draft26ColumnMenu').hidden=true;draft26OpenColumn=null;}
function renderDraft26Menu(key,anchor){
  const menu=$('#draft26ColumnMenu'),numeric=D26_NUMERIC.includes(key),valueColumn=D26_VALUES.includes(key);
  const filter=key==='player'?`<label>Contains<input id="d26TextFilter" type="text" value="${esc(draft26Filters.player)}" placeholder="Search player name"></label>`:valueColumn?`<label>Show<select id="d26ValueFilter"><option value="">All values</option>${draft26FilterValues(key).map(v=>`<option value="${esc(v)}" ${String(draft26Filters[key])===String(v)?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`:`<div class="column-range"><label>Minimum<input id="d26MinFilter" type="number" value="${draft26Filters[key].min}" placeholder="Any"></label><label>Maximum<input id="d26MaxFilter" type="number" value="${draft26Filters[key].max}" placeholder="Any"></label></div>`;
  menu.innerHTML=`<div class="column-menu-head"><strong>${draft26Label(key)}</strong><button id="d26MenuClose">×</button></div><div class="column-sort"><button data-d26-menu-sort="asc">↑ Sort ascending</button><button data-d26-menu-sort="desc">↓ Sort descending</button></div><div class="column-menu-filter">${filter}</div><button class="column-clear" id="d26ClearColumn">Clear ${draft26Label(key)} filter</button>`;
  const rect=anchor.getBoundingClientRect();menu.style.left=Math.min(rect.left,window.innerWidth-255)+'px';menu.style.top=(rect.bottom+5)+'px';menu.hidden=false;draft26OpenColumn=key;menu.onclick=e=>e.stopPropagation();$('#d26MenuClose').onclick=closeDraft26Menu;
  $$('#draft26ColumnMenu [data-d26-menu-sort]').forEach(button=>button.onclick=()=>{draft26Sort={key,dir:button.dataset.d26MenuSort};renderDraft2026();closeDraft26Menu();});
  const text=$('#d26TextFilter'),select=$('#d26ValueFilter'),min=$('#d26MinFilter'),max=$('#d26MaxFilter');if(text)text.oninput=()=>{draft26Filters.player=text.value;renderDraft2026();};if(select)select.onchange=()=>{draft26Filters[key]=select.value;renderDraft2026();};if(min)min.oninput=()=>{draft26Filters[key].min=min.value;renderDraft2026();};if(max)max.oninput=()=>{draft26Filters[key].max=max.value;renderDraft2026();};
  $('#d26ClearColumn').onclick=()=>{if(numeric)draft26Filters[key]={min:'',max:''};else draft26Filters[key]='';renderDraft2026();renderDraft26Menu(key,anchor);};setTimeout(()=>($('#d26TextFilter')||$('#d26ValueFilter')||$('#d26MinFilter'))?.focus(),0);
}
function renderDraft2026(){
  const source=Array.isArray(DRAFT_2026_DATA)?DRAFT_2026_DATA:[],d1Map=draft26D1Map(),hasD1=draft26SeasonView==='d1'&&d1Map.size>0;
  const data=source.map(player=>draft26DisplayRow(player,d1Map));
  let rows=data.filter(player=>(!draft26Filters.country||draft26Country(player)===draft26Filters.country)&&(!draft26Filters.player||player.player.toLowerCase().includes(draft26Filters.player.toLowerCase()))&&D26_VALUES.every(key=>!draft26Filters[key]||(key==='league'?draft26LeagueTokens(draft26Value(player,key)).includes(draft26Filters[key]):String(draft26Value(player,key))===String(draft26Filters[key])))&&D26_NUMERIC.every(key=>{const f=draft26Filters[key],v=draft26Value(player,key);if((f.min!==''||f.max!=='')&&!hasStat(v))return false;return(f.min===''||Number(v)>=+f.min)&&(f.max===''||Number(v)<=+f.max);}));
  rows.sort((a,b)=>{const av=draft26Value(a,draft26Sort.key),bv=draft26Value(b,draft26Sort.key),missingA=av==='',missingB=bv==='';if(missingA!==missingB)return missingA?1:-1;const comparison=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv));return draft26Sort.dir==='asc'?comparison:-comparison;});
  $('#draft26Count').textContent=`${rows.length} ${rows.length===1?'player':'players'}${draft26SeasonView==='d1'&&!hasD1?' · D-1 pending':''}`;
  const note=$('#draft26DataNote');if(note){note.hidden=!(draft26SeasonView==='d1'&&!hasD1);note.textContent='D-1 team, league and stats are not included in the current 2026 dataset yet. The toggle is ready for DRAFT_2026_D1_DATA once those rows are added.';}
  const title=$('#draft26SeasonTitle'),help=$('#draft26SeasonHelp'),seasonNote=$('#draft26SeasonNote'),clubHead=$('#draft26ClubHead');
  if(title)title.textContent=draft26SeasonView==='d1'?'D-1 season production':'Draft year production';
  if(help)help.textContent=draft26SeasonView==='d1'?(hasD1?'Showing the season before each player was drafted.':'D-1 view is selected, but no D-1 stat file is loaded yet.'):'Showing the 2025–26 team and league from the current dataset.';
  if(seasonNote)seasonNote.textContent=draft26SeasonView==='d1'?'✓ D-1 season view':'✓ 2025–26 club production';
  if(clubHead)clubHead.childNodes[0].nodeValue=draft26SeasonView==='d1'?'D-1 club ':'2025–26 club ';
  $$('#draft26SeasonToggle [data-d26-season]').forEach(button=>button.classList.toggle('on',button.dataset.d26Season===draft26SeasonView));
  $('#draft26Body').innerHTML=rows.map(player=>`<tr class="${player.position==='G'?'draft26-goalie':''} ${player._d1Missing?'draft26-missing-d1':''}"><td><b class="draft26-pick">${player.pick}</b></td><td>${player.round}</td><td>${draft26PlayerCell(player)}</td><td><span class="draft26-country"><b title="${esc(draft26Country(player))}">${flagFor(draft26Country(player))||'—'}</b><span>${esc(draft26Country(player)||'—')}</span></span></td><td><span class="posbadge">${esc(player.position||'—')}</span></td><td><span class="draft26-team">${teamMark(player.nhlTeam,'draft26-nhl-mark')}<span>${esc(player.nhlTeam||'—')}</span></span></td><td><span class="draft26-team">${player.team?teamMark(player.logoTeam||player.team,'draft26-club-mark',DRAFT26_LEAGUE_COUNTRIES[draft26FirstValue(player.league)]):''}<span>${esc(player.team||(player._d1Missing?'D-1 data needed':'—'))}</span></span></td><td><span class="draft26-league-cell">${player.league?leagueMark(draft26FirstValue(player.league),'table-league-mark'):''}<span>${esc(player.league||(player._d1Missing?'Pending':'—'))}</span></span></td><td>${showStat(player.games)||'—'}</td><td>${showStat(player.goals)||'—'}</td><td>${showStat(player.assists)||'—'}</td><td><b>${showStat(player.points)||'—'}</b></td><td>${showStat(player.ppg,2)||'—'}</td><td>${showStat(player.gaa,2)||'—'}</td><td>${hasStat(player.svPct)?Number(player.svPct).toFixed(3).replace(/^0/,''):'—'}</td></tr>`).join('')||'<tr><td colspan="15" class="empty">No 2026 draft records match these filters.</td></tr>';
  updateDraft26Headers();$$('#draft26Nations [data-d26-country]').forEach(button=>button.classList.toggle('active',button.dataset.d26Country===draft26Filters.country));$$('#draft26Leagues [data-d26-league]').forEach(button=>button.classList.toggle('active',button.dataset.d26League===draft26Filters.league));
}
renderDraft26Breakdown();
$$('#view-draft2026 [data-d26-sort]').forEach(button=>button.onclick=e=>{e.stopPropagation();const key=button.dataset.d26Sort;if(draft26OpenColumn===key){closeDraft26Menu();return;}renderDraft26Menu(key,button);});
$('#draft26SeasonToggle')?.addEventListener('click',e=>{const button=e.target.closest('[data-d26-season]');if(!button)return;draft26SeasonView=button.dataset.d26Season;draft26Filters.team='';draft26Filters.league='';renderDraft26Breakdown();renderDraft2026();});
document.addEventListener('click',e=>{if(!$('#draft26ColumnMenu').hidden&&!e.target.closest('#draft26ColumnMenu'))closeDraft26Menu();});

const FORUM_KEY='draftscout_forum_v2';
const DEFAULT_TOPICS=[];
let forumTopics=(()=>{try{const saved=JSON.parse(localStorage.getItem(FORUM_KEY));return Array.isArray(saved)?saved:DEFAULT_TOPICS;}catch(e){return DEFAULT_TOPICS;}})();
let forumCategory='all';
const AUTH_TOKEN_KEY='netprospect_auth_token';
let authMode='login',currentUser=null,forumRemote=false;
const FIREBASE_CONFIG=window.__FIREBASE_CONFIG__||null;
let firebaseApp=null,firebaseAuth=null,firebaseDb=null,firebaseAuthReady=null;
let firebaseSdkPromise=null;
const FIREBASE_SDK_URLS=['firebase-app-compat.js','firebase-auth-compat.js','firebase-database-compat.js'];
const loadFirebaseScript=file=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=`https://www.gstatic.com/firebasejs/12.16.0/${file}?retry=1`;script.onload=resolve;script.onerror=()=>reject(new Error(`Could not load ${file}`));document.head.appendChild(script);});
async function ensureFirebase(){
  if(typeof firebase!=='undefined'&&typeof firebase.auth==='function'&&typeof firebase.database==='function')return true;
  if(!FIREBASE_CONFIG?.apiKey)return false;
  if(!firebaseSdkPromise)firebaseSdkPromise=(async()=>{for(const file of FIREBASE_SDK_URLS){if(file==='firebase-app-compat.js'&&typeof firebase!=='undefined')continue;if(file==='firebase-auth-compat.js'&&typeof firebase?.auth==='function')continue;if(file==='firebase-database-compat.js'&&typeof firebase?.database==='function')continue;await loadFirebaseScript(file);}return typeof firebase!=='undefined'&&typeof firebase.auth==='function'&&typeof firebase.database==='function';})().catch(()=>false);
  const ready=await firebaseSdkPromise;if(ready&&firebaseApp===false)firebaseApp=null;return ready;
}
function initFirebase(){
  if(firebaseApp!==null)return Boolean(firebaseApp);
  if(typeof firebase==='undefined'||!FIREBASE_CONFIG?.apiKey){firebaseApp=false;return false;}
  firebaseApp=firebase.apps.length?firebase.app():firebase.initializeApp(FIREBASE_CONFIG);
  firebaseAuth=firebase.auth();
  firebaseDb=firebase.database();
  firebaseAuthReady=new Promise(resolve=>{
    let unsubscribe=()=>{};
    unsubscribe=firebaseAuth.onAuthStateChanged(async user=>{
      try{currentUser=user?await firebaseLoadUser(user):null;}
      catch(e){currentUser=null;}
      updateAuthUI();
      if(unsubscribe)unsubscribe();
      resolve(currentUser);
    });
  });
  return true;
}
const getAuthToken=()=>{try{return localStorage.getItem(AUTH_TOKEN_KEY)||'';}catch(e){return '';}};
const setAuthToken=token=>{try{token?localStorage.setItem(AUTH_TOKEN_KEY,token):localStorage.removeItem(AUTH_TOKEN_KEY);}catch(e){}};
const forumSave=()=>{if(forumRemote)return;try{localStorage.setItem(FORUM_KEY,JSON.stringify(forumTopics));}catch(e){}};
async function apiRequest(path,{method='GET',body,auth=false}={}){
  const headers={'Content-Type':'application/json'},token=getAuthToken();
  if(auth&&token)headers.Authorization=`Bearer ${token}`;
  const response=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Request failed.');
  return data;
}
function setAuthMessage(message=''){const el=$('#authError');if(el)el.textContent=message;}
function updateAuthUI(){
  const btn=$('#authBtn');if(!btn)return;
  const icon='<svg class="auth-user-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.25"></circle><path d="M5.75 19c.55-3.35 2.64-5.25 6.25-5.25S17.7 15.65 18.25 19"></path></svg>';
  btn.innerHTML=`${icon}<span>${currentUser?esc(currentUser.username):'Sign in'}</span>`;
  $$('#authMode [data-auth-mode]').forEach(button=>button.classList.toggle('on',button.dataset.authMode===authMode));
  const submit=$('#authSubmit');if(submit)submit.textContent=authMode==='signup'?'Create account':'Sign in';
  applyAccessControl();
}
function requireAuth(message='Sign in to post in Scout Room.'){
  if(currentUser)return true;
  setAuthMessage(message);$('#authOverlay').classList.add('show');setTimeout(()=>$('#authUsername')?.focus(),0);return false;
}
async function loadAccount(){
  await ensureFirebase();
  if(initFirebase()){
    await firebaseAuthReady;
    updateAuthUI();
    return;
  }
  currentUser=null;
  updateAuthUI();
}
async function loadForumRemote(){
  await ensureFirebase();
  if(initFirebase()){
    try{
      await firebaseAuthReady;
      const query=isAdmin()
        ?firebaseDb.ref('forumTopics').orderByChild('createdAt').limitToLast(100)
        :firebaseDb.ref('forumTopics').orderByChild('pending').equalTo(false).limitToLast(100);
      const snapshot=await query.once('value');
      const topics=[];
      snapshot.forEach(child=>topics.push(firebaseTopicOut(child.key,child.val())));
      forumTopics=topics.reverse();
      forumRemote=true;
      renderForum();
      return;
    }catch(e){forumRemote=false;renderForum();return;}
  }
  forumRemote=false;
  renderForum();
}
const normalizeForumText=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[@4]/g,'a').replace(/[3]/g,'e').replace(/[1!]/g,'i').replace(/[0]/g,'o').replace(/[$5]/g,'s').replace(/[7]/g,'t');
const FORUM_BLOCK_PATTERNS=[
  /\b(fuck|fucker|fucking|shit|bullshit|bitch|cunt|asshole|dickhead|motherfucker)s?\b/i,
  /\b(nigg(?:er|a)|fagg?ot|kike|spic|chink|retard(?:ed)?)s?\b/i,
  /\b(white power|heil hitler|inferior race|subhuman)\b/i,
  /\b(kill|gas|exterminate)\s+(all|every|the)\b/i,
  /\bgo back to (your|their) country\b/i
];
const FORUM_BLOCK_COMPACT=['fuck','motherfucker','nigger','nigga','faggot','fagot','kike','spic','chink','cunt','heilhitler','whitepower'];
function moderateForumText(text){
  const normalized=normalizeForumText(text),compact=normalized.replace(/[^a-z]/g,'');
  return FORUM_BLOCK_PATTERNS.some(rx=>rx.test(normalized))||FORUM_BLOCK_COMPACT.some(term=>compact.includes(term));
}
const usernameKey=username=>String(username||'').trim().toLowerCase();
const usernameEmail=username=>`${usernameKey(username)}@netprospect.local`;
function validateFirebaseUsername(username){
  const clean=String(username||'').trim();
  if(!/^[a-zA-Z0-9_]{3,24}$/.test(clean))throw new Error('Usernames must be 3-24 letters, numbers, or underscores.');
  if(moderateForumText(clean))throw new Error('That username is not allowed.');
  return clean;
}
function firebaseFriendlyError(error){
  const code=error?.code||'';
  if(code.includes('email-already-in-use'))return 'That username is already taken.';
  if(code.includes('invalid-credential')||code.includes('wrong-password')||code.includes('user-not-found'))return 'Incorrect username or password.';
  if(code.includes('weak-password'))return 'Passwords must be at least 8 characters.';
  if(code.includes('permission-denied'))return 'This action was blocked by the posting limits or content rules.';
  return error?.message||'Firebase request failed.';
}
function firebasePublicUser(uid,profile={}){
  return {id:uid,username:profile.username||'Scout Room member',role:profile.role||'member'};
}
async function firebaseLoadUser(user){
  const snap=await firebaseDb.ref(`users/${user.uid}`).once('value');
  return firebasePublicUser(user.uid,snap.val()||{});
}
async function firebaseSignup(username,password){
  const clean=validateFirebaseUsername(username);
  if(String(password||'').length<8)throw new Error('Passwords must be at least 8 characters.');
  const credential=await firebaseAuth.createUserWithEmailAndPassword(usernameEmail(clean),password);
  const user=credential.user;
  const profile={username:clean,usernameKey:usernameKey(clean),role:'member',createdAt:Date.now()};
  await firebaseDb.ref().update({
    [`users/${user.uid}`]:profile,
    [`usernames/${profile.usernameKey}`]:{uid:user.uid,username:clean}
  });
  currentUser=firebasePublicUser(user.uid,profile);
  return currentUser;
}
async function firebaseLogin(username,password){
  const clean=validateFirebaseUsername(username);
  const credential=await firebaseAuth.signInWithEmailAndPassword(usernameEmail(clean),password);
  currentUser=await firebaseLoadUser(credential.user);
  return currentUser;
}
function firebaseTopicOut(id,topic={}){
  const commentsRaw=topic.comments||{};
  const comments=Array.isArray(commentsRaw)?commentsRaw.filter(Boolean):Object.entries(commentsRaw).map(([commentId,comment])=>({id:commentId,...comment}));
  const likeUsers=topic.likeUsers&&typeof topic.likeUsers==='object'?topic.likeUsers:{};
  comments.sort((a,b)=>Number(a.createdAt||0)-Number(b.createdAt||0));
  return {
    id,
    title:topic.title||'Untitled',
    body:topic.body||'',
    category:topic.category||'Mock Drafts',
    player:topic.player||'',
    team:topic.team||'',
    pos:topic.pos||'',
    country:topic.country||'',
    source:topic.source||'',
    created:topic.created||'Recently',
    pending:Boolean(topic.pending),
    approved:Boolean(topic.approved),
    views:Number(topic.views||0),
    likes:Number(topic.likes||0)+Object.keys(likeUsers).length,
    liked:Boolean(currentUser?.id&&likeUsers[currentUser.id]),
    author:topic.author||null,
    comments:comments.map(comment=>({
      id:String(comment.id||''),
      body:comment.body||'',
      created:comment.created||'Recently',
      author:comment.author||null
    }))
  };
}
const FORUM_RATE_LIMIT_MS={topic:5*60*1000,comment:30*1000};
async function firebaseReserveForumAction(action,resourceId,parentId=''){
  if(!currentUser)throw new Error('Sign in required.');
  const cooldown=FORUM_RATE_LIMIT_MS[action],ref=firebaseDb.ref(`userRateLimits/${currentUser.id}/${action}`),snapshot=await ref.once('value'),lastAt=Number(snapshot.val()?.at||0),remaining=lastAt+cooldown-Date.now();
  if(remaining>0){
    const wait=remaining>=60000?`${Math.ceil(remaining/60000)} minute${remaining>60000?'s':''}`:`${Math.ceil(remaining/1000)} seconds`;
    throw new Error(`Please wait ${wait} before ${action==='topic'?'posting again':'commenting again'}.`);
  }
  await ref.set({at:firebase.database.ServerValue.TIMESTAMP,resourceId,parentId});
}
async function firebaseCreateTopic(topic){
  if(!currentUser)throw new Error('Sign in required.');
  const ref=firebaseDb.ref('forumTopics').push();
  await firebaseReserveForumAction('topic',ref.key);
  const payload={...topic,createdAt:Date.now(),updatedAt:Date.now(),views:0,likes:0,comments:{},author:currentUser};
  await ref.set(payload);
  return firebaseTopicOut(ref.key,payload);
}
async function firebaseLikeTopic(id){
  if(!currentUser)throw new Error('Sign in required.');
  const ref=firebaseDb.ref(`forumTopics/${id}/likeUsers/${currentUser.id}`),snapshot=await ref.once('value');
  if(snapshot.exists())throw new Error('You have already liked this post.');
  await ref.set(true);
}
async function firebaseCommentTopic(id,body){
  if(!currentUser)throw new Error('Sign in required.');
  const ref=firebaseDb.ref(`forumTopics/${id}/comments`).push();
  await firebaseReserveForumAction('comment',ref.key,id);
  const comment={id:ref.key,body,created:'Just now',createdAt:Date.now(),author:currentUser};
  await ref.set(comment);
  return comment;
}
const forumEmpty=copy=>`<div class="lane-empty">${esc(copy)}</div>`;
const reportScore=t=>Number(t.views||0)+Number(t.likes||0)*3;
function reportPreview(t){return `<button class="lane-post"><span>${esc(t.title.replace(/^Scouting report:\s*/i,''))}</span><small>${esc(t.body)}</small><b>${reportScore(t)} reads</b></button>`;}
function mockPickLines(body){return String(body||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map((line,index)=>{const match=line.match(/^(\d+)[.)]\s*(.+)$/);return {number:match?Number(match[1]):index+1,text:match?match[2]:line};});}
function mockPickPlayer(text){const haystack=normalizeForumText(text);return [...state.players].sort((a,b)=>b.name.length-a.name.length).find(player=>haystack.includes(normalizeForumText(player.name)))||null;}
function mockPickCompact(p){const player=mockPickPlayer(p.text);return `<i><b>${p.number}</b>${player?thumb(player,'mock-pick-photo'):`<span class="mock-pick-photo mock-pick-fallback">?</span>`}<em><strong>${esc(player?.name||p.text)}</strong>${player?`<small>${esc(player.team||player.pos||'Prospect')}</small>`:''}</em></i>`;}
function mockPreview(t){const count=(t.comments||[]).length,likes=Number(t.likes||0),picks=mockPickLines(t.body),preview=picks.slice(0,3),author=t.author?.username||'Scout Room member';return `<article class="mock-room-card" data-mock-id="${esc(t.id)}"><button class="mock-room-open" type="button" data-mock-open="${esc(t.id)}"><span>${esc(t.title)}</span><small class="mock-room-author">By ${esc(author)}</small><div class="mock-room-preview">${preview.map(mockPickCompact).join('')}</div><small>${picks.length} ${picks.length===1?'pick':'picks'} · Open full board</small></button><div class="mock-room-actions"><button type="button" data-mock-like="${esc(t.id)}"${t.liked?' disabled aria-disabled="true"':''}>${t.liked?'Liked':'Like'} <b>${likes}</b></button><button type="button" data-mock-open="${esc(t.id)}">${count} ${count===1?'comment':'comments'}</button></div></article>`;}
function approvedPreview(t){return `<button class="lane-post"><span>${esc(t.player||t.title.replace(/^Prospect nomination:\s*/i,''))}</span><small>${esc(t.team||t.body||'Accepted for administrator review')}</small><b>Accepted · ${esc(t.created||'Recently')}</b></button>`;}
function renderForum(){
  const reports=forumTopics.filter(t=>t.category==='Scouting Report'&&!t.pending).sort((a,b)=>reportScore(b)-reportScore(a)).slice(0,3);
  const mocks=forumTopics.filter(t=>t.category==='Mock Drafts').sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
  const approved=forumTopics.filter(t=>t.category==='Player Submission'&&t.approved).slice(0,3);
  const setForumCount=(id,value)=>{const el=$('#'+id);if(el)el.textContent=value;};
  setForumCount('forumReportCount',forumTopics.filter(t=>t.category==='Scouting Report'&&!t.pending).length);
  setForumCount('forumMockCount',forumTopics.filter(t=>t.category==='Mock Drafts').length);
  setForumCount('forumSubmissionCount',forumTopics.filter(t=>t.category==='Player Submission').length);
  $('#popularReports').innerHTML=reports.map(reportPreview).join('')||forumEmpty('Popular reports will appear here after the first approved post.');
  $('#commentedMocks').innerHTML=mocks.map(mockPreview).join('')||forumEmpty('Post the first mock and start the discussion.');
  $('#approvedPlayers').innerHTML=approved.map(approvedPreview).join('')||forumEmpty('Approved player submissions will appear here.');
  $$('#commentedMocks [data-mock-open]').forEach(btn=>btn.onclick=()=>openMockDetail(btn.dataset.mockOpen));
  $$('#commentedMocks [data-mock-like]').forEach(btn=>btn.onclick=()=>likeMock(btn.dataset.mockLike));
  renderAdminReview();
}
function renderAdminReview(){
  const panel=$('#adminReview'),list=$('#adminReviewList'),count=$('#adminReviewCount');if(!panel||!list||!count)return;
  panel.hidden=!isAdmin();if(!isAdmin())return;
  const pending=forumTopics.filter(topic=>topic.pending&&(topic.category==='Scouting Report'||topic.category==='Player Submission'));
  count.textContent=`${pending.length} pending`;
  list.innerHTML=pending.map(topic=>`<article class="admin-review-card"><div><span>${esc(topic.category==='Player Submission'?'Prospect submission':'Scouting report')}</span><strong>${esc(topic.player||topic.title)}</strong><small>${esc([topic.team,topic.created].filter(Boolean).join(' · '))}</small><p>${esc(topic.body)}</p></div><div><button class="btn" data-review-reject="${esc(topic.id)}">Reject</button><button class="btn primary" data-review-approve="${esc(topic.id)}">${topic.category==='Player Submission'?'Accept request':'Publish report'}</button></div></article>`).join('')||'<div class="admin-review-empty">No submissions are waiting for review.</div>';
  $$('#adminReviewList [data-review-approve]').forEach(button=>button.onclick=()=>approveSubmission(button.dataset.reviewApprove));
  $$('#adminReviewList [data-review-reject]').forEach(button=>button.onclick=()=>rejectSubmission(button.dataset.reviewReject));
}
async function approveSubmission(id){
  if(!isAdmin()||!firebaseDb)return;const topic=forumTopics.find(item=>item.id===id);if(!topic)return;
  try{
    const updates={[`forumTopics/${id}/pending`]:false,[`forumTopics/${id}/approved`]:true,[`forumTopics/${id}/updatedAt`]:Date.now()};
    await firebaseDb.ref().update(updates);topic.pending=false;topic.approved=true;renderForum();
  }catch(error){alert(firebaseFriendlyError(error));}
}
async function rejectSubmission(id){
  if(!isAdmin()||!firebaseDb)return;if(!confirm('Reject and remove this submission?'))return;
  try{await firebaseDb.ref(`forumTopics/${id}`).remove();forumTopics=forumTopics.filter(topic=>topic.id!==id);renderForum();}catch(error){alert(firebaseFriendlyError(error));}
}
function closeTopicForm(){ $('#topicOverlay').classList.remove('show'); $('#topicError').textContent=''; }
function openMockComposer(body='',title='My early Round 1 mock'){$('#topicForm').reset();$('#topicTitle').value=title;$('#topicBody').value=body;$('#topicError').textContent='';$('#topicOverlay').classList.add('show');setTimeout(()=>$(body?'#topicTitle':'#topicBody').focus(),0);}
$$('[data-forum-action="mock"]').forEach(btn=>btn.onclick=()=>{$('.tab[data-view="draft"]')?.click();});
$('#topicClose').onclick=$('#topicCancel').onclick=closeTopicForm;
$('#topicOverlay').onclick=e=>{if(e.target.id==='topicOverlay')closeTopicForm();};
$('#topicForm').onsubmit=async e=>{ e.preventDefault(); if(!requireAuth())return; const title=$('#topicTitle').value.trim(),body=$('#topicBody').value.trim();
  if(moderateForumText(title+' '+body)){ $('#topicError').textContent='This post contains language that is not allowed in Scout Room.'; return; }
  try{
    if(initFirebase()){forumTopics.unshift(await firebaseCreateTopic({title,body,category:$('#topicCategory').value,created:'Just now',pending:false,approved:false}));forumRemote=true;}
    else {forumTopics.unshift({id:'t'+Date.now(),title,body,category:$('#topicCategory').value,created:'Just now',likes:0,comments:[],author:currentUser});forumSave();}
    closeTopicForm(); renderForum();
  }catch(error){$('#topicError').textContent=error.message;}
};
let openMockId=null;
function closeMockDetail(){$('#mockDetailOverlay').classList.remove('show');openMockId=null;$('#mockCommentError').textContent='';}
function openMockDetail(id){
  const topic=forumTopics.find(t=>t.id===id);if(!topic)return;openMockId=id;topic.views=Number(topic.views||0)+1;forumSave();
  const picks=mockPickLines(topic.body);
  $('#mockDetailTitle').textContent=topic.title;$('#mockDetailBody').innerHTML=picks.map(p=>{const player=mockPickPlayer(p.text);return `<div class="mock-detail-pick"><b>${p.number}</b>${player?thumb(player,'mock-detail-photo'):`<span class="mock-detail-photo mock-pick-fallback">?</span>`}<span><strong>${esc(player?.name||p.text)}</strong>${player?`<small>${esc(player.team||player.pos||'Prospect')}</small>`:''}</span></div>`;}).join('');
  const comments=topic.comments||[];$('#mockCommentCount').textContent=`${comments.length} ${comments.length===1?'comment':'comments'}`;
  $('#mockDetailMeta').innerHTML=`<span>By ${esc(topic.author?.username||'Scout Room member')}</span><span>${Number(topic.likes||0)} likes</span><span>${Number(topic.views||0)} views</span><span>${comments.length} comments</span>`;
  $('#mockLikeBtn').textContent=`${topic.liked?'Liked':'Like'} (${Number(topic.likes||0)})`;$('#mockLikeBtn').disabled=Boolean(topic.liked);
  $('#mockDeleteBtn').hidden=!isAdmin();
  $('#mockComments').innerHTML=comments.map(c=>`<article class="mock-comment"><strong>${esc(c.author?.username||'Scout Room member')}</strong><p>${esc(c.body)}</p><small>${esc(c.created||'Recently')}</small></article>`).join('')||'<div class="lane-empty">No comments yet. Start the discussion.</div>';
  $('#mockCommentText').value='';$('#mockDetailOverlay').classList.add('show');
}
async function likeMock(id){
  const topic=forumTopics.find(t=>t.id===id);if(!topic)return;
  if(topic.liked)return;
  if(initFirebase()&&forumRemote&&!currentUser){requireAuth('Sign in to like Scout Room posts.');return;}
  try{
    if(initFirebase()&&forumRemote){
      await firebaseLikeTopic(id);
      topic.likes=Number(topic.likes||0)+1;
      topic.liked=true;
    }else{
      topic.likes=Number(topic.likes||0)+1;forumSave();
    }
    if(openMockId===id)openMockDetail(id);
    renderForum();
  }catch(error){
    if(openMockId===id)$('#mockCommentError').textContent=firebaseFriendlyError(error);
  }
}
$('#mockDetailClose').onclick=closeMockDetail;
$('#mockDetailOverlay').onclick=e=>{if(e.target.id==='mockDetailOverlay')closeMockDetail();};
$('#mockLikeBtn').onclick=()=>{if(openMockId)likeMock(openMockId);};
$('#mockDeleteBtn').onclick=async()=>{
  if(!openMockId||!isAdmin()||!firebaseDb||!confirm('Delete this community post and all of its comments?'))return;
  try{await firebaseDb.ref(`forumTopics/${openMockId}`).remove();forumTopics=forumTopics.filter(topic=>topic.id!==openMockId);closeMockDetail();renderForum();}
  catch(error){$('#mockCommentError').textContent=firebaseFriendlyError(error);}
};
$('#mockCommentForm').onsubmit=async e=>{e.preventDefault();if(!requireAuth('Sign in to comment in Scout Room.'))return;const body=$('#mockCommentText').value.trim(),topic=forumTopics.find(t=>t.id===openMockId);if(!topic)return;if(moderateForumText(body)){$('#mockCommentError').textContent='This comment contains language that is not allowed in Scout Room.';return;}try{topic.comments=topic.comments||[];if(initFirebase()&&forumRemote){topic.comments.push(await firebaseCommentTopic(topic.id,body));}else{topic.comments.push({body,created:'Just now',author:currentUser});forumSave();}openMockDetail(topic.id);renderForum();}catch(error){$('#mockCommentError').textContent=firebaseFriendlyError(error);}};
function closeScoutSubmit(){ $('#scoutOverlay').classList.remove('show'); $('#scoutSubmitError').textContent=''; }
function openScoutSubmit(type='prospect'){
  $('#scoutSubmitForm').reset(); $('#scoutSubmitType').value=type; $('#scoutSubmitError').textContent='';
  const report=type==='report'; $('#scoutSubmitTitle').textContent=report?'Submit a scouting report':'Submit a new prospect';
  $('#scoutPlayerSelectWrap').hidden=!report;$('#scoutPlayerInputWrap').hidden=report;
  $('#scoutPlayerSelect').innerHTML=report?'<option value="">Select a prospect…</option>'+state.players.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(p.name)}">${esc(p.name)} · ${esc(p.team||'No team')}</option>`).join(''):'';
  $('#scoutNotesLabel').textContent=report?'Scouting report *':'Why should this player be tracked? *';
  $('#scoutNotes').placeholder=report?'Describe the player’s tools, habits, role and viewing context…':'Add eligibility, league, production or other useful context…';
  $('#scoutOverlay').classList.add('show'); setTimeout(()=>$(report?'#scoutPlayerSelect':'#scoutPlayer').focus(),0);
}
$$('[data-submit-type]').forEach(btn=>btn.onclick=()=>openScoutSubmit(btn.dataset.submitType));
$('#scoutSubmitClose').onclick=$('#scoutSubmitCancel').onclick=closeScoutSubmit;
$('#scoutOverlay').onclick=e=>{if(e.target.id==='scoutOverlay')closeScoutSubmit();};
$('#scoutSubmitForm').onsubmit=async e=>{ e.preventDefault(); if(!requireAuth('Sign in to submit reports or prospects.'))return;
  const type=$('#scoutSubmitType').value,player=(type==='report'?$('#scoutPlayerSelect').value:$('#scoutPlayer').value).trim(),pos=$('#scoutPosition').value.trim(),country=$('#scoutCountry').value.trim(),team=$('#scoutTeam').value.trim(),notes=$('#scoutNotes').value.trim(),source=$('#scoutSource').value.trim();
  if(!player){$('#scoutSubmitError').textContent='Choose or enter a player first.';return;}
  if(moderateForumText([player,pos,country,team,notes,source].join(' '))){ $('#scoutSubmitError').textContent='This submission contains language that is not allowed in Scout Room.'; return; }
  const details=[pos,country,team].filter(Boolean).join(' · '),category=type==='report'?'Scouting Report':'Player Submission';
  const title=type==='report'?`Scouting report: ${player}`:`Prospect nomination: ${player}`,body=`${details?details+' — ':''}${notes}${source?` · Source: ${source}`:''}`;
  try{
    if(initFirebase()){forumTopics.unshift(await firebaseCreateTopic({title,body,category,player,team,pos,country,source,created:'Submitted just now',pending:category!=='Mock Drafts',approved:false}));forumRemote=true;}
    else {forumTopics.unshift({id:'s'+Date.now(),title,player,team,pos,country,source,body,category,created:'Submitted just now',pending:true,author:currentUser});forumSave();}
    closeScoutSubmit(); renderForum();
  }catch(error){$('#scoutSubmitError').textContent=error.message;}
};

const L_NUMERIC=['skating','shooting','iq','ozone','dzone','phys','ovr'];
const L_VALUES=['pos','league','team','tier'];
const L_LABELS={player:'Player',pos:'Position',league:'League',team:'Team',skating:'Skating',shooting:'Shooting',iq:'Hockey IQ',ozone:'Offensive Zone',dzone:'Defensive Zone',phys:'Physicality',ovr:'Overall',tier:'Tier'};
let lFilters={player:'',...Object.fromEntries(L_VALUES.map(k=>[k,''])),...Object.fromEntries(L_NUMERIC.map(k=>[k,{min:'',max:''}]))},lSort={key:'ovr',dir:'desc'},lOpenColumn=null;
const lColumnValue=(p,key)=>key==='ovr'?p._o:key==='tier'?(needsGrade(p)?'Unrated':tierOf(p._o).name):key==='player'?p.name:key==='team'?prospectTeamFor(p):key==='league'?prospectLeagueFor(p):p[key];
function updateLeaderHeaders(){
  $$('.leader-table .th-filter').forEach(btn=>{ const key=btn.dataset.lcol,active=lSort.key===key,filtered=L_NUMERIC.includes(key)?(lFilters[key].min!==''||lFilters[key].max!==''):lFilters[key]!=='';
    btn.classList.toggle('active',active); btn.classList.toggle('filtered',filtered); btn.querySelector('span').textContent=active?(lSort.dir==='asc'?'↑':'↓'):'↕'; });
}
function closeLeaderMenu(){ $('#lColumnMenu').hidden=true; lOpenColumn=null; }
function renderLeaderMenu(key,anchor){
  const menu=$('#lColumnMenu'),numeric=L_NUMERIC.includes(key),positions=POSITION_FILTERS.filter(pos=>state.players.some(p=>positionTokens(p.pos).includes(pos))),tiers=[...TIERS.map(t=>t.name),'Unrated'],values=key==='pos'?positions:key==='tier'?tiers:[...new Set(state.players.map(p=>lColumnValue(p,key)).filter(Boolean))].sort();
  const valueFilter=key==='player'?`<label>Contains<input id="lTextFilter" type="text" value="${esc(lFilters.player)}" placeholder="Search player, team or country"></label>`:
    L_VALUES.includes(key)?`<label>Show<select id="lValueFilter"><option value="">All values</option>${values.map(v=>`<option value="${esc(v)}" ${lFilters[key]===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`:
    `<div class="column-range"><label>Minimum<input id="lMinFilter" type="number" min="0" max="100" value="${lFilters[key].min}" placeholder="Any"></label><label>Maximum<input id="lMaxFilter" type="number" min="0" max="100" value="${lFilters[key].max}" placeholder="Any"></label></div>`;
  menu.innerHTML=`<div class="column-menu-head"><strong>${L_LABELS[key]}</strong><button id="lMenuClose">×</button></div><div class="column-sort"><button data-sort="asc">↑ Sort ascending</button><button data-sort="desc">↓ Sort descending</button></div><div class="column-menu-filter">${valueFilter}</div><button class="column-clear" id="lClearColumn">Clear ${L_LABELS[key]} filter</button>`;
  const rect=anchor.getBoundingClientRect(); menu.style.left=Math.min(rect.left,window.innerWidth-255)+'px'; menu.style.top=(rect.bottom+5)+'px'; menu.hidden=false; lOpenColumn=key;
  menu.onclick=e=>e.stopPropagation(); $('#lMenuClose').onclick=closeLeaderMenu;
  $$('#lColumnMenu [data-sort]').forEach(b=>b.onclick=()=>{lSort={key,dir:b.dataset.sort};updateLeaderHeaders();renderBoard();closeLeaderMenu();});
  const text=$('#lTextFilter'),select=$('#lValueFilter'),min=$('#lMinFilter'),max=$('#lMaxFilter');
  if(text)text.oninput=()=>{lFilters.player=text.value;renderBoard();}; if(select)select.onchange=()=>{lFilters[key]=select.value;renderBoard();};
  if(min)min.oninput=()=>{lFilters[key].min=min.value;renderBoard();}; if(max)max.oninput=()=>{lFilters[key].max=max.value;renderBoard();};
  $('#lClearColumn').onclick=()=>{if(numeric)lFilters[key]={min:'',max:''};else lFilters[key]='';renderBoard();renderLeaderMenu(key,anchor);};
  setTimeout(()=>{const focus=$('#lTextFilter')||$('#lValueFilter')||$('#lMinFilter');if(focus)focus.focus();},0);
}
$$('.leader-table .th-filter').forEach(btn=>btn.onclick=e=>{e.stopPropagation();if(lOpenColumn===btn.dataset.lcol){closeLeaderMenu();return;}renderLeaderMenu(btn.dataset.lcol,btn);});
document.addEventListener('click',e=>{if(!$('#lColumnMenu').hidden&&!e.target.closest('#lColumnMenu'))closeLeaderMenu();});
function renderBoard(){
  let list=state.players.map(p=>({...playerForSeason(p,prospectSeasonView),_o:overallForSeason(p,prospectSeasonView)}));
  const q=lFilters.player.trim().toLowerCase();
  syncProspectSeasonToggles();
  list=list.filter(p=>(!q||(p.name+' '+prospectLeagueFor(p)+' '+prospectTeamFor(p)+' '+p.country).toLowerCase().includes(q))&&L_VALUES.every(k=>!lFilters[k]||(k==='pos'?positionTokens(p.pos).includes(lFilters[k]):String(lColumnValue(p,k))===lFilters[k]))&&L_NUMERIC.every(k=>{const f=lFilters[k],v=Number(lColumnValue(p,k));return(f.min===''||v>=+f.min)&&(f.max===''||v<=+f.max);}));
  list.sort((a,b)=>{const av=lColumnValue(a,lSort.key),bv=lColumnValue(b,lSort.key),cmp=typeof av==='number'||L_NUMERIC.includes(lSort.key)?Number(av)-Number(bv):String(av).localeCompare(String(bv));return lSort.dir==='asc'?cmp:-cmp;});
  updateLeaderHeaders();
  const showRatings=true;
  $('#lBody').innerHTML=list.map((p,i)=>{ const t=needsGrade(p)?{name:"Unrated",color:"#e1eaf3"}:tierOf(p._o),seasonTeam=prospectTeamFor(p),seasonLeague=prospectLeagueFor(p),rating=v=>needsGrade(p)?'—':showRatings?v:'',d1Overall=overallForSeason(p,'d1'),change=Math.round((p._o-d1Overall)*10)/10;
    const movement=(prospectSeasonView==='draft'?showNewGrade(p):isNewProspect(p))?'<small class="leader-change fresh">NEW</small>':prospectSeasonView==='draft'&&d1Overall>0&&!needsGrade(p)&&Math.abs(change)>=.05?`<small class="leader-change ${change>0?'up':'down'}" title="Overall rating ${change>0?'increased':'decreased'} ${Math.abs(change).toFixed(1)} from D-1"><span>${change>0?'↑':'↓'}</span>${change>0?'+':''}${change.toFixed(1)}</small>`:'';
    return `<tr data-id="${p.id}">
      <td class="rank tnum"><span class="leader-rank-stack"><b>${needsGrade(p)?'—':i+1}</b>${movement}</span></td>
      <td style="width:48px">${thumb(p)}</td>
      <td><div class="nm" style="font-weight:700;color:var(--navy)">${esc(p.name)} ${flagFor(p.country)?`<span class="inline-flags">${flagFor(p.country)}</span>`:''}</div></td>
      <td><span class="posbadge">${esc(p.pos||'—')}</span></td>
      <td><span class="prospect-league-cell">${seasonLeague?leagueMark(seasonLeague,'table-league-mark'):''}<span>${esc(seasonLeague||'—')}</span></span></td>
      <td><span class="team-cell">${teamMark(seasonTeam,'leader-team-mark',p.country)}<span>${esc(seasonTeam||'—')}</span></span></td>
      <td class="at tnum">${rating(p.skating)}</td><td class="at tnum">${rating(p.shooting)}</td><td class="at tnum">${rating(p.iq)}</td>
      <td class="at tnum">${rating(p.ozone)}</td><td class="at tnum">${rating(p.dzone)}</td><td class="at tnum">${rating(p.phys)}</td>
      <td class="c">${showRatings?`<span class="ovrn tnum">${formatOverall(p)}</span>`:''}</td>
      <td class="tier-cell">${showRatings?`<span class="chip" style="background:${t.color}">${t.name}</span>`:''}</td>
    </tr>`; }).join('') || `<tr><td colspan="14" class="empty">No prospects to rank.</td></tr>`;
  $$('#lBody tr[data-id]').forEach(tr=>tr.onclick=()=>openView(tr.dataset.id));
  hydrateTeamLogos($('#lBody'));
}

function ceImgMarkup(p){ return portraitFor(p)
  ? `<img id="ceImg" src="${esc(portraitFor(p))}" alt="" data-fallback-initials="${esc(initials(p.name))}">`
  : `<div id="ceImg" class="ph">${esc(initials(p.name))}</div>`; }
function editAttr(p,k,locked=false){ const v=Number(p[k])||0;
  return `<div class="sattr" data-k="${k}"><div class="srow"><span class="slb">${(isGoalie(p)?GOALIE_ATTR_LABELS[k]:LBL[k]).toUpperCase()}</span>
    <input class="svl ce-rate" data-k="${k}" type="number" min="0" max="100" value="${v}" ${locked?'disabled aria-label="D-1 rating locked"':''}></div>
    <div class="strack"><i style="width:${Math.max(0,Math.min(100,v))}%"></i></div></div>`; }
function productionEditorHTML(p){
  if(isGoalie(p))return `<div class="season-production production-editor"><div class="production-title">2025–26 GOALTENDING</div><div class="production-grid goalie-production-grid">
    <label><small>GP</small><input id="ceGames" type="number" min="0" step="1" value="${esc(showStat(p.games))}"></label><label><small>GAA</small><input id="ceGaa" type="number" min="0" step="0.01" value="${esc(showStat(p.gaa,2))}"></label><label><small>SV%</small><input id="ceSvPct" type="number" min="0" max="1" step="0.001" value="${esc(showStat(p.svPct,3))}"></label><label><small>W</small><input id="ceWins" type="number" min="0" step="1" value="${esc(showStat(p.wins))}"></label><label><small>L</small><input id="ceLosses" type="number" min="0" step="1" value="${esc(showStat(p.losses))}"></label><label><small>SO</small><input id="ceShutouts" type="number" min="0" step="1" value="${esc(showStat(p.shutouts))}"></label></div></div>`;
  return `<div class="season-production production-editor"><div class="production-title">2025–26 PRODUCTION</div><div class="production-grid"><label><small>GP</small><input id="ceGames" type="number" min="0" step="1" value="${esc(showStat(p.games))}"></label><label><small>G</small><input id="ceGoals" type="number" min="0" step="1" value="${esc(showStat(p.goals))}"></label><label><small>A</small><input id="ceAssists" type="number" min="0" step="1" value="${esc(showStat(p.assists))}"></label><label><small>PTS</small><input id="cePoints" type="number" min="0" step="1" value="${esc(showStat(p.points))}"></label><label><small>P/GP</small><input id="cePpg" type="number" min="0" step="0.01" value="${esc(showStat(p.ppg,2))}"></label></div></div>`;
}
function cardEditorHTML(p,ratingsLocked=false){
  const o=overall(p),t=tierOf(o);
  const urlVal=(p.headshot&&p.headshot.startsWith('data:'))?'':(p.headshot||'');
  return `<div class="scard">
    <div class="scard-hd">
      <input id="ceName" class="hd-name" value="${esc(p.name)}" placeholder="Player Name" ${editId?'readonly':''}>
      <div class="hd-ovr"><span id="ceOvr" class="ovrnum">${o.toFixed(1)}</span><small>OVR</small>
        <span id="ceTier" class="chip" style="background:${t.color}">${t.name}</span></div>
    </div>
    <div class="scard-bd">
      <div class="scard-left">
        <div class="photo-box">${ceImgMarkup(p)}<span id="ceFlag" class="sflag">${flagFor(p.country)}</span></div>
        ${editId?'':'<label>Verified birth date<input id="ceDob" type="date" class="linein" min="2008-09-16" max="2009-09-15"></label><label>Elite Prospects player URL<input id="ceProfile" type="url" class="linein"></label>'}
        <input id="ceHead" class="head-url" placeholder="Headshot URL (optional)" value="${esc(urlVal)}">
        <div class="spanel"><div class="sphl">Position &nbsp;·&nbsp; Shot</div>
          <div class="duo"><input id="cePos" class="cellin" value="${esc(p.pos)}" placeholder="C">
            <input id="ceShot" class="cellin" value="${esc(p.shot)}" placeholder="L/R" maxlength="4"></div></div>
        <div class="spanel"><div class="sphl">Height &nbsp;·&nbsp; Weight</div>
          <div class="duo"><input id="ceHt" class="cellin" value="${esc(p.height)}" placeholder="6'0&quot;">
            <input id="ceWt" class="cellin" value="${esc(p.weight)}" placeholder="190lbs"></div></div>
        <div class="spanel"><div class="sphl">Team</div>
          <input id="ceTeam" class="linein" value="${esc(p.team)}" placeholder="Team name"></div>
        <div class="spanel"><div class="sphl">2025–26 League</div>
          <input id="ceLeague" class="linein" value="${esc(p.league||leagueForTeam(p.team,p.country))}" placeholder="WHL, OHL, U20 Nationell…"></div>
        <div class="spanel"><div class="sphl">Country</div>
          <input id="ceCountry" class="linein" value="${esc(p.country)}" placeholder="Canada"></div>
      </div>
      <div class="scard-right">
        <div class="attrwrap">
          <div class="attrcol">${ATTR_L.map(k=>editAttr(p,k,ratingsLocked)).join('')}</div>
          <div class="attrcol">${ATTR_R.map(k=>editAttr(p,k,ratingsLocked)).join('')}</div>
        </div>
        ${productionEditorHTML(p)}
        <div class="srole"><div class="srt">NHL ROLE</div>
          <textarea id="ceRole" class="rolein" rows="3" placeholder="Projected role&#10;Player point one&#10;Player point two">${esc(cleanRole(p.role).join('\n'))}</textarea>
          <div class="role-limit">Projected role + two player points</div></div>
      </div>
    </div>
  </div>`;
}
function viewAttr(p,k){ const v=Number(p[k])||0;
  return `<div class="vattr"><div class="vrow"><span class="vlb">${(isGoalie(p)?GOALIE_ATTR_LABELS[k]:LBL[k]).toUpperCase()}</span><span class="vnum">${v}</span></div>
    <div class="vbar"><i style="width:${Math.max(0,Math.min(100,v))}%"></i></div></div>`; }
function seasonStatsHTML(p){
  const lines=seasonLines(p),goalie=isGoalie(p),sourceLabel=/eliteprospects\.com/i.test(p.source||'')?'Elite Prospects':/hlinkagretzkycup\.ca/i.test(p.source||'')?'Hlinka roster':'Source',source=p.source?`<a href="${esc(p.source)}" target="_blank" rel="noopener">${sourceLabel} ↗</a>`:'';
  const heads=goalie?'<th>Season</th><th>Split</th><th>Team</th><th>League</th><th>GP</th><th>GAA</th><th>SV%</th><th>W</th><th>L</th><th>SO</th>':'<th>Season</th><th>Split</th><th>Team</th><th>League</th><th>GP</th><th>G</th><th>A</th><th>PTS</th><th>P/GP</th>';
  const seasons={};lines.forEach(line=>{const season=line.season||'2025–26';(seasons[season]||(seasons[season]=[])).push(line);});
  const add=(a,k,v)=>{if(hasStat(v))a[k]=(a[k]||0)+Number(v);};
  const totalFor=seasonLines=>{const total={};seasonLines.forEach(line=>{[line,line.playoffs||{}].forEach(split=>{['games','goals','assists','points','wins','losses','shutouts'].forEach(k=>add(total,k,split[k]));});});if(!goalie&&hasStat(total.games))total.ppg=total.games?total.points/total.games:0;if(goalie){let gp=0,gaa=0,sv=0;seasonLines.forEach(line=>{[line,line.playoffs||{}].forEach(s=>{if(hasStat(s.games)){const g=Number(s.games);gp+=g;if(hasStat(s.gaa))gaa+=g*Number(s.gaa);if(hasStat(s.svPct))sv+=g*Number(s.svPct);}});});if(gp){total.gaa=gaa/gp;total.svPct=sv/gp;}}return total;};
  const row=(line,split,label,total=false)=>{const league=line.league||leagueForTeam(line.team||p.team,p.country)||'—',teamName=total?'All teams':line.team||p.team||'—',teamText=total?'<b>Season total</b>':line.teamUrl?`<a href="${esc(line.teamUrl)}" target="_blank" rel="noopener">${esc(teamName)}</a>`:`<b>${esc(teamName)}</b>`,leagueText=total?'Regular season + playoffs':line.leagueUrl?`<a href="${esc(line.leagueUrl)}" target="_blank" rel="noopener">${esc(league)}</a>`:esc(league);return goalie?`<tr class="${total?'season-total':''}"><td>${esc(line.season||'2025–26')}</td><td><span class="split-pill ${label==='Playoffs'?'playoff':''}">${label}</span></td><td><span class="line-team">${total?'':teamMark(teamName,'line-team-mark',p.country)}${teamText}</span></td><td>${leagueText}</td><td>${showStat(split.games)||'—'}</td><td>${showStat(split.gaa,2)||'—'}</td><td>${hasStat(split.svPct)?Number(split.svPct).toFixed(3).replace(/^0/,''):'—'}</td><td>${showStat(split.wins)||'—'}</td><td>${showStat(split.losses)||'—'}</td><td>${showStat(split.shutouts)||'—'}</td></tr>`:`<tr class="${total?'season-total':''}"><td>${esc(line.season||'2025–26')}</td><td><span class="split-pill ${label==='Playoffs'?'playoff':''}">${label}</span></td><td><span class="line-team">${total?'':teamMark(teamName,'line-team-mark',p.country)}${teamText}</span></td><td>${leagueText}</td><td>${showStat(split.games)||'—'}</td><td>${showStat(split.goals)||'—'}</td><td>${showStat(split.assists)||'—'}</td><td><strong>${showStat(split.points)||'—'}</strong></td><td>${showStat(split.ppg,2)||'—'}</td></tr>`;};
  let rows='';Object.entries(seasons).forEach(([season,seasonLines])=>{seasonLines.forEach(line=>{rows+=row(line,line,'Regular season');if(line.playoffs&&Object.values(line.playoffs).some(hasStat))rows+=row(line,line.playoffs,'Playoffs');});const total=totalFor(seasonLines);if(Object.values(total).some(hasStat))rows+=row({season},total,'Season total',true);});
  return `<div class="season-lines"><div class="season-lines-head"><div><span>ALL SEASONS &amp; CLUBS</span><strong>${goalie?'Goaltending by team and split':'Production by team and split'}</strong></div>${source}</div><div class="season-lines-scroll"><table><thead><tr>${heads}</tr></thead><tbody>${rows||`<tr><td colspan="${goalie?10:9}" class="no-lines">No verified season line available.</td></tr>`}</tbody></table></div></div>`; }
function teamPathHTML(p){
  const bySeason={};seasonLines(p).forEach(line=>{const season=line.season||'2025–26';(bySeason[season]||(bySeason[season]=[])).push(line.team||p.statsTeam||p.team);});
  if(!bySeason['2025–26']&&(p.statsTeam||p.team))bySeason['2025–26']=[p.statsTeam||p.team];
  const draftTeam=prospectDraftTeamFor(p),collegeTeam=futureCollegeTeamFor(p);
  if(draftTeam){const draft=bySeason['2026–27']||(bySeason['2026–27']=[]);if(!draft.includes(draftTeam))draft.push(draftTeam);}
  if(collegeTeam&&collegeTeam!==draftTeam){const future=bySeason['2027–28']||(bySeason['2027–28']=[]);if(!future.includes(collegeTeam))future.push(collegeTeam);}
  const seasons=['2025–26','2026–27','2027–28'].filter(season=>bySeason[season]?.length);
  return `<div class="spanel team-path-panel"><div class="sphl">Team path</div><div class="team-path">${seasons.map((season,index)=>`<div class="team-season"><span>${season}</span><div>${[...new Set(bySeason[season])].map(team=>`<span class="team-season-club">${teamMark(team,'card-team-mark')}<strong>${esc(team)}</strong></span>`).join('')}</div></div>${index<seasons.length-1?'<i>→</i>':''}`).join('')}</div></div>`;
}
let editId=null,draftP=null,viewId=null,mode='view',cardSeason='d1',editSeason='d1';
function setFooter(){
  const v=mode==='view';
  $('#editHint').style.display=v?'none':'flex';
  $('#mClose2').style.display=v?'inline-block':'none';
  $('#mCommitCode').style.display=PLAYER_EDITING_ENABLED&&v?'inline-block':'none';
  $('#mEdit').style.display=PLAYER_EDITING_ENABLED&&v?'inline-block':'none';
  $('#mCancel').style.display=v?'none':'inline-block';
  $('#mSave').style.display=v?'none':'inline-block';
  $('#mDelete').style.display=(!v && editId && isAdmin())?'inline-block':'none';
}
function openView(id,season=prospectSeasonView){
  const source=byId(id); if(!source)return; cardSeason=season==='draft'?'draft':'d1'; const p=playerForSeason(source,cardSeason);
  mode='view'; viewId=id; editId=null; draftP=null;
  showSaveStatus(source._pendingSave?pendingSaveMessage(source):'');
  $('#mTitle').textContent=`${p.name} · ${cardSeason==='draft'?'Draft year':'D-1'}`;
  $('#cardEditor').innerHTML=cardViewHTML(p,cardSeason);bindCard(p,cardSeason);
  $('#overlay .modal-bd2').scrollTop=0;
  setFooter(); $('#overlay').classList.add('show'); hydrateTeamLogos($('#cardEditor'));
}
$('#addBtn').onclick=()=>{if(isAdmin())openEditor(null);};
$('#mClose').onclick=closeEditor;
$('#mClose2').onclick=closeEditor;
$('#mEdit').onclick=()=>{ const status=$('#codeSaveStatus');if(status)status.textContent='';if(viewId)openEditor(viewId,cardSeason); };
$('#mCancel').onclick=()=>{ if(editId)openView(editId,editSeason); else closeEditor(); };
$('#overlay').onclick=e=>{ if(e.target.id==='overlay')closeEditor(); };
const blankPlayer=()=>({id:null,name:'',team:'',pos:'',shot:'L',country:'',height:'',weight:'',headshot:'',
  league:'',games:'',goals:'',assists:'',points:'',ppg:'',gaa:'',svPct:'',wins:'',losses:'',shutouts:'',skating:80,shooting:80,iq:80,ozone:80,dzone:80,phys:80,role:[]});
function openEditor(id,season=prospectSeasonView){
  if(!PLAYER_EDITING_ENABLED)return;
  mode='edit'; editId=id; editSeason=season==='draft'?'draft':'d1'; const src=id?playerForSeason(byId(id),editSeason):blankPlayer(); draftP=JSON.parse(JSON.stringify(src));
  showSaveStatus('');
  $('#mTitle').textContent=id?`Edit Prospect · ${editSeason==='draft'?'Draft year':'D-1'}`:'Add Prospect';
  $('#editHint').textContent=editSeason==='d1'?'🔒 D-1 ratings are locked. Player details and notes can still be maintained.':'Draft-year ratings are separate from D-1. Save to keep editing, or choose Done after saving.';
  $('#mCancel').textContent='Cancel';
  buildCardEditor(); setFooter(); $('#overlay').classList.add('show');
}
function updateOvr(){ const o=overall(draftP),t=tierOf(o);
  const n=$('#ceOvr'); if(n)n.textContent=o.toFixed(1);
  const c=$('#ceTier'); if(c){ c.textContent=t.name; c.style.background=t.color; } }
function setCePhoto(){ const old=$('#ceImg'); if(old)old.outerHTML=ceImgMarkup(draftP); }
function buildCardEditor(){
  $('#cardEditor').innerHTML=cardEditorHTML(draftP,editSeason==='d1'&&Boolean(editId));
  const bind=(id,key,after)=>{ const el=$('#'+id); if(el)el.oninput=()=>{ draftP[key]=el.value; if(after)after(); }; };
  bind('ceName','name'); bind('ceTeam','team'); bind('ceLeague','league'); bind('ceHt','height'); bind('ceWt','weight');
  bind('cePos','pos',updateOvr); bind('ceShot','shot');
  [['ceGames','games'],['ceGoals','goals'],['ceAssists','assists'],['cePoints','points'],['cePpg','ppg'],['ceGaa','gaa'],['ceSvPct','svPct'],['ceWins','wins'],['ceLosses','losses'],['ceShutouts','shutouts']].forEach(([id,key])=>{const el=$('#'+id);if(el)el.oninput=()=>{draftP[key]=el.value;};});
  $('#ceCountry').oninput=()=>{ draftP.country=$('#ceCountry').value; $('#ceFlag').textContent=flagFor(draftP.country); };
  $('#ceHead').oninput=()=>{ const v=$('#ceHead').value.trim();
    if(v) draftP.headshot=v;
    else { const orig=editId?byId(editId):null; draftP.headshot=(orig&&orig.headshot&&orig.headshot.startsWith('data:'))?orig.headshot:''; }
    setCePhoto(); };
  $('#ceRole').oninput=()=>{ draftP.role=cleanRole($('#ceRole').value.split('\n')); };
  $$('#cardEditor .ce-rate').forEach(inp=>inp.oninput=()=>{
    const v=Math.max(0,Math.min(100,Math.round(+inp.value||0))); draftP[inp.dataset.k]=v;
    const bar=$(`#cardEditor .sattr[data-k="${inp.dataset.k}"] .strack i`); if(bar)bar.style.width=v+'%';
    updateOvr(); });
}
let editGeneration=0;
$('#cardEditor').addEventListener('input',()=>{
  if(mode!=='edit')return;
  editGeneration++;
  $('#mCancel').textContent='Cancel';
  showSaveStatus('Unsaved changes',false);
});
function closeEditor(){ $('#overlay').classList.remove('show'); editId=null; draftP=null; viewId=null; }
$('#mSave').onclick=async()=>{
  if(!PLAYER_EDITING_ENABLED||!draftP)return;
  const saveButton=$('#mSave');
  saveButton.disabled=true;
  draftP.name=(draftP.name||'').trim();
  if(!draftP.name){ const n=$('#ceName'); if(n){ n.focus(); n.style.borderColor='#E0705A'; } saveButton.disabled=false; return; }
  if(!editId){
    const record={dob:$('#ceDob').value,source:$('#ceProfile').value.trim(),added:BOARD_RELEASE};
    if(!registerLocalProfile(draftP.name,record)){
      showSaveStatus('Check the name, first-year birth date and Elite Prospects player URL.');saveButton.disabled=false;return;
    }
    Object.assign(draftP,{localProfile:record,source:record.source,dob:record.dob});
  }else if(!eligible2027(draftP.name)||draftP.name!==byId(editId).name){
    showSaveStatus('Existing player identities are locked.');saveButton.disabled=false;return;
  }
  ATTRS.forEach(([k])=>draftP[k]=Math.max(0,Math.min(100,Math.round(+draftP[k]||0))));
  ['games','goals','assists','points','ppg','gaa','svPct','wins','losses','shutouts'].forEach(k=>{draftP[k]=draftP[k]===''?'':Math.max(0,Number(draftP[k])||0);});
  if(editId){
    const existing=byId(editId),oldScore=overallForSeason(existing,editSeason),newScore=overall(draftP);
    const metadata={...draftP};ATTRS.forEach(([key])=>delete metadata[key]);
    ['_queuedAt','_ratingRevision','_baseRevision','_pendingSave','id','d1Ratings','draftYearRatings','previousOverall','draftPreviousOverall','_localEdit','role'].forEach(key=>delete metadata[key]);
    Object.assign(existing,metadata,{_localEdit:true});
    if(editSeason==='draft'){
      existing.draftYearRatings={...Object.fromEntries(ATTRS.map(([key])=>[key,draftP[key]])),role:cleanRole(draftP.role)};
      existing.draftPreviousOverall=Math.abs(newScore-oldScore)>=.05?oldScore:(Number(existing.draftPreviousOverall)||oldScore);
    }else{
      // D-1 rating values remain frozen; role notes are not ratings and may be maintained.
      existing.role=cleanRole(draftP.role);existing.d1Ratings={...existing.d1Ratings,role:cleanRole(draftP.role)};
    }
  } else {
    draftP.id=uid();draftP.role=cleanRole(draftP.role);draftP.d1Ratings=ratingSnapshot(draftP);draftP.draftYearRatings=ratingSnapshot(draftP);
    draftP.previousOverall=overall(draftP);draftP._localEdit=true;state.players.push({...draftP});
  }
  const savedId=editId||draftP.id;
  stageEdit(byId(savedId));
  save();
  const submittedSeason=editSeason,generation=editGeneration;
  if(!editId){editId=savedId;$('#ceName').readOnly=true;}
  showSaveStatus('Saving…',false);
  if(submittedSeason==='draft'&&prospectSeasonView!=='draft')setProspectSeasonView('draft');
  const submitted=commitPlayerOverrides([byId(savedId)]);
  const scroll=$('#overlay .modal-bd2').scrollTop;
  if($('#view-players').classList.contains('active'))renderPlayers();
  if($('#view-home').classList.contains('active'))renderHome();
  if($('#view-board').classList.contains('active'))renderBoard();
  if($('#view-stock').classList.contains('active'))renderStock();
  if($('#view-draft').classList.contains('active'))renderDraft();
  $('#overlay .modal-bd2').scrollTop=scroll;
  const committed=await submitted;
  if(mode==='edit'&&editId===savedId&&generation===editGeneration){
    $('#mCancel').textContent='Done';
    showSaveStatus(committed?'✓ Saved to project files':pendingSaveMessage(byId(savedId)),!committed);
  }
  saveButton.disabled=false;
};
$('#mCommitCode').onclick=async()=>{
  if(!PLAYER_EDITING_ENABLED)return;
  if(!outstanding().length){showSaveStatus('No pending browser edits',false);return;}
  const button=$('#mCommitCode'),status=$('#codeSaveStatus');
  button.disabled=true;
  if(status){status.textContent='Saving all edits to code…';status.classList.remove('failed');}
  const committed=await commitPlayerOverrides(outstanding(),false,true);
  button.disabled=false;
  showSaveStatus(committed?'✓ All edits saved to code':state.players.some(player=>player._pendingSave)?pendingSaveMessage():'Could not save edits to code',!committed);
};
$('#mDelete').onclick=async()=>{
  if(!PLAYER_EDITING_ENABLED||!isAdmin())return;
  if(!editId)return; if(!confirm('Delete this player? Also removes them from the draft board.'))return;
  state.players=state.players.filter(p=>p.id!==editId);
  Object.keys(state.draft.picks).forEach(k=>{ if(state.draft.picks[k]===editId)delete state.draft.picks[k]; });
  save(); closeEditor(); renderPlayers(); if($('#view-home').classList.contains('active'))renderHome(); if($('#view-stock').classList.contains('active'))renderStock();
};

const renderDraft = createDraftRoom();

$('#authBtn').onclick=async ()=>{if(currentUser){if(confirm(`Sign out ${currentUser.username}?`)){if(initFirebase())await firebaseAuth.signOut();setAuthToken('');currentUser=null;updateAuthUI();}}else{$('#authOverlay').classList.add('show');setTimeout(()=>$('#authUsername')?.focus(),0);}};
$('#authClose').onclick=()=>$('#authOverlay').classList.remove('show');
$('#authOverlay').onclick=e=>{if(e.target.id==='authOverlay')$('#authOverlay').classList.remove('show');};
$('#authMode')?.addEventListener('click',e=>{const button=e.target.closest('[data-auth-mode]');if(!button)return;authMode=button.dataset.authMode;setAuthMessage('');updateAuthUI();});
$('#authForm')?.addEventListener('submit',async e=>{
  e.preventDefault();setAuthMessage('');
  const username=$('#authUsername').value.trim(),password=$('#authPassword').value;
  if(moderateForumText(username)){setAuthMessage('That username is not allowed.');return;}
  try{
    await ensureFirebase();
    if(initFirebase()){
      currentUser=authMode==='signup'?await firebaseSignup(username,password):await firebaseLogin(username,password);
    }else{
      throw new Error(FIREBASE_CONFIG?.apiKey?'Sign-in services were blocked by this browser. Disable content blocking for this site, then reload.':'The site configuration did not load. Reload the page and try again.');
    }
    updateAuthUI();$('#authOverlay').classList.remove('show');
    await loadForumRemote();
  }catch(error){setAuthMessage(firebaseFriendlyError(error));}
});

load(); applyAccessControl();
resumeEdits();
importFilmList();
if(new URLSearchParams(location.search).get('type')==='goalie'){pPlayerType='goalie';$$('#playerTypeToggle button').forEach(b=>b.classList.toggle('on',b.dataset.type==='goalie'));}
renderDraftPointsUpdate(); renderPlayers(); renderHome();
loadAccount().then(loadForumRemote);
const route=document.body.dataset;
const filmRoute=location.hash==='#film'&&PLAYER_EDITING_ENABLED;
const initialView=filmRoute?'players':location.hash.slice(1)||route.view||'';
if(filmRoute)filmOnly=true;
window.addEventListener('hashchange',()=>{
  if(location.hash!=='#film'||!PLAYER_EDITING_ENABLED)return;
  filmOnly=true;watchOnly=false;
  setProspectSeasonView('draft');
  $('.tab[data-view="players"]').click();
});
document.querySelector('#staticGuide')?.remove();
document.body.classList.add('app-ready');
if(initialView==='board'||initialView==='players')setProspectSeasonView('draft');
if(route.goalies)$('#playerTypeToggle [data-type="goalie"]').click();
if(/^[a-z0-9]+$/.test(initialView)&&$(`.tab[data-view="${initialView}"]`))$(`.tab[data-view="${initialView}"]`).click();
const launchGate=$('#launchGate'),launchEnter=$('#launchEnter');
function enterSite(){try{localStorage.setItem('np-intro-seen','1')}catch{}launchGate?.classList.add('leaving');document.body.classList.remove('launch-open');setTimeout(()=>{launchGate?.remove();if($('#view-draft').classList.contains('active'))renderDraft();},220);}
if(launchEnter){launchEnter.onclick=enterSite;requestAnimationFrame(()=>launchEnter.focus({preventScroll:true}));}
try{if(location.pathname!=='/'||location.search||location.hash||localStorage.getItem('np-intro-seen'))enterSite();}catch{}
setupProspects();
const profileName=route.player||new URLSearchParams(location.search).get('player');if(profileName){const profile=state.players.find(p=>p.name.toLowerCase()===profileName.toLowerCase());if(profile){$('.tab[data-view="players"]').click();setTimeout(()=>openView(profile.id),0);}}
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!document.querySelector('dialog[open]')){ closeEditor(); closeTopicForm(); closeMockDetail(); closeScoutSubmit(); $('#authOverlay').classList.remove('show'); } });
