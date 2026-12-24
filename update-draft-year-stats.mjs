import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const targetSeason = '2026-27';
const displaySeason = '2026–27';
const cacheDir = path.join(root, '.cache-ep-2027-draft-stats');
const outputPath = path.join(root, 'draftYearStats.js');
const useCache = process.argv.includes('--cached');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const slug = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const plainCell = cell => String(cell || '')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\*\*/g, '')
  .replace(/\u00a0/g, ' ')
  .trim();

const numericCell = cell => {
  const value = plainCell(cell).replace(/,/g, '');
  return /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
};

const seasonKey = value => plainCell(value).replace(/[–—]/g, '-');
const textKey = value => plainCell(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isUsableProfilePage = page => !/Just a moment|confirm that you are a person|Quick check at the blue line|requiring CAPTCHA/i.test(page) && /(?:Statistics|Career Statistics)/i.test(page);

export function parseProfileHeader(page) {
  const match = page.match(/^## (?:#[^\[]* )?\[([^\]]+)\]\([^)]*\/team\/[^)]*\) \/ \[([^\]]+)\]\([^)]*\/league\/[^)]*\) - (\d{2}\/\d{2})\s*$/m);
  return {team: plainCell(match?.[1]), league: plainCell(match?.[2]), season: match?.[3] || ''};
}

export function parseStatLines(page, name) {
  let start = page.indexOf(`## ${name} Statistics`);
  if (start < 0) start = page.indexOf(`${name} — Career Statistics`);
  let end = page.indexOf(`## ${name} Tournament Statistics`, start + 1);
  if (end < 0) end = page.indexOf(`${name} — Tournament Statistics`, start + 1);
  if (start < 0) return [];
  const block = page.slice(start, end > start ? end : undefined);
  const lines = [];
  let season = '';
  for (const row of block.split('\n')) {
    if (!row.startsWith('|')) continue;
    const cells = row.split('|').slice(1, -1).map(cell => cell.trim());
    if (cells.length < 7 || /^-+$/.test(plainCell(cells[0]))) continue;
    const rowSeason = plainCell(cells[0]);
    if (rowSeason && /^\d{4}[-–—]\d{2}$/.test(rowSeason)) season = seasonKey(rowSeason);
    else if (rowSeason) { season = ''; continue; }
    if (season !== targetSeason) continue;
    const team = plainCell(cells[1]).replace(/["'](?:A|C)["']$/i, '').trim();
    const league = plainCell(cells[2]);
    const values = cells.slice(3, 7).map(numericCell);
    if (!team || /^projected$/i.test(team) || !league || values.some(value => value === null)) continue;
    const [games, goals, assists, points] = values;
    if (![games, goals, assists, points].every(Number.isInteger) || points !== goals + assists) continue;
    const line = {season: displaySeason, team, league, games, goals, assists, points, ppg: games ? Number((points / games).toFixed(2)) : 0};
    const playoffValues = cells.slice(10, 14).map(numericCell);
    if (cells.length >= 14 && playoffValues.every(value => value !== null)) {
      const [playoffGames, playoffGoals, playoffAssists, playoffPoints] = playoffValues;
      line.playoffs = {games: playoffGames, goals: playoffGoals, assists: playoffAssists, points: playoffPoints, ppg: playoffGames ? Number((playoffPoints / playoffGames).toFixed(2)) : 0};
    }
    lines.push(line);
  }
  return lines;
}

export function selectPrimaryLine(lines, header = {}) {
  const byGames = candidates => [...candidates].sort((a, b) => Number(b.games || 0) - Number(a.games || 0))[0];
  const sameTeam = lines.filter(line => textKey(line.team) === textKey(header.team));
  const exact = sameTeam.filter(line => textKey(line.league) === textKey(header.league));
  const sameLeague = lines.filter(line => textKey(line.league) === textKey(header.league));
  const clubLines = lines.filter(line => !/(international|world juniors|whc|hlinka|wjc|u17 \(all\)|u18 \(all\))/i.test(`${line.league} ${line.team}`));
  return byGames(exact) || byGames(sameTeam) || byGames(sameLeague) || byGames(clubLines) || byGames(lines) || null;
}

async function readScriptValue(file, source, fallback) {
  try {
    const code = await fs.readFile(path.join(root, file), 'utf8');
    const context = {};
    vm.createContext(context);
    vm.runInContext(`${code};globalThis.__value=${source}`, context);
    return context.__value;
  } catch {
    return fallback;
  }
}

async function linkedPlayers() {
  const players = await readScriptValue('players.js', 'SEED_PLAYERS', []);
  players.push(...await readScriptValue('classAdditions.js','CLASS_ADDITIONS',[]));
  const current = await readScriptValue('ep2027Current.js', 'EP_2027_CURRENT', {});
  const byName = new Map();
  for (const player of players) {
    if (/^https:\/\/www\.eliteprospects\.com\/player\//.test(player.source || '')) byName.set(player.name, {name: player.name, pos: player.pos || '', url: player.source});
  }
  for (const [name, record] of Object.entries(current)) {
    if (!byName.has(name) && /^https:\/\/www\.eliteprospects\.com\/player\//.test(record.source || '')) byName.set(name, {name, pos: '', url: record.source});
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function previousStats() {
  return readScriptValue('draftYearStats.js', 'typeof DRAFT_YEAR_STATS === "object" ? DRAFT_YEAR_STATS : {}', {});
}

function validRecord(record) {
  return record && typeof record.team === 'string' && /[A-Za-zÀ-ž]/.test(record.team) && typeof record.league === 'string' &&
    ['games','goals','assists','points'].every(key => Number.isInteger(record[key]) && record[key] >= 0) && record.points === record.goals + record.assists;
}

async function fetchProfile(player) {
  const cacheFile = path.join(cacheDir, `${slug(player.name)}.md`);
  if (useCache) {
    try { const cached = await fs.readFile(cacheFile, 'utf8'); if (isUsableProfilePage(cached)) return cached; } catch {}
  }
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const statsUrl = `${player.url}${player.url.includes('?') ? '&' : '?'}total-stats-tab=teams`;
      const target = `https://r.jina.ai/http://${statsUrl.replace(/^https?:\/\//, '')}`;
      const response = await fetch(target, {headers: {'X-Engine': 'browser', 'X-Wait-For-Selector': 'table'}, signal: AbortSignal.timeout(45000)});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const page = await response.text();
      if (!isUsableProfilePage(page)) throw new Error(/Just a moment|confirm that you are a person|Quick check at the blue line|requiring CAPTCHA/i.test(page)?'Elite Prospects verification page':'Elite Prospects statistics table missing');
      await fs.writeFile(cacheFile, page);
      return page;
    } catch (error) {
      if (attempt === 4) throw error;
      await wait(attempt * 1500);
    }
  }
}

async function main() {
  await fs.mkdir(cacheDir, {recursive: true});
  const players = (await linkedPlayers()).filter(player => !String(player.pos).toUpperCase().split(/\s*[/,|-]\s*/).includes('G'));
  const previous = await previousStats();
  const next = Object.fromEntries(Object.entries(previous).filter(([, record]) => validRecord(record)));
  let cursor = 0;
  let fetched = 0;
  let updated = 0;
  const failures = [];

  async function worker() {
    while (cursor < players.length) {
      const player = players[cursor++];
      try {
        const page = await fetchProfile(player);
        fetched++;
        const statLines = parseStatLines(page, player.name);
        const header = parseProfileHeader(page);
        const primary = selectPrimaryLine(statLines, header);
        if (primary) {
          next[player.name] = {
            source: player.url,
            team: primary.team,
            league: primary.league,
            games: primary.games,
            goals: primary.goals,
            assists: primary.assists,
            points: primary.points,
            ppg: primary.ppg,
            statLines
          };
          updated++;
          console.log(`${player.name}: ${primary.games} GP, ${primary.points} PTS (${primary.team}, ${primary.league})`);
        } else {
          console.log(`${player.name}: no ${displaySeason} club line yet${previous[player.name] ? ' — kept previous data' : ''}`);
        }
      } catch (error) {
        failures.push(`${player.name}: ${error.message}`);
        console.warn(`${player.name}: ${error.message}${previous[player.name] ? ' — kept previous data' : ''}`);
      }
      await wait(200);
    }
  }

  await Promise.all([worker(), worker(), worker(), worker()]);
  if (players.length && fetched < Math.ceil(players.length * 0.6)) throw new Error(`Only ${fetched}/${players.length} profiles loaded; refusing to replace the weekly file.`);

  const ordered = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  const meta = {season: displaySeason, source: 'Elite Prospects', updatedAt: new Date().toISOString(), linkedProfiles: players.length, profilesFetched: fetched, playersWithStats: Object.keys(ordered).length, profilesUpdated: updated, failures: failures.length};
  const output = `const DRAFT_YEAR_STATS_META=${JSON.stringify(meta)};\nconst DRAFT_YEAR_STATS=${JSON.stringify(ordered)};\n`;
  await fs.writeFile(outputPath, output);
  console.log(`Wrote ${Object.keys(ordered).length} draft-year records from ${fetched}/${players.length} linked skater profiles.`);
  if (failures.length) console.log(`${failures.length} profile fetch(es) failed; previous values were preserved when available.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
