/* GO-V Sudoku — deterministic daily puzzle. Apache-2.0. */
(function () {
  'use strict';

  var EPOCH = Date.UTC(2024, 0, 1);
  var params = new URLSearchParams(location.search);
  var day = parseInt(params.get('d') || '0', 10);
  if (!day || day < 1) {
    day = Math.floor((Date.now() - EPOCH) / 86400000) + 1;
  }
  var LEVELS = { easy: 42, medium: 34, hard: 28 };
  var level = params.get('level');
  if (!LEVELS[level]) level = 'medium';

  // --- deterministic core ----------------------------------------------
  var Core = window.SudokuCore;
  if (!Core) { throw new Error('sudoku-core.js must load before sudoku.js'); }
  var boxOf = Core.boxOf;
  var makePuzzle = Core.makePuzzle;
  var rng = Core.mulberry32(Core.seedFor(day, level));
  var gen = makePuzzle(rng, LEVELS[level]);

  // --- state ------------------------------------------------------------
  var storeKey = 'gov-sudoku:' + day + ':' + level;
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(storeKey) || 'null'); } catch (e) { saved = null; }
  var values = (saved && saved.values) ? saved.values.slice() : gen.puzzle.slice();
  var given = gen.puzzle.map(function (v) { return v !== 0; });
  var notes = (saved && saved.notes) ? saved.notes.slice() : new Array(81).fill(0);
  var mistakes = saved ? (saved.mistakes || 0) : 0;
  var hints = saved ? (saved.hints || 0) : 0;
  var elapsed = saved ? (saved.seconds || 0) : 0;
  var done = saved ? !!saved.done : false;
  var selected = -1;
  var noteMode = false;

  var boardEl = document.getElementById('board');
  var toastEl = document.getElementById('toast');
  var overlay = document.getElementById('overlay');
  var sharePre = document.getElementById('sharetext');
  var statsEl = document.getElementById('stats');
  var padEl = document.getElementById('pad');

  function save() {
    try {
      localStorage.setItem(storeKey, JSON.stringify({
        values: values, notes: notes, mistakes: mistakes, hints: hints,
        seconds: elapsed, done: done
      }));
    } catch (e) { /* private mode */ }
  }
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }
  function fmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function conflicts() {
    var bad = new Set();
    var groups = [];
    for (var r = 0; r < 9; r++) {
      groups.push(Array.from({ length: 9 }, function (_, c) { return r * 9 + c; }));
    }
    for (var c = 0; c < 9; c++) {
      groups.push(Array.from({ length: 9 }, function (_, r) { return r * 9 + c; }));
    }
    for (var b = 0; b < 9; b++) {
      var cells = [];
      for (var k = 0; k < 9; k++) {
        var br = Math.floor(b / 3) * 3 + Math.floor(k / 3);
        var bc = (b % 3) * 3 + (k % 3);
        cells.push(br * 9 + bc);
      }
      groups.push(cells);
    }
    groups.forEach(function (cells) {
      var seen = {};
      cells.forEach(function (i) {
        var v = values[i];
        if (!v) return;
        if (seen[v] !== undefined) { bad.add(i); bad.add(seen[v]); }
        else seen[v] = i;
      });
    });
    return bad;
  }
  function render() {
    var bad = conflicts();
    var selVal = selected >= 0 ? values[selected] : 0;
    var selR = selected >= 0 ? Math.floor(selected / 9) : -1;
    var selC = selected >= 0 ? selected % 9 : -1;
    var selB = selected >= 0 ? boxOf(selected) : -1;
    for (var i = 0; i < 81; i++) {
      var el = boardEl.children[i];
      var v = values[i];
      el.className = 'cell' + (given[i] ? ' given' : '');
      if (selected >= 0) {
        if (i === selected) el.classList.add('sel');
        else if (Math.floor(i / 9) === selR || i % 9 === selC || boxOf(i) === selB) {
          el.classList.add('peer');
        }
        if (v && selVal && v === selVal && i !== selected) el.classList.add('same');
      }
      if (bad.has(i)) el.classList.add('bad');
      el.textContent = '';
      if (v) {
        el.textContent = String(v);
      } else if (notes[i]) {
        var wrap = document.createElement('span');
        wrap.className = 'notes';
        for (var n = 1; n <= 9; n++) {
          var s = document.createElement('span');
          s.textContent = (notes[i] & (1 << n)) ? String(n) : '';
          wrap.appendChild(s);
        }
        el.appendChild(wrap);
      }
      el.setAttribute('aria-label', 'Row ' + (Math.floor(i / 9) + 1) +
        ', column ' + (i % 9 + 1) + (v ? ', ' + v : ', empty'));
      el.setAttribute('data-r', String(Math.floor(i / 9)));
      el.setAttribute('data-c', String(i % 9));
    }
    var counts = new Array(10).fill(0);
    values.forEach(function (v) { if (v) counts[v]++; });
    Array.from(padEl.querySelectorAll('button[data-n]')).forEach(function (b) {
      var n = +b.getAttribute('data-n');
      var c = b.querySelector('.count');
      if (c) c.textContent = String(9 - counts[n]);
      b.disabled = counts[n] >= 9 && !noteMode;
    });
    statsEl.innerHTML = '<span class="stat">Time <b>' + fmt(elapsed) +
      '</b></span><span class="stat">Mistakes <b>' + mistakes +
      '</b></span><span class="stat">Hints <b>' + hints +
      '</b></span><span class="stat">Filled <b>' +
      values.filter(Boolean).length + '/81</b></span>';
  }

  function place(v) {
    if (selected < 0 || given[selected] || done) return;
    if (noteMode && v > 0) {
      notes[selected] ^= (1 << v);
      values[selected] = 0;
    } else if (v === 0) {
      values[selected] = 0;
      notes[selected] = 0;
    } else {
      values[selected] = v;
      notes[selected] = 0;
      if (v !== gen.solution[selected]) mistakes++;
    }
    save(); render(); checkWin();
  }
  function checkWin() {
    if (done) return;
    for (var i = 0; i < 81; i++) if (values[i] !== gen.solution[i]) return;
    done = true; save(); render();
    var text = 'GO-V Sudoku #' + day + ' · ' + level + '\n' +
      fmt(elapsed) + ' · ' + mistakes + ' mistake' + (mistakes === 1 ? '' : 's') +
      ' · ' + hints + ' hint' + (hints === 1 ? '' : 's') + '\n' +
      'https://games.go-v.org/sudoku/?d=' + day + '&level=' + level;
    sharePre.textContent = text;
    document.getElementById('wintime').textContent = fmt(elapsed);
    overlay.classList.add('show');
  }

  // --- timer ------------------------------------------------------------
  setInterval(function () {
    if (!done && !document.hidden && elapsed !== null) {
      elapsed++; save();
      var t = statsEl.querySelector('.stat b');
      if (t) t.textContent = fmt(elapsed);
    }
  }, 1000);

  // --- build board ------------------------------------------------------
  for (var i = 0; i < 81; i++) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    b.setAttribute('role', 'gridcell');
    b.tabIndex = -1;
    boardEl.appendChild(b);
  }
  boardEl.setAttribute('role', 'grid');
  boardEl.addEventListener('click', function (e) {
    var cell = e.target.closest('.cell');
    if (!cell) return;
    selected = Array.prototype.indexOf.call(boardEl.children, cell);
    Array.from(boardEl.children).forEach(function (c) { c.tabIndex = -1; });
    cell.tabIndex = 0; cell.focus();
    render();
  });
  document.addEventListener('keydown', function (e) {
    if (overlay.classList.contains('show')) {
      if (e.key === 'Escape') overlay.classList.remove('show');
      return;
    }
    if (e.key >= '1' && e.key <= '9') { place(+e.key); e.preventDefault(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      place(0); e.preventDefault(); return;
    }
    if (e.key === 'n' || e.key === 'N') { toggleNotes(); return; }
    if (e.key === 'h' || e.key === 'H') { hint(); return; }
    var dir = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (dir !== undefined) {
      e.preventDefault();
      if (selected < 0) selected = 0;
      else {
        var r = Math.floor(selected / 9), c = selected % 9;
        if (dir === -9 && r > 0) selected -= 9;
        if (dir === 9 && r < 8) selected += 9;
        if (dir === -1 && c > 0) selected -= 1;
        if (dir === 1 && c < 8) selected += 1;
      }
      boardEl.children[selected].focus();
      render();
    }
  });

  // number pad
  for (var n = 1; n <= 9; n++) {
    var pb = document.createElement('button');
    pb.type = 'button';
    pb.setAttribute('data-n', String(n));
    pb.innerHTML = String(n) + '<span class="count"></span>';
    pb.addEventListener('click', function (e) {
      place(+e.currentTarget.getAttribute('data-n'));
    });
    padEl.appendChild(pb);
  }
  var erase = document.createElement('button');
  erase.type = 'button'; erase.className = 'wide'; erase.textContent = 'Erase';
  erase.addEventListener('click', function () { place(0); });
  padEl.appendChild(erase);

  function toggleNotes() {
    noteMode = !noteMode;
    document.getElementById('notesbtn').setAttribute('aria-pressed', String(noteMode));
    showToast(noteMode ? 'Notes on' : 'Notes off');
    render();
  }
  function hint() {
    if (done) return;
    var target = selected >= 0 && !given[selected] && values[selected] !== gen.solution[selected]
      ? selected : -1;
    if (target < 0) {
      for (var i = 0; i < 81; i++) if (values[i] !== gen.solution[i]) { target = i; break; }
    }
    if (target < 0) return;
    values[target] = gen.solution[target];
    notes[target] = 0; hints++; selected = target;
    save(); render(); checkWin();
  }
  document.getElementById('notesbtn').addEventListener('click', toggleNotes);
  document.getElementById('hintbtn').addEventListener('click', hint);
  document.getElementById('restart').addEventListener('click', function () {
    if (!confirm('Clear this board and start over?')) return;
    values = gen.puzzle.slice(); notes = new Array(81).fill(0);
    mistakes = 0; hints = 0; elapsed = 0; done = false;
    save(); render();
  });
  document.getElementById('copyshare').addEventListener('click', function () {
    var text = sharePre.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(function () { showToast('Copied'); })
      .catch(function () { showToast('Select the text to copy'); });
  });
  document.getElementById('closeoverlay').addEventListener('click', function () {
    overlay.classList.remove('show');
  });
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) overlay.classList.remove('show');
  });

  // difficulty buttons
  Array.from(document.querySelectorAll('.difficulty button')).forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-level') === level));
    b.addEventListener('click', function () {
      var lv = b.getAttribute('data-level');
      location.href = '/sudoku/?d=' + day + '&level=' + lv;
    });
  });
  document.getElementById('daylabel').textContent = '#' + day;
  var dl2 = document.getElementById('daylabel2');
  if (dl2) dl2.textContent = '#' + day;

  render();
  if (saved && saved.done) {
    sharePre.textContent = 'GO-V Sudoku #' + day + ' · ' + level + '\n' +
      fmt(elapsed) + ' · ' + mistakes + ' mistakes · ' + hints + ' hints\n' +
      'https://games.go-v.org/sudoku/?d=' + day + '&level=' + level;
    document.getElementById('wintime').textContent = fmt(elapsed);
    overlay.classList.add('show');
  }
})();
