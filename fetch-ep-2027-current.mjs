import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const playerSource = await fs.readFile(path.join(root, 'players.js'), 'utf8');
const context = {};
vm.createContext(context);
vm.runInContext(`${playerSource};globalThis.__players=SEED_PLAYERS`, context);

const newProfiles = {
  "Malik L'Italien": 'https://www.eliteprospects.com/player/908578/malik-l-italien',
  'Cooper McAslan': 'https://www.eliteprospects.com/player/1022082/cooper-mcaslan',
  'Gavin Burcar': 'https://www.eliteprospects.com/player/956634/gavin-burcar',
  'Gerry DiCunzolo': 'https://www.eliteprospects.com/player/978931/gerry-dicunzolo',
  'Nolan Snyder': 'https://www.eliteprospects.com/player/701443/nolan-snyder',
  'Milo Helte': 'https://www.eliteprospects.com/player/924830/milo-helte',
  'Jakub Polasek': 'https://www.eliteprospects.com/player/933144/jakub-polasek',
  'Max Poikela': 'https://www.eliteprospects.com/player/1009083/max-poikela',
  'Konsta Rautio': 'https://www.eliteprospects.com/player/1033445/konsta-rautio',
  'Alessandro Domenichelli': 'https://www.eliteprospects.com/player/937094/alessandro-domenichelli',
  'Ethan Sung': 'https://www.eliteprospects.com/player/701420/ethan-sung',
  'Colin Grubb': 'https://www.eliteprospects.com/player/701519/colin-grubb',
  'Ryland Rooney': 'https://www.eliteprospects.com/player/690046/ryland-rooney',
  'Cameron Minella': 'https://www.eliteprospects.com/player/978999/cameron-minella',
  'Benjamin Veitch': 'https://www.eliteprospects.com/player/1049009/benjamin-veitch'
};
const newNames = new Set(Object.keys(newProfiles));
const newStatFallbacks = {
  "Malik L'Italien": [{season: '2025–26', team: 'Halifax Mooseheads', league: 'QMJHL', games: 64, goals: 4, assists: 20, points: 24, ppg: 0.38}],
  'Cooper McAslan': [{season: '2025–26', team: 'London Nationals', league: 'GOJHL', games: 38, goals: 8, assists: 29, points: 37, ppg: 0.97}],
  'Nolan Snyder': [{season: '2025–26', team: 'Kingston Frontenacs', league: 'OHL', games: 68, goals: 16, assists: 17, points: 33, ppg: 0.49}],
  'Milo Helte': [
    {season: '2025–26', team: 'Växjö Lakers HC U18', league: 'U18 Region', games: 17, goals: 5, assists: 14, points: 19, ppg: 1.12},
    {season: '2025–26', team: 'Växjö Lakers HC U18', league: 'U18 Nationell', games: 4, goals: 0, assists: 2, points: 2, ppg: 0.5}
  ],
  'Jakub Polasek': [{season: '2025–26', team: 'HC Ocelari Trinec U17', league: 'Czechia U17', games: 35, goals: 15, assists: 35, points: 50, ppg: 1.43}],
  'Konsta Rautio': [{season: '2025–26', team: 'Kärpät U18', league: 'U18 SM-sarja', games: 43, goals: 2, assists: 17, points: 19, ppg: 0.44}],
  'Alessandro Domenichelli': [{season: '2025–26', team: 'Portland Winterhawks', league: 'WHL', games: 38, goals: 2, assists: 5, points: 7, ppg: 0.18}],
  'Ethan Sung': [{season: '2025–26', team: 'Shattuck St. Mary\'s 18U Prep', league: 'USHS-Prep', games: 53, goals: 28, assists: 29, points: 57, ppg: 1.08}],
  'Colin Grubb': [{season: '2025–26', team: 'Shattuck St. Mary\'s 18U Prep', league: 'USHS-Prep', games: 51, goals: 13, assists: 27, points: 40, ppg: 0.78}],
  'Ryland Rooney': [{season: '2025–26', team: 'Chicago Steel', league: 'USHL', games: 27, goals: 5, assists: 4, points: 9, ppg: 0.33}],
  'Cameron Minella': [{season: '2025–26', team: 'Halifax Mooseheads', league: 'QMJHL', games: 64, goals: 3, assists: 6, points: 9, ppg: 0.14, playoffs: {games: 4, goals: 0, assists: 0, points: 0, ppg: 0}}],
  'Benjamin Veitch': [
    {season: '2025–26', team: 'Newfoundland Regiment', league: 'QMJHL', games: 58, goals: 11, assists: 10, points: 21, ppg: 0.36, playoffs: {games: 12, goals: 5, assists: 2, points: 7, ppg: 0.58}},
    {season: '2025–26', team: 'Canada Red U17', league: 'WHC-17', games: 5, goals: 2, assists: 0, points: 2, ppg: 0.4}
  ]
};
const rows = [...context.__players
  .filter(player => /^https:\/\/www\.eliteprospects\.com\/player\//.test(player.source || ''))
  .map(player => ({name: player.name, url: player.source})),
  ...Object.entries(newProfiles).map(([name, url]) => ({name, url}))];
const uniqueRows = [...new Map(rows.map(row => [row.name, row])).values()];
const cacheDir = path.join(root, '.cache-ep-2027-current');
const photoDir = path.join(root, 'assets', 'prospects', 'ep-2027-d1');
const output = path.join(root, 'ep2027Current.js');
const refresh = process.argv.includes('--refresh');
const slug = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
await Promise.all([cacheDir, photoDir].map(dir => fs.mkdir(dir, {recursive: true})));

async function fetchProfile(player) {
  const cacheFile = path.join(cacheDir, `${slug(player.name)}.md`);
  if (!refresh) {
    try { return await fs.readFile(cacheFile, 'utf8'); } catch {}
  }
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const target = `https://r.jina.ai/http://${player.url.replace(/^https?:\/\//, '')}`;
      const response = await fetch(target, {headers: {'X-Engine': 'browser', 'X-Wait-For-Selector': 'img'}});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      await fs.writeFile(cacheFile, text);
      return text;
    } catch (error) {
      if (attempt === 4) throw error;
      await wait(attempt * 1000);
    }
  }
}

const plainCell = cell => String(cell || '')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\*\*/g, '')
  .replace(/\["[A-Z]"\]\([^)]*\)/g, '')
  .trim();

function parseStatLines(page, name) {
  const start = page.indexOf(`## ${name} Statistics`);
  const end = page.indexOf(`## ${name} Tournament Statistics`, start + 1);
  if (start < 0) return [];
  const block = page.slice(start, end > start ? end : undefined);
  const result = [];
  let season = '';
  for (const line of block.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
    if (cells.length < 7 || cells[0] === 'S' || /^-+$/.test(cells[0])) continue;
    if (cells[0]) season = plainCell(cells[0]);
    if (season !== '2025-26') continue;
    const team = plainCell(cells[1]);
    const league = plainCell(cells[2]);
    const values = cells.slice(3, 7).map(cell => Number(plainCell(cell)));
    if (!team || !league || values.some(value => !Number.isFinite(value))) continue;
    const [games, goals, assists, points] = values;
    result.push({season: '2025–26', team, league, games, goals, assists, points, ppg: games ? Number((points / games).toFixed(2)) : 0});
  }
  return result;
}

async function savePhoto(url, name) {
  const pathname = decodeURIComponent(new URL(url).pathname);
  const ext = pathname.match(/\.(jpe?g|png|webp)$/i)?.[1]?.toLowerCase() || 'jpg';
  const relative = path.join('assets', 'prospects', 'ep-2027-d1', `${slug(name)}.${ext}`);
  const destination = path.join(root, relative);
  try { await fs.access(destination); return relative; } catch {}
  const response = await fetch(url);
  if (!response.ok || !String(response.headers.get('content-type')).startsWith('image/')) throw new Error(`photo HTTP ${response.status}`);
  await fs.writeFile(destination, Buffer.from(await response.arrayBuffer()));
  return relative;
}

const current = {};
let cursor = 0;
async function worker() {
  while (cursor < uniqueRows.length) {
    const player = uniqueRows[cursor++];
    try {
      const page = await fetchProfile(player);
      const header = page.match(/^## (?:#[^\[]* )?\[([^\]]+)\]\([^)]*\/team\/[^)]*\) \/ \[([^\]]+)\]\([^)]*\/league\/[^)]*\) - (\d{2}\/\d{2})\s*$/m);
      const record = {
        source: player.url,
        draftTeam: header?.[1] || '',
        draftLeague: header?.[2] || '',
        profileSeason: header?.[3] || ''
      };
      if (newNames.has(player.name)) {
        record.statLines = parseStatLines(page, player.name);
        if (!record.statLines.length && newStatFallbacks[player.name]) record.statLines = newStatFallbacks[player.name];
        const photoUrl = page.match(new RegExp(`!\\[Image \\d+: ${esc(player.name)}\\]\\((https?:\\/\\/files\\.eliteprospects\\.com\\/layout\\/players\\/.+?\\.(?:jpe?g|png|webp))\\)`, 'i'))?.[1] || '';
        if (photoUrl && !/(default|noimage|silhouette)/i.test(photoUrl)) record.headshot = await savePhoto(photoUrl, player.name);
      }
      current[player.name] = record;
      console.log(`${player.name}: ${record.draftTeam || '-'} (${record.profileSeason || '-'})${newNames.has(player.name) ? `, ${record.statLines.length} D-1 line(s), ${record.headshot ? 'photo' : 'no photo'}` : ''}`);
    } catch (error) {
      console.warn(`${player.name}: ${error.message}`);
    }
    await wait(150);
  }
}

await Promise.all([worker(), worker(), worker(), worker()]);
const ordered = Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b)));
await fs.writeFile(output, `const EP_2027_CURRENT=${JSON.stringify(ordered)};\n`);
console.log(`Wrote ${Object.keys(ordered).length} current Elite Prospects records.`);
