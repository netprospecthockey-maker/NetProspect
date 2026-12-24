import fs from 'node:fs/promises';
import vm from 'node:vm';

const ATTRS=['skating','shooting','iq','ozone','dzone','phys'];
const WEIGHTS={F:{skating:.20,shooting:.20,iq:.18,ozone:.22,dzone:.10,phys:.10},D:{skating:.20,shooting:.10,iq:.20,ozone:.18,dzone:.20,phys:.12},G:{skating:.18,shooting:.20,iq:.18,ozone:.10,dzone:.22,phys:.12}};
const changes={
  'James Scantlebury':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1,phys:1},reason:'A major scoring breakout in the QMJHL after moving up from the USHL.'},
  'Dima Zhilkin':{delta:{shooting:1,iq:1,ozone:1},reason:'Sustained elite offensive production in the OHL.'},
  'Easton Walos':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Clear year-over-year offensive growth at the OHL level.'},
  'Jamie Glance':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'High-end playmaking and scoring immediately after moving into the QMJHL.'},
  'Brock Cripps':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Top-tier offensive production from the blue line in the WHL.'},
  'Landon Dupont':{delta:{skating:1,iq:1,ozone:1,dzone:1},reason:'Point-per-game production as a draft-age NCAA defenceman.'},
  'Nolan Fitzhenry':{delta:{shooting:1,iq:1,ozone:1},reason:'Strong draft-year scoring growth with the U18 NTDP.'},
  'Chase Surkan':{delta:{shooting:1,iq:1,ozone:1},reason:'Point-per-game-plus production and a clear WHL scoring-rate gain.'},
  'Levi Harper':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Impact offensive production from the blue line after moving into the OHL.'},
  'Kayden Stroeder':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Large year-over-year scoring jump in the WHL.'},
  'Aleks Kulemin':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Strong OHL production after a much quieter D-1 season.'},
  'Zack Arsenault':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Major scoring-rate growth in the QMJHL.'},
  'Blake Chorney':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Major year-over-year offensive growth in the WHL.'},
  'Trevor Daley Jr.':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Clear OHL scoring breakout relative to D-1.'},
  'Filip Kovalcik':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Strong offensive impact from the blue line after moving to the QMJHL.'},
  'Milan Sundström':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1,phys:1},reason:'Producing immediately in HockeyAllsvenskan, with strong U20 and international results.'},
  'Hampus Zirath':{delta:{skating:1,shooting:1,iq:1,ozone:2},reason:'High-end U20 Nationell production plus early SHL exposure.'},
  'Riley Zupfer':{delta:{skating:1,shooting:1,iq:1,ozone:2},reason:'Major year-over-year scoring growth in the USHL.'},
  'Lukas Kachlir':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Strong Czech pro minutes and scoring, backed by dominant U20 and international play.'},
  'Bogdan Yakushevsky':{delta:{shooting:1,iq:1,ozone:1},reason:'Immediate point-per-game-plus production after moving into the OHL.'},
  'Oliver Sundberg':{delta:{shooting:1,iq:1,ozone:1},reason:'Sustained top-line U20 Nationell production after moving up from U18.'},
  'Vladimir Shtyrkhunov':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Impact offensive results from the blue line in the QMJHL.'},
  'Ben Harvey':{delta:{skating:1,shooting:1,iq:1,ozone:1},reason:'Clear scoring-rate jump in the WHL.'},
  'Ilya Kolmakov':{delta:{shooting:1,iq:1,ozone:1},reason:'Point-producing start in the QMJHL at a stronger level.'},
  'Ilya Kolomytsev':{delta:{shooting:1,iq:1,ozone:1},reason:'Clear year-over-year offensive growth in the MHL.'},
  'Calder Hamilton':{delta:{skating:1,shooting:1,iq:1,ozone:1,dzone:1},reason:'Strong two-way transition to the WHL with notable defensive scoring.'},
  'Jesse Pahkamaa':{delta:{shooting:1,iq:1,ozone:1},reason:'Strong point-per-game-plus production after moving into Finland U20.'},
  'Johannes Dobrovolny':{delta:{shooting:1,iq:1,ozone:1},reason:'Offensive production has translated well to the QMJHL.'},
  'Mikael Nyland Olasveengen':{delta:{shooting:1,iq:1,ozone:1},reason:'Large year-over-year production gain in Norway U20.'},
  'Paul Sintschnig':{delta:{shooting:1,iq:1,ozone:1},reason:'Strong early QMJHL production after a difficult D-1 scoring year.'},
  'Sergei Skvortsov':{delta:{iq:1,ozone:1,phys:1},reason:'Earning KHL games while continuing to produce at a point-per-game pace in the MHL.'},
  'Yevgeni Yakunin':{delta:{shooting:1,iq:1,ozone:1},reason:'Pro exposure plus strong MHL scoring supports a modest rebound.'},
  'Michal Hartl':{delta:{skating:1,iq:1,ozone:1},reason:'Czech pro usage with strong U20 and international production.'},
  'Matus Valek':{delta:{skating:1,iq:1,ozone:1},reason:'Czech pro exposure, strong U20 production and positive international results.'},
  'Olle Karlsson':{delta:{skating:1,iq:1,dzone:1},reason:'Regular SHL and Champions League usage at draft age is meaningful despite limited scoring.'},
  'Adam Nemec':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'OHL production has started below the prior offensive projection.'},
  'Dorian Eklund Aspe':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'U20 production has not yet matched the D-1 offensive projection.'},
  'Jonas Schwarz':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Early U20 scoring has come in below the prior offensive projection.'},
  'Tom Pråhl':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Limited U20 offensive impact relative to the D-1 baseline.'},
  'Felix Alexander Kvernstad':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'The early U20 scoring rate is below the D-1 projection.'},
  'Joel Ikonen':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Production has slowed materially after the move into the draft year.'},
  'Alvin Svanlund':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Early U20 production is below the prior offensive expectation.'},
  'Charlie Kalldin':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'U20 scoring has not carried over at the expected level.'},
  'Jonas Frostestad Gulbrandsen':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'The OHL transition has produced limited offense so far.'},
  'Alfred Nordén':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Early U20 production has fallen short of the D-1 offensive baseline.'},
  'Benjamin Ask Haglund':{delta:{skating:-1,shooting:-1,iq:-1,ozone:-1},reason:'Limited U20 scoring after a strong U18 season.'},
  'Alwin Jarl':{delta:{skating:-1,shooting:-1,iq:-1,ozone:-1},reason:'Early U20 results do not yet support the prior offensive projection.'},
  'Louis-Émile Dumais':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'QMJHL production has started well below the D-1 scoring rate.'},
  'Cole Mazzoni':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'The OHL transition has generated limited offense to date.'},
  'Oliver Vanha':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Limited early WHL offense relative to the D-1 projection.'},
  'Paul Schuster':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'OHL production has not yet translated from the prior level.'},
  'Luke Ruptash':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'The WHL scoring start is below the prior offensive projection.'},
  'Jordin St. Louis':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Early WHL production has been limited relative to D-1.'},
  'Griffin Storey':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'NTDP production has not approached the prior prep-level projection.'},
  'Niklas Helppi':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Early USHL scoring is below the previous offensive expectation.'},
  'Robert Naudins':{delta:{shooting:-1,iq:-1,ozone:-1},reason:'Limited early WHL production relative to the prior offensive projection.'}
};

const playerCode=await fs.readFile('players.js','utf8');
const statsCode=await fs.readFile('draftYearStats.js','utf8');
const context={};vm.createContext(context);vm.runInContext(`${playerCode};${statsCode};globalThis.__players=SEED_PLAYERS;globalThis.__stats=DRAFT_YEAR_STATS`,context);
const overrides=JSON.parse(await fs.readFile('localPlayerOverrides.json','utf8'));
const players=new Map(context.__players.map(player=>[player.name,{...player,...(overrides[player.name]||{})}]));
for(const [name,override] of Object.entries(overrides))if(!players.has(name))players.set(name,{name,...override});
const positionType=player=>{const tokens=String(player.pos||'').toUpperCase().split(/\s*[\/,|-]\s*/);return tokens.includes('G')?'G':tokens.includes('D')?'D':'F';};
const overall=(ratings,player)=>Math.round(ATTRS.reduce((sum,key)=>sum+(WEIGHTS[positionType(player)][key]||0)*(Number(ratings[key])||0),0)*10)/10;
const review={};
for(const [name,change] of Object.entries(changes)){
  const player=players.get(name);if(!player)throw new Error(`Missing player: ${name}`);
  const base=player.draftYearRatings||player.d1Ratings||player;
  const ratings={...Object.fromEntries(ATTRS.map(key=>[key,Math.max(0,Math.min(100,Math.round((Number(base[key])||0)+(change.delta[key]||0))))])),role:Array.isArray(base.role)?base.role:[]};
  const evidence=context.__stats[name]||{};
  const previousOverall=overall(base,player),currentOverall=overall(ratings,player);
  review[name]={ratings,previousOverall,currentOverall,delta:Number((currentOverall-previousOverall).toFixed(1)),reason:change.reason,evidence:{team:evidence.team||'',league:evidence.league||'',games:evidence.games??'',points:evidence.points??'',ppg:evidence.ppg??''}};
}
const meta={season:'2026–27',reviewedAt:'2026-11-08',minimumMovement:0.5,playersReviewed:Object.keys(review).length};
const script=`const DRAFT_YEAR_RATINGS_REVIEW_META=${JSON.stringify(meta)};\nconst DRAFT_YEAR_RATINGS_REVIEW=${JSON.stringify(review,null,2)};\n`;
await fs.writeFile('draftYearRatingsReview.js',script);
console.log(JSON.stringify({meta,risers:Object.entries(review).filter(([,r])=>r.delta>0).length,fallers:Object.entries(review).filter(([,r])=>r.delta<0).length,maxRise:Math.max(...Object.values(review).map(r=>r.delta)),maxFall:Math.min(...Object.values(review).map(r=>r.delta))},null,2));
