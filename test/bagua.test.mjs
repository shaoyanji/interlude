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
