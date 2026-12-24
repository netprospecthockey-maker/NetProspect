import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const origin='https://netprospecthockey.com';
const html=fs.readFileSync('index.html','utf8');
const scripts=Array.from(html.matchAll(/<script src="\/?([\w.-]+\.js)/g),m=>m[1]);
const read=file=>fs.readFileSync(file,'utf8');
const esc=value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function snapshot(){
  const ctx=vm.createContext({location:new URL(origin),console});
  ctx.window=ctx;
  for(const file of scripts){
    if(['firebase-config.js','draft-room.js','prospects.js','app.js','draft-night.js','rating-sync.js'].includes(file))continue;
    vm.runInContext(read(file),ctx,{filename:file});
  }
  return vm.runInContext(`({
    date:BOARD_RELEASE, updated:DRAFT_YEAR_STATS_META.updatedAt, list:SCOUTING_LIST,
    excluded:SEED_PLAYERS.filter(p=>!eligible2027(p.name)).map(p=>p.name),
    players:seedState().players.map(p=>{
      const draft=playerForSeason(p,'draft'),base=playerForSeason(p,'d1'),stats=draftYearProductionFor(p);
      const proof=ELIGIBILITY_2027[p.name];
      return {name:p.name,slug:playerSlug(p.name),proof,goalie:isGoalie(p),pos:p.pos,country:p.country,
        team:stats?.team||prospectDraftTeamFor(p),league:stats?.league||p.draftLeague,stats,
        score:formatOverall(draft),prior:formatOverall(base),role:draft.role,fresh:isNewProspect(p),newGrade:showNewGrade(p),
        source:stats?.source||p.source,skills:needsGrade(draft)?[]:ATTRS.map(([key,label])=>[isGoalie(p)?GOALIE_ATTR_LABELS[key]:label,draft[key]])};
    }).sort((a,b)=>(+b.score||0)-(+a.score||0))
  })`,ctx);
}
export function build(){
  const {players,date,list,updated,excluded}=snapshot();
  if(excluded.some(name=>name!=='Benjamin Veitch'))throw Error('Unverified roster entry '+excluded.join(', '));
  if(new Set(players.map(p=>p.slug)).size!==players.length)throw Error('Duplicate profile URL');
  const out='dist';
  const save=(file,value)=>{
    const full=path.join(out,file);
    fs.mkdirSync(path.dirname(full),{recursive:true});
    fs.writeFileSync(full,value);
  };
  const urls=new Set();
  const url=p=>'/prospects/'+p.slug+'/';
  const link=p=>`<a href="${url(p)}">${esc(p.name)}</a>`;
  const navigation=html.match(/<nav id="directory"[\s\S]*?<\/nav>/)[0];
  function page(route,title,description,view,content,schema={},player=null){
    urls.add(origin+route);
    const fullTitle=title+' | NetProspect';
    const data={'@context':'https://schema.org','@type':'WebPage',name:title,url:origin+route,description,...schema};
    const meta=`<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${origin+route}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:url" content="${origin+route}">
<meta property="og:type" content="website">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${origin}/assets/netprospect-logo.png">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`;
    const guide=`<main id="staticGuide"><a href="/"><img width="92" src="/assets/netprospect-logo.png" alt="NetProspect home"></a><h1>${esc(title)}</h1><p>${esc(description)}</p>${content}</main>`;
    const body=`<body class="launch-open" data-view="${view}" ${player?`data-player="${esc(player.name)}"`:''} ${player?.goalie||route.includes('-goalies/')?'data-goalies="1"':''}>`;
    let doc=html.replace(/<!-- page-meta -->[\s\S]*?<!-- \/page-meta -->/,()=>meta);
    if(view==='about')doc=doc.split('<body')[0]+'<body class="about-guide">'+guide+navigation+'</body></html>';
    else doc=doc.replace('<body class="launch-open">',body).replace('<!-- draft-guide -->',()=>guide);
    save(route.slice(1)+'index.html',doc);
  }
  const goalies=players.filter(p=>p.goalie);
  const table=rows=>`<table><thead><tr><th>Player</th><th>Position</th><th>Club</th><th>Overall</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${link(p)}</td><td>${esc(p.pos)}</td><td>${esc(p.team)}</td><td>${esc(p.score)}${p.newGrade?' <small>NEW</small>':''}</td></tr>`).join('')}</tbody></table>`;
  const updatedLine=`<p>Board updated ${date}. Skater statistics updated ${updated.slice(0,10)}. <a href="/about/">How ratings work</a></p>`;
  const intro=`Explore ${players.length} eligible prospects, including ${goalies.length} goalies, with independent ratings and player comparisons for the 2027 NHL Draft.`;
  page('/','2027 NHL Draft Rankings',intro,'home',updatedLine+table(players.slice(0,10)),{'@type':'WebSite'});
  for(const [route,title,view,rows] of [
    ['/prospects/','2027 NHL Draft prospects','players',players],
    ['/2027-nhl-draft-rankings/','2027 NHL Draft rankings','board',players],
    ['/2027-nhl-draft-goalies/','2027 NHL Draft goalie rankings','players',goalies]
  ]){
    page(route,title,`Compare ${rows.length} ${rows===goalies?'goalies':'players'} in the 2027 class. ${rows[0].name} leads this NetProspect list with a rating of ${rows[0].score} out of 100.`,view,updatedLine+table(rows),
      {'@type':'CollectionPage',mainEntity:{'@type':'ItemList',itemListElement:rows.map((p,i)=>({'@type':'ListItem',position:i+1,url:origin+url(p),name:p.name}))}});
  }
  const movers=players.filter(p=>!p.newGrade&&Number.isFinite(+p.score- +p.prior)&&p.score!==p.prior);
  page('/stock-watch/','2027 NHL Draft Stock Watch','See whose overall rating has changed since the 2025–26 baseline and browse the class by league or position.','stock',
    updatedLine+movers.map(p=>`<p>${link(p)} · ${p.prior} to ${p.score}</p>`).join('')+'<h2>Newly added</h2>'+table(players.filter(p=>p.fresh)));
  page('/2027-nhl-mock-draft/','2027 NHL mock draft','Make all 32 first-round picks or manage one club. Compare prospects, change the projected order and simulate the remaining selections.','draft','<h2>Top available prospects</h2>'+table(players.slice(0,10)));
  page('/about/','About NetProspect','One independent evaluator grades 2027 NHL Draft prospects. The ratings reflect scouting opinions and can change during the season.','about',
    `<h2>How are ratings calculated?</h2><p>Overall is a weighted average of six attributes, rounded to one decimal. Forwards emphasize offensive play, defenders emphasize skating, hockey IQ and defence, and goalies emphasize positioning and reflexes. Grades are relative to this draft class. A dash means the evaluation is pending.</p>
    <h2>What do D-1 and NEW mean?</h2><p>D-1 is the 2025–26 season before the draft year. Stock Watch compares that baseline with the 2026–27 grade. NEW marks a newly listed player or a first film-review grade in this release.</p>
    <h2>Who is eligible?</h2><p>First-time prospects were born September 16, 2008 through September 15, 2009. Returning candidates are checked separately. We use <a href="${list}">NHL Central Scouting</a> and individual player records.</p>
    <h2>Where do statistics come from?</h2><p><a href="https://www.eliteprospects.com/">Elite Prospects</a> provides season data. Clubs and league splits can change during the year. Goalie lines are snapshots. Statistics and scouting grades are updated separately.</p>${updatedLine}`,{'@type':'AboutPage'});
  for(const p of players){
    const source=p.proof.source==='NHL'?list:p.proof.source;
    const summary=[p.pos,p.team,p.league,p.country].filter(Boolean).join(' · ');
    const details=p.score==='—'?'Awaiting an independent grade.':`Rated ${p.score}/100 by NetProspect for the 2027 NHL Draft.`;
    const stat=p.stats;
    const production=stat?.games?`<h2>2026–27 production</h2><p>${stat.games} games · ${p.goalie?`${stat.gaa??'—'} GAA · ${stat.svPct==null?'—':Number(stat.svPct).toFixed(3)} save percentage`:`${stat.goals} goals · ${stat.assists} assists · ${stat.points} points`}</p>`:'';
    page(url(p),p.name+' | 2027 NHL Draft profile',summary+'. '+details,'players',
      `<p>Born <a href="${esc(source)}">${p.proof.dob}</a> · ${p.proof.reentry?'Re-entry':'First eligible in 2027'}</p>${production}
      ${p.skills.map(([key,value])=>`<p>${esc(key)} · ${value}</p>`).join('')}${p.role.map(r=>'<p>'+esc(r)+'</p>').join('')}${updatedLine}`,
      {'@type':'ProfilePage',mainEntity:{'@type':'Person',name:p.name,birthDate:p.proof.dob,jobTitle:'Ice hockey player'}},p);
  }
  save('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls].map(url=>'<url><loc>'+url+'</loc></url>').join('\n')}\n</urlset>`);
  save('robots.txt','User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n');
  for(const file of [...scripts,'styles.css','draft-room.css','prospects.css','_headers'])fs.copyFileSync(file,path.join(out,file));
  const assets=path.join(out,'assets');
  // Avoid duplicating the media library on disk during local development.
  if(process.env.NETLIFY==='true'){
    if(fs.lstatSync(assets,{throwIfNoEntry:false})?.isSymbolicLink())fs.unlinkSync(assets);
    fs.cpSync('assets',assets,{recursive:true});
  }
  else if(!fs.existsSync(assets))fs.symlinkSync('../assets',assets,'dir');
  console.log(`Built ${urls.size} pages for ${players.length} eligible players (${goalies.length} goalies)`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))build();
