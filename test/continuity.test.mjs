import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {formats, prompt, read, write} from '../src/exchange.mjs';

const example = JSON.parse(readFileSync('site/example.json', 'utf8'));
const assets = name => readFileSync('dist/site/' + name, 'utf8');

function workspace(t) {
  const {window} = new JSDOM(assets('index.html'), {
    runScripts: 'outside-only',
    url: 'https://example.org/interlude/'
  });
  t.after(() => window.close());
  window.HTMLCanvasElement.prototype.getContext = () => ({
    setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    bezierCurveTo() {}, fill() {}, arc() {},
    createLinearGradient: () => ({addColorStop() {}})
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.scrollTo = () => {};
  const scripts = Array.from(window.document.scripts, script => assets(script.getAttribute('src')));
  window.eval(scripts.join('\n'));
  const field = id => window.document.getElementById(id);
  const submit = id => field(id).onsubmit({preventDefault() {}});
  function ingest(text, action = 'new') {
    field(action).onclick();
    field('transcript').value = text;
    submit('ingest');
    assert.equal(field('problem').textContent, '');
    assert.equal(field('inputDialog').open, false);
  }
  function data(format = 'json') {
    field('format').value = format;
    field('raw').onclick();
    assert.ok(field('output').value, field('size').textContent);
    return field('output').value;
  }
  return {field, submit, ingest, data, packet: () => JSON.parse(data())};
}

test('goal prompts and receiving agents share the same contract', () => {
  for (const name of ['general', 'claude', 'deepseek', 'openai', 'gemini']) {
    assert.match(prompt(name), /"phase":"start"/);
    assert.match(prompt(name, example), /Complete four sessions/);
  }
  assert.match(prompt('claude', {...example, title: '</context>'}), /&lt;\/context&gt;/);
  assert.match(prompt('deepseek'), /EXAMPLE JSON OUTPUT/);
  assert.match(prompt('openai'), /## Completion criteria/);
  assert.ok(prompt('gemini', example).startsWith('CONTEXT'));
});

test('schema, portable value restrictions and legacy migration', () => {
  for (const invalid of [{goals: []}, {goals: [' ']}, {title: ''}, {phase: 'unknown'},
    {next_step: null}, {format: 'interlude/4'}, {extra: 3}, {history: [{}]},
    {signals: {words: 2 ** 54}}, {bagua: {events: [{date: new Date()}]}}]) {
    assert.throws(() => write({...example, ...invalid}, 'json'));
  }
  for (const format of ['interlude/1', 'interlude/2']) {
    const legacy = {format, title: 'Earlier round', summary: {goal: 'Complete the draft'}};
    const {packet} = read(JSON.stringify(legacy), 'json');
    assert.equal(packet.phase, 'resume');
    assert.deepEqual(packet.goals, ['Complete the draft']);
  }
});

for (const format of Object.keys(formats)) {
  test(format + ' preserves a kickoff, full audit, history and saved snapshot', t => {
    const {field, ingest, data, packet} = workspace(t);
    const start = {...example, goals: [...example.goals, '001', '☰', 'true', '1.1', '∑: a, b', '你好', 'Two\nlines']};
    ingest(write(start, format));
    assert.equal(field('format').value, format);
    assert.deepEqual(packet(), start);
    ingest('You: Is there time?\nDeepSeek: My calendar shows 4pm.\nGemini: That means the time works.\nYou: I will call.', 'round');
    field('full').checked = true;
    field('note').value = 'Check the next date.';
    const first = packet();
    assert.equal(first.phase, 'resume');
    assert.equal(first.signals.messages, 4);
    assert.equal(first.bagua.events.length, 4);
    assert.equal(first.history[0].phase, 'start');
    assert.deepEqual(first.goals, start.goals);
    ingest(data(format));
    assert.deepEqual(packet(), first);
    field('save').onclick();
    ingest('User: unrelated');
    field('library').onclick();
    field('saved').querySelector('button').onclick();
    assert.deepEqual(packet(), first);
    ingest('User: Another question?\nChatGPT: I am unsure.', 'round');
    const next = packet();
    assert.equal(next.history.length, 2);
    assert.equal(next.history[1].reflection.note, first.reflection.note);
    assert.deepEqual(next.history[1].bagua, first.bagua);
    assert.equal(next.history[1].history, undefined);
    ingest(data(format));
    assert.deepEqual(packet(), next);
  });
}

test('manual kickoff, editing, role import and sample audit export', t => {
  const {field, submit, ingest, data, packet} = workspace(t);
  field('full').checked = true;
  const sample = packet();
  assert.equal(sample.bagua.events.length, 11);
  for (const format of Object.keys(formats)) {
    ingest(data(format));
    assert.deepEqual(packet(), sample);
  }
  field('start').onclick();
  field('startGoals').value = 'First goal\nSecond goal';
  submit('manual');
  assert.deepEqual(packet().goals, ['First goal', 'Second goal']);
  assert.match(data('md'), /First goal/);
  field('goals').value = '';
  field('goals').oninput();
  assert.equal(field('copy').disabled, true);
  ingest(JSON.stringify({messages: [{role: 'user', content: 'I want to finish.', metadata: null}]}));
  field('edit').onclick();
  field('goal').value = 'Write the final page.';
  submit('revise');
  assert.deepEqual(packet().goals, ['Write the final page.']);
});

test('Pages and extension ship runtime dependencies and discovery files', () => {
  const {document} = new JSDOM(assets('index.html')).window;
  for (const element of document.querySelectorAll('[src], [href]')) {
    const file = element.getAttribute('href') || element.getAttribute('src');
    assert.ok(readFileSync('dist/site/' + file).length);
    if (!['interlude.zip', 'interlude-firefox.zip'].includes(file)) assert.ok(readFileSync('dist/extension/' + file).length);
  }
  assert.equal(assets('llm.txt'), assets('llms.txt'));
  const manifest = JSON.parse(readFileSync('dist/extension/manifest.json'));
  for (const file of [manifest.background.service_worker, ...Object.values(manifest.icons)]) {
    assert.ok(readFileSync('dist/extension/' + file).length);
  }
  const firefox = JSON.parse(readFileSync('dist/firefox/manifest.json'));
  assert.equal(firefox.version, manifest.version);
  assert.deepEqual(firefox.background.scripts, [manifest.background.service_worker]);
  assert.ok(firefox.browser_specific_settings.gecko.id);
  for (const file of [...firefox.background.scripts, ...Object.values(firefox.icons)]) {
    assert.ok(readFileSync('dist/firefox/' + file).length);
  }
  assert.ok(readFileSync('dist/site/interlude-firefox.zip').length);
});

test('saving a compact export keeps the full imported audit available', t => {
  const {field, ingest, data, packet} = workspace(t);
  field('full').checked = true;
  const original = packet();
  ingest(data());
  field('full').checked = false;
  field('goals').value = 'Update the goal';
  field('save').onclick();
  field('library').onclick();
  field('saved').querySelector('button').onclick();
  assert.equal(packet().bagua.events, undefined);
  assert.equal(field('full').parentElement.hidden, false);
  field('full').checked = true;
  assert.deepEqual(packet().bagua, original.bagua);
  assert.deepEqual(packet().goals, ['Update the goal']);
});

test('snapshot keys work when HTTP hosting lacks randomUUID', t => {
  const {field, ingest} = workspace(t);
  const {crypto} = field('save').ownerDocument.defaultView;
  crypto.randomUUID = undefined;
  field('save').onclick();
  ingest('You: A different conversation');
  field('save').onclick();
  field('library').onclick();
  assert.equal(field('saved').children.length, 2);
});

test('editing adjacent entries preserves embedded line breaks and literal escapes', t => {
  const {field, ingest, packet} = workspace(t);
  const items = ['First\nsecond', 'A\r\nB', 'literal\\ntext', 'Replace me'];
  ingest(JSON.stringify({...example, goals: items, constraints: items, success_criteria: items}));
  for (const key of ['goals', 'constraints', 'success_criteria']) {
    field(key).value = field(key).value.replace('Replace me', 'Updated\nAdded');
    assert.deepEqual(packet()[key], [...items.slice(0, 3), 'Updated', 'Added']);
  }
});

test('dialogue examples inside messages stay with their original speaker', t => {
  const {field, ingest, packet, submit} = workspace(t);
  const messages = [{role: 'assistant', content: 'Example:\nUser: I want a dog.\nClaude: OK.'},
    {role: 'user', content: 'I want a cat.'}];
  ingest(JSON.stringify(messages));
  assert.equal(packet().signals.messages, 2);
  assert.equal(packet().summary.goal, 'I want a cat.');
  field('save').onclick();
  field('library').onclick();
  field('saved').querySelector('button').onclick();
  assert.equal(packet().signals.messages, 2);
  field('view').onclick();
  field('transcript').value = field('transcript').value.replace('a cat', 'a rabbit');
  submit('ingest');
  assert.equal(packet().signals.messages, 2);
  assert.equal(packet().summary.goal, 'I want a rabbit.');
});

test('speaker-labelled transcripts take precedence over embedded packet examples', t => {
  const {ingest, packet} = workspace(t);
  for (const snippet of ['format = "interlude/3"', 'goals[1]: Example', 'format: interlude/3']) {
    ingest('**User:** I want to export.\nClaude: Example\n~~~\n' + snippet + '\n~~~');
    assert.equal(packet().signals.messages, 2);
  }
});

test('nested Markdown fences keep code out of the audit and preserve following prose', t => {
  const {ingest, packet} = workspace(t);
  for (const mark of ['~', '\x60']) {
    const outer = mark.repeat(4);
    const inner = mark.repeat(3);
    ingest(['User: Notes', outer + 'markdown', inner, 'User: Fake question?', inner,
      'More code?', outer, 'Real question?', 'Claude: Hello.'].join('\n'));
    assert.equal(packet().signals.messages, 2);
    assert.deepEqual(packet().summary.questions, ['Real question?']);
  }
});

test('summary revisions follow quoted goals unless the brief was separately customized', t => {
  const {field, ingest, packet, submit} = workspace(t);
  ingest('User: "I want a garden."');
  assert.deepEqual(packet().goals, ['"I want a garden."']);
  field('edit').onclick();
  field('goal').value = '"I want a greenhouse."';
  submit('revise');
  assert.deepEqual(packet().goals, ['"I want a greenhouse."']);
  field('goals').value = 'Keep this';
  field('edit').onclick();
  field('goal').value = 'Different goal';
  submit('revise');
  assert.deepEqual(packet().goals, ['Keep this']);
});

test('leading speaker-like comments do not turn a YAML packet into a transcript', t => {
  const {ingest, packet} = workspace(t);
  ingest('# User: kickoff notes\n# Notes\n---\n' + write(example, 'yaml'));
  assert.deepEqual(packet(), example);
  const {format, ...rest} = example;
  const reordered = {...rest, goals: ['Claude: Plan a trip\nUser: Go by train'], format};
  ingest('# User: kickoff notes\n' + write(reordered, 'yaml'));
  assert.deepEqual(packet(), reordered);
  ingest('# User: I want an example.\nClaude: Here it is.\n~~~yaml\n' + write(example, 'yaml') + '\n~~~');
  assert.equal(packet().signals.messages, 2);
});

test('an unfenced messages example in a Markdown reply stays in the transcript', t => {
  const {ingest, packet} = workspace(t);
  ingest('## User\nI want an example.\n## Claude\nHere is one.\nmessages:\n- role: user\n  content: Hi');
  assert.equal(packet().signals.messages, 2);
  assert.equal(packet().summary.goal, 'I want an example.');
});

test('commented packets keep validation errors in the open import dialog', t => {
  const {field, submit} = workspace(t);
  for (const format of ['yaml', 'toml']) {
    field('new').onclick();
    const content = '# User: plan\n' + formats[format].dump({...example, goals: []});
    field('transcript').value = content;
    submit('ingest');
    assert.match(field('problem').textContent, /goals.*schema/);
    assert.equal(field('inputDialog').open, true);
    assert.equal(field('transcript').value, content);
    field('inputDialog').close();
  }
});

test('ordinary format settings in headed dialogue are not packet declarations', t => {
  const {ingest, packet} = workspace(t);
  for (const setting of ['format = "markdown"', 'format = "json"',
    'format = "markdown"\nphase = "draft"\ngoals = ["Plan the week"]']) {
    ingest('# User: I want to write notes.\n# Claude: Try this setting.\n' + setting);
    assert.equal(packet().signals.messages, 2);
    assert.deepEqual(packet().goals, ['I want to write notes.']);
  }
});

test('Messages headings in pasted dialogue leave the real turns intact', t => {
  const {ingest, packet} = workspace(t);
  for (const heading of ['Messages:', 'messages:', '## Messages:']) {
    ingest(heading + '\n\nUser: I want to write notes.\nClaude: Start today.');
    assert.equal(packet().signals.messages, 2);
    assert.deepEqual(packet().goals, ['I want to write notes.']);
  }
  ingest('messages:\n  - role: user\n    content: I want to write notes.');
  assert.equal(packet().signals.messages, 1);
  ingest('# Messages:\n# User: I want to write notes.\n# Claude: Start today.');
  assert.equal(packet().signals.messages, 2);
  assert.deepEqual(packet().goals, ['I want to write notes.']);
});

test('Messages and speaker comments preserve the complete handoff in auto mode', t => {
  const {ingest, packet} = workspace(t);
  for (const format of ['yaml', 'toml']) {
    ingest('# Messages:\n# User: kickoff notes\n' + write(example, format));
    assert.deepEqual(packet(), example);
  }
});

test('all formats retain parentheses in the exported evidence URL', t => {
  const {ingest, data} = workspace(t);
  const url = 'https://example.org/wiki/Time_(calendar)?week=1';
  ingest('User: Is there time?\nClaude: [Calendar](' + url + ') shows 5pm. That means it fits.');
  for (const format of Object.keys(formats)) {
    const {packet} = read(data(format), format);
    assert.equal(packet.bagua.grounding[0].source, url);
  }
});

test('a mistyped handoff version leaves the active workspace intact', t => {
  const {field, ingest, packet, submit} = workspace(t);
  ingest('User: I want to keep this unsaved goal.');
  const original = packet();
  for (const format of ['toml', 'yaml']) {
    field('new').onclick();
    const content = '# User: plan\n' + formats[format].dump({...example, format: 'interlude-3'});
    field('transcript').value = content;
    submit('ingest');
    assert.match(field('problem').textContent, /format.*schema/);
    assert.equal(field('inputDialog').open, true);
    assert.equal(field('transcript').value, content);
    field('inputDialog').close();
    assert.deepEqual(packet(), original);
  }
});

test('Markdown speaker headings and bullets keep fenced examples in the transcript', t => {
  const {ingest, packet} = workspace(t);
  for (const opening of ['- I want an example.', 'Notes: I want an example.']) {
    ingest(['## User', opening, '~~~yaml', 'messages:', '- role: user',
      '  content: Fake question?', '~~~', 'Real question?', '## Claude', 'Hello.'].join('\n'));
    assert.equal(packet().signals.messages, 2);
    assert.deepEqual(packet().summary.questions, ['Real question?']);
  }
});
