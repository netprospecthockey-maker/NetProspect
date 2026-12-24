// One round, with locally saved picks, team assignments and shortlist.
function createDraftRoom(){
  const room=$('#view-draft'), rail=$('#gmOrder'), pool=$('#poolPlayers'), board=$('#dBoard');
  const scout=$('#gmScout'), show=$('#gmShow'), results=$('#draftResults');
  const restart=$('#gmRestart'), comparison=$('#gmCompare');
  const motion=()=>!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const slots=Array.from({length:32},(_,i)=>i);
  const num=n=>String(n).padStart(2,'0');
  const draft=()=>state.draft;
  const playerAt=i=>byId(draft().picks[i]);
  const team=i=>draft().teams[i]||'';
  const logo=i=>TEAM_LOGOS[team(i)]?`<img src="${esc(TEAM_LOGOS[team(i)])}" alt="">`:'';
  const abbreviation=name=>TEAM_LOGOS[name]?.split('/').pop().split('.')[0].toUpperCase()||'TBD';
  const code=i=>abbreviation(team(i));
  // Dec 20, 2026. Projected before the lottery, with traded picks resolved
  // as shown on https://www.tankathon.com/nhl (points percentage).
  const original='VAN CHI TOR DET CGY PIT LAK PHI CBJ SJS ANA NYR BOS WSH WPG STL SEA NYI BUF MTL UTA NSH DAL TBL VGK FLA COL NJD OTT MIN EDM CAR'.split(' ');
  const traded={TOR:'PHI',MTL:'DET',TBL:'SEA',VGK:'NJD',FLA:'CHI',COL:'TOR',EDM:'CHI'};
  const teamsByCode=Object.fromEntries(NHL_TEAMS.map(name=>[abbreviation(name),name]));
  // Editorial projections for this mock, informed by December pipeline reviews.
  // Background: https://draftblaster.com/2027-nhl-team-needs/
  // The owner's earlier choices can change which two needs are shown.
  const priorities={
    ANA:'W C D',BOS:'C D W',BUF:'W D C',CGY:'C W D',CAR:'C D G',CHI:'D W C',
    COL:'C D G',CBJ:'C W D',DAL:'D C W',DET:'C D W',EDM:'D W G',FLA:'D C G',
    LAK:'C W D',MIN:'C D W',MTL:'D W C',NSH:'C W D',NJD:'W C D',NYI:'C W D',
    NYR:'C D W',OTT:'C W D',PHI:'C D W',PIT:'W C D',SJS:'D W G',SEA:'C W D',
    STL:'D C W',TBL:'D W G',TOR:'D C W',UTA:'W D C',VAN:'D C W',VGK:'C D W',
    WSH:'C W D',WPG:'C D W'
  };
  const positionName={C:'Center',W:'Wing',D:'Defense',G:'Goalie'};
  function fits(p,key){
    return key==='W'?positionTokens(p.pos).some(k=>['LW','RW','W'].includes(k)):posMatch(p,key);
  }
  function teamNeeds(i){
    const earlier=slots.filter(k=>k<i&&team(k)===team(i)).map(playerAt).filter(Boolean);
    const list=priorities[code(i)]?.split(' ')||[];
    for(const p of earlier){
      const key=list.find(k=>fits(p,k));
      if(key)list.splice(list.indexOf(key),1);
    }
    return list.slice(0,2);
  }
  const projected=original.map(key=>teamsByCode[traded[key]||key]);
  // The source travels with the pick. Assigning a new owner is a trade,
  // while shuffling changes only the order of the existing picks.
  const source=i=>draft().origins?.[i]||original[i];
  const isProjected=()=>slots.every(i=>team(i)===projected[i]&&source(i)===original[i]);
  const via=(i,full=false)=>team(i)&&code(i)!==source(i)?' via '+(full?teamsByCode[source(i)]:source(i)):'';
  const owned=name=>slots.filter(i=>team(i)===name);
  function ownership(i){
    if(!team(i))return '';
    const group=owned(team(i));
    return [via(i).trim(),group.length>1?`Pick ${group.indexOf(i)+1} of ${group.length}`:''].filter(Boolean).join(' · ');
  }
  // Native selects ignore this optional custom face on older browsers.
  const selectFace='<button type="button"><selectedcontent></selectedcontent></button>';
  const options=selected=>NHL_TEAMS.map(t=>`<option ${t===selected?'selected':''}>${esc(t)}</option>`).join('');
  function paintTeamMenu(){
    $('#gmTeam').innerHTML=selectFace+'<option value="">All teams</option>'+NHL_TEAMS.map(name=>{
      const count=owned(name).length;
      return `<option value="${esc(name)}" ${name===draft().gmTeam?'selected':''}>${esc(name)} · ${count} ${count===1?'pick':'picks'}</option>`;
    }).join('');
  }
  const report=p=>draftYearProductionFor(p);
  const club=p=>report(p)?.team||prospectDraftTeamFor(p)||p.team||'';
  const grade=p=>overallForSeason(p,'draft');
  const star=id=>draft().shortlist.includes(id);
  const positions=['all','F','C','W','LW','RW','D','G'];
  const sorts={overall:'Overall',points:'Points',goals:'Goals',assists:'Assists',ppg:'P/GP',skating:'Skating',shooting:'Shooting',iq:'Hockey IQ',name:'Name'};
  let needsSlot=null;
  let current=-1,selected='',panel='prospects',position='all',introPlayed=false;
  let sim=null,showTimer,drag=null,ranked=[],visible=[],history=[];
  const openSlots=()=>slots.filter(i=>!playerAt(i));
  const available=()=>{
    const taken=new Set(Object.values(draft().picks));
    return ranked.filter(p=>!taken.has(p.id));
  };
  function initialize(){
    const d=draft();
    if(!d.shortlist)d.shortlist=[];
    const priorDefault=[5,27,23,13,24,19,18,2,8,4,16,29,6,3,0,28,12,17,30,10,25,1,15,11,7,20,9,26,14,21,31,22];
    if(!d.teams.length||(openSlots().length===32&&priorDefault.every((key,i)=>team(i)===NHL_TEAMS[key]))){
      d.teams=[...projected];d.origins=[...original];
      save();
    }
    if(!Array.isArray(d.origins)||d.origins.length!==32||new Set(d.origins).size!==32||d.origins.some(c=>!original.includes(c))){
      d.origins=[...original];save();
    }
    ranked=state.players.map(p=>({...playerForSeason(p,'draft'),ovr:grade(p)}))
      .sort((a,b)=>b.ovr-a.ovr).map((p,i)=>({...p,rank:i+1}));
    paintTeamMenu();
    $('#draftPos').innerHTML=positions.map(v=>`<button data-pos="${v}">${v==='all'?'All':v}</button>`).join('');
    $('#draftSort').innerHTML=Object.entries(sorts).map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
  }
  let stopNight;
  function presentIntro(replay=false){
    if(!room.classList.contains('active')||show.open||sim)return;
    const reduced=!motion();
    if(!replay){
      if(reduced)return;
      try{if(localStorage.getItem('np-gm-night-2027-v2'))return;}catch{}
    }
    show.showModal();
    const slot=openSlots()[0]??0;
    stopNight=playDraftNight(show,reduced,{
      pick:num(slot+1),team:team(slot)||'Draft HQ',crest:TEAM_LOGOS[team(slot)],
      needs:teamNeeds(slot).map(k=>positionName[k]),via:via(slot).trim(),
      board:available().map(p=>p.name),order:slots.map(i=>team(i)||'TBD')
    },()=>show.close());
    try{localStorage.setItem('np-gm-night-2027-v2','1');}catch{}
    // Backstop in case the film never reports its end (it allows for loading).
    showTimer=setTimeout(()=>show.close(),reduced?9000:16000);
  }
  $('#replayDraft').onclick=()=>presentIntro(true);
  // Start fetching the 3D intro as soon as someone heads for the draft room.
  // Warm the 3D intro when someone heads for it: the replay button any time,
  // the Mock Draft tab only until the intro has played once.
  let seen=false;try{seen=!!localStorage.getItem('np-gm-night-2027-v2');}catch{}
  const warmIntro=()=>{if(motion())preloadDraftNight(true);};
  for(const type of ['pointerenter','focus','touchstart']){
    $('#replayDraft')?.addEventListener(type,warmIntro,{passive:true});
    if(!seen)document.querySelector('.tab[data-view="draft"]')?.addEventListener(type,warmIntro,{once:true,passive:true});
  }
  // First-time visitors: fetch the scene during idle time after page load.
  if(!seen&&motion()){
    const idle=window.requestIdleCallback||(f=>setTimeout(f,2500));
    addEventListener('load',()=>idle(()=>preloadDraftNight(),{timeout:5000}),{once:true});
    if(document.readyState==='complete')idle(()=>preloadDraftNight(),{timeout:5000});
  }
  function announcePick(player,slot){
    // The next pick is playable immediately, even during the announcement.
    $('#gmAnnouncement').innerHTML=`<div>${logo(slot)}<span>Pick ${num(slot+1)} · ${code(slot)}${via(slot)}</span><strong>${esc(player.name)}</strong></div>`;
  }
  show.onclick=()=>show.close();
  show.onclose=()=>{clearTimeout(showTimer);stopNight?.();};
  function record(includeOrder=false){
    history.push({picks:{...draft().picks},teams:includeOrder?[...draft().teams]:null,origins:includeOrder?[...draft().origins]:null,current});
    if(history.length>64)history.shift();
  }
  function pick(id,slot,from=null){
    if(sim||slot<0||slot>=32||!byId(id)||from===slot)return;
    if(from===null&&Object.values(draft().picks).includes(id))return;
    record();
    const picks=draft().picks;
    if(from!==null){
      if(picks[slot])picks[from]=picks[slot];else delete picks[from];
    }
    picks[slot]=id;
    current=openSlots().find(i=>i>slot)??openSlots()[0]??-1;
    if(from===null){
      selected='';$('#draftSearch').value='';
      if(panel==='board')panel='prospects';
      pool.scrollTop=0;
    }
    save();paint();
    if(current<0&&from===null)viewResults();
    else if(from===null)announcePick(byId(id),slot);
  }
  function stop(){
    clearInterval(sim);sim=null;
    if(room.classList.contains('active'))paint();
  }
  function simulate(){
    if(sim)return stop();
    const target=draft().gmTeam, queue=openSlots(), players=available();
    if(!queue.length||!players.length)return;
    panel='prospects';
    record();
    $('#gmScout').classList.remove('gm-focus');
    let first=true;
    function advance(){
      if(!room.classList.contains('active')||!queue.length||!players.length)return stop();
      const i=queue.shift();
      if(target&&team(i)===target){current=i;stop();return;}
      const p=players.shift();
      draft().picks[i]=p.id;
      current=queue[0]??-1;
      save();
      $('#gmLive').textContent=`${code(i)} selected ${p.name}`;
      if(current<0||target&&team(current)===target){stop();if(current<0)viewResults();return;}
      if(first){paint();first=false;}
      else{
        paintClock();
        pool.querySelector('[data-player="'+p.id+'"]')?.remove();
        $('#gmStars').textContent=players.filter(x=>star(x.id)).length;
      }
      scout.innerHTML=`<div class="gm-sim-pick"><div class="gm-kicker">Pick ${num(i+1)} · ${esc(team(i)||'Team TBD')}${via(i)}</div>${thumb(p)}<h2>${esc(p.name)}</h2><p>${esc(p.pos)} · ${formatOverall(p)} OVR</p></div>`;
    }
    sim=setInterval(advance,motion()?300:110);
    advance();
  }
  $$('.tab').forEach(tab=>tab.addEventListener('click',()=>{if(tab.dataset.view!=='draft'&&sim)stop();}));
  $('#autoFillRound').onclick=simulate;
  $('#autoDraftBest').onclick=()=>{const p=available()[0];if(p)pick(p.id,current);};
  $('#undoDraftPick').onclick=()=>{
    if(sim)return;
    const prev=history.pop();
    if(prev){draft().picks=prev.picks;if(prev.teams){draft().teams=prev.teams;draft().origins=prev.origins;paintTeamMenu();}current=prev.current;}
    else{current=slots.filter(i=>playerAt(i)).pop()??-1;delete draft().picks[current];}
    save();paint();
  };
  $('#clearDraft').onclick=()=>{
    if(sim)return;
    restart.returnValue='';
    $('#gmResetOrder').value=isProjected()?'projected':'keep';
    restart.showModal();
  };
  restart.onclose=()=>{
    if(restart.returnValue!=='restart')return;
    record(true);draft().picks={};current=0;position='all';panel='prospects';selected='';
    if($('#gmResetOrder').value==='projected'){draft().teams=[...projected];draft().origins=[...original];paintTeamMenu();}
    $('#draftSearch').value='';$('#draftSort').value='overall';pool.scrollTop=0;
    save();paint();presentIntro();
  };
  $('#gmTeam').onchange=e=>{
    draft().gmTeam=e.target.value;current=openSlots()[0]??-1;save();paint();
  };
  function scrollToPick(i){
    const el=rail.children[i];
    if(!el)return;
    const x=el.offsetLeft-rail.clientWidth*.21;
    rail.scrollTo({left:Math.max(0,x),behavior:motion()&&!sim?'smooth':'instant'});
  }
  $('#gmPrev').onclick=()=>rail.scrollBy({left:-rail.clientWidth*.75,behavior:motion()?'smooth':'instant'});
  $('#gmNext').onclick=()=>rail.scrollBy({left:rail.clientWidth*.75,behavior:motion()?'smooth':'instant'});
  function paintClock(){
    const open=openSlots(),done=current<0,managed=draft().gmTeam;
    if(needsSlot!==null&&needsSlot!==current){position='all';needsSlot=null;}
    const mine=managed&&team(current)===managed,needs=done?[]:teamNeeds(current);
    $('#gmClock').innerHTML=`${done?'<div class="gm-emblem">✓</div>':logo(current)}
      <div><div class="gm-kicker"><i></i>${done?'Round complete':`Pick ${num(current+1)} &nbsp; / &nbsp; ${mine?'Your pick':sim?'Simulating':'On the clock'}`}</div>
      <h2>${done?'Draft complete':esc(team(current)||'Team TBD')}</h2>
      ${!done&&ownership(current)?`<div class="gm-origin">${esc(ownership(current))}</div>`:''}
      ${needs.length?`<div class="gm-needs"><span>Projected needs</span>${needs.map(k=>`<button data-need="${k}" title="Show available prospects" ${sim?'disabled':''}>${positionName[k]}</button>`).join('')}</div>`:''}
      <button data-action="${done?'results':'order'}">${done?'See results ↗':(isProjected()?'Projected · Dec 20, 2026':'Custom order')+' &nbsp; / &nbsp; Edit →'}</button></div>`;
    $('#gmCount').textContent=`${32-open.length} / 32 picks`;
    $('#gmProgress').style.width=(32-open.length)/32*100+'%';
    const auto=$('#autoFillRound'),canStop=managed&&open.some(i=>team(i)===managed);
    auto.textContent=sim?'Ⅱ  Pause':canStop?'Sim to my pick »':'Sim remaining »';
    auto.disabled=!sim&&(done||Boolean(canStop&&team(open[0])===managed));
    $('#autoDraftBest').disabled=done||!!sim;
    $('#finishDraft').disabled=!!sim;
    $('#undoDraftPick').disabled=!!sim||(!history.length&&open.length===32);
    $('#clearDraft').disabled=!!sim||(open.length===32&&isProjected());
    $('#gmTeam').disabled=!!sim;
    $('#draftSearch').disabled=$('#draftSort').disabled=!!sim;
    rail.innerHTML=slots.map(i=>{
      const p=playerAt(i);
      return `<button class="gm-slot ${p?'gm-filled':''}" data-slot="${i}" aria-current="${i===current}" title="Pick ${i+1} · ${esc(team(i))}${via(i)}${p?' · '+esc(p.name):''}" ${p?'draggable="true"':''}>
        <small>${num(i+1)}</small>${logo(i)}<b>${p?esc(p.name.split(' ').pop()):code(i)}</b>${managed&&team(i)===managed?'<i></i>':''}</button>`;
    }).join('');
    scrollToPick(done?31:current);
  }
  function paintPool(){
    const q=$('#draftSearch').value.toLowerCase().trim(),sort=$('#draftSort').value;
    const value=p=>['goals','assists','points','ppg'].includes(sort)?report(p)?.[sort]??-1:p[sort];
    visible=available().filter(p=>(panel!=='watch'||star(p.id))&&fits(p,position)&&
      (!q||[p.name,club(p),p.country,report(p)?.league].join(' ').toLowerCase().includes(q)));
    if(sort!=='overall')visible.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):value(b)-value(a)||a.rank-b.rank);
    if(!visible.some(p=>p.id===selected))selected=visible[0]?.id||'';
    $$('#draftPos button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pos===position));
    $('#gmColumns').innerHTML='<span>Rank</span><span>Player</span><span>Pos</span><span>GP</span><span>G</span><span>A</span><span>Pts</span><span>Ovr</span><span></span>';
    pool.innerHTML=visible.map(p=>{
      const stats=report(p),watch=star(p.id);
      return `<div class="gm-row" data-player="${p.id}" draggable="true" aria-current="${p.id===selected}">
        <span>${p.rank}</span>
        <button class="gm-name" data-focus="${p.id}">${thumb(p)}<span><b>${esc(p.name)}</b><small>${esc(club(p))}</small></span></button>
        <span>${esc(p.pos)}</span>${['games','goals','assists','points'].map(k=>`<span>${stats?.[k]??'–'}</span>`).join('')}
        <strong>${formatOverall(p)}</strong>
        <button data-star="${p.id}" aria-label="Shortlist ${esc(p.name)}" aria-pressed="${watch}">${watch?'★':'☆'}</button></div>`;
    }).join('')||`<div class="gm-empty">${panel==='watch'?'Star available players to keep them here.':'No matching prospects.'}</div>`;
    paintScout();
  }
  function paintScout(){
    const p=visible.find(p=>p.id===selected);
    if(!p||current<0){
      scout.classList.remove('gm-focus');
      scout.innerHTML=current<0?'<div class="gm-empty">All 32 picks are in.<button class="gm-cta" data-action="results">View results →</button></div>':'<div class="gm-empty">Select a prospect to view their ratings.</div>';
      return;
    }
    const stats=report(p);
    scout.innerHTML=`<button data-action="collapse" class="gm-collapse" aria-label="Close player preview">×</button>
      <div class="gm-profile">${thumb(p)}<div><div class="gm-kicker">#${p.rank} &nbsp; / &nbsp; ${esc(p.pos)} &nbsp; ${flagFor(p.country)}</div>
        <h2>${esc(p.name)}</h2><small>${esc(club(p))}</small></div>
        <strong>${formatOverall(p)}<small>OVR</small></strong></div>
      <div class="gm-facts">${[['Height',p.height],['Weight',p.weight],['Shot',p.shot],isGoalie(p)?['SV%',showStat(stats?.svPct,3)]:['P/GP',showStat(stats?.ppg,2)]].map(([k,v])=>`<span><small>${k}</small>${esc(v||'—')}</span>`).join('')}</div>
      <div class="gm-grades">${ATTRS.map(([k,label])=>`<div><span>${isGoalie(p)?GOALIE_ATTR_LABELS[k]:label}</span><i><u style="width:${p[k]}%"></u></i><b>${needsGrade(p)?'—':p[k]}</b></div>`).join('')}</div>
      <div class="gm-commit"><button class="gm-cta" data-pick="${p.id}" ${sim?'disabled':''}>Draft ${esc(p.name.split(' ').pop())} &nbsp; · &nbsp; #${current+1} →</button>
      <div class="gm-links"><button data-action="compare">Compare players</button><button data-profile="${p.id}">Scouting report ↗</button></div></div>`;
  }
  function paintComparison(pair){
    const choices=available().sort((a,b)=>Number(star(b.id))-Number(star(a.id))||a.name.localeCompare(b.name));
    const cards=pair.map((p,side)=>{
      const menu=choices.filter(x=>x!==pair[1-side]).map(x=>
        `<option value="${x.id}" ${x===p?'selected':''}>${esc(x.name)}${star(x.id)?' ★':''}</option>`).join('');
      return `<div><select data-side="${side}" aria-label="Prospect ${side+1}">${selectFace}${menu}</select>
        ${thumb(p)}<b>#${p.rank} · ${esc(p.pos)} ${flagFor(p.country)}</b>
        <small>${esc(club(p))}</small><small>${esc([p.height,p.weight,p.shot].filter(Boolean).join(' · '))}</small></div>`;
    }).join('');
    const row=(label,values,highlight=true)=>{
      const cells=values.map((value,side)=>{
        const other=values[1-side];
        const leads=highlight&&hasStat(value)&&hasStat(other)&&Number(value)>Number(other);
        return `<b class="${leads?'gm-lead':''}">${esc(hasStat(value)?value:'—')}</b>`;
      });
      return `<div class="gm-metric">${cells[0]}<span>${esc(label)}</span>${cells[1]}</div>`;
    };
    let lines=row('Overall',pair.map(p=>formatOverall(p)));
    if(isGoalie(pair[0])===isGoalie(pair[1])){
      lines+=ATTRS.map(([key,label])=>row(isGoalie(pair[0])?GOALIE_ATTR_LABELS[key]:label,pair.map(p=>needsGrade(p)?null:p[key]))).join('');
    }else{
      lines+='<p>Skaters and goalies use different skill ratings.</p>';
    }
    if(!pair.every(isGoalie)){
      lines+='<h3>2026–27 production</h3>';
      for(const [key,label] of [['games','Games'],['goals','Goals'],['assists','Assists'],['points','Points'],['ppg','Points per game']]){
        lines+=row(label,pair.map(p=>showStat(report(p)?.[key],key==='ppg'?2:0)),key!=='games');
      }
    }
    const body=$('#gmPair');
    body.innerHTML=`<div class="gm-pair-cards">${cards}</div>${lines}
      <div class="gm-pair-actions">${pair.map(p=>`<button class="gm-cta" data-choice="${p.id}">Draft ${esc(p.name.split(' ').pop())} · #${current+1}</button>`).join('')}</div>`;
    body.onchange=e=>{
      const side=Number(e.target.dataset.side);
      pair[side]=choices.find(p=>p.id===e.target.value);
      paintComparison(pair);
      body.querySelector(`[data-side="${side}"]`).focus();
    };
  }
  comparison.querySelector('button').onclick=()=>comparison.close();
  $('#gmPair').onclick=e=>{
    const id=e.target.dataset.choice;
    if(!id)return;
    comparison.close();scout.classList.remove('gm-focus');pick(id,current);
  };
  function paintBoard(){
    board.innerHTML=`<div class="gm-board-tools">${isProjected()?'Projected · Dec 20, 2026':'Custom order'} <button data-action="shuffle" ${sim||openSlots().length!==32?'disabled':''}>Shuffle teams</button></div>`+
      slots.map(i=>{
        const p=playerAt(i);
        return `<div class="gm-board-row" data-slot="${i}" aria-current="${i===current}" ${p?'draggable="true"':''}>
          <b>${num(i+1)}</b>${logo(i)||'<span></span>'}
          <div><select aria-label="Team for pick ${i+1}" data-team="${i}" ${sim?'disabled':''}>${selectFace}<option value="">Team TBD</option>${options(team(i))}</select>${ownership(i)?`<small>${esc(ownership(i))}</small>`:''}</div>
          ${p?`<button data-profile="${p.id}">${esc(p.name)}</button><button data-remove="${i}" aria-label="Remove pick ${i+1}">×</button>`:
          `<button data-open="${i}">${current===i?'On the clock':'Select pick'} →</button><button data-best="${i}" title="Draft best available here">Best</button>`}</div>`;
      }).join('');
  }
  function paint(){
    $('#gmAnnouncement').replaceChildren();
    if(!openSlots().includes(current))current=openSlots()[0]??-1;
    paintClock();
    $('#gmStars').textContent=available().filter(p=>star(p.id)).length;
    $$('.gm-tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.panel===panel));
    const editing=panel==='board';
    board.hidden=!editing;
    pool.hidden=$('#gmFilters').hidden=$('#gmColumns').hidden=editing;
    if(editing)paintBoard();
    paintPool();
  }
  function resultRow(i){
    const p=playerAt(i),name=team(i),order=owned(name);
    const badge=name&&order.length>1?`<small>${order.indexOf(i)+1} of ${order.length}</small>`:'';
    return `<div class="selection-row">
      <strong>${num(i+1)}</strong>
      <div class="selection-owner" title="${esc((name||'Team TBD')+via(i,true))}">
        ${logo(i)}<div><b>${code(i)}</b>${via(i)?`<small>${via(i).trim()}</small>`:''}</div>
      </div>
      <div class="selection-player">${thumb(p)}<div><b>${esc(p.name)}</b><small>${esc(club(p))}</small></div></div>
      <span>${esc(p.pos)}</span><strong>${formatOverall(playerForSeason(p,'draft'))}</strong>
      <div class="selection-count">${badge}</div>
    </div>`;
  }
  function showSelections(view){
    const grouped=view==='team',compact=view==='round';
    results.classList.toggle('round-view',compact);
    const picks=slots.filter(i=>playerAt(i));
    const groups=new Map();
    for(const i of picks){
      const name=team(i);
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(i);
    }
    $('#resultsSummary').textContent=`${picks.length} / 32 picks · ${[...groups.keys()].filter(Boolean).length} teams`;
    $('#postDraftMock').disabled=!picks.length;
    for(const button of results.querySelectorAll('[data-group]')){
      button.setAttribute('aria-pressed',String(button.dataset.group===view));
    }
    const headings='<div class="selection-row selection-labels"><span>#</span><span>Team</span><span>Player</span><span>Pos</span><span>OVR</span><span>Pick</span></div>';
    const body=$('#resultsBody');
    if(compact){
      const columns=[slots.slice(0,16),slots.slice(16)];
      body.innerHTML=columns.map(column=>`<div class="round-column">${column.map(i=>{
        const p=playerAt(i),count=owned(team(i)).length;
        return `<div class="round-pick" title="${esc((team(i)||'Team TBD')+via(i,true))}">
          <small>${num(i+1)}</small>${logo(i)||'<span></span>'}
          <span class="pick-club">${code(i)}${via(i)?`<em>${via(i)}</em>`:''}</span>
          <b>${p?esc(p.name):'—'}</b><span>${p?esc(p.pos):''}</span>
          <strong>${p?formatOverall(playerForSeason(p,'draft')):''}</strong>
          <span class="pick-total">${team(i)&&count>1?`${owned(team(i)).indexOf(i)+1}/${count}`:''}</span></div>`;
      }).join('')}</div>`).join('');
      body.scrollTop=0;
      return;
    }
    const sections=grouped?[...groups].sort(([a,x],[b,y])=>y.length-x.length||a.localeCompare(b)).map(([name,ids])=>{
      const total=owned(name).length;
      return `<section><h3>${logo(ids[0])}${esc(name||'Team TBD')}<span>${ids.length===total?total:ids.length+' / '+total} ${total===1?'pick':'picks'}</span></h3>${ids.map(resultRow).join('')}</section>`;
    }).join(''):picks.map(resultRow).join('');
    body.innerHTML=picks.length?headings+sections:'<div class="gm-empty">Your selections will appear here.</div>';
    body.scrollTop=0;
  }
  function viewResults(){
    showSelections('round');
    results.showModal();
  }
  for(const button of results.querySelectorAll('[data-group]'))button.onclick=()=>showSelections(button.dataset.group);
  $('#finishDraft').onclick=viewResults;
  $('#backToDraft').onclick=()=>results.close();
  $('#postDraftMock').onclick=()=>{
    const lines=slots.filter(i=>playerAt(i)).map(i=>`${i+1}. ${team(i)?team(i)+via(i)+' — ':''}${playerAt(i).name}`);
    results.close();$('.tab[data-view="forum"]').click();
    openMockComposer(lines.join('\n'),'My 1-round 2027 mock');
  };
  function filter(){selected='';pool.scrollTop=0;paintPool();}
  $('#draftSearch').oninput=filter;
  $('#draftSort').onchange=filter;
  board.onchange=e=>{
    if(!e.target.matches('[data-team]')||sim)return;
    record(true);draft().teams[+e.target.dataset.team]=e.target.value;paintTeamMenu();save();paint();
  };
  room.addEventListener('click',e=>{
    const b=e.target.closest('button'),data=b?.dataset||{},row=e.target.closest('[data-player]');
    if(data.action==='collapse'){scout.classList.remove('gm-focus');return;}
    if(data.profile&&!sim){openView(data.profile,'draft');return;}
    if(sim||e.target.closest('select,dialog'))return;
    if(data.need){
      needsSlot=current;position=data.need;panel='prospects';selected='';pool.scrollTop=0;$('#draftSearch').value='';
      scout.classList.remove('gm-focus');paint();return;
    }
    if(data.action==='compare'){
      const first=visible.find(p=>p.id===selected);
      if(!first)return;
      const others=available().filter(p=>p!==first);
      const second=others.find(p=>star(p.id)&&isGoalie(p)===isGoalie(first))||
        visible.find(p=>p!==first&&isGoalie(p)===isGoalie(first))||others.find(p=>isGoalie(p)===isGoalie(first))||others[0];
      if(!second)return;
      paintComparison([first,second]);comparison.showModal();return;
    }
    if(data.action==='results')return viewResults();
    if(data.action==='shuffle'){
      record(true);
      const teams=slots.map(i=>[team(i),source(i)]);
      for(let i=teams.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[teams[i],teams[j]]=[teams[j],teams[i]];}
      draft().teams=teams.map(([name])=>name);draft().origins=teams.map(([,origin])=>origin);save();paint();return;
    }
    if(data.panel||data.action==='order'){
      panel=data.panel||'board';scout.classList.remove('gm-focus');paint();
      if(panel==='board'){
        const row=board.querySelector('[aria-current=true]');
        board.scrollTop=row&&current>3?row.offsetTop-board.offsetTop-row.offsetHeight:0;
      }
      else pool.scrollTop=0;
    }else if(data.pos){needsSlot=null;position=data.pos;filter();}
    else if(data.star){
      const d=draft();d.shortlist=star(data.star)?d.shortlist.filter(id=>id!==data.star):[...d.shortlist,data.star];
      save();paint();
    }else if(data.pick){
      scout.classList.remove('gm-focus');pick(data.pick,current);
    }else if(row){
      selected=row.dataset.player;
      for(const item of pool.children)item.setAttribute('aria-current',item===row);
      paintScout();scout.classList.add('gm-focus');
    }else if(data.remove!==undefined){
      record();current=+data.remove;delete draft().picks[current];save();paint();
    }else if(data.best!==undefined){
      const p=available()[0];if(p)pick(p.id,+data.best);
    }else if(data.slot!==undefined||data.open!==undefined){
      const i=Number(data.slot??data.open),p=playerAt(i);
      if(p)return openView(p.id,'draft');
      current=i;panel='prospects';paint();
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('#overlay').classList.contains('show'))scout.classList.remove('gm-focus');
  });
  room.ondragstart=e=>{
    const row=e.target.closest('[draggable="true"]');
    if(!row||sim){e.preventDefault();return;}
    const from=row.dataset.slot===undefined?null:+row.dataset.slot;
    drag={from,id:row.dataset.player||playerAt(from)?.id};
    e.dataTransfer.setData('text/plain',drag.id);
    e.dataTransfer.effectAllowed='move';
  };
  room.ondragover=e=>{
    const el=e.target.closest('[data-slot]');
    if(drag&&el){e.preventDefault();el.classList.add('gm-target');}
  };
  room.ondragleave=e=>e.target.closest('[data-slot]')?.classList.remove('gm-target');
  room.ondragend=()=>{drag=null;$$('.gm-target').forEach(el=>el.classList.remove('gm-target'));};
  room.ondrop=e=>{
    const el=e.target.closest('[data-slot]');
    if(!drag||!el)return;
    e.preventDefault();el.classList.remove('gm-target');
    pick(drag.id,+el.dataset.slot,drag.from);drag=null;
  };
  function playIntro(){
    if(!introPlayed&&room.classList.contains('active')&&!document.body.classList.contains('launch-open')){
      introPlayed=true;if(openSlots().length===32)presentIntro();
    }
  }
  $('#launchEnter')?.addEventListener('click',()=>setTimeout(playIntro,240));
  return function renderDraft(){
    if(sim)stop();
    const sort=$('#draftSort').value;
    initialize();if(sort)$('#draftSort').value=sort;
    scout.classList.remove('gm-focus');paint();playIntro();
    const tab=$('.tab[data-view="draft"]');
    if(tab.parentElement.scrollWidth>tab.parentElement.clientWidth){
      tab.parentElement.scrollLeft+=tab.getBoundingClientRect().left-tab.parentElement.getBoundingClientRect().left-tab.parentElement.clientWidth/2+tab.offsetWidth/2;
    }
  };
}
