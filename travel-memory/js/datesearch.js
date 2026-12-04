/* datesearch.js — "2025년 여름", "작년 가을", "2024년 10월", "2025.07", "이번 봄", "겨울" 같은
   대략적인 시기 표현을 기간 조건으로 바꾸고, 남은 낱말은 장소·메모 키워드로 쓴다.
   계절 정의: 봄 3~5월 · 여름 6~8월 · 가을 9~11월 · 겨울 12~2월 (겨울은 연도를 넘어간다) */
(function (global) {
  'use strict';

  var SEASON = {
    '봄': { months: [3, 4, 5], from: 3, to: 6 },
    '여름': { months: [6, 7, 8], from: 6, to: 9 },
    '가을': { months: [9, 10, 11], from: 9, to: 12 },
    '겨울': { months: [12, 1, 2], from: 12, to: 15 }
  };
  var SEASON_RE = '(봄|여름|가을|겨울)';
  var STOPWORDS = ['여행', '사진', '동영상', '영상', '추억', '앨범', '모음', '그때', '때', '것들', '것', '좀', '다', '의', '에', '에서', '에서의', '으로', '로', '와', '과', '랑', '이랑', '찾아줘', '보여줘', '검색'];

  function d(y, m, day) { return new Date(y, m - 1, day || 1, 0, 0, 0, 0); }

  function yearRange(y) { return { start: d(y, 1, 1), end: d(y + 1, 1, 1), label: y + '년' }; }

  function monthRange(y, m) {
    var endY = m === 12 ? y + 1 : y;
    var endM = m === 12 ? 1 : m + 1;
    return { start: d(y, m, 1), end: d(endY, endM, 1), label: y + '년 ' + m + '월' };
  }

  function dayRange(y, m, day) {
    return { start: d(y, m, day), end: d(y, m, day + 1), label: y + '년 ' + m + '월 ' + day + '일' };
  }

  function seasonRange(y, season) {
    var s = SEASON[season];
    if (s.to <= 12) return { start: d(y, s.from, 1), end: d(y, s.to, 1), label: y + '년 ' + season };
    return { start: d(y, 12, 1), end: d(y + 1, 3, 1), label: y + '년 ' + season + ' (12~2월)' };
  }

  function relativeYears(word) {
    if (/올해|금년|이번\s*해|^이번$/.test(word)) return 0;
    if (/작년|지난해/.test(word)) return -1;
    if (/재작년/.test(word)) return -2;
    if (/내년/.test(word)) return 1;
    if (/내후년/.test(word)) return 2;
    return null;
  }

  /* 사용자가 친 문장 → { tests[], chips[], keyword, term } */
  function parseQuery(raw, now) {
    now = now || new Date();
    var curY = now.getFullYear();
    var chips = [];
    var tests = [];
    var text = ' ' + String(raw || '').replace(/\s+/g, ' ').trim() + ' ';
    var consumed = false;

    function chip(label) { if (chips.indexOf(label) === -1) chips.push(label); }
    function addRange(r) {
      tests.push(function (dt) { return dt >= r.start && dt < r.end; });
      chip(r.label);
    }
    function addMonths(months, label) {
      tests.push(function (dt) { return months.indexOf(dt.getMonth() + 1) !== -1; });
      chip(label);
    }

    /* 1) 2024년 10월 12일 / 2024.10.12 / 2024-10-12 */
    text = text.replace(/(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})\s*일?/g, function (m, ys, ms, ds) {
      var y = +ys, mo = +ms, da = +ds;
      if (mo < 1 || mo > 12 || da < 1 || da > 31) return m;
      consumed = true;
      addRange(dayRange(y, mo, da));
      return ' ';
    });

    /* 2) 최근 3개월 / 지난 2년 / 3년 전 / 6개월 전 */
    text = text.replace(/(?:최근|지난|요즘)?\s*(\d{1,2})\s*(년|개월|달)\s*(전)?/g, function (m, ns, unit, ago) {
      var n = +ns;
      var isRecent = /최근|지난|요즘/.test(m);
      if (!ago && !isRecent) return m;
      consumed = true;
      if (ago && unit === '년') {
        addRange({ start: d(curY - n, 1, 1), end: d(curY - n + 1, 1, 1), label: n + '년 전' });
      } else if (ago) {
        var target = new Date(now.getFullYear(), now.getMonth() - n, 1);
        addRange({
          start: target,
          end: new Date(target.getFullYear(), target.getMonth() + 1, 1),
          label: n + '개월 전'
        });
      } else {
        var start = unit === '년'
          ? new Date(now.getFullYear() - n, now.getMonth(), now.getDate())
          : new Date(now.getFullYear(), now.getMonth() - n, now.getDate());
        addRange({
          start: start,
          end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
          label: '최근 ' + n + (unit === '년' ? '년' : '개월')
        });
      }
      return ' ';
    });

    /* 3) 2024년 10월 / 2025.07 / 2025-7 */
    text = text.replace(/(\d{4})\s*(?:년|[.\-\/])\s*(\d{1,2})(?!\d)\s*월?/g, function (m, ys, ms) {
      var y = +ys, mo = +ms;
      if (mo < 1 || mo > 12) return m;
      consumed = true;
      addRange(monthRange(y, mo));
      return ' ';
    });

    /* 4) 2024년 겨울 / 2024 겨울 */
    text = text.replace(new RegExp('(\\d{4})\\s*년?\\s*' + SEASON_RE, 'g'), function (m, ys, season) {
      consumed = true;
      addRange(seasonRange(+ys, season));
      return ' ';
    });

    /* 5) 작년 가을 / 올해 여름 / 이번 봄 / 지난해 10월 / 재작년 */
    text = text.replace(/(올해|금년|이번\s*해|이번|작년|지난해|재작년|내년|내후년)\s*(?:(봄|여름|가을|겨울)|\s*(\d{1,2})\s*월)?/g, function (m, word, season, month) {
      var off = relativeYears(word);
      if (off === null) return m;
      var y = curY + off;
      var yName = word.replace(/\s+/g, '');
      consumed = true;
      if (season) {
        var r = seasonRange(y, season);
        r.label = yName + ' ' + season + ' · ' + r.label;
        addRange(r);
      } else if (month) {
        var mo = +month;
        if (mo < 1 || mo > 12) return ' ';
        var mr = monthRange(y, mo);
        mr.label = yName + ' ' + mo + '월 · ' + mr.label;
        addRange(mr);
      } else {
        var yr = yearRange(y);
        yr.label = yName + ' · ' + yr.label;
        addRange(yr);
      }
      return ' ';
    });

    /* 6) 2025년 / 2025 */
    text = text.replace(/(19|20)(\d{2})\s*년?/g, function (m, c1, c2) {
      consumed = true;
      addRange(yearRange(+(c1 + c2)));
      return ' ';
    });

    /* 7) 겨울 / 여름철 / 봄쯤 (연도 없이) */
    text = text.replace(new RegExp(SEASON_RE + '\\s*(?:철|시즌|쯤|무렵)?', 'g'), function (m, season) {
      consumed = true;
      addMonths(SEASON[season].months, season);
      return ' ';
    });

    /* 8) 10월 / 7월쯤 (연도 없이) */
    text = text.replace(/(\d{1,2})\s*월\s*(?:쯤|무렵|초|중순|말)?/g, function (m, ms) {
      var mo = +ms;
      if (mo < 1 || mo > 12) return m;
      consumed = true;
      addMonths([mo], mo + '월');
      return ' ';
    });

    var cleaned = text.replace(/[,.·]/g, ' ').replace(/\s+/g, ' ').trim();
    var tokens = cleaned.split(' ').filter(function (t) {
      return t && STOPWORDS.indexOf(t) === -1;
    });

    return {
      raw: String(raw || ''),
      tests: tests,
      chips: chips,
      keyword: cleaned,
      tokens: tokens,
      hasFilter: consumed,
      term: chips.length ? chips.join(' · ') : ''
    };
  }

  function haystack(item, tripName) {
    return [tripName || '', item.memo || '', item.name || '', (item.tags || []).join(' ')]
      .join(' ').toLowerCase();
  }

  function matches(item, parsed, tripName) {
    if (!parsed) return true;
    var dt = new Date(item.takenAt || item.addedAt || 0);
    if (isNaN(dt.getTime())) dt = new Date(item.addedAt || 0);
    for (var i = 0; i < parsed.tests.length; i++) {
      if (!parsed.tests[i](dt)) return false;
    }
    if (parsed.tokens && parsed.tokens.length) {
      var hay = haystack(item, tripName);
      for (var j = 0; j < parsed.tokens.length; j++) {
        if (hay.indexOf(parsed.tokens[j].toLowerCase()) === -1) return false;
      }
    }
    return true;
  }

  global.DateSearch = {
    parseQuery: parseQuery,
    matches: matches,
    SEASON: SEASON,
    relativeYears: relativeYears
  };
})(window);
