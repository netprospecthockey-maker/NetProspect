const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
require('dotenv').config({ quiet: true });

const app = express();
const PORT = Number(process.env.PORT || 8787);
const overrideJsonPath = path.join(process.cwd(), 'localPlayerOverrides.json');
const overrideScriptPath = path.join(process.cwd(), 'localPlayerOverrides.js');
const backupDir = path.join(process.cwd(), '.ratings-backups');
const {isDeepStrictEqual} = require('node:util');
const {randomUUID} = require('node:crypto');
async function backupRatings(overrides) {
  await fs.promises.mkdir(backupDir, {recursive:true,mode:0o700});
  const file = path.join(backupDir, `${new Date().toISOString().replace(/:/g,'-')}-${randomUUID()}.json`);
  await fs.promises.writeFile(file, JSON.stringify(overrides), {mode:0o600,flag:'wx'});
}
const pendingOverridePath = path.join(os.tmpdir(), 'netprospect-player-overrides.pending.json');
const persistedPlayerFields = ['localProfile','team','draftTeam','draftLeague','statsTeam','league','pos','shot','height','weight','country','headshot','role','games','goals','assists','points','ppg','gaa','svPct','wins','losses','shutouts','skating','shooting','iq','ozone','dzone','phys','previousOverall','d1Ratings','draftYearRatings','draftPreviousOverall'];

function cleanPlayerOverride(body) {
  const name = String(body?.name || '').trim();
  if (!name || name.length > 100 || ['__proto__','constructor','prototype'].includes(name)) return null;
  const clean = {};
  persistedPlayerFields.forEach(field => {
    if (body[field] !== undefined) clean[field] = body[field];
  });
  ['skating','shooting','iq','ozone','dzone','phys'].forEach(field => {
    clean[field] = Math.max(0, Math.min(100, Math.round(Number(clean[field]) || 0)));
  });
  ['d1Ratings','draftYearRatings'].forEach(group => {
    if (!clean[group] || typeof clean[group] !== 'object') return;
    const ratings = {};
    ['skating','shooting','iq','ozone','dzone','phys'].forEach(field => {
      ratings[field] = Math.max(0, Math.min(100, Math.round((Number(clean[group][field]) || 0) * 10) / 10));
    });
    ratings.role = Array.isArray(clean[group].role) ? clean[group].role.map(value => String(value).trim()).filter(Boolean).slice(0,3) : [];
    clean[group] = ratings;
  });
  if(typeof body._pendingSave==='string'&&typeof body._baseRevision==='string')clean._ratingRevision=body._pendingSave;
  return {name, clean};
}

app.use(express.json({limit:'5mb'}));

app.use('/api', (request, response, next) => {
  const origin = request.get('Origin') || '';
  if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(origin)) return response.sendStatus(403);
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(origin)) {
    response.set('Access-Control-Allow-Origin', origin);
    response.set('Vary', 'Origin');
    response.set('Access-Control-Allow-Headers', 'Content-Type');
    response.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  if (request.method === 'OPTIONS') return response.sendStatus(204);
  next();
});

// Queue every file update, including requests from multiple open scouting tabs.
let writes = Promise.resolve();
function serialize(handler) {
  return (request, response, next) => {
    writes = writes.then(() => handler(request, response)).catch(next);
  };
}
app.post('/api/player-overrides', serialize(async (request, response) => {
  const localAddresses = new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
  if (!localAddresses.has(request.socket.remoteAddress)) return response.status(403).json({error:'Local access only'});
  const override = cleanPlayerOverride(request.body);
  if (!override) return response.status(400).json({error:'Invalid player name'});
  const {name, clean} = override;
  try {
    let overrides = {};
    if(fs.existsSync(overrideJsonPath)){
      const current=JSON.parse(await fs.promises.readFile(overrideJsonPath,'utf8'))[name];
      if(current?._ratingRevision)return response.status(409).json({error:'Reload the editor to use the latest version'});
    }
    try { overrides = JSON.parse(await fs.promises.readFile(pendingOverridePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    overrides[name] = clean;
    const json = `${JSON.stringify(overrides, null, 2)}\n`;
    await fs.promises.writeFile(`${pendingOverridePath}.tmp`, json);
    await fs.promises.rename(`${pendingOverridePath}.tmp`, pendingOverridePath);
    response.set('Cache-Control','no-store').json({ok:true,queued:true,count:Object.keys(overrides).length});
  } catch (error) {
    console.error('Could not queue player override:', error);
    response.status(500).json({error:'Could not queue player override'});
  }
}));

// Reconcile lost acknowledgements without writing stale data from an old tab.
app.post('/api/player-overrides/check', serialize(async (request,response)=>{
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(request.socket.remoteAddress))return response.sendStatus(403);
  const players=request.body?.players;
  if(!Array.isArray(players)||players.length>500)return response.sendStatus(400);
  const [json,script]=await Promise.all([overrideJsonPath,overrideScriptPath].map(file=>fs.promises.readFile(file,'utf8')));
  const records=JSON.parse(json);
  const match=script.startsWith('const LOCAL_PLAYER_OVERRIDES = '+JSON.stringify(records,null,2)+';');
  const verified=match?players.map(cleanPlayerOverride)
    .filter(p=>p&&records[p.name]&&isDeepStrictEqual(records[p.name],p.clean))
    .map(p=>p.name):[];
  response.set('Cache-Control','no-store').json({ok:true,verified});
}));

app.post('/api/player-overrides/commit', serialize(async (request, response) => {
  const localAddresses = new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
  if (!localAddresses.has(request.socket.remoteAddress)) return response.status(403).json({error:'Local access only'});
  try {
    let committed = {}, pending = {};
    try { committed = JSON.parse(await fs.promises.readFile(overrideJsonPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    try { pending = JSON.parse(await fs.promises.readFile(pendingOverridePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    // Legacy tabs queue unversioned edits. Never let them replace a newer
    // saved revision when a different player is committed.
    const overrides = {...committed};
    for (const [name,record] of Object.entries(pending)) {
      if(!committed[name]?._ratingRevision)overrides[name]=record;
    }
    const browserPlayers = request.body?.players;
    if (browserPlayers !== undefined && !Array.isArray(browserPlayers)) return response.status(400).json({error:'Invalid player overrides'});
    if (browserPlayers?.length > 500) return response.status(400).json({error:'Too many player overrides'});
    for (const player of browserPlayers || []) {
      const override = cleanPlayerOverride(player);
      if (!override) return response.status(400).json({error:'Invalid player name'});
      const revision=overrides[override.name]?._ratingRevision||'';
      if(revision&&revision===override.clean._ratingRevision&&isDeepStrictEqual(overrides[override.name],override.clean))continue;
      if(revision!==(player._baseRevision??'')){
        return response.status(409).json({error:'A newer player edit is already saved',revision});
      }
      overrides[override.name] = override.clean;
    }
    if (JSON.stringify(committed)!==JSON.stringify(overrides)) {
      await backupRatings(committed);
      await backupRatings(overrides);
    }
    const json = `${JSON.stringify(overrides, null, 2)}\n`;
    const script = `const LOCAL_PLAYER_OVERRIDES = ${JSON.stringify(overrides, null, 2)};\nif (typeof SEED_PLAYERS !== 'undefined') {\n  SEED_PLAYERS.forEach(player => {\n    const override = LOCAL_PLAYER_OVERRIDES[player.name];\n    if (override) Object.assign(player, override, {_localEdit:true});\n  });\n}\n`;
    await Promise.all([
      fs.promises.writeFile(`${overrideJsonPath}.tmp`, json),
      fs.promises.writeFile(`${overrideScriptPath}.tmp`, script)
    ]);
    await Promise.all([
      fs.promises.rename(`${overrideJsonPath}.tmp`, overrideJsonPath),
      fs.promises.rename(`${overrideScriptPath}.tmp`, overrideScriptPath)
    ]);
    const [savedJson,savedScript]=await Promise.all([overrideJsonPath,overrideScriptPath].map(file=>fs.promises.readFile(file,'utf8')));
    if(savedJson!==json||savedScript!==script)throw new Error('Ratings verification failed');
    try { await fs.promises.unlink(pendingOverridePath); } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Files verified, queue cleanup failed',error);
    }
    response.set('Cache-Control','no-store').json({ok:true,count:Object.keys(overrides).length,verified:(browserPlayers||[]).map(p=>p.name)});
  } catch (error) {
    console.error('Could not commit player overrides:', error);
    if(error.code==='ENOSPC')return response.status(507).json({error:'Not enough space to save ratings'});
    response.status(500).json({error:'Could not save player overrides to code'});
  }
}));

app.get('/firebase-config.js', (_request, response) => {
  const config = {
    apiKey: process.env.FIREBASE_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    databaseURL: process.env.FIREBASE_DATABASE_URL,
    projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.FIREBASE_APP_ID,
    measurementId: process.env.FIREBASE_MEASUREMENT_ID
  };
  response.set('Cache-Control', 'no-store');
  response.type('application/javascript').send(`window.__FIREBASE_CONFIG__=${JSON.stringify(config)};`);
});

app.get('/localPlayerOverrides.js', (_request, response) => {
  response.set('Cache-Control','no-store');
  response.sendFile(overrideScriptPath);
});

app.get('/draftYearStats.js', (_request, response) => {
  response.set('Cache-Control','no-store');
  response.sendFile(path.join(process.cwd(), 'draftYearStats.js'));
});

app.use((req,res,next)=>{
  if(req.path==='/'||req.path==='/index.html'||/\.(js|css|png|jpg|woff2|svg|gif|webp)$/.test(req.path))return next();
  return publicPages(req,res,next);
});
const publicPages=express.static(path.join(process.cwd(),'dist'),{setHeaders:res=>res.setHeader('Cache-Control','no-store')});
app.use(express.static(process.cwd(), { extensions: ['html'] }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`NetProspect running at http://localhost:${PORT}`);
});
