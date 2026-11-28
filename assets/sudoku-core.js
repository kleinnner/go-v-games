/* GO-V Sudoku core — deterministic generator and solver. Apache-2.0.
 * Usable from the browser (window.SudokuCore) and from Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SudokuCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFor(d, lv) {
    var s = (d * 2654435761 + lv.length * 40503 + lv.charCodeAt(0) * 97);
    return s >>> 0;
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function boxOf(i) {
    var r = Math.floor(i / 9), c = i % 9;
    return Math.floor(r / 3) * 3 + Math.floor(c / 3);
  }

  function canPlace(g, i, v) {
    var r = Math.floor(i / 9), c = i % 9, b = boxOf(i);
    for (var k = 0; k < 9; k++) {
      if (g[r * 9 + k] === v) return false;
      if (g[k * 9 + c] === v) return false;
      var br = Math.floor(b / 3) * 3 + Math.floor(k / 3);
      var bc = (b % 3) * 3 + (k % 3);
      if (g[br * 9 + bc] === v) return false;
    }
    return true;
  }

  function fillGrid(g, rng) {
    var i = g.indexOf(0);
    if (i === -1) return true;
    var nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    for (var n = 0; n < 9; n++) {
      var v = nums[n];
      if (canPlace(g, i, v)) {
        g[i] = v;
        if (fillGrid(g, rng)) return true;
        g[i] = 0;
      }
    }
    return false;
  }

  function candidates(g, i) {
    var out = [];
    for (var v = 1; v <= 9; v++) if (canPlace(g, i, v)) out.push(v);
    return out;
  }

  function countSolutions(g, limit) {
    limit = limit || 2;
    var best = -1, bestC = null;
    for (var i = 0; i < 81; i++) {
      if (g[i]) continue;
      var c = candidates(g, i);
      if (!c.length) return 0;
      if (!bestC || c.length < bestC.length) { best = i; bestC = c; }
      if (c.length === 1) break;
    }
    if (best === -1) return 1;
    var total = 0;
    for (var k = 0; k < bestC.length; k++) {
      g[best] = bestC[k];
      total += countSolutions(g, limit - total);
      g[best] = 0;
      if (total >= limit) return total;
    }
    return total;
  }

  function makePuzzle(rng, clues) {
    var solution = new Array(81).fill(0);
    fillGrid(solution, rng);
    var puzzle = solution.slice();
    var order = shuffle(Array.from({ length: 81 }, function (_, i) { return i; }), rng);
    var removed = 0;
    for (var k = 0; k < order.length && 81 - removed > clues; k++) {
      var i = order[k];
      var keep = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle.slice(), 2) !== 1) {
        puzzle[i] = keep;
      } else {
        removed++;
      }
    }
    return { puzzle: puzzle, solution: solution };
  }

  return {
    mulberry32: mulberry32,
    seedFor: seedFor,
    shuffle: shuffle,
    boxOf: boxOf,
    canPlace: canPlace,
    countSolutions: countSolutions,
    makePuzzle: makePuzzle
  };
}));
