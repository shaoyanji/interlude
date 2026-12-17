// Keep the analysis independent of the DOM so new signals can be added and tested separately.
const Interlude = (() => {
  const label = /^\s*(?:#{1,6}\s+)?(?:\[\d{1,2}:\d\d(?: [ap]m)?\]\s*)?(?:\*\*)?(you|me|user|human|claude|assistant|chatgpt|deepseek|gemini)(?: said| responded| replied)?(?:\*\*)?\s*(?::(?:\*\*)?\s*(.*)|$)/i;

  function speaker(name) {
    return /^(you|me|user|human)$/i.test(name) ? 'user' : 'assistant';
  }

  function nextFence(line, fence, lines, index) {
    const trimmed = line.trim();
    const marker = trimmed.match(/^(?:~{3,}|\x60{3,})/)?.[0];
    if (!marker) return fence;
    if (fence) return marker.startsWith(fence) && marker === trimmed ? '' : fence;
    const info = trimmed.slice(marker.length);
    if (marker[0] === '\x60') return info.includes('\x60') ? '' : marker;
    // An assignment ending in a bare marker is ambiguous. Only treat it
    // as fence metadata if a standalone closing delimiter follows.
    const unquoted = info.replace(/"[^"]*"|'[^']*'/g, ' ');
    const close = unquoted.indexOf(marker);
    if (close < 0) return marker;
    if (!unquoted.slice(0, close).trimEnd().endsWith('=')) return '';
    const tail = unquoted.slice(close).replace(/^~+/, '').trim();
    if (tail && !/^[\w-]+=/.test(tail)) return '';
    for (let i = index + 1; i < lines.length; i++) {
      const next = lines[i].trim();
      if (next.startsWith(marker) && /^~+$/.test(next)) return marker;
    }
    return '';
  }

  function parse(text) {
    if (Array.isArray(text)) return text;
    const turns = [];
    let role = null;
    let lines = [];
    let fence = '';
    function flush() {
      const body = lines.join('\n').trim();
      if (body) turns.push({role: role || 'unknown', text: body});
      lines = [];
    }
    const input = text.split(/\r?\n/);
    for (const [index, line] of input.entries()) {
      fence = nextFence(line, fence, input, index);
      const match = !fence && line.match(label);
      if (!match) {
        lines.push(line);
        continue;
      }
      flush();
      role = speaker(match[1]);
      const body = match[2] || '';
      lines.push(body);
      fence = nextFence(body, '', input, index);
    }
    flush();
    return turns;
  }

  const segmenter = new Intl.Segmenter('en', {granularity: 'sentence'});
  // Keep apostrophes within paths, but leave closing quotes outside the URL.
  const urlCandidates = /https?:\/\/(?:[^\s\]}"'”’>\x60]|['’](?=[\p{L}\p{N}%/~+-]|_+[\p{L}\p{N}]))+/giu;

  // Parentheses inside the address belong to it. A closing parenthesis
  // outside those pairs belongs to the surrounding prose or Markdown.
  function urlToken(candidate) {
    let depth = 0;
    for (let i = 0; i < candidate.length; i++) {
      if (candidate[i] === '(') depth++;
      if (candidate[i] !== ')') continue;
      if (!depth) return candidate.slice(0, i);
      depth--;
    }
    return candidate;
  }

  function urlsIn(text) {
    return (text.match(urlCandidates) || []).map(urlToken);
  }

  function replaceUrls(text, transform) {
    return text.replace(urlCandidates, candidate => {
      const url = urlToken(candidate);
      return transform(url) + candidate.slice(url.length);
    });
  }
  function sentences(turn) {
    let fence = '';
    return turn.text.split(/\n+/).flatMap((line, index, lines) => {
      const inside = Boolean(fence);
      fence = nextFence(line, fence, lines, index);
      if (inside || fence) return [];
      const clean = line.replace(/(\x60{3,}|~{3,}).*?\1/g, '')
        .replace(/^(?:\s*[-*#>]+\s+|\s*\d+[.)]\s+)/, '').trim();
      // Keep URL query punctuation from introducing a sentence boundary.
      const masked = replaceUrls(clean, url => url.replace(/[.?!](?=.)/g, 'x'));
      return Array.from(segmenter.segment(masked), ({index, segment}) =>
        clean.slice(index, index + segment.length).trim()).filter(Boolean);
    });
  }

  function words(text) {
    return text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu) || [];
  }

  function entropy(tokens) {
    const counts = new Map();
    for (const word of tokens) counts.set(word, (counts.get(word) || 0) + 1);
    let bits = 0;
    for (const count of counts.values()) {
      const p = count / tokens.length;
      bits -= p * Math.log2(p);
    }
    return Number(bits.toFixed(3));
  }

  const decision = /\b(?:let['’]s|we(?:['’]ll| will)|i(?:['’]ll| will)|i(?:['’]ve)? (?:decided|chose|choose|picked)|we (?:decided|chose|agreed)|go with|my decision is|the plan is|stick with)\b/i;
  const goal = /\b(?:i|we) (?:really )?(?:want|need|aim|hope|plan|would like)|\b(?:my|our|the) goal\b|\bi['’]m (?:trying|looking|building|working)|\bhelp me\b/i;
  const question = text => /[?？]\s*["'”’)]?$/.test(text);
  const commitment = text => !question(text) && decision.test(text) && !/^(if |maybe |what if |should |could )/i.test(text);

  // Ordered rules: a specific request in the last sentence takes priority.
  const intentRules = [
    ['Troubleshoot', /\b(?:bug|broken|debug|fail(?:s|ure|ing|ed)?|error|fix|wrong|doesn['’]t work|stuck)\b/i],
    ['Compare', /\b(?:compare|versus|vs|better|trade[- ]?offs?|pros and cons|which|between)\b/i],
    ['Refine', /\b(?:revise|instead|improve|refine|shorter|simplify|rewrite|change|adjust|actually|update|too (?:much|long|complex))\b/i],
    ['Decide', decision],
    ['Plan', /\b(?:plan|routine|schedule|roadmap|next steps?|how (?:should|can|do) (?:i|we)|strategy|start|habit)\b/i],
    ['Create', /\b(?:build|implement|draft|create|generate|write|design|make|code|develop|app|prototype)\b/i],
    ['Explore', /\b(?:what|why|explain|idea|how|understand|learn|explore|brainstorm|curious)\b|\?/i]
  ];

  function classify(parts) {
    for (const part of parts.slice().reverse()) {
      const found = intentRules.find(([, pattern]) => pattern.test(part));
      if (found) return found[0];
    }
    return 'Unclear';
  }

  const prompts = {
    Troubleshoot: 'What did you observe, and what would you expect after a fix?',
    Compare: 'Which trade-off matters most to you, and why?',
    Refine: 'If you could change just one part of the plan, what would it be?',
    Decide: 'What would make you reconsider your latest decision?',
    Plan: 'What’s the smallest step you could try before your next conversation?',
    Create: 'What would make the first version useful enough to try?',
    Explore: 'Which assumption would you most like to test next?',
    Unclear: 'What do you want to get out of your next conversation?'
  };

  function excerpt(sentence) {
    if (!sentence) return '';
    const chars = Array.from(sentence);
    return chars.length > 300 ? chars.slice(0, 299).join('') + '…' : sentence;
  }

  function recent(lines, limit) {
    return [...new Set(lines.map(excerpt).reverse())].slice(0, limit).reverse();
  }

  function analyze(text) {
    const turns = parse(text);
    if (!turns.length) throw new Error('Paste some conversation text first.');
    const users = turns.filter(t => t.role === 'user');
    const replies = turns.filter(t => t.role === 'assistant');
    const userParts = users.map(sentences);
    const requests = userParts.flat();
    const unlabelled = turns.filter(t => t.role === 'unknown');
    const source = users.length ? requests : unlabelled.flatMap(sentences);
    const intents = userParts.map(classify);
    const intent = intents.at(-1) || 'Unclear';
    const lastReply = replies.at(-1);
    const answer = lastReply ? sentences(lastReply).filter(line => !question(line)) : [];
    const aim = requests.find(line => goal.test(line) && !question(line));
    const summary = {
      goal: excerpt(aim),
      opening: aim ? '' : excerpt(source[0] || users[0]?.text || unlabelled[0]?.text),
      decisions: recent(requests.filter(line => line !== aim && commitment(line)), 4),
      questions: recent(source.filter(question), 3),
      assistant_excerpt: excerpt(answer.find(line => words(line).length >= 6) || answer[0] || lastReply?.text),
      latest_user_excerpt: excerpt(requests.at(-1))
    };
    const highlights = [summary.goal, ...summary.decisions, ...summary.questions];
    if (highlights.includes(summary.opening)) summary.opening = '';
    if (highlights.includes(summary.latest_user_excerpt) || summary.opening === summary.latest_user_excerpt) {
      summary.latest_user_excerpt = '';
    }
    const counts = {user: 0, assistant: 0, unknown: 0};
    const tokens = turns.flatMap(turn => {
      const list = words(turn.text);
      counts[turn.role] += list.length;
      return list;
    });
    const series = [];
    const width = 32;
    if (tokens.length > width) {
      const points = Math.min(24, tokens.length - width + 1);
      for (let i = 0; i < points; i++) {
        const start = Math.round(i * (tokens.length - width) / (points - 1));
        series.push({start, bits: entropy(tokens.slice(start, start + width))});
      }
    }
    const metrics = {
      messages: turns.length,
      words: tokens.length,
      words_by_role: counts,
      unique_words: new Set(tokens).size,
      shannon_bits_per_word: entropy(tokens),
      first_intent: intents[0] || 'Unclear',
      latest_intent: intent
    };
    let prompt = prompts[intent];
    if (summary.decisions.length && intent === 'Refine') {
      prompt = 'Looking back at your goal, which decision would you reconsider first?';
    }
    return {turns, summary, metrics, intents, series, prompt};
  }

  function handoff(result, title, note) {
    const summary = Object.fromEntries(Object.entries(result.summary).filter(([, value]) => value.length));
    return {
      format: 'interlude/1',
      title,
      summary,
      reflection: {prompt: result.prompt, note: note.trim()},
      signals: result.metrics
    };
  }

  function startsWithSpeaker(text) {
    return label.test(text.split(/\r?\n/, 1)[0]);
  }

  return {parse, speaker, startsWithSpeaker, urlsIn, replaceUrls, entropy, analyze, handoff, sentences, commitment, excerpt};
})();
if (typeof module !== 'undefined') module.exports = Interlude;
