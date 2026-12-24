// Load profiles created by the local editor before deriving any ratings or indexes.
for(const [name,record] of Object.entries(LOCAL_PLAYER_OVERRIDES)){
  if(registerLocalProfile(name,record.localProfile)){
    SEED_PLAYERS.push({...record,name,source:record.localProfile.source,_localEdit:true});
  }
}
const WEIGHTS = {
  F:{skating:.20, shooting:.20, iq:.18, ozone:.22, dzone:.10, phys:.10},
  D:{skating:.20, shooting:.10, iq:.20, ozone:.18, dzone:.20, phys:.12},
  G:{skating:.18, shooting:.20, iq:.18, ozone:.10, dzone:.22, phys:.12}
};
const ATTRS = [
  ['skating','Skating','SK'], ['shooting','Shooting','SH'], ['iq','Hockey IQ','IQ'],
  ['ozone','Offensive Zone','OZ'], ['dzone','Defensive Zone','DZ'], ['phys','Physicality','PH']
];
const LBL=Object.fromEntries(ATTRS.map(([k,l])=>[k,l]));
const GOALIE_ATTR_LABELS={skating:'Movement',shooting:'Reflexes',iq:'Tracking & IQ',ozone:'Puck Handling',dzone:'Positioning',phys:'Athleticism'};
const ATTR_L=['skating','shooting','iq'], ATTR_R=['ozone','dzone','phys'];
const TIERS = [
  {name:'Allstar',min:89,color:'#EFD45B'},{name:'First Line',min:85,color:'#9BD18C'},
  {name:'Second Line',min:82,color:'#9FC3EC'},{name:'Third Line',min:80,color:'#F0A78F'},
  {name:'Fringe',min:0,color:'#CDD3DA'}
];
const FLAGS={canada:'🇨🇦',usa:'🇺🇸','united states':'🇺🇸',russia:'🇷🇺',sweden:'🇸🇪',finland:'🇫🇮',czechia:'🇨🇿',
  'czech republic':'🇨🇿',switzerland:'🇨🇭',germany:'🇩🇪',latvia:'🇱🇻',slovakia:'🇸🇰',denmark:'🇩🇰',norway:'🇳🇴',china:'🇨🇳',
  belarus:'🇧🇾',austria:'🇦🇹',france:'🇫🇷',slovenia:'🇸🇮',hungary:'🇭🇺',lithuania:'🇱🇹',moldova:'🇲🇩',
  kazakhstan:'🇰🇿',kazakstan:'🇰🇿'};
const COUNTRY_GROUPS={
  'Canada':['Landon Dupont','Jaxon Jacobson','Alexis Joseph','Dima Zhilkin','Brock Cripps','Boston Tait','Rhett Sather','James Scantlebury','Shaeffer Gordon-Carroll','Ryerson Edgar','Jaakko Wycisk','Charlie Murata','Kaden Mcgregor','Colt Carter','Matthew Henderson','Peter Green','Chase Surkan','Camryn Warren','Aden Bouchard','Brock Chitaroni','Eli McKamey','Brenner Lammens','Thomas Charbonneau','Kayden Stroeder','Blake Chorney','Prabh Bhathal','Nigel Boehm','Zack Arsenault','Luca Blonda'],
  'Russia':['Nazar Privalov','Sergei Skvortsov','Vladimir Shtyrkhunov','Andrei Pustovoy','Illarion Babkin','Yevgeni Yakunin','Daniil Yermolov','Daniil Savin','Arytom Mate','Artyom Mate','Artyom Frolov','Semyon Gerasimov','Daniyar Aibatov'],
  'USA':['Carter Meyer','Sammy Nelson','Levi Harper','Brock England','Noah Davidson','Jamie Glance','Nolan Fitzhenry','Diego Gutierrez','Gunnar Conboy','Rocco Pelosi','Easton Walos','Finnegan Sears','Braden Scuderi','Braiden Scuderi','Trevor Daley Jr.'],
  'Sweden':['Milan Sundström','Bosse Meijer','Oliver Sundberg','Douglas Johnsson','Dorian Eklund Aspe','Loui Karlsson','Wiggo Forsberg','Tom Bjurman','Olle Törnqvist'],
  'Finland':['Lenni Kokkonen','Luca Santala','Roni Kuukasjärvi','Max Syrjäläinen','Miska Liljeberg','Otto Joutsen','Luukas Kokkonen'],
  'Czechia':['Timothy Kazda','Petr Tomek','Lukas Kachlir','Stepan Stejskal','Michal Hartl','Dominick Byrtus','Jonas Vanicek','Adam Nemec'],
  'Slovakia':['Matus Valek','Tomas Selic','Filip Kovalcik','Oliver Botka'],
  'Germany':['Max Calce','Jack Peterka','Liron Pellizzari'],
  'Switzerland':['Jonah Neuenschwander'],'Latvia':['Robert Naudins'],
  'Canada / USA':['Kohyn Eshkawkogan'],'Canada / Russia':['Aleks Kulemin']
};
const COUNTRY_BY_PLAYER={}; Object.entries(COUNTRY_GROUPS).forEach(([country,names])=>names.forEach(name=>COUNTRY_BY_PLAYER[name]=country));
const SEED_COUNTRY_BY_PLAYER=Object.fromEntries(SEED_PLAYERS.filter(p=>p.country).map(p=>[p.name,p.country]));
const SEED_TEAM_BY_PLAYER=Object.fromEntries(SEED_PLAYERS.filter(p=>p.team).map(p=>[p.name,p.team]));
const NHL_TEAMS=["Anaheim Ducks","Boston Bruins","Buffalo Sabres","Calgary Flames","Carolina Hurricanes","Chicago Blackhawks",
  "Colorado Avalanche","Columbus Blue Jackets","Dallas Stars","Detroit Red Wings","Edmonton Oilers","Florida Panthers",
  "Los Angeles Kings","Minnesota Wild","Montréal Canadiens","Nashville Predators","New Jersey Devils","New York Islanders",
  "New York Rangers","Ottawa Senators","Philadelphia Flyers","Pittsburgh Penguins","San Jose Sharks","Seattle Kraken",
  "St. Louis Blues","Tampa Bay Lightning","Toronto Maple Leafs","Utah Mammoth","Vancouver Canucks","Vegas Golden Knights",
  "Washington Capitals","Winnipeg Jets"];

const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
// Rating edits are intentionally available only from the local development site.
const PLAYER_EDITING_ENABLED=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
// Admin access comes only from the signed-in Firebase profile. New accounts are always members.
const isAdmin=()=>currentUser?.role==='admin';
function applyAccessControl(){
  $('#addBtn').hidden=!PLAYER_EDITING_ENABLED||!isAdmin();
  const review=$('#adminReview');if(review)review.hidden=!isAdmin();
  document.body.classList.toggle('read-only',!isAdmin());
}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const positionTokens=pos=>String(pos||'').toUpperCase().split(/\s*[/,|-]\s*/).map(v=>v.trim()).filter(Boolean).map(v=>v==='LD'||v==='RD'?'D':v);
const isD=pos=>positionTokens(pos).includes('D');
const isGoalie=p=>positionTokens(p?.pos).includes('G');
function overall(p){ const w=isGoalie(p)?WEIGHTS.G:isD(p.pos)?WEIGHTS.D:WEIGHTS.F; let s=0;
  for(const [k] of ATTRS) s+=(w[k]||0)*(Number(p[k])||0); return Math.round(s*10)/10; }
const normalizeRatingSnapshot=(ratings,fallback={})=>({...Object.fromEntries(ATTRS.map(([key])=>[key,Number(ratings?.[key]??fallback[key])||0])),role:cleanRole(ratings?.role??fallback.role)});
const ratingSnapshot=p=>normalizeRatingSnapshot(p);
function playerForSeason(p,season='d1'){
  const ratings=season==='draft'?(p.draftYearRatings||p.d1Ratings||ratingSnapshot(p)):(p.d1Ratings||ratingSnapshot(p));
  return {...p,...ratings,role:cleanRole(ratings.role??p.role)};
}
const overallForSeason=(p,season='d1')=>overall(playerForSeason(p,season));
const tierOf=o=>TIERS.find(t=>o>=t.min)||TIERS[TIERS.length-1];
const flagFor=c=>String(c||'').split(/\s*\/\s*|\s*,\s*/).map(x=>FLAGS[x.trim().toLowerCase()]||'').filter(Boolean).join(' ');
const hasStat=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));
const showStat=(v,decimals=0)=>hasStat(v)?Number(v).toFixed(decimals):'';
const cleanTeamName=team=>String(team||'').replace(/\s*\+\d+\s*$/,'').replace(/\s*\|[^|]+\|\s*$/,'').trim();
const initials=n=>String(n||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const roleMeta=/^(position|shot|height|weight|skating|shooting|hockey iq|offensive zone|defensive zone|physicality)\b/i;
const cleanRole=role=>(Array.isArray(role)?role:[]).map(s=>String(s||'').trim()).filter(s=>s&&!roleMeta.test(s)).slice(0,3);
// Presentation fallbacks are deliberately separate from editable player fields.
const ROSTER_PHOTOS={
  "Max Delisle": [
    "assets/prospects/2027-additions/max-delisle.jpg",
    "https://chl.ca/ohl-attack/stats/players/"
  ],
  "Tyler Hinde": [
    "assets/prospects/2027-additions/tyler-hinde.jpg",
    "https://chl.ca/ohl-generals/stats/players/"
  ],
  "Matas Janulis": [
    "assets/prospects/2027-additions/matas-janulis.webp",
    "https://www.eliteprospects.com/player/951046/matas-janulis"
  ],
  "Noah Laus": [
    "assets/prospects/2027-additions/noah-laus.jpg",
    "https://chl.ca/ohl-greyhounds/stats/players/"
  ],
  "Johnny McLaughlin": [
    "assets/prospects/2027-additions/johnny-mclaughlin.jpg",
    "https://chl.ca/ohl-spitfires/stats/players/"
  ],
  "Drew Roscoe": [
    "assets/prospects/2027-additions/drew-roscoe.jpg",
    "https://chl.ca/ohl-spirit/stats/players/"
  ],
  "Odin Vauhkonen": [
    "assets/prospects/2027-additions/odin-vauhkonen.webp",
    "https://www.eliteprospects.com/player/862394/odin-vauhkonen"
  ],
  "Keaton Ardagh": [
    "assets/prospects/2027-additions/keaton-ardagh.jpg",
    "https://chl.ca/ohl/players/9458/game_by_game/"
  ],
  "Hagan Bach": [
    "assets/prospects/2027-additions/hagan-bach.jpg",
    "https://chl.ca/ohl-colts/stats/players/"
  ],
  "Kane Barch": [
    "assets/prospects/2027-additions/kane-barch.jpg",
    "https://chl.ca/ohl-knights/stats/players/"
  ],
  "Abe Barnett": [
    "assets/prospects/2027-additions/abe-barnett.jpg",
    "https://chl.ca/ohl-bulldogs/stats/players/"
  ],
  "Simon Belohorský": [
    "assets/prospects/2027-additions/simon-belohorsky.webp",
    "https://www.eliteprospects.com/player/917778/simon-belohorsky"
  ],
  "William Dubé": [
    "assets/prospects/2027-additions/william-dube.webp",
    "https://www.eliteprospects.com/player/910598/william-dube"
  ],
  "Connor Haffner": [
    "assets/prospects/2027-additions/connor-haffner.jpg",
    "https://chl.ca/ohl-icedogs/stats/players/"
  ],
  "Fabian Salasca Nääs": [
    "assets/prospects/2027-additions/fabian-salasca-naas.webp",
    "https://www.eliteprospects.com/player/1010865/fabian-salasca-naas"
  ],
  "Royden Smith": [
    "assets/prospects/2027-additions/royden-smith.jpg",
    "https://chl.ca/ohl-frontenacs/stats/players/"
  ],
  "Kevin Törnblom": [
    "assets/prospects/2027-additions/kevin-tornblom.webp",
    "https://www.eliteprospects.com/player/906238/kevin-tornblom"
  ],
  "Oliver Bryks": [
    "assets/prospects/2027-additions/oliver-bryks.webp",
    "https://www.eliteprospects.com/player/964393/oliver-bryks"
  ],
  "Bennett Byers": [
    "assets/prospects/2027-additions/bennett-byers.webp",
    "https://www.eliteprospects.com/player/884841/bennett-byers"
  ],
  "Carsten Leyerzapf": [
    "assets/prospects/2027-additions/carsten-leyerzapf.webp",
    "https://www.eliteprospects.com/player/964004/carsten-leyerzapf"
  ],
  "Cruz Reznik": [
    "assets/prospects/2027-additions/cruz-reznik.jpg",
    "https://chl.ca/ohl-generals/stats/players/"
  ],
  "Jon Kavcic": [
    "assets/prospects/2027-additions/jon-kavcic.webp",
    "https://bucshockey.com/sports/mhockey/roster/2026-27"
  ],
  "Carson Scott": [
    "assets/prospects/2027-additions/carson-scott.jpg",
    "https://www.usahockeyntdp.com/roster_players/79150211?subseason=964212"
  ],
  "Sam Pandolfo": [
    "assets/prospects/2027-additions/sam-pandolfo.jpg",
    "https://www.usahockeyntdp.com/roster_players/79150255?subseason=964212"
  ]
};
const portraitFor=p=>p.headshot||ROSTER_PHOTOS[p.name]?.[0]||'';
function photoCredit(p){
  const link=!p.headshot&&ROSTER_PHOTOS[p.name]?.[1];
  return link?` · <a href="${esc(link)}" target="_blank" rel="noopener">Photo source ↗</a>`:'';
}
function thumb(p,cls){ return portraitFor(p)
  ? `<img class="thumb ${cls||''}" src="${esc(portraitFor(p))}" alt="" loading="lazy" decoding="async" data-fallback-initials="${esc(initials(p.name))}">`
  : `<span class="thumb ${cls||''}">${esc(initials(p.name))}</span>`; }
const teamAbbr=team=>String(team||'FA').replace(/\b(HC|Hockey|U1[6789]|U20|Juniors?|Academy|Team)\b/gi,' ').trim().split(/\s+/).filter(Boolean).slice(0,3).map(w=>w[0]).join('').toUpperCase().slice(0,3)||'FA';
const TEAM_LOGOS={
  'CSKA Moskva U17':'assets/teams/cska-moskva.svg',
  'CSKA Moskva U18':'assets/teams/cska-moskva.svg',
  'Spartak Moskva U18':'https://files.eliteprospects.com/layout/logos/489ce210-7a1e-4b88-9be9-bdfb3ae0143f_large.png',
  'Kuznetskie Medvedi':'https://files.eliteprospects.com/layout/logos/cdc9c637-3432-42fb-aced-7871c4e20db0_large.png',
  'Krasnaya Armiya Moskva':'https://commons.wikimedia.org/wiki/Special:Redirect/file/RedArmyHockey.png',
  'Brandon Wheat Kings':'https://content.sportslogos.net/logos/11/434/thumbs/brandon-wheat-kings-logo-primary-2026-43420962026-thumb.png',
  'Calgary Hitmen':'https://content.sportslogos.net/logos/11/439/thumbs/4zbvnheq09cmyegcr1fgadb04.gif',
  'Edmonton Oil Kings':'https://content.sportslogos.net/logos/11/2317/thumbs/231755522008.gif',
  'Everett Silvertips':'https://content.sportslogos.net/logos/11/449/thumbs/44992232019.gif',
  'Lethbridge Hurricanes':'https://content.sportslogos.net/logos/11/440/thumbs/44020632014.gif',
  'Medicine Hat Tigers':'https://content.sportslogos.net/logos/11/441/thumbs/82egqaha7ql25azk459t1w0mx.gif',
  'Moose Jaw Warriors':'https://content.sportslogos.net/logos/11/435/thumbs/43568542023.gif',
  'Prince Albert Raiders':'https://content.sportslogos.net/logos/11/436/thumbs/43686782014.gif',
  'Seattle Thunderbirds':'https://content.sportslogos.net/logos/11/451/thumbs/wm7vc9zjjbrl15ups3vgjlhth.gif',
  'Spokane Chiefs':'https://content.sportslogos.net/logos/11/452/thumbs/es1gbqwjogg9h7q9isl2bj1i6.gif',
  'Swift Current Broncos':'https://content.sportslogos.net/logos/11/443/thumbs/44330312015.gif',
  'Tri-City Americans':'https://content.sportslogos.net/logos/11/453/thumbs/jufh87i7gwq3ao8mnjvuzphxq.gif',
  'Vancouver Giants':'https://content.sportslogos.net/logos/11/448/thumbs/fzgq7dqweveodcd2gj98by2ks.gif',
  'Victoria Royals':'https://content.sportslogos.net/logos/11/3036/thumbs/303673212024.gif',
  'Wenatchee Wild':'https://content.sportslogos.net/logos/11/6869/thumbs/686992952024.gif',
  'Kamloops Blazers':'assets/teams/kamloops-blazers.svg',
  'Penticton Vees':'assets/teams/penticton-vees.png',
  'Portland Winterhawks':'assets/teams/portland-winterhawks.svg',
  'Prince George Cougars':'assets/teams/prince-george-cougars.png',
  'Red Deer Rebels':'assets/teams/red-deer-rebels.svg',
  'Regina Pats':'assets/teams/regina-pats.svg',
  'Saskatoon Blades':'assets/teams/saskatoon-blades.svg',
  'Flint Firebirds':'https://content.sportslogos.net/logos/3/5665/thumbs/566545642016.gif',
  'Kingston Frontenacs':'https://content.sportslogos.net/logos/3/367/thumbs/36798182022.gif',
  'London Knights':'https://content.sportslogos.net/logos/3/369/thumbs/36962312020.gif',
  'Niagara IceDogs':'https://content.sportslogos.net/logos/3/2449/thumbs/244961502017.gif',
  'North Bay Battalion':'https://content.sportslogos.net/logos/3/5038/thumbs/503883292014.gif',
  "Ottawa 67's":'https://content.sportslogos.net/logos/3/372/thumbs/37264302021.gif',
  'Peterborough Petes':'https://content.sportslogos.net/logos/3/374/thumbs/37474292024.gif',
  'Saginaw Spirit':'https://content.sportslogos.net/logos/3/376/thumbs/1648.gif',
  'Sarnia Sting':'https://content.sportslogos.net/logos/3/377/thumbs/37790972020.gif',
  'Sudbury Wolves':'https://content.sportslogos.net/logos/3/379/thumbs/37936092019.gif',
  'Brampton Steelheads':'assets/teams/brampton-steelheads.png',
  'Barrie Colts':'assets/teams/barrie-colts.png',
  'Brantford Bulldogs':'assets/teams/brantford-bulldogs.png',
  'Erie Otters':'assets/teams/erie-otters.png',
  'Guelph Storm':'assets/teams/guelph-storm.png',
  'Kitchener Rangers':'assets/teams/kitchener-rangers.png',
  'Oshawa Generals':'assets/teams/oshawa-generals.png',
  'Owen Sound Attack':'assets/teams/owen-sound-attack.png',
  'Soo Greyhounds':'assets/teams/soo-greyhounds.png',
  'Sault Ste. Marie Greyhounds':'assets/teams/soo-greyhounds.png',
  'Windsor Spitfires':'assets/teams/windsor-spitfires.gif',
  'Québec Remparts':'https://content.sportslogos.net/logos/10/407/thumbs/40798462014.gif',
  'Blainville-Boisbriand Armada':'assets/teams/blainville-boisbriand-armada.gif',
  'Chicoutimi Saguenéens':'assets/teams/chicoutimi-sagueneens.gif',
  'Drummondville Voltigeurs':'assets/teams/drummondville-voltigeurs.gif',
  'Halifax Mooseheads':'assets/teams/halifax-mooseheads.gif',
  'Moncton Wildcats':'assets/teams/moncton-wildcats.gif',
  'Newfoundland Regiment':'assets/teams/newfoundland-regiment.gif',
  'Rimouski Océanic':'https://content.sportslogos.net/logos/10/399/thumbs/39974782014.gif',
  'Rouyn-Noranda Huskies':'assets/teams/rouyn-noranda-huskies.png',
  'Saint John Sea Dogs':'https://content.sportslogos.net/logos/10/989/thumbs/saint-john-sea-dogs-logo-primary-2026-98965772026-thumb.png',
  'Sherbrooke Phoenix':'https://content.sportslogos.net/logos/10/3649/thumbs/sherbrooke-phoenix-logo-primary-2020-364968012020-thumb.png',
  'Victoriaville Tigres':'https://content.sportslogos.net/logos/10/405/thumbs/1739.gif',
  "Val-d'Or Foreurs":'assets/teams/val-d-or-foreurs.gif',
  'Gatineau Olympiques':'assets/teams/gatineau-olympiques.svg',
  'Chicago Steel':'https://content.sportslogos.net/logos/103/3164/thumbs/9impm3ezeeixmawmz02aox1fg.gif',
  'Cedar Rapids RoughRiders':'assets/teams/cedar-rapids.svg',
  'Des Moines Buccaneers':'https://content.sportslogos.net/logos/103/3165/thumbs/0eql6j6wv9wflp6pdaf6cqc0j.gif',
  'Fargo Force':'assets/teams/fargo-force.svg',
  'Green Bay Gamblers':'assets/teams/green-bay-gamblers.svg',
  'Lincoln Stars':'assets/teams/lincoln-stars.svg',
  'Muskegon Lumberjacks':'assets/teams/muskegon-lumberjacks.gif',
  'Omaha Lancers':'assets/teams/omaha-lancers.svg',
  'Sioux City Musketeers':'assets/teams/sioux-city-musketeers.gif',
  'Sioux Falls Stampede':'https://content.sportslogos.net/logos/103/3174/thumbs/tufily6fdf6lkq8g1aqzakfxl.gif',
  'Tri-City Storm':'https://content.sportslogos.net/logos/103/3175/thumbs/xyuunx0heohms4f9mhctefh63.gif',
  'Waterloo Black Hawks':'assets/teams/waterloo-black-hawks.svg',
  'Youngstown Phantoms':'assets/teams/youngstown-phantoms.svg',
  'U.S. National U17 Team':'https://content.sportslogos.net/logos/103/3176/thumbs/317683742016.gif',
  'U.S. National U18 Team':'https://content.sportslogos.net/logos/103/3176/thumbs/317683742016.gif',
  'USNTDP Juniors':'https://content.sportslogos.net/logos/103/3176/thumbs/317683742016.gif'
  ,'EHC Biel-Bienne Spirit U21':'https://files.eliteprospects.com/layout/logos/aad2cc38-5bb7-413a-a962-24ffaf8d86ef_large.png'
  ,'EHC Biel-Bienne Spirit':'https://files.eliteprospects.com/layout/logos/aad2cc38-5bb7-413a-a962-24ffaf8d86ef_large.png'
  ,'EHC Biel-Bienne':'https://files.eliteprospects.com/layout/logos/aad2cc38-5bb7-413a-a962-24ffaf8d86ef_large.png'
  ,'HC Davos U21':'https://files.eliteprospects.com/layout/logos/74375d3e-6eab-4eda-8ad0-bea79456570f_large.png'
  ,'HC Davos':'https://files.eliteprospects.com/layout/logos/74375d3e-6eab-4eda-8ad0-bea79456570f_large.png'
  ,'IFK Täby HC U18':'https://files.eliteprospects.com/layout/logos/67eee25f-f020-41ab-95ae-b3bf0f0488ad_large.png'
  ,'IFK Täby HC':'https://files.eliteprospects.com/layout/logos/67eee25f-f020-41ab-95ae-b3bf0f0488ad_large.png'
  ,'IFK Täby Hockey':'https://files.eliteprospects.com/layout/logos/67eee25f-f020-41ab-95ae-b3bf0f0488ad_large.png'
  ,'Villacher SV':'https://files.eliteprospects.com/layout/logos/7ffc11e7-7edf-4c9a-be84-2514e08b407c_large.png'
  ,'Strathroy Rockets':'assets/teams/strathroy-rockets.png'
  ,'Jokerit':'https://content.sportslogos.net/logos/90/5213/thumbs/521318212020.gif'
  ,'Ak Bars Kazan':'https://content.sportslogos.net/logos/90/2715/thumbs/271547262019.gif'
  ,'HC Dynamo Moscow':'https://content.sportslogos.net/logos/90/2833/thumbs/283312172018.gif'
  ,'HC Spartak Moscow':'https://content.sportslogos.net/logos/90/2699/thumbs/269993592011.gif'
  ,'Torpedo Nizhny Novgorod':'https://content.sportslogos.net/logos/90/2717/thumbs/271790712019.gif'
  ,'Sibir Novosibirsk Oblast':'https://content.sportslogos.net/logos/90/2712/thumbs/271235132015.gif'
  ,'SKA Saint Petersburg':'https://content.sportslogos.net/logos/90/2707/thumbs/270725662015.gif'
  ,'Lokomotiv Yaroslavl':'https://content.sportslogos.net/logos/90/2710/thumbs/44nc0zvkg10ltefgy9s2wg8r5.gif'
  ,'AIK IF':'https://content.sportslogos.net/logos/94/2864/thumbs/lddjahidlqpl5guvbjk2nfmtt.gif'
  ,'Färjestads BK':'https://content.sportslogos.net/logos/94/2867/thumbs/k2ypp1sk2q27edw5tmdsixw3f.gif'
  ,'Leksands IF':'https://content.sportslogos.net/logos/94/5068/thumbs/506867790.gif'
  ,'Luleå HF':'https://content.sportslogos.net/logos/94/2870/thumbs/k0amfhcmpjvf94hxg8gy0frfg.gif'
  ,'Modo Hockey':'https://content.sportslogos.net/logos/94/2871/thumbs/eeh8efm4l7fzee1g7noag0rcx.gif'
  ,'Örebro HK':'https://content.sportslogos.net/logos/94/5067/thumbs/506729320.gif'
  ,'Skellefteå AIK':'https://content.sportslogos.net/logos/94/2872/thumbs/spevxbic1w34j1v5wfy6elwfb.gif'
  ,'Växjö Lakers':'https://content.sportslogos.net/logos/94/3509/thumbs/7uq1ho2q0y8pa29rc67ee3gsg.gif'
  ,'Djurgårdens IF Hockey':'https://content.sportslogos.net/logos/94/2866/thumbs/buqmj2di1cek2pehrapnfykl7.gif'
  ,'Södertälje SK':'https://content.sportslogos.net/logos/94/2873/thumbs/goajk6nigmgq1ljx37h8g3ymw.gif'
  ,'Timrå IK':'https://content.sportslogos.net/logos/94/2874/thumbs/h9580drw7j6ds4v7bhe6g11x0.gif'
  ,'Portage Terriers':'https://content.sportslogos.net/logos/156/4760/thumbs/zzzm0xna9snpc2ew8b4byq14k.gif'
  ,'Chilliwack Chiefs':'https://commons.wikimedia.org/wiki/Special:FilePath/Chilliwack%20Chiefs.svg'
  ,'Bismarck Bobcats':'https://commons.wikimedia.org/wiki/Special:FilePath/Bismarck_Bobcats.svg'
  ,'Dubuque Fighting Saints':'https://commons.wikimedia.org/wiki/Special:FilePath/Dubuque%20Fighting%20Saints%20Logo.svg'
  ,'Salmon Arm Silverbacks':'https://commons.wikimedia.org/wiki/Special:FilePath/Salmon%20Arm%20Silverbacks%20logo.png'
  ,'Vernon Vipers':'https://commons.wikimedia.org/wiki/Special:FilePath/Vernon%20Vipers%20logo.svg'
  ,'Flin Flon Bombers':'https://commons.wikimedia.org/wiki/Special:FilePath/Flin%20Flon%20Bombers%20Logo.svg'
  ,'Shattuck-Saint Mary\'s':'https://commons.wikimedia.org/wiki/Special:FilePath/Shattuck-Saint%20Mary%27s%20Logo.svg'
  ,'Long Island Gulls':'https://commons.wikimedia.org/wiki/Special:FilePath/Long_Island_Gulls_logo.png'
  ,'HV71':'https://commons.wikimedia.org/wiki/Special:FilePath/HV71_logo.svg'
  ,'Linköping HC':'https://commons.wikimedia.org/wiki/Special:FilePath/Link%C3%B6ping_HC_logo.svg'
  ,'Rögle BK':'https://commons.wikimedia.org/wiki/Special:FilePath/R%C3%B6gle_BK_logo.svg'
  ,'Malmö Redhawks':'https://commons.wikimedia.org/wiki/Special:FilePath/Malm%C3%B6_Redhawks_logo.svg'
  ,'Mountfield HK':'https://commons.wikimedia.org/wiki/Special:FilePath/Mountfield_HK_logo.svg'
  ,'BK Mladá Boleslav':'https://commons.wikimedia.org/wiki/Special:FilePath/BK_Mlad%C3%A1_Boleslav_logo.svg'
  ,'HC Litvínov':'https://commons.wikimedia.org/wiki/Special:FilePath/HC_Verva_Litv%C3%ADnov_logo.svg'
  ,'Almtuna IS':'https://commons.wikimedia.org/wiki/Special:FilePath/Almtuna_IS_logo.svg'
  ,'IF Björklöven':'https://commons.wikimedia.org/wiki/Special:FilePath/IF_Bj%C3%B6rkl%C3%B6ven_logo.svg'
  ,'Traktor Chelyabinsk':'https://commons.wikimedia.org/wiki/Special:FilePath/Traktor_Chelyabinsk_logo.svg'
  ,'Gornyak-UGMK':'https://commons.wikimedia.org/wiki/Special:FilePath/Gornyak-UGMK_logo.svg'
  ,'Chelmet Chelyabinsk':'https://commons.wikimedia.org/wiki/Special:FilePath/Chelmet_Chelyabinsk_logo.svg'
  ,'Ladia Togliatti':'https://commons.wikimedia.org/wiki/Special:FilePath/Ladia_Togliatti_logo.svg'
  ,'MHK Molot Perm':'https://commons.wikimedia.org/wiki/Special:FilePath/Molot-Prikamye_Perm_logo.svg'
  ,'Austin Bruins':'https://commons.wikimedia.org/wiki/Special:FilePath/Austin%20Bruins.svg'
  ,'Anchorage Wolverines':'https://commons.wikimedia.org/wiki/Special:FilePath/Anchorage%20Wolverines.png'
  ,'Lone Star Brahmas':'https://commons.wikimedia.org/wiki/Special:FilePath/Lone%20Star%20Brahmas.svg'
  ,'Madison Capitols':'https://commons.wikimedia.org/wiki/Special:FilePath/Madison%20Capitols%20logo.png'
  ,'KooKoo':'https://commons.wikimedia.org/wiki/Special:FilePath/KooKoo_logo.svg'
  ,'Dinamo Minsk':'https://commons.wikimedia.org/wiki/Special:FilePath/HC_Dinamo_Minsk_logo.svg'
  ,'Bonnyville Pontiacs':'assets/teams/bonnyville-pontiacs.gif'
  ,'Camrose Kodiaks':'assets/teams/camrose-kodiaks.gif'
  ,'Drumheller Dragons':'assets/teams/drumheller-dragons.gif'
  ,'Grande Prairie Storm':'assets/teams/grande-prairie-storm.gif'
  ,'Olds Grizzlys':'assets/teams/olds-grizzlys.gif'
  ,'Séminaire St-François Blizzard':'assets/teams/seminaire-st-francois-blizzard.png'
  ,'Frölunda HC':'assets/teams/frolunda-hc.gif'
  ,'Frölunda HC/U20':'assets/teams/frolunda-hc.gif'
  ,'Frölunda HC U20':'assets/teams/frolunda-hc.gif'
  ,'Frölunda HC U18':'assets/teams/frolunda-hc.gif'
  ,'HPK':'assets/teams/hpk.gif'
  ,'Ilves (ice hockey)':'assets/teams/ilves-ice-hockey.gif'
  ,'KalPa':'assets/teams/kalpa.gif'
  ,'Oulun Kärpät':'assets/teams/oulun-karpat.gif'
  ,'Lahti Pelicans':'assets/teams/lahti-pelicans.png'
  ,'Mikkelin Jukurit':'assets/teams/mikkelin-jukurit.png'
  ,'Rauman Lukko':'assets/teams/rauman-lukko.gif'
  ,'Tappara':'assets/teams/tappara.gif'
  ,'HC TPS':'assets/teams/hc-tps.gif'
  ,'Kiekko-Espoo':'assets/teams/kiekko-espoo.png'
  ,'Kiekko-Espoo/U20':'assets/teams/kiekko-espoo.png'
  ,'Kiekko-Espoo U20':'assets/teams/kiekko-espoo.png'
  ,'Kiekko-Espoo U18':'assets/teams/kiekko-espoo.png'
  ,'Boston College':'assets/teams/boston-college.png'
  ,'Boston University':'assets/teams/boston-university.png'
  ,'Michigan Wolverines':'assets/teams/michigan.svg'
  ,'Univ. of Notre Dame':'assets/teams/notre-dame.png'
  ,'Arizona State Univ.':'assets/teams/arizona-state.svg'
  ,'Boston Univ.':'assets/teams/boston-university.png'
  ,'Dartmouth College':'assets/teams/dartmouth.svg'
  ,'Miami Univ. (Ohio)':'assets/teams/miami-ohio.svg'
  ,'Penn State Univ.':'assets/teams/penn-state.svg'
  ,'Providence College':'assets/teams/providence.png'
  ,'Univ. of Massachusetts':'assets/teams/umass.svg'
  ,'Univ. of Michigan':'assets/teams/michigan.svg'
  ,'Univ. of North Dakota':'assets/teams/north-dakota.svg'
  ,'Western Michigan Univ.':'assets/teams/western-michigan.png'
  ,'Academy of Holy Angels':'assets/teams/academy-holy-angels.svg'
  ,'Deerfield Academy':'assets/teams/deerfield-academy.jpg'
  ,'Dexter Southfield School':'assets/teams/dexter-southfield.jpg'
  ,'New Hampshire Mountain Kings':'assets/teams/new-hampshire-mountain-kings.png'
  ,'Komoka Kings':'assets/teams/komoka-kings.png'
  ,"St. Andrew's College":'assets/teams/st-andrews-college.png'
  ,'Rogers High':'assets/teams/rogers-high.jpg'
  ,'Thayer Academy':'assets/teams/thayer-academy.jpg'
  ,'The Winchendon School':'assets/teams/winchendon-school.png'
  ,'Adler Mannheim':'assets/teams/adler-mannheim.svg'
  ,'Augsburger Panther':'assets/teams/augsburger-panther.svg'
  ,'Bílí Tygři Liberec':'assets/teams/bili-tygri-liberec.gif'
  ,'HC Dynamo Pardubice':'assets/teams/hc-dynamo-pardubice.svg'
  ,'HC Energie Karlovy Vary':'assets/teams/hc-energie-karlovy-vary.png'
  ,'HC Kometa Brno':'assets/teams/hc-kometa-brno.png'
  ,'HC Oceláři Třinec':'assets/teams/hc-ocelari-trinec.svg'
  ,'HC Škoda Plzeň':'assets/teams/hc-plzen.svg'
  ,'HC Sparta Praha':'assets/teams/hc-sparta-praha.svg'
  ,'HC Slovan Bratislava':'assets/teams/hc-slovan-bratislava.svg'
  ,'HK Dukla Trenčín':'assets/teams/hk-dukla-trencin.png'
  ,'HK Nitra':'assets/teams/hk-nitra.png'
  ,'EC Red Bull Salzburg':'assets/teams/ec-red-bull-salzburg.svg'
  ,'Nidaros Hockey':'assets/teams/nidaros-hockey.png'
  ,'Stavanger Oilers':'assets/teams/stavanger-oilers.svg'
  ,'Storhamar Hockey':'assets/teams/storhamar-hockey.svg'
  ,'HIFK':'assets/teams/hifk.svg'
  ,'SaiPa':'assets/teams/saipa.svg'
  ,'AKM Novomoskovsk':'assets/teams/akm-novomoskovsk.png'
  ,'Avto Yekaterinburg':'assets/teams/avto-yekaterinburg.gif'
  ,'Bars Kazan':'assets/teams/bars-kazan.png'
  ,'Belye Medvedi Chelyabinsk':'assets/teams/belye-medvedi-chelyabinsk.gif'
  ,'CSKA Moskva':'assets/teams/cska-moskva.svg'
  ,'Loko-76 Yaroslavl':'assets/teams/loko-76-yaroslavl.png'
  ,'MHK Atlant Mytishchi':'assets/teams/mhk-atlant-mytishchi.png'
  ,'Omskie Yastreby':'assets/teams/omskie-yastreby.gif'
  ,'Taifun Primorsky Krai':'assets/teams/taifun-primorsky-krai.png'
  ,'Tolpar Ufa':'assets/teams/tolpar-ufa.gif'
  ,'Toros Neftekamsk':'assets/teams/toros-neftekamsk.png'
  ,'Anaheim Ducks':'assets/nhl/ana.svg','Boston Bruins':'assets/nhl/bos.svg','Buffalo Sabres':'assets/nhl/buf.svg','Calgary Flames':'assets/nhl/cgy.svg'
  ,'Carolina Hurricanes':'assets/nhl/car.svg','Chicago Blackhawks':'assets/nhl/chi.svg','Colorado Avalanche':'assets/nhl/col.svg','Columbus Blue Jackets':'assets/nhl/cbj.svg'
  ,'Dallas Stars':'assets/nhl/dal.svg','Detroit Red Wings':'assets/nhl/det.svg','Edmonton Oilers':'assets/nhl/edm.svg','Florida Panthers':'assets/nhl/fla.svg'
  ,'Los Angeles Kings':'assets/nhl/lak.svg','Minnesota Wild':'assets/nhl/min.svg','Montréal Canadiens':'assets/nhl/mtl.svg','Montreal Canadiens':'assets/nhl/mtl.svg'
  ,'Nashville Predators':'assets/nhl/nsh.svg','New Jersey Devils':'assets/nhl/njd.svg','New York Islanders':'assets/nhl/nyi.svg','New York Rangers':'assets/nhl/nyr.svg'
  ,'Ottawa Senators':'assets/nhl/ott.svg','Philadelphia Flyers':'assets/nhl/phi.svg','Pittsburgh Penguins':'assets/nhl/pit.svg','San Jose Sharks':'assets/nhl/sjs.svg'
  ,'Seattle Kraken':'assets/nhl/sea.svg','St. Louis Blues':'assets/nhl/stl.svg','Tampa Bay Lightning':'assets/nhl/tbl.svg','Toronto Maple Leafs':'assets/nhl/tor.svg'
  ,'Utah Hockey Club':'assets/nhl/uta.svg','Utah Mammoth':'assets/nhl/uta.svg','Vancouver Canucks':'assets/nhl/van.svg','Vegas Golden Knights':'assets/nhl/vgk.svg'
  ,'Washington Capitals':'assets/nhl/wsh.svg','Winnipeg Jets':'assets/nhl/wpg.svg'
};
const teamLogoSlug=name=>String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
Object.assign(TEAM_LOGOS,{
  ...EP_2027_D1_TEAM_LOGOS,
  'Akademiya SKA St. Petersburg':'https://files.eliteprospects.com/layout/logos/a1b0f30e-1ccd-444b-879b-74ecca07f16b_large.png',
  'CSKA 2009':'assets/teams/cska-moskva.svg',
  'CSKA Juniors':'assets/teams/cska-moskva.svg',
  'Dynamo Moskva':'assets/teams/hc-dynamo-moscow.gif',
  'EC-KAC':'https://files.eliteprospects.com/layout/logos/6f7f8f1c-3669-4e21-ac34-52033f00992d_large.png',
  'Mora IK':'https://files.eliteprospects.com/layout/logos/2f5a230a-d493-4c06-a00a-8f33f491c8ad_large.png',
  'New Jersey Jr. Titans':'https://files.eliteprospects.com/layout/logos/c986b8a1-c82a-42d3-b66a-8a310e3dc239_large.png',
  'Snezhnye Barsy Astana':'https://files.eliteprospects.com/layout/logos/0fab6901-7235-4fed-b202-b1be4271802a_large.png',
  'Yunost Yekaterinburg':'https://files.eliteprospects.com/layout/logos/686b35ba-1b8d-49b2-9227-1e678e87214b_large.png'
});
Object.entries(TEAM_LOGOS).forEach(([team,url])=>{if(url.includes('content.sportslogos.net')){const ext=url.match(/\.(gif|png)(?:$|\?)/i)?.[1]||'png';TEAM_LOGOS[team]=`assets/teams/${teamLogoSlug(team)}.${ext}`;}});
const TEAM_LOGO_ALIASES={
  'AIK':'AIK IF','Akademiya SKA St. Petersburg':'SKA Saint Petersburg','Bili Tygri Liberec':'Bílí Tygři Liberec','Bili Tygri Libe':'Bílí Tygři Liberec','Ottawa 67s':"Ottawa 67's",
  'Chaika Nizhny Novgorod':'Torpedo Nizhny Novgorod','Djurgårdens IF':'Djurgårdens IF Hockey','EHC Biel-Bienne Spirit':'EHC Biel-Bienne Spirit',
  'Färjestad BK':'Färjestads BK','HC Ocelari Trinec':'HC Oceláři Třinec','HC Ocelari Trine':'HC Oceláři Třinec','HC Plzen':'HC Škoda Plzeň',
  'HC Yverdon-les-Bains':'HC Yverdon-les-Bains','HPK Akatemia':'HPK','IFK Täby HC':'IFK Täby Hockey',
  'Ilves':'Ilves (ice hockey)','Irbis Kazan':'Ak Bars Kazan','Jungadler Mannheim':'Adler Mannheim',
  'Jukurit':'Mikkelin Jukurit','Kärpät':'Oulun Kärpät','Kuznetskie Medvedi':'Kuznetskie Medvedi','Loko Yaroslavl':'Lokomotiv Yaroslavl','Lukko':'Rauman Lukko',
  'MHK Dynamo Moskva':'HC Dynamo Moscow','Dynamo Moskva':'HC Dynamo Moscow','MHK Spartak Moskva':'HC Spartak Moscow','MoDo Hockey':'Modo Hockey','Atlant Mytishchi':'MHK Atlant Mytishchi',
  'HK Dukla Trenci':'HK Dukla Trenčín','HK Dukla Trencin':'HK Dukla Trenčín','Nidaros Hockey':'Nidaros Hockey','Pelicans':'Lahti Pelicans','RB Hockey Academy':'EC Red Bull Salzburg',
  'RB Hockey':'EC Red Bull Salzburg','Shattuck St. Mary\'s':'Shattuck-Saint Mary\'s','Sibirskie Snaipery Novosibirsk':'Sibir Novosibirsk Oblast',
  'Slovakia':'Slovakia men\'s national junior ice hockey team','Stavanger Oilers':'Stavanger Oilers',
  'SKA-1946 St. Petersburg':'SKA Saint Petersburg','SKA St. Petersburg':'SKA Saint Petersburg','Storhamar':'Storhamar Hockey','TPS':'HC TPS','U.S. National':'USA Hockey National Team Development Program','Yastreby Omsk':'Omskie Yastreby','Avangard Omsk':'Omskie Yastreby','Lada Togliatti':'Ladia Togliatti',
  'USNTDP':'U.S. National U18 Team','U.S. National':'U.S. National U18 Team','U.S. National U':'U.S. National U18 Team','USA Hockey National Team Development Program':'U.S. National U18 Team','Växjö Lakers HC':'Växjö Lakers'
};
function matchedClubName(team){
  let club=String(team||'').replace(/\.{3}$/,'').replace(/\s*\|[^|]+\|\s*/g,' ').replace(/\s*\+\d+\s*$/,'').replace(/\s*Loan$/i,'').replace(/\s+(J1[6789]|J20|U1[6789]|U20|U21|18U Prep|16U AAA|18U AAA|Juniors?|Prep|AAA)\b.*$/i,'').trim();
  if(/^U\.S\. National U1[78] Team$/i.test(team))club='U.S. National';
  if(/^Slovakia U18$/i.test(team))club='Slovakia';
  club=TEAM_LOGO_ALIASES[club]||club;
  if(!TEAM_LOGOS[club]&&club.length>7){const matches=Object.keys(TEAM_LOGOS).filter(name=>name.toLocaleLowerCase().startsWith(club.toLocaleLowerCase()));if(matches.length===1)club=matches[0];}
  return club;
}
function teamMark(team,cls='',fallbackCountry=''){
  const name=String(team||''),club=matchedClubName(name),logo=TEAM_LOGOS[name]||TEAM_LOGOS[club]||'';
  const fallback=flagFor(fallbackCountry);
  return `<span class="team-mark ${cls} ${!logo&&fallback?'flag-fallback':''}" aria-hidden="true"><i>${fallback||esc(teamAbbr(name))}</i>${logo?`<img src="${esc(logo)}" alt="" loading="lazy" data-remove-on-error>`:''}</span>`;
}
async function hydrateTeamLogos(){/* Only verified, club-specific artwork is rendered. */}
function leagueForTeam(team,country=''){
  const t=String(team||''),c=String(country||'');
  if(/CHL team TBA/i.test(t))return '';
  if(/Boston College|Boston University|Michigan Wolverines|Univ\. of (Michigan|North Dakota|Notre Dame)/i.test(t))return 'NCAA';
  if(/Tri-City Storm/i.test(t))return 'USHL';
  if(/Hitmen|Wheat Kings|Silvertips|Medicine Hat Tigers|Raiders|Thunderbirds|Chiefs|Tri-City Americans|Royals|Hurricanes|Broncos|Giants|Wenatchee Wild|Moose Jaw Warriors|Penticton Vees|Oil Kings/i.test(t))return 'WHL';
  if(/Spirit|67'?s|Petes|Frontenacs|Wolves|Sting|Firebirds|Battalion|IceDogs|Guelph Storm|London Knights|Steelheads|Greyhounds/i.test(t))return 'OHL';
  if(/Sea Dogs|Remparts|Phoenix|Tigres|Voltigeurs|Océanic|Cataractes|Drakkar|Islanders|Saguenéens|Huskies/i.test(t))return 'QMJHL';
  if(/National U1[78]|USNTDP/i.test(t))return 'NTDP';
  if(/Chicago Steel|Stampede|Tri-City Storm|Buccaneers|Gamblers|Lancers|RoughRiders|Fargo Force|Lumberjacks|Black Hawks|Phantoms|Musketeers/i.test(t))return 'USHL';
  if(/Moskva|Moscow|Yaroslavl|Irbis|Snaipery|Medvedi|Chaika|Akademiya SKA|AKM Novomoskovsk|MHK |Loko |SKA-1946/i.test(t))return 'MHL';
  if(/Pontiacs|Grande Prairie Storm|Grizzlys|Dragons|Kodiaks/i.test(t))return 'AJHL';
  if(/Portage Terriers/i.test(t))return 'MJHL';if(/Séminaire St-François/i.test(t))return 'QM18AAA';
  if(/Yverdon.*U21/i.test(t))return 'Swiss U21-Elit';if(/RB Hockey Academy U18/i.test(t))return 'Austria U18';
  if(/RB Hockey Juniors/i.test(t))return 'AlpsHL';
  if(/Davos U21/i.test(t))return 'U21-Elit';
  if(/EHC Biel-Bienne$/i.test(t))return 'NL';
  if(/Adler Mannheim|Augsburger Panther/i.test(t))return 'DEL';
  if(/Ilves$/i.test(t))return 'Liiga';
  if(/HC Energie Karlovy Vary$|Bílí Tygři Liberec$|HC Kometa Brno$|HK Nitra$/i.test(t))return /Nitra/i.test(t)?'Slovak Extraliga':'Czech Extraliga';
  if(/HC Dynamo Pardubice U18/i.test(t))return 'Czechia U18';
  if(/Lule[aå] HF U18/i.test(t))return 'U18 Nationell';
  if(/U20/i.test(t)&&/Finland/i.test(c))return 'U20 SM-sarja';if(/U18/i.test(t)&&/Finland/i.test(c))return 'U18 SM-sarja';
  if(/U20/i.test(t)&&/Sweden/i.test(c))return 'U20 Nationell';if(/U18/i.test(t)&&/Sweden/i.test(c))return 'U18 Nationell';
  if(/U20/i.test(t)&&/Czechia/i.test(c))return 'Czechia U20';if(/U18|U20/i.test(t)&&/Germany/i.test(c))return 'DNL U20';
  if(/U20/i.test(t)&&/Norway/i.test(c))return 'Norway U20';if(/U18/i.test(t)&&/Russia/i.test(c))return 'Russia U18';
  return '';
}
function d1SeasonLines(p){
  if(typeof POINT_STAT_LINES==='object'&&Array.isArray(POINT_STAT_LINES[p.name]))return POINT_STAT_LINES[p.name];
  if(Array.isArray(p.statLines)&&p.statLines.length)return p.statLines;
  if(!hasStat(p.games))return [];
  const team=p.statsTeam||p.team||'';
  return [{season:'2025–26',team,league:p.league||leagueForTeam(team,p.country),games:p.games,goals:p.goals,assists:p.assists,points:p.points,ppg:p.ppg,gaa:p.gaa,svPct:p.svPct,wins:p.wins,losses:p.losses,shutouts:p.shutouts}];
}
const draftYearProductionFor=p=>typeof DRAFT_YEAR_STATS==='object'&&DRAFT_YEAR_STATS?DRAFT_YEAR_STATS[p.name]||GOALIE_PRODUCTION[p.name]||p.draftStats||null:p.draftStats||null;
function seasonLines(p){
  const d1=d1SeasonLines(p).filter(line=>String(line.season||'').replace('-','–')!=='2026–27');
  const draft=draftYearProductionFor(p)?.statLines||[];
  return [...d1,...draft];
}

const VERIFIED_STAT_LINES={
  'Sergei Skvortsov':[{season:'2025–26',team:'Chaika Nizhny Novgorod',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:52,goals:19,assists:24,points:43,ppg:.83,playoffs:{games:17,goals:9,assists:9,points:18,ppg:1.06}}],
  'Nazar Privalov':[{season:'2025–26',team:'Krasnaya Armiya Moskva',teamUrl:'https://www.eliteprospects.com/team/4920/krasnaya-armiya-moskva/2025-2026?tab=stats',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:51,goals:30,assists:19,points:49,ppg:.96,playoffs:{games:6,goals:0,assists:1,points:1,ppg:.17}}],
  'Vladimir Shtyrkhunov':[{season:'2025–26',team:'Krasnaya Armiya Moskva',teamUrl:'https://www.eliteprospects.com/team/4920/krasnaya-armiya-moskva/2025-2026?tab=stats',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:55,goals:4,assists:28,points:32,ppg:.58,playoffs:{games:9,goals:2,assists:1,points:3,ppg:.33}}],
  'Ilya Kolomytsev':[{season:'2025–26',team:'Irbis Kazan',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:53,goals:13,assists:17,points:30,ppg:.57,playoffs:{games:4,goals:1,assists:0,points:1,ppg:.25}}],
  'Daniyar Aibatov':[{season:'2025–26',team:'Irbis Kazan',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:49,goals:2,assists:16,points:18,ppg:.37,playoffs:{games:1,goals:0,assists:0,points:0,ppg:0}}],
  'Griffin Storey':[
    {season:'2025–26',team:'Waseca High',league:'USHS-MN',games:23,goals:32,assists:43,points:75,ppg:3.26},
    {season:'2025–26',team:'Team Spade',league:'UMHSEHL',games:20,goals:5,assists:11,points:16,ppg:.80},
    {season:'2025–26',team:'U.S. National U17 Team',league:'NTDP',games:2,goals:0,assists:1,points:1,ppg:.50}
  ],
  'Riley Zupfer':[
    {season:'2025–26',team:'Des Moines Buccaneers',league:'USHL',games:61,goals:16,assists:28,points:44,ppg:.72},
    {season:'2025–26',team:'Minnesota District',league:'USA-S17',games:6,goals:5,assists:3,points:8,ppg:1.33}
  ],
  'Landon Dupont':[{season:'2025–26',team:'Everett Silvertips',league:'WHL',games:63,goals:18,assists:55,points:73,ppg:1.16,playoffs:{games:18,goals:5,assists:18,points:23,ppg:1.28}}],
  'Brock Cripps':[{season:'2025–26',team:'Prince Albert Raiders',league:'WHL',games:62,goals:6,assists:31,points:37,ppg:.60,playoffs:{games:20,goals:4,assists:17,points:21,ppg:1.05}}],
  'Noah Davidson':[{season:'2025–26',team:'Medicine Hat Tigers',league:'WHL',games:67,goals:30,assists:22,points:52,ppg:.78,playoffs:{games:15,goals:6,assists:6,points:12,ppg:.80}}],
  'Shaeffer Gordon-Carroll':[{season:'2025–26',team:'Medicine Hat Tigers',league:'WHL',games:41,goals:12,assists:25,points:37,ppg:.90,playoffs:{games:15,goals:5,assists:7,points:12,ppg:.80}}],
  'Ben Harvey':[{season:'2025–26',team:'Prince Albert Raiders',league:'WHL',games:64,goals:18,assists:15,points:33,ppg:.52,playoffs:{games:19,goals:4,assists:2,points:6,ppg:.32}}],
  'Jake Prunty':[{season:'2025–26',team:'Sioux Falls Stampede',league:'USHL',games:44,goals:4,assists:33,points:37,ppg:.84,playoffs:{games:14,goals:2,assists:2,points:4,ppg:.29}}],
  'Jake Ritson':[
    {season:'2025–26',team:'Strathroy Rockets',teamUrl:'https://www.eliteprospects.com/team/5527/strathroy-rockets/2025-2026?tab=stats',league:'GOJHL',leagueUrl:'https://www.eliteprospects.com/league/gojhl/stats/2025-2026',games:47,goals:24,assists:48,points:72,ppg:1.53,playoffs:{games:5,goals:2,assists:2,points:4,ppg:.80}},
    {season:'2025–26',team:'London Knights',teamUrl:'https://www.eliteprospects.com/team/206/london-knights/2025-2026?tab=stats',league:'OHL',leagueUrl:'https://www.eliteprospects.com/league/ohl/stats/2025-2026',games:2,goals:0,assists:0,points:0,ppg:0},
    {season:'2026–27',team:'London Knights',teamUrl:'https://www.eliteprospects.com/team/206/london-knights/2026-2027?tab=stats',league:'OHL',leagueUrl:'https://www.eliteprospects.com/league/ohl/stats/2026-2027'}
  ],
  'Dima Zhilkin':[{season:'2025–26',team:'Saginaw Spirit',league:'OHL',games:59,goals:36,assists:39,points:75,ppg:1.27,playoffs:{games:4,goals:3,assists:1,points:4,ppg:1.00}}],
  'Yevgeni Yakunin':[{season:'2025–26',team:'MHK Spartak Moskva',league:'MHL',games:58,goals:13,assists:34,points:47,ppg:.81,playoffs:{games:21,goals:5,assists:7,points:12,ppg:.57}}],
  'Andrei Pustovoy':[{season:'2025–26',team:'Loko Yaroslavl',league:'MHL',games:52,goals:32,assists:30,points:62,ppg:1.19,playoffs:{games:18,goals:5,assists:6,points:11,ppg:.61}}],
  'Daniil Savin':[
    {season:'2025–26',team:'Akademiya SKA St. Petersburg',teamUrl:'https://www.eliteprospects.com/team/37724/akademiya-ska-st-petersburg/stats/2025-2026',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:43,goals:11,assists:13,points:24,ppg:.56,playoffs:{games:2,goals:0,assists:0,points:0,ppg:0}},
    {season:'2025–26',team:'SKA-1946 St. Petersburg',teamUrl:'https://www.eliteprospects.com/team/4925/ska-1946-st.-petersburg/2025-2026',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:5,goals:2,assists:2,points:4,ppg:.80}
  ],
  'Daniil Yermolov':[
    {season:'2025–26',team:'CSKA Moskva U18',teamUrl:'https://www.eliteprospects.com/team/25841/cska-moskva-u18/2025-2026?tab=stats',league:'Russia U18',leagueUrl:'https://www.eliteprospects.com/league/russia-u18/stats/2025-2026',games:17,goals:21,assists:16,points:37,ppg:2.18},
    {season:'2025–26',team:'Krasnaya Armiya Moskva',teamUrl:'https://www.eliteprospects.com/team/4920/krasnaya-armiya-moskva/2025-2026?tab=stats',league:'MHL',leagueUrl:'https://www.eliteprospects.com/league/mhl/stats/2025-2026',games:4,goals:1,assists:1,points:2,ppg:.50,playoffs:{games:2,goals:0,assists:1,points:1,ppg:.50}},
    {season:'2025–26',team:'Russia U17 (all)',teamUrl:'https://www.eliteprospects.com/team/9768/russia-u17-all/2025-2026?tab=stats',league:'International-Jr',leagueUrl:'https://www.eliteprospects.com/league/international-jr/stats/2025-2026'}
  ]
};

const KEY='draftscout_v2'; let _mem=null;
const SEED_VERSION=21;
const CANONICAL_RANKINGS_VERSION=4;
const RECOVERED_U18_RATINGS_VERSION=1;
const SEASON_RATINGS_VERSION=2;
const DRAFT_TEAM_DATA_VERSION=1;
const POINT_STATS_VERSION=18;
const BIO_DATA_VERSION=7;
const STAT_LINES_VERSION=18;
const GOALIE_GRADES_VERSION=2;
const DEFAULT_GRADE_VERSION=2;
const HAMPUS_ZIRATH_PHOTO='https://media.hockeysverige.se/prod/images/small_landscape/774a7771a4fa-marcus-nordmarkb1mofpkv7r.webp';
const rawGet=()=>{ try{return _mem??localStorage.getItem(KEY);}catch(e){return _mem;} };
const rawSet=v=>{ try{localStorage.setItem(KEY,v);_mem=null;return true;}catch(e){_mem=v;return false;} };
let state;
const uid=()=>'p'+Math.random().toString(36).slice(2,9);
const COUNTRY_DATA_VERSION=4;
const PLAYER_NAME_CORRECTIONS={'Braden Scuderi':'Braiden Scuderi','Arytom Mate':'Artyom Mate'};
// Stored attribute keys are shared with skaters; goalie cards relabel them in the UI.
const GOALIE_GRADES={
  'Eric Tu':{skating:78,shooting:79,iq:79,ozone:76,dzone:79,phys:78},
  'Eli Winters':{skating:78,shooting:78,iq:77,ozone:75,dzone:78,phys:78},
  'Yaroslav Vetrov':{skating:78,shooting:79,iq:78,ozone:75,dzone:79,phys:78},
  'Vilmer Salén Forsberg':{skating:76,shooting:78,iq:77,ozone:74,dzone:78,phys:79},
  'Carter Esler':{skating:79,shooting:79,iq:78,ozone:75,dzone:78,phys:79},
  'Patrick Déniger':{skating:78,shooting:78,iq:78,ozone:75,dzone:79,phys:78},
  'Ayden Huet':{skating:76,shooting:76,iq:76,ozone:74,dzone:77,phys:78},
  'Bastian Bauer':{skating:77,shooting:78,iq:77,ozone:74,dzone:78,phys:78},
  'Vladimir Selivanov':{skating:78,shooting:78,iq:76,ozone:74,dzone:77,phys:78}
};
const DEFAULT_GRADE_OVERRIDES={
  'Gavin Harrison':{skating:77,shooting:78,iq:77,ozone:78,dzone:75,phys:76},
  'Luke Ruptash':{skating:74,shooting:75,iq:74,ozone:75,dzone:73,phys:75},
  'Jordin St. Louis':{skating:76,shooting:77,iq:76,ozone:77,dzone:74,phys:75},
  'Jensen Marsh':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:76},
  'Bode Edwards':{skating:75,shooting:74,iq:75,ozone:75,dzone:76,phys:76},
  'Paul Schuster':{skating:75,shooting:75,iq:74,ozone:75,dzone:73,phys:76},
  'Matěj Tománek':{skating:76,shooting:78,iq:77,ozone:78,dzone:74,phys:75},
  'Jan Fodor':{skating:76,shooting:78,iq:76,ozone:78,dzone:74,phys:75},
  'Patrik Polacek':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:77},
  'Matej Kucera':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:74},
  'Lev Alalykin':{skating:76,shooting:76,iq:75,ozone:76,dzone:73,phys:74},
  'Ilya Kolomytsev':{skating:75,shooting:75,iq:76,ozone:75,dzone:75,phys:74},
  'Felix Alexander Kvernstad':{skating:78,shooting:79,iq:78,ozone:79,dzone:74,phys:75},
  'Jonas Frostestad Gulbrandsen':{skating:76,shooting:78,iq:77,ozone:78,dzone:74,phys:79},
  'Mikael Nyland Olasveengen':{skating:77,shooting:75,iq:78,ozone:78,dzone:74,phys:75},
  'Griffin Storey':{skating:75,shooting:74,iq:75,ozone:75,dzone:74,phys:76},
  'Cole Mazzoni':{skating:74,shooting:74,iq:74,ozone:74,dzone:74,phys:76},
  'Ilya Kolmakov':{skating:76,shooting:77,iq:77,ozone:78,dzone:74,phys:75},
  'Olle Karlsson':{skating:76,shooting:77,iq:76,ozone:77,dzone:74,phys:75},
  'Mio Forssell':{skating:78,shooting:78,iq:79,ozone:79,dzone:74,phys:75},
  'Benjamin Nyström':{skating:76,shooting:78,iq:78,ozone:78,dzone:75,phys:79},
  'Noel Nord':{skating:77,shooting:77,iq:78,ozone:78,dzone:75,phys:76},
  'Olle Zetterstedt':{skating:77,shooting:78,iq:77,ozone:78,dzone:74,phys:75},
  'Vincent Bäckdahl':{skating:75,shooting:77,iq:76,ozone:77,dzone:75,phys:79},
  'Tom Pråhl':{skating:76,shooting:77,iq:77,ozone:77,dzone:75,phys:78},
  'Alvin Svanlund':{skating:76,shooting:77,iq:77,ozone:77,dzone:75,phys:76},
  'Love Lorentzon':{skating:77,shooting:76,iq:78,ozone:78,dzone:75,phys:76},
  'Mille Forslund':{skating:76,shooting:76,iq:76,ozone:76,dzone:74,phys:75},
  'Elton Sandman':{skating:75,shooting:76,iq:76,ozone:76,dzone:75,phys:78},
  'Simon Näslund':{skating:76,shooting:77,iq:76,ozone:77,dzone:74,phys:75},
  'Rasmus Kennlöv':{skating:76,shooting:75,iq:77,ozone:76,dzone:74,phys:75},
  'Kid Åkerman':{skating:77,shooting:76,iq:76,ozone:77,dzone:74,phys:74},
  'Jonathan Cremonese':{skating:75,shooting:75,iq:75,ozone:76,dzone:74,phys:77},
  'Roope Tiainen':{skating:78,shooting:79,iq:78,ozone:79,dzone:74,phys:75},
  'Max Järventie':{skating:78,shooting:79,iq:78,ozone:79,dzone:74,phys:75},
  'Joakim Torvinen':{skating:78,shooting:79,iq:79,ozone:79,dzone:75,phys:76},
  'Vito Agarth':{skating:77,shooting:78,iq:78,ozone:78,dzone:75,phys:76},
  'Joel Ikonen':{skating:77,shooting:79,iq:78,ozone:79,dzone:75,phys:77},
  'Jesse Pahkamaa':{skating:77,shooting:77,iq:78,ozone:78,dzone:75,phys:77},
  'Niklas Borgström':{skating:78,shooting:76,iq:79,ozone:78,dzone:75,phys:74},
  'Jonas Schwarz':{skating:77,shooting:78,iq:78,ozone:78,dzone:75,phys:76},
  'Oliver Rinne':{skating:78,shooting:76,iq:78,ozone:78,dzone:77,phys:75},
  'Niklas Helppi':{skating:76,shooting:78,iq:77,ozone:78,dzone:74,phys:79},
  'Romeo Mikkonen':{skating:77,shooting:76,iq:78,ozone:78,dzone:74,phys:75},
  'Petteri Vilhunen':{skating:76,shooting:77,iq:77,ozone:77,dzone:75,phys:76},
  'Alvar Soisalo':{skating:76,shooting:76,iq:77,ozone:77,dzone:74,phys:75},
  'Riley Zupfer':{skating:76,shooting:76,iq:76,ozone:76,dzone:74,phys:75},
  'Ben Harvey':{skating:76,shooting:76,iq:76,ozone:76,dzone:74,phys:76},
  'Crew Martinson':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:78},
  'Jake Ritson':{skating:75,shooting:76,iq:76,ozone:76,dzone:74,phys:77},
  'Loïk Gariepy':{skating:76,shooting:75,iq:77,ozone:76,dzone:75,phys:76},
  'Drayden Uhrina':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:76},
  'Ivan Gimmler':{skating:76,shooting:76,iq:76,ozone:77,dzone:74,phys:75},
  'Calder Hamilton':{skating:77,shooting:75,iq:76,ozone:76,dzone:76,phys:74},
  'Jake Prunty':{skating:78,shooting:75,iq:77,ozone:76,dzone:76,phys:74},
  'Nikita Bloch':{skating:76,shooting:76,iq:76,ozone:76,dzone:74,phys:76},
  'Carter Moen':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:75},
  'Oliver Ozogany':{skating:75,shooting:77,iq:75,ozone:76,dzone:74,phys:78},
  'Tyden Lafournaise':{skating:75,shooting:76,iq:75,ozone:76,dzone:74,phys:77},
  'Leonards Aleksandrs Grundmanis':{skating:75,shooting:75,iq:76,ozone:75,dzone:77,phys:79},
  'Louis-Émile Dumais':{skating:76,shooting:77,iq:76,ozone:77,dzone:74,phys:75},
  'Matthew Perreault':{skating:77,shooting:75,iq:77,ozone:76,dzone:76,phys:74},
  'Hampus Zirath':{skating:76,shooting:76,iq:76,ozone:77,dzone:74,phys:75},
  'Paul Sintschnig':{skating:78,shooting:79,iq:79,ozone:80,dzone:76,phys:79},
  'Maxmilian Mares':{skating:76,shooting:79,iq:77,ozone:79,dzone:74,phys:82},
  'Dario Blengino':{skating:77,shooting:76,iq:76,ozone:77,dzone:74,phys:75},
  'Andrei Nikolayev':{skating:77,shooting:78,iq:77,ozone:75,dzone:78,phys:79},
  'David Huk':{skating:76,shooting:76,iq:77,ozone:76,dzone:75,phys:80},
  'Matyas Cancik':{skating:78,shooting:76,iq:76,ozone:77,dzone:73,phys:73},
  'Dmitri Savin':{skating:77,shooting:80,iq:78,ozone:80,dzone:74,phys:78},
  'Bogdan Yakushevsky':{skating:76,shooting:75,iq:76,ozone:75,dzone:75,phys:75},
  'Oskars Luks':{skating:75,shooting:74,iq:76,ozone:75,dzone:78,phys:81},
  'Sebastian Taliga':{skating:78,shooting:76,iq:76,ozone:77,dzone:74,phys:74},
  'Artyom Katsuro':{skating:77,shooting:79,iq:78,ozone:80,dzone:74,phys:75},
  'Pyotr Novozhilov':{skating:75,shooting:73,iq:76,ozone:75,dzone:78,phys:80},
  'Ilya Kuzminykh':{skating:77,shooting:79,iq:77,ozone:80,dzone:73,phys:75},
  'Melichar Kovar':{skating:76,shooting:79,iq:77,ozone:79,dzone:74,phys:79},
  'Gleb Olkhovik':{skating:75,shooting:76,iq:78,ozone:78,dzone:74,phys:80},
  'Yegor Kravchenko':{skating:77,shooting:75,iq:76,ozone:76,dzone:74,phys:73},
  'Fyodor Andreyev':{skating:75,shooting:73,iq:76,ozone:75,dzone:79,phys:81},
  'Elias Matousek':{skating:77,shooting:79,iq:77,ozone:80,dzone:74,phys:78},
  'Damir Aptikashev':{skating:75,shooting:72,iq:76,ozone:74,dzone:79,phys:80},
  'Dominik Drabek':{skating:77,shooting:77,iq:76,ozone:77,dzone:74,phys:76},
  'Johannes Dobrovolny':{skating:77,shooting:76,iq:76,ozone:76,dzone:75,phys:76},
  'Oliver Vanha':{skating:76,shooting:78,iq:77,ozone:78,dzone:75,phys:80},
  'Oleksii Kryvonos':{skating:78,shooting:76,iq:76,ozone:77,dzone:74,phys:72}
};
const SOURCE_RATINGS_BY_PLAYER=Object.fromEntries(SEED_PLAYERS.map(player=>{
  const name=PLAYER_NAME_CORRECTIONS[player.name]||player.name,ratings=Object.fromEntries(ATTRS.map(([key])=>[key,Number(player[key])||0]));
  const goalie=GOALIE_GRADES[name],defaults=DEFAULT_GRADE_OVERRIDES[name],stillDefault=ATTRS.every(([key])=>Number(player[key])===75);
  return [name,{...ratings,...(goalie||(stillDefault&&defaults)||{})}];
}));
const DRAFT_RATING_REVIEW={...DRAFT_YEAR_RATINGS_REVIEW};
for(const [name,scores] of Object.entries(FILM_GRADES)){
  const p=SEED_PLAYERS.find(player=>player.name===name);
  if(!p||!eligible2027(name))continue;
  const base=p.d1Ratings||p;
  const ratings=Object.fromEntries(ATTRS.map(([key],i)=>[key,scores[i]]));
  ratings.role=cleanRole(p.draftYearRatings?.role??base.role??p.role);
  DRAFT_RATING_REVIEW[name]={ratings,previousOverall:overall({...p,...base})};
}
const codeBackedRatingOverride=(name,override={})=>{
  const review=DRAFT_RATING_REVIEW[name];
  return review&&!override._ratingRevision?{...override,draftYearRatings:review.ratings,draftPreviousOverall:review.previousOverall}:override;
};
const CODE_PLAYER_RATING_FINGERPRINT=(()=>{
  const overrides=typeof LOCAL_PLAYER_OVERRIDES==='object'&&LOCAL_PLAYER_OVERRIDES?LOCAL_PLAYER_OVERRIDES:{};
  const names=[...new Set([...Object.keys(overrides),...Object.keys(DRAFT_RATING_REVIEW)])].sort();
  const payload=names.map(name=>{
    const player=codeBackedRatingOverride(name,overrides[name]||{}),d1=player.d1Ratings||{},draft=player.draftYearRatings||{};
    const values=ATTRS.flatMap(([key])=>[player[key]??'',d1[key]??'',draft[key]??'']);
    return `${name}:${player._ratingRevision||''}:${values.join(',')}:${JSON.stringify(d1.role||[])}:${JSON.stringify(draft.role||[])}`;
  }).join('|');
  let hash=2166136261;
  for(let index=0;index<payload.length;index++){hash^=payload.charCodeAt(index);hash=Math.imul(hash,16777619);}
  return `${names.length}-${(hash>>>0).toString(36)}`;
})();
function applyCodeBackedRatings(player,override){
  if(override._ratingRevision)Object.assign(player,override);
  ATTRS.forEach(([key])=>{if(Number.isFinite(Number(override?.[key])))player[key]=Number(override[key]);});
  if(override?.d1Ratings)player.d1Ratings=normalizeRatingSnapshot(override.d1Ratings,player);
  if(override?.draftYearRatings)player.draftYearRatings=normalizeRatingSnapshot(override.draftYearRatings,player.d1Ratings||player);
  if(Array.isArray(override?.role))player.role=cleanRole(override.role);
  if(Number.isFinite(Number(override?.previousOverall)))player.previousOverall=Number(override.previousOverall);
  if(Number.isFinite(Number(override?.draftPreviousOverall)))player.draftPreviousOverall=Number(override.draftPreviousOverall);
  player._localEdit=true;
}
const verifiedDraftTeamDataFor=p=>{
  const current=typeof EP_2027_CURRENT==='object'&&EP_2027_CURRENT[p.name];
  return current?.profileSeason==='26/27'&&current.draftTeam?{draftTeam:current.draftTeam,draftLeague:current.draftLeague||''}:{};
};
const seedState=()=>({players:SEED_PLAYERS.filter(p=>eligible2027(PLAYER_NAME_CORRECTIONS[p.name]||p.name)).map(original=>{
  const p={...original,name:PLAYER_NAME_CORRECTIONS[original.name]||original.name},bio=EP_BIOS[p.name]||{},stats=POINT_STATS[p.name]||{},
    stillDefault=ATTRS.every(([key])=>Number(p[key])===75),grades=GOALIE_GRADES[p.name]||(stillDefault?DEFAULT_GRADE_OVERRIDES[p.name]:null)||{},
    {team:rawStatsTeam,...production}=stats,statsTeam=cleanTeamName(rawStatsTeam)||p.statsTeam||p.team||'';
  const seeded={id:uid(),...p,...grades,...bio,...production,...verifiedDraftTeamDataFor(p),team:p.team||statsTeam,statsTeam,statLines:(typeof POINT_STAT_LINES==='object'&&POINT_STAT_LINES[p.name])||VERIFIED_STAT_LINES[p.name]||p.statLines,headshot:p.headshot||bio.photo||'',country:COUNTRY_BY_PLAYER[p.name]||p.country,role:cleanRole(p.role)};
  if(p._ratingRevision)Object.assign(seeded,LOCAL_PLAYER_OVERRIDES[p.name]);
  seeded.d1Ratings=normalizeRatingSnapshot(p.d1Ratings,seeded);seeded.draftYearRatings=normalizeRatingSnapshot(p.draftYearRatings,seeded.d1Ratings);
  const review=DRAFT_RATING_REVIEW[p.name];if(review&&!p._ratingRevision){seeded.draftYearRatings=normalizeRatingSnapshot(review.ratings,seeded.d1Ratings);seeded.draftPreviousOverall=Number(review.previousOverall);}
  return seeded;
}),draft:{rounds:1,teams:[],picks:{}},seedVersion:SEED_VERSION,canonicalRankingsVersion:CANONICAL_RANKINGS_VERSION,recoveredU18RatingsVersion:RECOVERED_U18_RATINGS_VERSION,seasonRatingsVersion:SEASON_RATINGS_VERSION,codePlayerRatingFingerprint:CODE_PLAYER_RATING_FINGERPRINT,draftTeamDataVersion:DRAFT_TEAM_DATA_VERSION,countryDataVersion:COUNTRY_DATA_VERSION,pointStatsVersion:POINT_STATS_VERSION,bioDataVersion:BIO_DATA_VERSION,statLinesVersion:STAT_LINES_VERSION,goalieGradesVersion:GOALIE_GRADES_VERSION,defaultGradeVersion:DEFAULT_GRADE_VERSION});

const PROSPECT_DRAFT_TEAM_OVERRIDES={
  'Carter Meyer':'Québec Remparts',
  'Sammy Nelson':'Univ. of Notre Dame',
  'Jamie Glance':'Saint John Sea Dogs',
  'Nolan Fitzhenry':'USNTDP Juniors',
  'Diego Gutierrez':'USNTDP Juniors',
  'Rocco Pelosi':'USNTDP Juniors',
  'Noah Davidson':'Medicine Hat Tigers',
  'Timothy Kazda':'Guelph Storm',
  'James Scantlebury':'Québec Remparts',
  'Ryerson Edgar':'Niagara IceDogs',
  'Eli McKamey':'Victoria Royals'
};
const FUTURE_COLLEGE_TEAMS=new Set(['Boston College','Boston University','Michigan Wolverines','Univ. of Michigan','Univ. of North Dakota','Univ. of Notre Dame']);
function futureCollegeTeamFor(p){return FUTURE_COLLEGE_TEAMS.has(p.team)?p.team:'';}
function prospectDraftTeamFor(p){
  if(p.draftTeam)return p.draftTeam;
  if(Object.prototype.hasOwnProperty.call(PROSPECT_DRAFT_TEAM_OVERRIDES,p.name))return PROSPECT_DRAFT_TEAM_OVERRIDES[p.name];
  if(futureCollegeTeamFor(p)&&p.name!=='Landon Dupont')return p.statsTeam||'';
  return p.team||p.statsTeam||'';
}
