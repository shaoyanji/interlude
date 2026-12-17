import {test} from 'node:test';
import assert from 'node:assert/strict';
import Bagua from '../extension/bagua.js';
import Interlude from '../extension/analysis.js';

function audit(...lines) {
  const turns = Interlude.parse(lines.map(line => 'User: ' + line).join('\n'));
  return Bagua.audit(Bagua.fragments(turns));
}

test('a reanchor invalidates checks on every remaining question', () => {
  const setup = ['Is there time?', 'My calendar shows 4pm.', 'Is this possible?', 'This is an invalid premise.'];
  const action = ['That means the time works.', 'I will call.'];
  const stale = audit(...setup, ...action);
  assert.equal(stale.halted, true);
  assert.equal(stale.pending.length, 1);
  assert.equal(stale.events.at(-1).status, 'blocked');
  const fresh = audit(...setup, 'My calendar shows 5pm.', ...action);
  assert.equal(fresh.halted, false);
  assert.equal(fresh.pending.length, 0);
  assert.equal(fresh.events.at(-1).status, 'accepted');
});

test('checks and subsequent inferences keep complete source references', () => {
  for (const [prefix, source] of [
    ['I checked', 'https://example.org/report.pdf?draft=1'],
    ['I checked with', 'test.results.csv'],
    ['I verified against', 'logs/daily.log'],
    ['According to', 'https://example.org/' + 'a'.repeat(80)],
    ['Source:', 'release.v2.json']
  ]) {
    const {events} = audit(prefix + ' ' + source + '.', 'That means we have enough time.');
    assert.equal(events[0].source, source);
    assert.equal(events[1].source, source);
  }
});

test('a quoted URL followed by a synthesis resolves the question', () => {
  for (const quote of ['"https://example.org."', '“https://example.org.”', '"https://example.org".',
    "'https://example.org.'", "'https://example.org'.", "_'https://example.org'_.", '__‘https://example.org’__.']) {
    const result = audit('Is it possible?', 'I checked ' + quote + ' That means it works.');
    assert.deepEqual(result.events.map(event => event.glyph), ['☵', '☱', '☲']);
    assert.equal(result.events[1].source, 'https://example.org');
    assert.equal(result.pending.length, 0);
  }
});

test('apostrophes inside URL paths survive validation and synthesis', () => {
  for (const source of ["https://example.org/O'Brien/report?draft=1", 'https://example.org/it’s-ready']) {
    const {events} = audit('I checked ' + source + '. That means it works.');
    assert.deepEqual(events.map(event => event.source), [source, source]);
  }
});

test('a named check takes precedence over a link mentioned in passing', () => {
  const url = "https://example.org/O'Brien/report?draft=1";
  for (const [check, source] of [
    ['I checked ' + url, url],
    ['I verified ' + url, url],
    ['I verified against “' + url + '”', url],
    ['I checked with test.results.csv', 'test.results.csv'],
    ['I checked test.results.csv instead of https://other.org', 'test.results.csv']
  ]) {
    const result = audit('Is it possible?', 'After reading https://other.org, ' + check + '. That means it works.');
    assert.deepEqual(result.events.map(event => event.glyph), ['☵', '☱', '☲']);
    assert.equal(result.events[1].source, source);
    assert.equal(result.events[2].source, source);
  }
});

test('passive checks and hyphenated cross-checks retain the reference they name', () => {
  const url = 'https://example.org/report';
  for (const [check, source] of [
    [url + ' was checked and passed.', url],
    [url + ' from yesterday was checked and passed.', url],
    ['The report at ' + url + ' (version 2) was checked and passed.', url],
    [url + ' was verified against the criteria.', url],
    ['After reading ' + url + ', the values were checked against the spreadsheet.', 'the spreadsheet'],
    ['The figures on ' + url + ' for March were checked with my spreadsheet.', 'my spreadsheet'],
    ['The figures were checked using the spreadsheet.', 'the spreadsheet'],
    ['The figures were checked using ' + url + '.', url],
    ['The figures were verified using totals.csv.', 'totals.csv'],
    ['I cross-checked against the calendar.', 'the calendar'],
    ['I cross-checked it with the calendar.', 'the calendar']
  ]) {
    const result = audit('Is it possible?', check, 'That means it works.');
    assert.deepEqual(result.events.map(event => event.glyph), ['☵', '☱', '☲']);
    assert.equal(result.events[1].source, source, check);
    assert.equal(result.events[2].source, source, check);
    assert.equal(result.pending.length, 0, check);
  }
});

test('a passive verdict alone cannot supply its own source', () => {
  for (const subject of ['It', 'After reading https://other.org, it']) {
    const result = audit('Is there time?', subject + ' was checked and passed.', 'That means it fits.');
    assert.equal(result.pending.length, 1);
    assert.equal(result.events.at(-1).status, 'blocked');
  }
});

test('file checks omit prose after Windows paths and non-ASCII filenames', () => {
  for (const source of ['C:\\reports\\daily.csv', 'résumé.csv', 'logs/résumé.csv']) {
    const {events} = audit('I checked ' + source + ' for the last entry.', 'That means it works.');
    assert.deepEqual(events.map(event => event.source), [source, source]);
  }
});

test('adjectives and URL paths cannot supply a check verb', () => {
  for (const description of [
    'I saw pre-checked boxes.',
    'I verified withholding totals.',
    'I verified withdrawals.',
    'A \x60checked\x60 flag is present.',
    'The code reads \x60if checked then accept\x60.',
    'Rename the \x60source:\x60 field.',
    'I saw https://example.org/checked boxes here.',
    'The link https://example.org/cross-checked opens a page.'
  ]) {
    const result = audit('Is it possible?', description, 'That means it works.');
    assert.equal(result.pending.length, 1, description);
    assert.equal(result.events.at(-1).status, 'blocked');
    assert.equal(result.events.some(event => event.glyph === '☱'), false);
  }
  const link = 'https://example.org/checked';
  for (const check of [link, 'Source: ' + link, 'I checked ' + link, link + ' was checked.', link + ' shows 5pm.']) {
    const result = audit('Is it possible?', check, 'That means it works.');
    assert.equal(result.pending.length, 0, check);
    assert.equal(result.events.at(-1).source, link);
  }
});

test('Markdown styling preserves check verbs, named sources and links', () => {
  const url = 'https://example.org/calendar?week=1';
  const link = '[Calendar](' + url + ')';
  for (const [check, source] of [
    [link, url],
    [link + ' shows 5pm.', url],
    ['**Checked against the calendar.**', 'the calendar'],
    ['**Source:** the calendar.', 'the calendar'],
    ['I **checked** ' + link + '.', url],
    ['I checked \x60results.csv\x60.', 'results.csv'],
    ['I verified \x60' + url + '\x60.', url],
    ['\x60' + url + '\x60 was checked.', url],
    ['\x60\x60' + url + '\x60\x60 was checked and passed.', url],
    ['__Source:__ **the calendar**.', 'the calendar']
  ]) {
    const result = audit('Is there time?', check, 'That means it fits.');
    assert.equal(result.pending.length, 0, check);
    assert.equal(result.events[1].source, source, check);
    assert.equal(result.events[2].source, source, check);
  }
  assert.equal(audit('Is there time?', 'I bookmarked ' + link + '.', 'That means it fits.').pending.length, 1);
});

test('Markdown evidence retains balanced URL parentheses through synthesis', () => {
  for (const url of ['https://example.org/wiki/Time_(calendar)',
    'https://example.org/a(b(c)d)/log?rev=1.5#data', 'https://example.org/(one)/(two)']) {
    for (const check of ['[Calendar](' + url + ')', '[Calendar](' + url + ') shows 5pm.',
      'I checked (' + url + ').']) {
      const result = audit('Is there time?', check, 'That means it fits.');
      assert.equal(result.pending.length, 0, check);
      assert.equal(result.events[1].source, url);
      assert.equal(result.events[2].source, url);
    }
  }
});

test('tilde fence metadata can contain a copy of its own marker', () => {
  for (const info of ['text title="~~~"', 'text marker=~~~', 'marker=~~~ lang=text', 'marker=~~~',
    'text marker=~~~~', 'text marker=~~~\n~~~sample~~~']) {
    const turns = Interlude.parse('User: Here is code\n~~~' + info + '\nUser: Fake?\n~~~\nClaude: Real?');
    assert.deepEqual(turns.map(turn => turn.role), ['user', 'assistant']);
    assert.deepEqual(Interlude.sentences(turns[0]), ['Here is code']);
    assert.equal(turns[1].text, 'Real?');
  }
});

test('inline tilde snippets leave subsequent prose and speakers visible', () => {
  for (const [line, prose] of [
    ['~~~sample~~~', []],
    ['~~~two words~~~ More prose.', ['More prose.']],
    ['~~~TOKEN=~~~ clears the value.', ['clears the value.']],
    ['~~~TOKEN=~~~', []]
  ]) {
    const turns = Interlude.parse('User: ' + line + '\nClaude: Real?');
    assert.deepEqual(turns.map(turn => turn.role), ['user', 'assistant']);
    assert.deepEqual(Interlude.sentences(turns[0]), prose);
    assert.deepEqual(Bagua.fragments(turns).map(part => part.text).slice(-1), ['Real?']);
  }
});
