/* GO-V Daily Word — deterministic daily five-letter game. Apache-2.0. */
(function () {
  'use strict';

  var EPOCH = Date.UTC(2024, 0, 1);
  var params = new URLSearchParams(location.search);
  var day = parseInt(params.get('d') || '0', 10);
  if (!day || day < 1) { day = Math.floor((Date.now() - EPOCH) / 86400000) + 1; }

  var ACCEPTED = new Set((window.WORD_DATA.accepted || '').split(' '));
  var ANSWERS = (window.WORD_DATA.answers || '').split(' ');
  var answer = ANSWERS[(day - 1) % ANSWERS.length];
  var KEY = 'gov-word:' + day;

  var state = { guesses: [], current: '', done: false };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.guesses)) {
      state.guesses = saved.guesses;
      state.done = !!saved.done || saved.guesses.length >= 6;
    }
  } catch (e) {}
  if (state.done) { state.current = ''; }

  var grid = document.getElementById('grid');
  var kb = document.getElementById('kb');
  var toastEl = document.getElementById('toast');
  var overlay = document.getElementById('overlay');
  var statsEl = document.getElementById('stats');

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ guesses: state.guesses, done: state.done }));
    } catch (e) {}
  }
  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 1600);
  }
  function score(guess) {
    var res = ['bad', 'bad', 'bad', 'bad', 'bad'];
    var counts = {};
    for (var i = 0; i < 5; i++) {
      if (guess[i] === answer[i]) res[i] = 'good';
      else counts[answer[i]] = (counts[answer[i]] || 0) + 1;
    }
    for (var j = 0; j < 5; j++) {
      if (res[j] !== 'good' && counts[guess[j]] > 0) {
        res[j] = 'near'; counts[guess[j]]--;
      }
    }
    return res;
  }

  // build grid rows
  var tiles = [];
  for (var r = 0; r < 6; r++) {
    var row = document.createElement('div');
    row.className = 'grow';
    var rt = [];
    for (var c = 0; c < 5; c++) {
      var t = document.createElement('div');
      t.className = 'tile';
      t.setAttribute('role', 'gridcell');
      row.appendChild(t); rt.push(t);
    }
    grid.appendChild(row); tiles.push(rt);
  }
  var keyEls = {};
  function buildKb() {
    var rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    rows.forEach(function (letters, i) {
      var r = document.createElement('div');
      r.className = 'r';
      if (i === 2) {
        var enter = document.createElement('button');
        enter.type = 'button'; enter.className = 'key wide'; enter.textContent = 'Enter';
        enter.addEventListener('click', submit);
        r.appendChild(enter);
      }
      letters.split('').forEach(function (ch) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'key'; b.textContent = ch;
        b.addEventListener('click', function () { type(ch); });
        keyEls[ch] = b;
        r.appendChild(b);
      });
      if (i === 2) {
        var del = document.createElement('button');
        del.type = 'button'; del.className = 'key wide'; del.textContent = 'Del';
        del.addEventListener('click', back);
        r.appendChild(del);
      }
      kb.appendChild(r);
    });
  }
  buildKb();

  function paint() {
    for (var r = 0; r < 6; r++) {
      var g = state.guesses[r];
      for (var c = 0; c < 5; c++) {
        var t = tiles[r][c];
        t.className = 'tile';
        t.textContent = '';
        if (g) {
          t.textContent = g.word[c];
          t.classList.add(g.score[c]);
        } else if (r === state.guesses.length && state.current[c]) {
          t.textContent = state.current[c];
          t.classList.add('filled');
        }
      }
    }
    // keyboard colours
    var best = {};
    state.guesses.forEach(function (g) {
      for (var i = 0; i < 5; i++) {
        var ch = g.word[i], s = g.score[i];
        var rank = { good: 3, near: 2, bad: 1 };
        if (!best[ch] || rank[s] > rank[best[ch]]) best[ch] = s;
      }
    });
    Object.keys(keyEls).forEach(function (ch) {
      keyEls[ch].className = 'key' + (best[ch] ? ' ' + best[ch] : '');
    });
    statsEl.innerHTML = '<span class="stat">Guess <b>' +
      Math.min(state.guesses.length + 1, 6) + '/6</b></span>';
  }

  function type(ch) {
    if (state.done || state.current.length >= 5) return;
    state.current += ch; paint();
  }
  function back() {
    if (state.done) return;
    state.current = state.current.slice(0, -1); paint();
  }
  function submit() {
    if (state.done) return;
    if (state.current.length !== 5) { toast('Five letters'); return; }
    if (!ACCEPTED.has(state.current)) { toast('Not in the dictionary'); return; }
    var sc = score(state.current);
    state.guesses.push({ word: state.current, score: sc });
    state.current = '';
    paint();
    var row = state.guesses.length - 1;
    for (var c = 0; c < 5; c++) {
      (function (t, d) {
        setTimeout(function () { t.classList.add('flip'); }, d);
      })(tiles[row][c], c * 90);
    }
    if (state.current.length === 0 && state.guesses[row].word === answer) {
      finish(true, row + 1);
    } else if (state.guesses.length >= 6) {
      finish(false, 6);
    }
    save();
  }
  function finish(won, tries) {
    state.done = true;
    var gridLines = state.guesses.map(function (g) {
      return g.score.map(function (s) {
        return s === 'good' ? '🟩' : s === 'near' ? '🟨' : '⬛';
      }).join('');
    }).join('\n');
    var text = 'GO-V Word #' + day + ' ' + (won ? tries + '/6' : 'X/6') + '\n' +
      gridLines + '\nhttps://games.go-v.org/word/?d=' + day;
    document.getElementById('wintitle').textContent = won ? 'Solved.' : 'Out of guesses.';
    document.getElementById('subtitle').textContent = won
      ? 'The word was ' + answer.toUpperCase() + '.'
      : 'The word was ' + answer.toUpperCase() + '.';
    document.getElementById('sharetext').textContent = text;
    overlay.classList.add('show');
  }

  document.addEventListener('keydown', function (e) {
    if (overlay.classList.contains('show')) return;
    if (/^[a-zA-Z]$/.test(e.key)) { type(e.key.toLowerCase()); e.preventDefault(); }
    else if (e.key === 'Enter') { submit(); e.preventDefault(); }
    else if (e.key === 'Backspace') { back(); e.preventDefault(); }
  });
  document.getElementById('copyshare').addEventListener('click', function () {
    var text = document.getElementById('sharetext').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(function () { toast('Copied'); }).catch(function () { toast('Select to copy'); });
  });
  document.getElementById('closeoverlay').addEventListener('click', function () {
    overlay.classList.remove('show');
  });
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) overlay.classList.remove('show');
  });
  document.getElementById('daylabel').textContent = '#' + day;
  paint();
  if (state.done) {
    var last = state.guesses[state.guesses.length - 1];
    finish(!!last && last.word === answer, state.guesses.length);
  }
}());
