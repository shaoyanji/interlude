const sample = `You: I want to build a daily writing habit that fits around my full-time job without turning writing into a chore.

Claude: Think of the last few days when you had some quiet time to yourself. Start with a routine you already have, like making the first coffee of the day.

You: Is there enough time to write before work?

Claude: Check the past week against your calendar, including how much time you usually need to get out the door.

You: My calendar shows a free half hour between coffee and the train on four weekdays.

Claude: That means a fifteen-minute session would leave you a buffer for the commute. The safest option is to set a timer and keep the notebook within reach.

You: My final decision is to use mornings for writing. I’ll write for 15 minutes after my first coffee.

Claude: A notebook can make it easier to pick up the thread from the previous day. Try leaving a few words at the bottom of each page to start the next one.

You: I’ll keep a paper notebook on the kitchen table. Should I measure progress by word count or time spent?

Claude: Look back at your last few entries and compare the days that felt productive with the number of words you wrote.

You: My journal shows that two of my favorite sessions were also the shortest.

Claude: That suggests time spent is a better starting point than a word count. You can always adjust it once the routine feels familiar.

You: I’ll track minutes written instead of a daily word count. How should I restart the routine after missing a few days?

Claude: Try a five-minute session at your usual time and build back up when it feels easy. Leave the missed minutes behind.`;

const $ = id => document.getElementById(id);
const icons = {
  library: 'M4 4v16M9 4v16M14 5l5-1 3 15-5 1z',
  save: 'M6 3h12v18l-6-4-6 4z',
  bagua: 'M8 2h8l6 6v8l-6 6H8l-6-6V8zM9 9h6m-6 3h6m-6 3h6',
  lock: 'M6 10h12q2 0 2 2v8H4v-8q0-2 2-2M7 10V7a5 5 0 0 1 10 0v3M12 14v2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.01',
  plus: 'M12 4v16M4 12h16',
  arrow: 'M5 19 19 5M6 5h13v13',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  edit: 'M15 5l4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
  copy: 'M8 8h13v13H8zM4 16H3V3h13v1',
  download: 'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
  pulse: 'M2 12h5L10 3l4 18 3-9h5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.1',
  sun: 'M2 18h20M5 21h14M6 15a6 6 0 0 1 12 0M12 2v3M2 14h1M21 14h1M3 6l2 2M21 6l-2 2',
  goal: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.1',
  decisions: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
  chat: 'M21 11a9 9 0 0 1-13 8l-6 2 2-6A9 9 0 1 1 21 11zM8 11h8'
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', icons[name]);
  svg.append(path);
  return svg;
}

for (const i of document.querySelectorAll('[data-icon]')) i.replaceWith(icon(i.dataset.icon));

function element(type, text) {
  const el = document.createElement(type);
  el.textContent = text;
  return el;
}

const fields = [
  ['goal', 'Your goal', 'goal'],
  ['opening', 'Opening excerpt', 'book'],
  ['decisions', 'Key decisions', 'decisions'],
  ['proposed', 'Proposed actions to check', 'pulse'],
  ['questions', 'Questions to revisit', 'help'],
  ['latest_user_excerpt', 'Latest user excerpt', 'book'],
  ['assistant_excerpt', 'Assistant excerpt', 'chat']
];
let result;
let title;
let original;
let isSample;
let inputMode;
let imported = null;
let plan = {};
let wrapped = false;
const planFields = ['goals', 'constraints', 'success_criteria', 'next_step'];
let toastTimer;
let parts;
let changes;
let audit;
let page;
let selectedPart;
let editedFields;
const roles = {user: 'You', assistant: 'Assistant', unknown: 'Unlabeled'};

function notify(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  toastTimer = setTimeout(() => $('toast').textContent = '', 3000);
}

function renderSummary() {
  $('title').textContent = title;
  $('summary').replaceChildren();
  for (const [key, label, symbol] of fields) {
    const value = result.summary[key];
    if (!value.length) continue;
    const section = document.createElement('section');
    const heading = element('h3', label);
    heading.prepend(icon(symbol));
    section.append(heading);
    if (Array.isArray(value)) {
      const list = document.createElement('ul');
      for (const line of value) list.append(element('li', line));
      section.append(list);
    } else section.append(element('p', value));
    $('summary').append(section);
  }
  if (!$('summary').childElementCount) $('summary').append(element('p', 'Choose Edit to add your own summary.'));
  updateOutput();
}

function drawPlot() {
  const plot = $('plot');
  const series = result.series;
  $('axis').hidden = !series.length;
  plot.replaceChildren();
  if (!series.length) {
    plot.textContent = 'Add more than 32 words to see the trend.';
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 210;
  const ctx = canvas.getContext('2d');
  const min = Math.min(...series.map(p => p.bits));
  const max = Math.max(...series.map(p => p.bits));
  $('range').textContent = '32 words · ' + min.toFixed(2) + '–' + max.toFixed(2) + ' bits/word';
  const range = Math.max(max - min, 0.4);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '32-word windows, from ' + min + ' to ' + max + ' bits per word');
  const points = series.map(({bits}, index) => ({
    x: 14 + 972 * index / (series.length - 1),
    y: 104 - (bits - (max + min)/2) / range * 168
  }));
  ctx.strokeStyle = '#274044';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 10]);
  for (const y of [20, 104, 188]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1000, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    const dx = (b.x - a.x) * 0.38;
    ctx.bezierCurveTo(a.x+dx, a.y, b.x-dx, b.y, b.x, b.y);
  }
  ctx.strokeStyle = '#83e2c6';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.lineTo(986, 210);
  ctx.lineTo(14, 210);
  const fill = ctx.createLinearGradient(0, 0, 0, 210);
  fill.addColorStop(0, '#61e5c56b');
  fill.addColorStop(1, '#61e5c505');
  ctx.fillStyle = fill;
  ctx.fill();
  const end = points.at(-1);
  ctx.beginPath();
  ctx.arc(end.x, end.y, 9, 0, 2*Math.PI);
  ctx.fillStyle = '#83e2c6';
  ctx.fill();
  canvas.onmousemove = event => {
    const pos = Math.round(event.offsetX / canvas.clientWidth * (series.length-1));
    const point = series[pos];
    if (point) canvas.title = 'Words ' + (point.start+1) + '–' + (point.start+32) + ' · ' + point.bits + ' bits/word';
  };
  plot.append(canvas);
}

function renderSignals() {
  const metrics = result.metrics;
  const flow = result.intents.filter((value, i, all) => value !== all[i-1]);
  $('intent').textContent = metrics.latest_intent;
  $('flow').textContent = flow.length > 1 ? flow.slice(-3).join('  →  ') : 'Estimated from your messages';
  $('flow').title = result.intents.join(' → ');
  $('entropy').textContent = metrics.words ? metrics.shannon_bits_per_word.toFixed(2) : '—';
  drawPlot();
  $('share').replaceChildren();
  $('roles').replaceChildren();
  for (const [role, count] of Object.entries(metrics.words_by_role)) {
    if (!count) continue;
    const chunk = document.createElement('div');
    chunk.className = role;
    chunk.style.flexGrow = count;
    $('share').append(chunk);
    const name = {user: 'You', assistant: 'Assistant', unknown: 'Unlabeled'}[role];
    const legend = element('span', name + ' ' + Math.round(100 * count / metrics.words) + '%');
    legend.className = role;
    legend.title = count + ' words';
    $('roles').append(legend);
  }
  if (!metrics.words) $('roles').textContent = 'No words detected';

}

function load(text, name, demo = false, saved = null) {
  result = Interlude.analyze(text);
  imported = null;
  document.body.classList.remove('brief');
  setPlan(saved?.plan || {goals: result.summary.goal ? [result.summary.goal] : []});
  original = text;
  title = name.trim() || 'Conversation review';
  isSample = demo;
  const {messages, words} = result.metrics;
  $('counts').textContent = messages + (messages === 1 ? ' message' : ' messages') + '   ·   ' + words.toLocaleString() + (words === 1 ? ' word' : ' words');
  $('source').textContent = demo ? 'Sample conversation' : 'Conversation review';
  if (title === 'Conversation review') $('source').textContent = 'Your conversation';
  $('warning').hidden = !result.turns.some(t => t.role === 'unknown');
  $('warning').textContent = 'Some text has no speaker. In Transcript, choose Edit text and add You: and Claude: labels.';
  $('note').value = saved?.note || '';
  changes = saved?.changes || {};
  editedFields = new Set(saved?.editedFields || []);
  result.summary.proposed = [];
  if (saved) Object.assign(result.summary, saved.summary);
  parts = Bagua.fragments(result.turns);
  $('query').value = $('speaker').value = $('glyph').value = $('state').value = '';
  $('full').checked = saved?.full || false;
  $('full').parentElement.hidden = false;
  refreshAudit();
  renderSignals();
  show('reflection');
}

function inputDialog(mode) {
  inputMode = mode;
  $('inputTitle').textContent = {new: 'New conversation', edit: 'Edit transcript', next: 'Add next round'}[mode];
  $('name').value = mode === 'new' ? '' : title;
  if (mode === 'edit' && Array.isArray(original)) {
    $('inputFormat').value = 'json';
    $('transcript').value = JSON.stringify(original, null, 2);
  } else {
    $('inputFormat').value = mode === 'edit' ? 'text' : 'auto';
    $('transcript').value = mode === 'edit' ? original : '';
  }
  $('problem').textContent = '';
  $('replace').textContent = {
    new: 'Opening a conversation replaces unsaved work.',
    edit: 'Reanalysis resets annotations and summary edits. Your note and goals carry over.',
    next: 'Paste the new round only. Previous decisions, questions and evidence will travel in history.'
  }[mode];
  $('inputDialog').showModal();
  $('inputDialog').scrollTop = 0;
}

$('ingest').onsubmit = event => {
  event.preventDefault();
  try {
    const content = $('transcript').value.trim();
    const {format, packet, text} = readInput(content, $('inputFormat').value);
    if (packet) {
      if (inputMode !== 'new') throw new Error('Choose New conversation to open a packet. This view takes a transcript.');
      loadPacket(packet, format);
    } else {
      if (!Interlude.parse(text).length) throw new Error('Include at least one message with text.');
      let keep = null;
      if (inputMode === 'next') keep = {plan: Exchange.advance(currentPacket())};
      if (inputMode === 'edit') keep = {plan: getPlan(), note: $('note').value};
      load(text, $('name').value, inputMode === 'edit' && isSample && text === original, keep);
    }
    $('inputDialog').close();
    window.scrollTo(0, 0);
  } catch (error) {
    $('problem').textContent = error.message.slice(0, 250);
  }
};
$('inputDialog').onclose = () => $('ingest').reset();
$('new').onclick = () => inputDialog('new');
$('view').onclick = () => inputDialog('edit');
$('round').onclick = () => inputDialog('next');
$('note').oninput = () => { if (page === 'export') updateOutput(); };
$('protocol').onclick = $('help').onclick = $('definitions').onclick = () => $('about').showModal();
for (const btn of document.querySelectorAll('.close')) btn.onclick = () => btn.closest('dialog').close();

$('edit').onclick = () => {
  $('revisedTitle').value = title;
  $('fields').replaceChildren();
  for (const [key, label] of fields) {
    const input = document.createElement('textarea');
    input.id = key;
    input.rows = 3;
    input.spellcheck = false;
    const value = result.summary[key];
    input.value = Array.isArray(value) ? value.join('\n') : value;
    const caption = element('label', label);
    caption.htmlFor = key;
    $('fields').append(caption, input);
  }
  $('editor').showModal();
};
$('revise').onsubmit = event => {
  event.preventDefault();
  const previousGoal = result.summary.goal;
  title = $('revisedTitle').value.trim() || title;
  for (const [key] of fields) {
    const value = $(key).value.trim();
    const current = result.summary[key];
    if (value !== (Array.isArray(current) ? current.join('\n') : current)) editedFields.add(key);
    result.summary[key] = Array.isArray(result.summary[key]) ? value.split('\n').map(line => line.trim()).filter(Boolean) : value;
  }
  const goals = getPlan().goals;
  const linked = previousGoal ? goals.length === 1 && goals[0] === previousGoal : !goals.length;
  if (result.summary.goal !== previousGoal && !plan.history && linked) {
    plan.goals = result.summary.goal ? [result.summary.goal] : [];
    $('goals').value = planText(plan.goals);
  }
  renderSummary();
  $('editor').close();
};
$('editor').onclose = () => {
  $('fields').replaceChildren();
  $('revisedTitle').value = '';
};
$('copy').onclick = async () => {
  if (!updateOutput()) return;
  try {
    await navigator.clipboard.writeText($('output').value);
    notify('Handoff copied');
  } catch {
    show('export');
    $('output').select();
    notify('Handoff selected. Press Ctrl+C or ⌘C to copy.');
  }
};
$('download').onclick = () => {
  if (!updateOutput()) return;
  const link = document.createElement('a');
  link.download = wrapped ? 'interlude-prompt.txt' : 'interlude.' + $('format').value;
  link.href = URL.createObjectURL(new Blob([$('output').value], {type: wrapped ? 'text/plain' : 'application/' + $('format').value}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};

function action(label, run, style = 'quiet') {
  const button = element('button', label);
  button.type = 'button';
  button.className = style;
  button.onclick = run;
  return button;
}

function show(name) {
  page = name;
  $('plan').hidden = name !== 'export';
  document.body.classList.toggle('handoff', name === 'export');
  if (name !== 'export' && wrapped) {
    wrapped = false;
    updateOutput();
  }
  for (const tab of document.querySelectorAll('.tab')) {
    const active = tab.dataset.view === name;
    tab.setAttribute('aria-pressed', active);
    $(tab.dataset.view).hidden = !active;
  }
  if (name === 'audit') renderTrace();
  if (name === 'trans') renderTranscript();
  if (name === 'export') updateOutput();
}

function openAudit(glyph = '', status = '') {
  $('glyph').value = glyph;
  $('state').value = status;
  show('audit');
  if ($('audit').getBoundingClientRect().top < 0 || window.innerWidth < 900) {
    document.querySelector('.toolbar').scrollIntoView();
  }
}

for (const tab of document.querySelectorAll('.tab')) {
  tab.onclick = () => tab.dataset.view === 'audit' ? openAudit() : show(tab.dataset.view);
}
$('inspect').onclick = () => openAudit();

function trigram(glyph) {
  const sign = element('span', '');
  sign.className = 'sign';
  sign.setAttribute('aria-label', glyph);
  for (const bit of Bagua.modes[glyph][0].split('').reverse()) {
    const line = element('i', '');
    if (bit === '0') line.className = 'broken';
    sign.append(line);
  }
  return sign;
}

function compass() {
  $('mode').textContent = audit.mode === 'yin' ? 'Yin' : 'Yang';
  $('orientation').textContent = audit.mode === 'yin' ? 'Exploring' : 'Acting';
  $('wheel').querySelectorAll('button').forEach(b => b.remove());
  const last = audit.events.at(-1);
  Object.entries(Bagua.modes).forEach(([glyph, [bits, label, description]], i) => {
    const count = audit.events.filter(e => e.glyph === glyph).length;
    const button = action('', () => openAudit(glyph), 'sector');
    button.style.setProperty('--angle', i * 45 + 'deg');
    button.classList.toggle('active', glyph === last?.glyph);
    button.classList.toggle('used', Boolean(count));
    button.append(trigram(glyph));
    const caption = glyph + ' ' + label + ' · ' + bits + ' · ' + count + ' in audit';
    button.title = caption + '. ' + description;
    button.setAttribute('aria-label', caption);
    button.onfocus = button.onmouseenter = () => $('hint').textContent = caption;
    button.onblur = button.onmouseleave = hint;
    $('wheel').append(button);
  });
  function hint() {
    $('hint').textContent = last ? Bagua.format(last).split(' — ')[0] : 'Choose a trigram to explore the audit.';
  }
  hint();
  $('stats').replaceChildren();
  const stats = [
    [audit.pending.length, 'Open question', '', 'open'],
    [audit.events.filter(e => e.glyph === '☲' && e.status === 'accepted').length, 'Inference', '☲', 'accepted'],
    [audit.events.filter(e => e.glyph === '☳' && e.status === 'accepted').length, 'Commitment', '☳', 'accepted'],
    [audit.events.filter(e => e.status === 'blocked').length, 'Blocked move', '', 'blocked']
  ];
  for (const [count, label, glyph, status] of stats) {
    const button = action('', () => openAudit(glyph, status), 'stat');
    button.append(element('strong', count), element('span', label + (count === 1 ? '' : 's')));
    $('stats').append(button);
  }
}

function refreshAudit() {
  audit = Bagua.audit(parts, changes);
  // Summarize the gated audit. Keep manually edited brief fields intact on recalculation.
  const userActions = audit.events.filter(e => e.glyph === '☳' && result.turns[e.turn-1].role === 'user');
  const groups = {
    decisions: userActions.filter(e => e.status === 'accepted'),
    proposed: userActions.filter(e => e.status === 'blocked'),
    questions: audit.pending.filter(q => result.turns[q.turn-1].role !== 'assistant')
  };
  for (const [key, items] of Object.entries(groups)) {
    if (!editedFields.has(key)) {
      result.summary[key] = [...new Set(items.map(item => item.text))].slice(-4);
    }
  }
  $('prompt').textContent = audit.events.length ? audit.next : result.prompt;
  compass();
  renderSummary();
  if (page === 'audit') renderTrace();
  if (page === 'trans') renderTranscript();
}

// Keep large transcripts responsive by rendering only the first page of matches.
function list(target, matches, draw, empty) {
  target.replaceChildren();
  if (!matches.length) target.append(element('p', empty));
  let cursor = 0;
  function more() {
    const next = matches.slice(cursor, cursor + 50);
    for (const item of next) target.append(draw(item));
    cursor += next.length;
    if (cursor < matches.length) {
      const button = action('Show more · ' + (matches.length-cursor) + ' left', () => {
        button.remove();
        more();
      });
      target.append(button);
    }
  }
  more();
}

function renderTrace() {
  $('rhythms').replaceChildren();
  const counts = new Map();
  for (const rhythm of audit.rhythms) {
    const name = rhythm.path + ' ' + rhythm.name.replace('_', ' ') + (rhythm.complete ? '' : ' · blocked');
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  for (const [name, count] of counts) $('rhythms').append(element('span', name + (count > 1 ? ' ×' + count : '')));
  const open = new Set(audit.pending.map(item => item.id));
  const resolved = new Set(audit.events.map(e => e.resolves).filter(Boolean));
  const status = e => {
    if (e.glyph !== '☵' || e.status === 'blocked') return e.status;
    if (open.has(e.id)) return 'open';
    return resolved.has(e.id) ? 'resolved' : 'retired';
  };
  const matches = audit.events.filter(e =>
    (!$('glyph').value || $('glyph').value === e.glyph) && (!$('state').value || $('state').value === status(e)));
  const empty = $('glyph').value === '☷' ? '☷ appears only in the exported transmission metadata.' :
    'No matching annotations. Choose Annotate on a transcript message to add one.';
  list($('trace'), matches, e => {
    const card = document.createElement('article');
    const row = element('div', '');
    row.className = 'inline';
    const badge = element('span', status(e));
    badge.className = 'badge ' + status(e);
    row.append(element('small', roles[result.turns[e.turn-1].role] + ' · ' + e.id), badge,
      action('Review', () => review(e.turn, e.id)));
    const text = element('p', '');
    text.append(element('b', e.glyph + ' [' + e.subtitle + ']'), ' — ' + e.text);
    card.append(row, text);
    const links = [e.source && 'Source · ' + e.source, e.question && 'Question ' + e.question,
      e.from && 'From ' + e.from, e.resolves && 'Addresses ' + e.resolves, e.stops && 'Retires ' + e.stops,
      e.recurrence && 'Recurrence ' + e.recurrence, e.reason, e.manual && 'Edited'].filter(Boolean);
    if (links.length) card.append(element('small', links.join('   /   ')));
    return card;
  }, empty);
}

function renderTranscript() {
  const query = $('query').value.toLowerCase().trim();
  const filter = $('speaker').value;
  const matches = result.turns.map((turn, i) => ({...turn, n:i+1}))
    .filter(turn => (!filter || turn.role === filter) && turn.text.toLowerCase().includes(query));
  const annotated = new Set(parts.map(part => part.turn));
  list($('messages'), matches, turn => {
    const card = document.createElement('article');
    const row = element('div', '');
    row.className = 'inline';
    row.append(element('b', roles[turn.role] + ' · ' + turn.n));
    if (annotated.has(turn.n)) row.append(action('Annotate', () => review(turn.n)));
    card.append(row, element('p', turn.text));
    return card;
  }, 'No messages match this search.');
}

function review(turn, id) {
  const choices = parts.filter(part => part.turn === turn);
  $('fragment').replaceChildren(...choices.map(part => new Option(part.id + '  ' + part.text.slice(0, 64), part.id)));
  if (id) $('fragment').value = id;
  $('fragment').onchange = () => {
    selectedPart = choices.find(part => part.id === $('fragment').value);
    const edit = changes[selectedPart.id];
    $('quotation').textContent = selectedPart.text;
    $('override').value = edit?.glyph ?? 'auto';
    $('override').options[0].textContent = 'Automatic · ' + (selectedPart.guess || 'Unclassified');
    $('reference').value = edit?.source || '';
    const before = Bagua.audit(parts.slice(0, parts.indexOf(selectedPart)), changes);
    $('target').replaceChildren(new Option('Most recent open question', ''));
    for (const q of before.pending) $('target').add(new Option(q.id + '  ' + q.text, q.id));
    if (edit?.target && before.pending.some(q => q.id === edit.target)) $('target').value = edit.target;
    $('override').onchange();
  };
  $('fragment').onchange();
  $('correct').showModal();
}

$('override').onchange = () => {
  const g = $('override').value === 'auto' ? selectedPart.guess : $('override').value;
  $('rule').textContent = Bagua.modes[g]?.[2] || 'This passage will be skipped.';
  $('sourceBox').hidden = !['☱','☲'].includes(g);
  $('targetBox').hidden = $('target').length < 2 || !['☱','☲','☴','☶'].includes(g);
};
$('classify').onsubmit = event => {
  event.preventDefault();
  const id = selectedPart.id;
  const glyph = $('override').value;
  const source = $('sourceBox').hidden ? '' : $('reference').value.trim();
  const target = $('targetBox').hidden ? '' : $('target').value;
  if (glyph === 'auto' && !source && !target) delete changes[id];
  else changes[id] = {glyph: glyph === 'auto' ? selectedPart.guess : glyph, source, target};
  refreshAudit();
  $('correct').close();
  notify('Audit recalculated');
};
$('glyph').onchange = $('state').onchange = renderTrace;
$('query').oninput = $('speaker').onchange = renderTranscript;

for (const [glyph, [bits, label, description]] of Object.entries(Bagua.modes)) {
  const name = glyph + '  ' + label;
  $('glyph').add(new Option(name, glyph));
  if (glyph !== '☷') $('override').add(new Option(name, glyph));
  const rule = element('p', '');
  rule.append(element('b', name + ' · ' + bits + '   '), description);
  $('legend').append(rule);
}
for (const [name, path] of Object.entries(Bagua.patterns)) {
  $('patterns').append(element('span', path + ' ' + name.replace('_',' ')));
}

function currentPacket() {
  if (imported) {
    const packet = {...imported, ...getPlan()};
    if (!$('full').checked && packet.bagua) {
      const {events, sequences, ...brief} = packet.bagua;
      packet.bagua = brief;
    }
    return Exchange.check(packet);
  }
  const packet = Interlude.handoff(result, title, $('note').value);
  Object.assign(packet, getPlan(), {format: 'interlude/3', phase: 'resume'});
  packet.reflection.prompt = $('prompt').textContent;
  const blocked = audit.events.filter(e => e.status === 'blocked');
  const full = $('full').checked;
  packet.bagua = {
    protocol: 'trigram_mode_protocol/1.9i',
    mode: audit.mode,
    halted: audit.halted,
    open_questions: audit.pending,
    blocked_count: blocked.length,
    recent_blocks: blocked.slice(-3).map(e => ({id: e.id, reason: e.reason})),
    rhythms: [...new Set(audit.rhythms.filter(r => r.complete).map(r => r.name))],
    grounding: audit.events.filter(e => e.glyph === '☲' && e.status === 'accepted').slice(-3)
      .map(e => ({id: e.id, source: e.source, inference: e.text, resolves: e.resolves}))
  };
  if (full) {
    packet.bagua.events = audit.events;
    packet.bagua.sequences = audit.rhythms;
  }
  packet.transmission = {end: '☷', binary: '000'};
  // Remove absent optional links before passing to TOML and the validator.
  return Exchange.check(JSON.parse(JSON.stringify(packet)));
}

// Keep each imported item on one editor line, including embedded newlines.
function planLine(item) {
  return /[\r\n]|^["\s]|\s$/.test(item) ? JSON.stringify(item) : item;
}

function planText(value) {
  return Array.isArray(value) ? value.map(planLine).join('\n') : value || '';
}

function setPlan(data) {
  plan = data;
  wrapped = false;
  for (const key of planFields) {
    $(key).value = planText(data[key]);
  }
}

function lines(text) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function getPlan() {
  const draft = {...plan};
  for (const key of planFields) {
    const original = plan[key];
    const current = $(key).value;
    if (current === planText(original).replace(/\r\n?/g, '\n')) continue;
    if (key === 'next_step') {
      draft[key] = current;
      continue;
    }
    const originals = new Map((original || []).map(item => [planLine(item), item]));
    draft[key] = lines(current).map(line => originals.get(line) ?? line);
  }
  return draft;
}

function loadPacket(packet, format = 'json', full = true) {
  imported = Exchange.check(packet);
  title = packet.title;
  isSample = false;
  setPlan(Object.fromEntries(planFields.filter(key => key in packet).map(key => [key,packet[key]])));
  document.body.classList.add('brief');
  $('title').textContent = title;
  $('source').textContent = packet.phase === 'start' ? 'Conversation kickoff' : 'Imported handoff';
  $('warning').hidden = true;
  const hasAudit = Boolean(packet.bagua?.events || packet.bagua?.sequences);
  $('full').checked = hasAudit && full;
  $('full').parentElement.hidden = !hasAudit;
  $('format').value = format;
  show('export');
}

function updateOutput() {
  const mode = $('format').value;
  const label = mode === 'md' ? 'Markdown' : mode.toUpperCase();
  $('copyLabel').textContent = wrapped ? 'Copy prompt' : 'Copy ' + label;
  $('copy').setAttribute('aria-label', $('copyLabel').textContent);
  $('raw').setAttribute('aria-pressed', !wrapped);
  $('wrapped').setAttribute('aria-pressed', wrapped);
  $('format').disabled = wrapped;
  $('profileInfo').textContent = Exchange.profiles[$('profile').value];
  let valid = false;
  try {
    const packet = currentPacket();
    if (imported) {
      const count = packet.goals.length;
      $('counts').textContent = count + (count === 1 ? ' goal' : ' goals') + '   ·   Interlude 3';
    }
    let output;
    if (wrapped) output = Exchange.prompt($('profile').value, packet);
    else if (mode === 'md') output = markdown(packet);
    else output = Exchange.write(packet, mode);
    $('output').value = output;
    const rounds = packet.history?.length || 0;
    $('size').textContent = new Blob([output]).size.toLocaleString() + ' bytes' +
      (rounds ? ' · ' + rounds + ' earlier round' + (rounds === 1 ? '' : 's') : '');
    valid = true;
  } catch (error) {
    $('output').value = '';
    $('size').textContent = error.message;
  }
  $('size').classList.toggle('error', !valid);
  for (const id of ['copy','download','round','sendPrompt','save']) $(id).disabled = !valid;
  return valid;
}

function markdown(packet) {
  const {summary = {}, bagua = {}, reflection = {}, signals} = packet;
  const lines = ['# ' + packet.title];
  for (const key of planFields) {
    const value = packet[key];
    if (value?.length) lines.push('## ' + $(key).labels[0].textContent, Array.isArray(value) ? value.map(s => '- ' + s).join('\n') : value);
  }
  for (const [key, label] of fields) {
    if (!summary[key]) continue;
    lines.push('## ' + label, Array.isArray(summary[key]) ? summary[key].map(s => '- ' + s).join('\n') : summary[key]);
  }
  if (reflection.prompt || reflection.note) lines.push('## Before resuming', reflection.prompt, reflection.note);
  if (signals?.words !== undefined) lines.push('## Signals', signals.words + ' words · ' + signals.shannon_bits_per_word + ' bits/word · ' + signals.latest_intent);
  if (bagua.mode) lines.push('## BAGUA 1.9i', bagua.mode + (bagua.halted ? ' · halted' : '') + ' · ' + bagua.blocked_count + ' blocked');
  for (const q of bagua.open_questions || []) lines.push('Open ' + q.id + ' — ' + q.text);
  for (const item of bagua.grounding || []) lines.push(item.id + ' — ' + item.inference + ' (' + item.source + ')');
  if (bagua.events) {
    lines.push('## Audit');
    for (const e of bagua.events) {
      lines.push(Bagua.format(e) + '\n\n' + [e.id, e.status, e.source, e.reason].filter(Boolean).join(' · '));
    }
  }
  for (const round of packet.history || []) lines.push('## Earlier round', markdown(round));
  if (packet.transmission) lines.push('---\n\n' + packet.transmission.end);
  return lines.filter(Boolean).join('\n\n');
}
$('format').onchange = $('full').onchange = updateOutput;

function importMessages(data) {
  const messages = data.chat_messages || data.messages || data;
  if (!Array.isArray(messages) || !messages.length) throw new Error('Expected a message array.');
  return messages.map(item => {
    const content = item.text || item.content;
    const role = item.sender || item.role;
    const body = Array.isArray(content) ? content.map(chunk => chunk.text).filter(Boolean).join('\n') : content;
    if (typeof body !== 'string' || !body.trim() || !/^(human|user|assistant|claude|you|me|chatgpt|deepseek|gemini)$/i.test(role)) {
      throw new Error('Each message needs a speaker and text.');
    }
    return {role: Interlude.speaker(role), text: body.trim()};
  });
}

$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (!$('inputDialog').open || $('file').files[0] !== file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    $('inputFormat').value = ext === 'yml' ? 'yaml' : Object.hasOwn(Exchange.formats, ext) ? ext : 'text';
    $('transcript').value = text;
    if (!$('name').value) $('name').value = file.name.replace(/\.[^.]+$/, '').slice(0,90);
    $('problem').textContent = '';
  } catch {
    $('problem').textContent = 'Unable to read the selected file.';
  } finally {
    $('file').value = '';
  }
};

const prefix = 'interlude.v2.';
$('save').onclick = () => {
  try {
    const savedAt = new Date().toISOString();
    const full = $('full').checked;
    const snapshot = imported
      ? {title, packet: Exchange.check({...imported, ...getPlan()}), full, savedAt}
      : {title, original, plan: getPlan(), full, summary: result.summary, editedFields: [...editedFields],
         changes, note: $('note').value, demo: isSample, savedAt};
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    localStorage.setItem(prefix + id, JSON.stringify(snapshot));
    notify('Snapshot saved to your local library');
  } catch {
    notify('Local storage unavailable or full. Download the handoff to keep it.');
  }
};
$('library').onclick = () => {
  try {
    const items = Object.keys(localStorage).filter(key => key.startsWith(prefix))
      .map(key => ({key, entry: JSON.parse(localStorage.getItem(key))}))
      .sort((a,b) => b.entry.savedAt.localeCompare(a.entry.savedAt));
    $('saved').replaceChildren();
    if (!items.length) $('saved').textContent = 'Use Save under the conversation title to keep a snapshot here.';
    for (const {key, entry} of items) {
      const row = element('div', '');
      row.className = 'inline';
      const open = action(entry.title, () => {
        if (entry.packet) loadPacket(entry.packet, 'json', entry.full);
        else load(entry.original, entry.title, entry.demo, entry);
        $('collection').close();
        window.scrollTo(0,0);
      });
      const remove = action('Delete', () => {
        if (!confirm('Delete this local snapshot?')) return;
        localStorage.removeItem(key);
        row.remove();
        if (!$('saved').children.length) $('saved').textContent = 'Your library is empty.';
      });
      row.append(open, element('small', new Date(entry.savedAt).toLocaleString()), remove);
      $('saved').append(row);
    }
    $('collection').showModal();
  } catch {
    notify('Unable to open local storage in this browser.');
  }
};

function readInput(content, choice) {
  if (choice === 'auto') {
    const dialogue = content.replace(/^(?:#{1,6}\s+)?messages:[ \t]*\r?\n\s*/i, '');
    // A Markdown speaker heading can also be a YAML or TOML comment.
    if (dialogue !== content && Interlude.startsWithSpeaker(dialogue)) content = dialogue;
  }
  const format = choice === 'auto' ? detect(content) : choice;
  if (format === 'text') return {text: content};
  const allowTranscript = choice === 'auto' && content.startsWith('#') && Interlude.startsWithSpeaker(content);
  const parsed = Exchange.read(content, format, {allowTranscript});
  if (!parsed) return {text: content};
  return parsed.packet ? {packet: parsed.packet, format} : {text: importMessages(parsed.messages)};
}

function detect(text) {
  if (!text.startsWith('#') && Interlude.startsWithSpeaker(text)) return 'text';
  if (/^(?:\{|\[\s*(?:\{|\]))/.test(text)) return 'json';
  if (/^(?:\[\[(?:messages|chat_messages)\]\]|(?:format|messages|chat_messages)\s*=)/m.test(text)) return 'toml';
  if (/^(?:goals|history|messages|chat_messages)?\[\d+\]/m.test(text)) return 'toon';
  if (/^(?:format:\s*['"]?interlude|(?:messages|chat_messages):|- (?:role|sender):)/im.test(text)) return 'yaml';
  return 'text';
}

const names = {general:'Any agent', claude:'Claude', deepseek:'DeepSeek', openai:'OpenAI reasoning', gemini:'Gemini'};
for (const select of document.querySelectorAll('.profiles')) {
  for (const [key,name] of Object.entries(names)) select.add(new Option(name, key));
}
$('start').onclick = () => {
  $('starterProfile').value = $('profile').value;
  $('starterProfile').onchange();
  $('kickoff').showModal();
};
$('starterProfile').onchange = () => {
  $('starterPrompt').value = Exchange.prompt($('starterProfile').value);
};
$('askAgent').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('starterPrompt').value);
    $('askAgent').textContent = 'Copied';
    setTimeout(() => $('askAgent').textContent = 'Copy goal prompt', 1800);
  } catch {
    $('starterPrompt').select();
    $('askAgent').textContent = 'Press Ctrl+C or ⌘C';
  }
};
$('pastePacket').onclick = () => {
  $('kickoff').close();
  inputDialog('new');
};
$('manual').onsubmit = event => {
  event.preventDefault();
  const goals = lines($('startGoals').value);
  if (!goals.length) {
    $('startGoals').value = '';
    $('startGoals').reportValidity();
    return;
  }
  loadPacket({format:'interlude/3', phase:'start', title:$('startTitle').value.trim() || 'New conversation', goals});
  $('kickoff').close();
  $('manual').reset();
};
$('profile').onchange = () => {
  wrapped = true;
  updateOutput();
};
$('wrapped').onclick = () => { wrapped = true; updateOutput(); };
$('raw').onclick = () => { wrapped = false; updateOutput(); };
$('sendPrompt').onclick = () => {
  wrapped = true;
  $('copy').onclick();
};
for (const field of planFields) $(field).oninput = updateOutput;
const installed = /^(?:chrome|moz)-extension:$/.test(location.protocol);
for (const id of ['install', 'installFirefox']) $(id).hidden = installed;
load(sample, 'A morning writing ritual', true);
