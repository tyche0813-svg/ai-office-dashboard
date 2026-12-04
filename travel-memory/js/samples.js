/* samples.js — 첫 화면에서 바로 눌러 볼 수 있는 샘플 여행 사진 8장을 Canvas 로 그린다.
   외부 이미지·CDN 없음. 각 장면은 시드 고정 난수로 그려서 매번 같은 그림이 나온다. */
(function (global) {
  'use strict';

  var W = 1080;
  var H = 810;

  var PRESETS = [
    { trip: '제주도', date: '2025-07-18T17:42:00', memo: '협재 바다. 물이 너무 맑아서 발끝이 다 보였다', scene: 'beachSunset', seed: 1107, name: '협재해변' },
    { trip: '제주도', date: '2025-07-19T06:18:00', memo: '성산일출봉 일출. 새벽 5시에 일어난 보람이 있었다', scene: 'sunrisePeak', seed: 2207, name: '성산일출봉' },
    { trip: '도쿄', date: '2024-10-12T21:35:00', memo: '시부야 스크램블. 사람이 이렇게 많을 수가', scene: 'cityNight', seed: 3310, name: '시부야' },
    { trip: '도쿄', date: '2024-10-13T10:12:00', memo: '아사쿠사 센소지. 가을 하늘이 유난히 높았다', scene: 'templeDay', seed: 4410, name: '아사쿠사' },
    { trip: '강릉', date: '2025-04-05T15:20:00', memo: '안목해변 카페에서 커피 한 잔. 봄바람이 좋았다', scene: 'cafeDay', seed: 5504, name: '안목해변' },
    { trip: '강릉', date: '2025-04-06T09:05:00', memo: '경포호 산책. 벚꽃이 막 피기 시작했다', scene: 'lakePine', seed: 6604, name: '경포호' },
    { trip: '부산', date: '2024-12-20T19:48:00', memo: '해운대 겨울 밤. 바다가 검었다', scene: 'nightBeach', seed: 7712, name: '해운대' },
    { trip: '부산', date: '2024-12-21T13:30:00', memo: '감천문화마을 골목. 겨울 햇살이 따뜻했다', scene: 'village', seed: 8812, name: '감천문화마을' }
  ];

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function grad(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function sun(ctx, x, y, r, inner, outer) {
    var g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 6);
    g.addColorStop(0, inner);
    g.addColorStop(0.25, outer);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function ridge(ctx, baseY, amp, step, color, rand, flip) {
    ctx.beginPath();
    ctx.moveTo(-20, H);
    ctx.lineTo(-20, baseY);
    var x = -20;
    var up = true;
    while (x < W + 40) {
      var w = step * (0.6 + rand() * 0.8);
      var peakY = baseY - amp * (0.45 + rand() * 0.55) * (up ? 1 : 0.55);
      ctx.lineTo(x + w / 2, peakY);
      x += w;
      ctx.lineTo(x, baseY - amp * 0.12 * rand());
      up = !up;
    }
    ctx.lineTo(W + 40, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function birds(ctx, rand, y, count, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    for (var i = 0; i < count; i++) {
      var x = 80 + rand() * (W - 200);
      var yy = y + rand() * 120;
      var s = 8 + rand() * 12;
      ctx.beginPath();
      ctx.moveTo(x - s, yy);
      ctx.quadraticCurveTo(x - s / 2, yy - s * 0.6, x, yy);
      ctx.quadraticCurveTo(x + s / 2, yy - s * 0.6, x + s, yy);
      ctx.stroke();
    }
  }

  function grain(ctx, rand, amount) {
    ctx.save();
    for (var i = 0; i < amount; i++) {
      var x = rand() * W;
      var y = rand() * H;
      var a = 0.02 + rand() * 0.05;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')';
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.restore();
  }

  function vignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.92);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function dateStamp(ctx, iso) {
    var d = new Date(iso);
    var txt = String(d.getFullYear()).slice(2) + ' ' +
      ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + ('0' + d.getDate()).slice(-2);
    ctx.save();
    ctx.font = '600 34px "Courier New", monospace';
    ctx.fillStyle = 'rgba(255,180,90,0.72)';
    ctx.shadowColor = 'rgba(120,40,0,0.5)';
    ctx.shadowBlur = 8;
    ctx.textAlign = 'right';
    ctx.fillText(txt, W - 46, H - 40);
    ctx.restore();
  }

  function finish(ctx, rand, iso) {
    grain(ctx, rand, 2600);
    vignette(ctx);
    dateStamp(ctx, iso);
  }

  /* ── 장면들 ─────────────────────────────────────────────── */
  var scenes = {};

  scenes.beachSunset = function (ctx, rand) {
    var horizon = H * 0.58;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon, [
      [0, '#2c2350'], [0.35, '#8f4a63'], [0.7, '#e2785f'], [1, '#ffc98a']
    ]);
    ctx.fillRect(0, 0, W, horizon);
    sun(ctx, W * 0.67, horizon - 26, 54, 'rgba(255,246,214,0.98)', 'rgba(255,196,120,0.55)');

    ctx.fillStyle = grad(ctx, 0, horizon, 0, H * 0.84, [[0, '#4a5f78'], [0.5, '#2a3d52'], [1, '#182637']]);
    ctx.fillRect(0, horizon, W, H * 0.84 - horizon);

    ctx.save();
    for (var i = 0; i < 90; i++) {
      var y = horizon + rand() * (H * 0.84 - horizon);
      var w = 20 + rand() * 180 * (1 - (y - horizon) / 260);
      ctx.fillStyle = 'rgba(255,205,150,' + (0.05 + rand() * 0.22) + ')';
      ctx.fillRect(W * 0.67 - w / 2 + (rand() - 0.5) * 200, y, Math.max(w, 6), 1.6);
    }
    ctx.restore();

    ctx.fillStyle = grad(ctx, 0, H * 0.83, 0, H, [[0, '#f0dcc0'], [1, '#c9a97f']]);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.86);
    ctx.bezierCurveTo(W * 0.3, H * 0.82, W * 0.72, H * 0.9, W, H * 0.84);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.862);
    ctx.bezierCurveTo(W * 0.3, H * 0.822, W * 0.72, H * 0.902, W, H * 0.842);
    ctx.stroke();

    // 파라솔 실루엣
    ctx.fillStyle = 'rgba(30,22,32,0.82)';
    ctx.beginPath();
    ctx.moveTo(W * 0.17, H * 0.735);
    ctx.lineTo(W * 0.30, H * 0.735);
    ctx.lineTo(W * 0.235, H * 0.665);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(W * 0.232, H * 0.73, 5, H * 0.14);

    birds(ctx, rand, 120, 3, 'rgba(40,28,42,0.5)');
  };

  scenes.sunrisePeak = function (ctx, rand) {
    var horizon = H * 0.7;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon, [
      [0, '#1d2b4d'], [0.45, '#6a5a7d'], [0.72, '#e08a6b'], [1, '#ffdca8']
    ]);
    ctx.fillRect(0, 0, W, horizon);
    sun(ctx, W * 0.5, horizon - 34, 46, 'rgba(255,248,222,1)', 'rgba(255,180,120,0.5)');

    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    for (var i = 0; i < 4; i++) {
      ctx.fillRect(0, horizon - 90 - i * 34, W, 10 + i * 4);
    }

    ridge(ctx, horizon + 20, 150, 250, '#2b3a55', rand, false);
    ridge(ctx, horizon + 70, 190, 320, '#1b2740', rand, true);
    ridge(ctx, horizon + 140, 220, 380, '#0e1626', rand, false);

    // 성산일출봉 느낌의 봉우리
    ctx.fillStyle = '#121c2b';
    ctx.beginPath();
    ctx.moveTo(W * 0.29, H);
    ctx.lineTo(W * 0.38, H * 0.60);
    ctx.quadraticCurveTo(W * 0.43, H * 0.54, W * 0.49, H * 0.62);
    ctx.lineTo(W * 0.6, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(120,150,120,0.20)';
    ctx.beginPath();
    ctx.moveTo(W * 0.38, H * 0.60);
    ctx.quadraticCurveTo(W * 0.43, H * 0.54, W * 0.49, H * 0.62);
    ctx.lineTo(W * 0.47, H);
    ctx.lineTo(W * 0.41, H);
    ctx.closePath();
    ctx.fill();

    birds(ctx, rand, 90, 4, 'rgba(30,26,40,0.45)');
  };

  scenes.cityNight = function (ctx, rand) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, H, [[0, '#080c22'], [0.55, '#1b1436'], [1, '#2a1c3d']]);
    ctx.fillRect(0, 0, W, H);

    // 달
    ctx.fillStyle = 'rgba(255,244,214,0.9)';
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.16, 30, 0, Math.PI * 2);
    ctx.fill();

    var baseY = H * 0.74;
    for (var layer = 0; layer < 2; layer++) {
      var alpha = layer === 0 ? 0.55 : 1;
      var x = -40;
      while (x < W + 40) {
        var w = 60 + rand() * 90;
        var h = 90 + rand() * (layer === 0 ? 200 : 300);
        var top = baseY - h;
        ctx.fillStyle = layer === 0 ? 'rgba(20,20,48,' + alpha + ')' : 'rgba(9,10,24,1)';
        ctx.fillRect(x, top, w - 6, h + 120);
        if (layer === 1) {
          for (var wy = top + 16; wy < baseY + 60; wy += 22) {
            for (var wx = x + 10; wx < x + w - 18; wx += 18) {
              if (rand() > 0.62) {
                ctx.fillStyle = rand() > 0.25 ? 'rgba(255,214,140,' + (0.35 + rand() * 0.5) + ')' : 'rgba(140,220,255,0.45)';
                ctx.fillRect(wx, wy, 7, 10);
              }
            }
          }
        }
        x += w;
      }
    }

    // 도로와 불빛
    ctx.fillStyle = grad(ctx, 0, baseY + 80, 0, H, [[0, '#120e22'], [1, '#05050d']]);
    ctx.fillRect(0, baseY + 80, W, H - baseY - 80);
    for (var i = 0; i < 40; i++) {
      var px = rand() * W;
      var py = baseY + 100 + rand() * (H - baseY - 120);
      var r = 2 + rand() * 26;
      var g2 = ctx.createRadialGradient(px, py, 0, px, py, r);
      g2.addColorStop(0, 'rgba(255,210,150,0.30)');
      g2.addColorStop(1, 'rgba(255,210,150,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,120,0.5)';
    for (var s = 0; s < 6; s++) ctx.fillRect(rand() * W, baseY + 150 + rand() * 120, 90 + rand() * 90, 3);
  };

  scenes.templeDay = function (ctx, rand) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, H * 0.7, [[0, '#a9cce8'], [0.6, '#d9e7ef'], [1, '#f6efe1']]);
    ctx.fillRect(0, 0, W, H);

    // 구름
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (var c = 0; c < 5; c++) {
      var cx = rand() * W, cy = 90 + rand() * 200, cr = 40 + rand() * 70;
      for (var k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(cx + k * cr * 0.7, cy + (k % 2) * 12, cr * (0.7 + rand() * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 뒤 산
    ridge(ctx, H * 0.62, 70, 260, 'rgba(96,122,120,0.55)', rand, false);
    // 나무
    ctx.fillStyle = 'rgba(36,58,48,0.9)';
    for (var t = 0; t < 12; t++) {
      var tx = 40 + rand() * (W - 80);
      var th = 80 + rand() * 90;
      ctx.beginPath();
      ctx.arc(tx, H * 0.63 - th * 0.5, th * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // 절 지붕 (기와)
    var roofY = H * 0.5;
    ctx.fillStyle = '#2f2a2a';
    ctx.beginPath();
    ctx.moveTo(W * 0.14, roofY + 60);
    ctx.quadraticCurveTo(W * 0.5, roofY - 10, W * 0.86, roofY + 60);
    ctx.quadraticCurveTo(W * 0.5, roofY + 26, W * 0.14, roofY + 60);
    ctx.fill();
    ctx.fillStyle = '#4a3b38';
    ctx.beginPath();
    ctx.moveTo(W * 0.14, roofY + 60);
    ctx.quadraticCurveTo(W * 0.5, roofY - 10, W * 0.86, roofY + 60);
    ctx.lineTo(W * 0.82, roofY + 96);
    ctx.quadraticCurveTo(W * 0.5, roofY + 44, W * 0.18, roofY + 96);
    ctx.closePath();
    ctx.fill();

    // 기둥과 벽
    ctx.fillStyle = '#8d3b32';
    ctx.fillRect(W * 0.22, roofY + 96, 26, H * 0.22);
    ctx.fillRect(W * 0.74, roofY + 96, 26, H * 0.22);
    ctx.fillStyle = 'rgba(240,228,206,0.92)';
    ctx.fillRect(W * 0.26, roofY + 96, W * 0.48, H * 0.18);
    ctx.fillStyle = 'rgba(60,46,40,0.75)';
    for (var i = 0; i < 4; i++) ctx.fillRect(W * (0.30 + i * 0.10), roofY + 110, 8, H * 0.14);

    // 돌바닥
    ctx.fillStyle = grad(ctx, 0, H * 0.78, 0, H, [[0, '#c9bda9'], [1, '#9d9384']]);
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (var l = 0; l < 7; l++) {
      ctx.beginPath();
      ctx.moveTo(0, H * (0.79 + l * 0.03));
      ctx.lineTo(W, H * (0.785 + l * 0.03));
      ctx.stroke();
    }
  };

  scenes.cafeDay = function (ctx, rand) {
    var horizon = H * 0.52;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon, [[0, '#9fd2ea'], [0.7, '#cfe7f1'], [1, '#f2f6f4']]);
    ctx.fillRect(0, 0, W, horizon);
    ctx.fillStyle = grad(ctx, 0, horizon, 0, H * 0.78, [[0, '#3f8fa8'], [0.6, '#5cabc0'], [1, '#8fc9d4']]);
    ctx.fillRect(0, horizon, W, H * 0.78 - horizon);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    for (var i = 0; i < 26; i++) {
      var y = horizon + 8 + rand() * (H * 0.24);
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(rand() <= 0.5 ? 0 : W * 0.6, y);
      ctx.lineTo(W * 0.4 + rand() * W * 0.6, y + (rand() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.fillStyle = grad(ctx, 0, H * 0.76, 0, H, [[0, '#f0e2c8'], [1, '#d8c3a0']]);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.79);
    ctx.bezierCurveTo(W * 0.35, H * 0.75, W * 0.7, H * 0.82, W, H * 0.775);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // 테이블 + 커피 + 파라솔
    ctx.fillStyle = 'rgba(36,32,34,0.86)';
    ctx.beginPath();
    ctx.ellipse(W * 0.62, H * 0.845, 150, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(W * 0.615, H * 0.845, 12, H * 0.14);
    // 컵
    ctx.fillStyle = '#f7f2ea';
    ctx.beginPath();
    ctx.moveTo(W * 0.585, H * 0.795);
    ctx.lineTo(W * 0.635, H * 0.795);
    ctx.lineTo(W * 0.626, H * 0.845);
    ctx.lineTo(W * 0.594, H * 0.845);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4326';
    ctx.beginPath();
    ctx.ellipse(W * 0.61, H * 0.796, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // 김이
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    for (var s = 0; s < 3; s++) {
      ctx.beginPath();
      ctx.moveTo(W * (0.60 + s * 0.012), H * 0.79);
      ctx.quadraticCurveTo(W * (0.605 + s * 0.012), H * 0.76, W * (0.597 + s * 0.012), H * 0.735);
      ctx.stroke();
    }
    // 파라솔
    ctx.fillStyle = 'rgba(232,96,60,0.9)';
    ctx.beginPath();
    ctx.moveTo(W * 0.06, H * 0.45);
    ctx.lineTo(W * 0.42, H * 0.45);
    ctx.lineTo(W * 0.24, H * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(250,246,238,0.92)';
    ctx.beginPath();
    ctx.moveTo(W * 0.16, H * 0.45);
    ctx.lineTo(W * 0.32, H * 0.45);
    ctx.lineTo(W * 0.24, H * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40,36,34,0.85)';
    ctx.fillRect(W * 0.238, H * 0.45, 5, H * 0.42);

    birds(ctx, rand, 110, 2, 'rgba(60,80,90,0.45)');
  };

  scenes.lakePine = function (ctx, rand) {
    var horizon = H * 0.54;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon, [[0, '#dfeaf3'], [0.65, '#f3ece2'], [1, '#fbe4d4']]);
    ctx.fillRect(0, 0, W, horizon);
    // 벚꽃
    ctx.fillStyle = 'rgba(240,170,180,0.55)';
    for (var b = 0; b < 26; b++) {
      ctx.beginPath();
      ctx.arc(W * (0.02 + rand() * 0.5), horizon * (0.15 + rand() * 0.55), 12 + rand() * 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5b6b64';
    ridge(ctx, horizon + 6, 46, 300, 'rgba(110,130,125,0.5)', rand, false);

    // 호수
    ctx.fillStyle = grad(ctx, 0, horizon, 0, H, [[0, '#8aa7b4'], [0.4, '#6d8d9e'], [1, '#48616f']]);
    ctx.fillRect(0, horizon, W, H - horizon);
    // 반사
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = 'rgba(255,236,220,1)';
    for (var i = 0; i < 40; i++) {
      var y = horizon + 6 + rand() * (H - horizon - 10);
      ctx.fillRect(rand() * W, y, 40 + rand() * 200, 2);
    }
    ctx.restore();

    // 소나무 실루엣 좌우
    function pine(x, baseY, h, color, r) {
      ctx.fillStyle = color;
      ctx.fillRect(x - 5, baseY - h * 0.3, 10, h * 0.34);
      for (var t = 0; t < 3; t++) {
        var ty = baseY - h * (0.35 + t * 0.2);
        var tw = h * (0.42 - t * 0.1);
        ctx.beginPath();
        ctx.moveTo(x - tw, ty);
        ctx.lineTo(x + tw, ty);
        ctx.lineTo(x, ty - h * 0.32);
        ctx.closePath();
        ctx.fill();
      }
    }
    pine(W * 0.10, H * 0.92, 420, '#1d2b26', rand);
    pine(W * 0.20, H * 0.97, 330, '#233430', rand);
    pine(W * 0.90, H * 0.94, 380, '#1b2925', rand);

    // 산책로
    ctx.fillStyle = 'rgba(226,210,186,0.95)';
    ctx.beginPath();
    ctx.moveTo(W * 0.35, H * 0.80);
    ctx.quadraticCurveTo(W * 0.6, H * 0.9, W, H * 0.97);
    ctx.lineTo(W, H);
    ctx.lineTo(W * 0.2, H);
    ctx.quadraticCurveTo(W * 0.24, H * 0.88, W * 0.35, H * 0.80);
    ctx.closePath();
    ctx.fill();
  };

  scenes.nightBeach = function (ctx, rand) {
    var horizon = H * 0.6;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon, [[0, '#050a18'], [0.6, '#101c33'], [1, '#1d3350']]);
    ctx.fillRect(0, 0, W, horizon);
    // 별
    for (var s = 0; s < 90; s++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.15 + rand() * 0.5) + ')';
      ctx.fillRect(rand() * W, rand() * horizon * 0.85, 2, 2);
    }
    // 달
    ctx.fillStyle = 'rgba(250,246,228,0.95)';
    ctx.beginPath();
    ctx.arc(W * 0.28, H * 0.18, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(250,246,228,0.10)';
    ctx.beginPath();
    ctx.arc(W * 0.28, H * 0.18, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = grad(ctx, 0, horizon, 0, H * 0.82, [[0, '#0d1a2a'], [1, '#050a12']]);
    ctx.fillRect(0, horizon, W, H * 0.82 - horizon);
    // 달빛 길
    for (var i = 0; i < 60; i++) {
      var y = horizon + rand() * (H * 0.82 - horizon);
      var w = 10 + rand() * 90 * (1 - (y - horizon) / 240);
      ctx.fillStyle = 'rgba(180,214,240,' + (0.04 + rand() * 0.18) + ')';
      ctx.fillRect(W * 0.28 - w / 2 + (rand() - 0.5) * 120, y, Math.max(w, 4), 2);
    }
    // 모래
    ctx.fillStyle = grad(ctx, 0, H * 0.8, 0, H, [[0, '#2b3547'], [1, '#151d29']]);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.84);
    ctx.quadraticCurveTo(W * 0.5, H * 0.79, W, H * 0.86);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    // 사람 실루엣
    ctx.fillStyle = 'rgba(4,7,12,0.95)';
    ctx.beginPath();
    ctx.arc(W * 0.66, H * 0.775, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(W * 0.655, H * 0.79, 26, 70);
    ctx.fillRect(W * 0.655, H * 0.855, 9, 60);
    ctx.fillRect(W * 0.674, H * 0.855, 9, 60);
  };

  scenes.village = function (ctx, rand) {
    var horizon = H * 0.34;
    ctx.fillStyle = grad(ctx, 0, 0, 0, horizon + 80, [[0, '#cfe0ea'], [0.6, '#f6dfc4'], [1, '#f9c9a0']]);
    ctx.fillRect(0, 0, W, horizon + 80);
    ctx.fillStyle = grad(ctx, 0, horizon, 0, horizon + 60, [[0, '#7aa3b4'], [1, '#a9c6cc']]);
    ctx.fillRect(0, horizon, W, 60);

    // 언덕
    ctx.fillStyle = '#8a9a72';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.42);
    ctx.quadraticCurveTo(W * 0.5, H * 0.30, W, H * 0.44);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    var colors = ['#f2c14e', '#e07a5f', '#7bc4c4', '#f7f3ea', '#c9a227', '#93b7be', '#e8a87c'];
    for (var i = 0; i < 22; i++) {
      var bx = 40 + rand() * (W - 220);
      var by = H * (0.42 + rand() * 0.42);
      var bw = 70 + rand() * 80;
      var bh = 60 + rand() * 80;
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(120,70,60,0.9)';
      ctx.beginPath();
      ctx.moveTo(bx - 8, by);
      ctx.lineTo(bx + bw + 8, by);
      ctx.lineTo(bx + bw * 0.8, by - 26);
      ctx.lineTo(bx + bw * 0.2, by - 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (var w = 0; w < 2; w++) ctx.fillRect(bx + 12 + w * 30, by + 18, 16, 18);
      ctx.fillStyle = 'rgba(90,60,50,0.55)';
      ctx.fillRect(bx + bw * 0.42, by + bh - 34, 18, 34);
    }

    // 골목 계단
    ctx.fillStyle = 'rgba(235,224,205,0.9)';
    for (var s = 0; s < 9; s++) {
      ctx.fillRect(W * 0.44 + s * 4, H * 0.66 + s * 26, 120 - s * 8, 18);
    }
  };

  function render(sceneKey, seed, iso) {
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var rand = rng(seed);
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, W, H);
    (scenes[sceneKey] || scenes.beachSunset)(ctx, rand);
    finish(ctx, rand, iso);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('샘플 사진을 만들지 못했습니다.'));
      }, 'image/jpeg', 0.86);
    });
  }

  function list() {
    return PRESETS.map(function (p, i) { return Object.assign({}, p, { order: i }); });
  }

  global.Samples = { list: list, render: render, WIDTH: W, HEIGHT: H };
})(window);
