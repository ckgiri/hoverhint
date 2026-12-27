import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as hoverhint from 'hoverhint';
import { findPlace } from '../dist/place.js';

const view = { width: 1000, height: 800 };
const size = { width: 200, height: 40 };
const box = (left, top, width = 100, height = 30) => ({ left, top, width, height });

test('can be imported on a server', () => {
  assert.deepEqual(Object.keys(hoverhint), ['addHint', 'addHints']);
});

test('uses the wanted side when there is space', () => {
  assert.deepEqual(findPlace(box(400, 400), size, view, 'top'), { side: 'top', left: 350, top: 352, arrow: 100 });
  assert.deepEqual(findPlace(box(400, 400), size, view, 'bottom'), { side: 'bottom', left: 350, top: 438, arrow: 100 });
  assert.deepEqual(findPlace(box(400, 400), size, view, 'left'), { side: 'left', left: 192, top: 395, arrow: 20 });
  assert.deepEqual(findPlace(box(400, 400), size, view, 'right'), { side: 'right', left: 508, top: 395, arrow: 20 });
});

test('uses another side at the edges of the window', () => {
  assert.equal(findPlace(box(400, 5), size, view, 'top').side, 'bottom');
  assert.equal(findPlace(box(400, 765), size, view, 'bottom').side, 'top');
  assert.equal(findPlace(box(5, 400), size, view, 'left').side, 'right');
  assert.equal(findPlace(box(890, 400), size, view, 'right').side, 'left');
});

test('goes below when both sides are too narrow, so that a label above stays readable', () => {
  assert.equal(findPlace(box(100, 400), size, { width: 300, height: 800 }, 'right').side, 'bottom');
});

test('stays in the window, and the arrow still points at the element', () => {
  const right = findPlace(box(960, 400, 30), size, view, 'top');
  assert.deepEqual([right.left, right.left + right.arrow], [792, 975]);
  assert.equal(findPlace(box(0, 400, 4), size, view, 'top').left, 8);
  // An element that fills the window leaves no side free.
  const { left, top } = findPlace(box(0, 0, 1000, 800), size, view, 'top');
  assert.ok(left >= 8 && top >= 8 && top + size.height <= view.height);
});
