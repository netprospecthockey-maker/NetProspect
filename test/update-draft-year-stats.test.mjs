import test from 'node:test';
import assert from 'node:assert/strict';
import {parseProfileHeader, parseStatLines, selectPrimaryLine} from '../update-draft-year-stats.mjs';

const fixture = `
## #19 [Example Club](https://www.eliteprospects.com/team/1/example/2026-2027) / [OHL](https://www.eliteprospects.com/league/ohl/2026-2027) - 26/27

## Example Player Statistics

| S | Team | League | GP | G | A | TP | PIM | +/- | POST | GP | G | A | TP | PIM | +/- |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025-26 | Old Club | OHL | 60 | 10 | 20 | 30 | 0 | 0 | Playoffs | 4 | 1 | 1 | 2 | 0 | 0 |
| 2026-27 | Other Club | USHL | 7 | 2 | 3 | 5 | 0 | 0 | | | | | | | |
| | Example Club | OHL | 9 | 4 | 6 | 10 | 0 | 0 | Playoffs | 2 | 1 | 0 | 1 | 0 | 0 |
| | Projected | OHL | 68 | 30 | 50 | 80 | 0 | 0 | | | | | | | |

## Example Player Tournament Statistics
`;

test('parses only 2026-27 regular-season and playoff production', () => {
  const lines = parseStatLines(fixture, 'Example Player');
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], {season: '2026–27', team: 'Other Club', league: 'USHL', games: 7, goals: 2, assists: 3, points: 5, ppg: 0.71});
  assert.deepEqual(lines[1].playoffs, {games: 2, goals: 1, assists: 0, points: 1, ppg: 0.5});
});

test('selects the profile header club as the primary table line', () => {
  const header = parseProfileHeader(fixture);
  assert.deepEqual(header, {team: 'Example Club', league: 'OHL', season: '26/27'});
  const primary = selectPrimaryLine(parseStatLines(fixture, 'Example Player'), header);
  assert.equal(primary.team, 'Example Club');
  assert.equal(primary.points, 10);
});

test('parses compact Elite Prospects pages without section headings', () => {
  const compact = fixture
    .replace('## Example Player Statistics', 'Example Player — Career Statistics')
    .replace('## Example Player Tournament Statistics', `Example Player — Career Totals| League | Regular Season | Postseason |
|---|---|---|
| OHL | 1 | 35 | 1.28 | 2 | 47 |`);
  assert.equal(parseStatLines(compact, 'Example Player').length, 2);
});
