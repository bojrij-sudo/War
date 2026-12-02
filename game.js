'use strict';

/* ---------- ХОЛСТ ---------- */
var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
var W = 0, H = 0;

function resize() {
  W = cv.width = window.innerWidth;
  H = cv.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

/* ---------- ОРУЖИЕ ----------
   rate — пауза между выстрелами (мс), mag — обойма, reserve — боезапас,
   dmg — урон, spread — разброс, pellets — дробин за выстрел,
   splash — радиус взрыва, reload — время перезарядки (сек) */
var WEAPONS = {
  rifle:   { name: 'Автомат',    dmg: 14, rate: 110,  mag: 30, reserve: 150, spread: 0.09, spd: 14, pellets: 1, reload: 1.6, splash: 0,  range: 700 },
  pistol:  { name: 'Пистолет',   dmg: 18, rate: 280,  mag: 12, reserve: 72,  spread: 0.05, spd: 13, pellets: 1, reload: 1.1, splash: 0,  range: 550 },
  shotgun: { name: 'Дробовик',   dmg: 9,  rate: 800,  mag: 6,  reserve: 36,  spread: 0.28, spd: 12, pellets: 7, reload: 2.2, splash: 0,  range: 260 },
  gl:      { name: 'Гранатомёт', dmg: 80, rate: 1400, mag: 1,  reserve: 12,  spread: 0.02, spd: 9,  pellets: 1, reload: 2.4, splash: 85, range: 600 },
  grenade: { name: 'Граната',    dmg: 70, rate: 900,  mag: 3,  reserve: 6,   spread: 0.01, spd: 8,  pellets: 1, reload: 0,   splash: 95, range: 9999 }
};

/* У ботов 1–2 оружия из этого списка */
var BOT_LOADOUTS = [
  ['rifle'], ['rifle', 'pistol'], ['shotgun'],
  ['shotgun', 'pistol'], ['rifle', 'shotgun'], ['pistol']
];

/* ---------- СОСТОЯНИЕ ---------- */
var units = [], bullets = [], nades = [], booms = [], walls = [];
var mouse = { x: 0, y: 0, down: false };
var keys = {};
var player = null;
var state = 'play';
var timeStart = 0;

function makeWeapon(key) {
  var w = WEAPONS[key];
  return { key: key, ammo: w.mag, cool: 0, reloading: 0, nowReserve: w.reserve };
}

function soldier(x, y, team, slots, isPlayer) {
  return {
    type: 'soldier', x: x, y: y, r: 10,
    hp: 100, maxhp: 100, team: team,
    speed: isPlayer ? 4.2 : 2.6, aim: 0,
    weapons: slots.map(makeWeapon), wi: 0,
    nadesLeft: isPlayer ? 5 : 0,
    isPlayer: isPlayer,
    aiT: Math.random() * 1500, dest: null
  };
}

function vehicle(x, y, kind, team) {
  var t;
  if (kind === 'tank') {
    t = { r: 22, hp: 500, maxhp: 500, speed: 1.6, dmg: 90, rate: 1800, spd: 10, splash: 80, name: 'Танк' };
  } else {
    t = { r: 18, hp: 260, maxhp: 260, speed: 2.2, dmg: 16, rate: 200, spd: 13, splash: 0, name: 'БМП' };
  }
  t.type = 'vehicle'; t.kind = kind; t.x = x; t.y = y; t.team = team;
  t.aim = 0; t.cool = 0; t.aiT = 0;
  return t;
}

function newGame() {
  units = []; bullets = []; nades = []; booms = []; walls = [];
  state = 'play'; timeStart = performance.now();

  player = soldier(W / 2, H * 0.8, 0, ['rifle', 'pistol', 'shotgun', 'gl', 'grenade'], true);
  units.push(player);

  var i;
  for (i = 0; i < 3; i++) { // союзники
    units.push(soldier(W * (0.3 + 0.2 * i), H * 0.85, 0, BOT_LOADOUTS[i % BOT_LOADOUTS.length], false));
  }
  for (i = 0; i < 9; i++) { // вражеские солдаты
    units.push(soldier(100 + Math.random() * (W - 200), 80 + Math.random() * (H * 0.4), 1,
      BOT_LOADOUTS[Math.floor(Math.random() * BOT_LOADOUTS.length)], false));
  }
  units.push(vehicle(W * 0.2, H * 0.15, 'tank', 1));
  units.push(vehicle(W * 0.7, H * 0.2, 'tank', 1));
  units.push(vehicle(W * 0.45, H * 0.3, 'bmp', 1));

  for (i = 0; i < 8; i++) { // укрытия
    walls.push({
      x: Math.random() * (W - 140) + 70, y: Math.random() * (H - 260) + 140,
      w: 40 + Math.random() * 70, h: 40 + Math.random() * 60
    });
  }
  document.getElementById('btn').style.display = 'none';
  document.getElementById('msg').textContent = '';
}

/* ---------- ВВОД ---------- */
window.addEventListener('keydown', function (e) {
  keys[e.code] = true;
  if (state !== 'play' || !player) return;
  var map = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[e.code];
  if (map !== undefined && map < player.weapons.length) {
    player.wi = map; player.reloading = 0;
  }
  if (e.code === 'KeyR') startReload(player);
  if (e.code === 'KeyG' && player.nadesLeft > 0) {
    player.nadesLeft--;
    var d = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    nades.push({ x: player.x, y: player.y, vx: Math.cos(d) * 16, vy: Math.sin(d) * 16,
      t: 1100, team: 0, dmg: 70, splash: 95 });
  }
});
window.addEventListener('keyup', function (e) { keys[e.code] = false; });
cv.addEventListener('mousemove', function (e) {
  var r = cv.getBoundingClientRect();
  mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
});
cv.addEventListener('mousedown', function () { mouse.down = true; });
window.addEventListener('mouseup', function () { mouse.down = false; });
window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
document.getElementById('btn').addEventListener('click', function () { newGame(); });

/* ---------- ЛОГИКА ---------- */
function startReload(u) {
  var w = u.weapons[u.wi], c = WEAPONS[w.key];
  if (w.reloading > 0 || w.ammo >= c.mag || w.nowReserve <= 0) return;
  w.reloading = c.reload * 1000;
}

function fire(u) {
  var g = u.weapons[u.wi], c = WEAPONS[g.key];
  if (g.cool > 0 || g.reloading > 0 || g.ammo <= 0) return;
  g.cool = c.rate; g.ammo--;
  if (g.key === 'grenade') { // метание гранаты: дуга и взрыв по таймеру
    nades.push({ x: u.x, y: u.y, vx: Math.cos(u.aim) * c.spd * 2, vy: Math.sin(u.aim) * c.spd * 2,
      t: 1100, team: u.team, dmg: c.dmg, splash: c.splash });
    return;
  }
  for (var p = 0; p < c.pellets; p++) {
    var a = u.aim + (Math.random() - 0.5) * c.spread * 2;
    bullets.push({
      x: u.x + Math.cos(u.aim) * (u.r + 6), y: u.y + Math.sin(u.aim) * (u.r + 6),
      vx: Math.cos(a) * c.spd * 6, vy: Math.sin(a) * c.spd * 6,
      team: u.team, dmg: c.dmg, splash: c.splash, life: c.range / (c.spd * 6)
    });
  }
  if (g.ammo <= 0) startReload(u);
}

function boom(x, y, dmg, splash, team) {
  booms.push({ x: x, y: y, r: splash, t: 300, max: 300 });
  for (var i = 0; i < units.length; i++) {
    var v = units[i], d = Math.hypot(v.x - x, v.y - y);
    if (d < splash + v.r) hurt(v, dmg * (1 - d / (splash + v.r) * 0.6), team);
  }
  for (i = nades.length - 1; i >= 0; i--) {
    if (Math.hypot(nades[i].x - x, nades[i].y - y) < splash) nades[i].t = 0;
  }
}

function hurt(v, dmg, fromTeam) {
  if (v.hp <= 0) return;
  v.hp -= dmg;
  if (v.hp <= 0) { v.hp = 0; boom(v.x, v.y, 10, 30, fromTeam); }
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function nearest(u) {
  var best = null, bd = 1e9;
  for (var i = 0; i < units.length; i++) {
    var t = units[i];
    if (t.team === u.team || t.hp <= 0) continue;
    var d = dist(u, t);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function hitWall(x, y) {
  for (var i = 0; i < walls.length; i++) {
    var w = walls[i];
    if (x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h) return true;
  }
  return false;
}

function moveUnit(u, dx, dy) {
  if (!hitWall(u.x + dx, u.y)) u.x += dx;
  if (!hitWall(u.x, u.y + dy)) u.y += dy;
  u.x = Math.max(u.r, Math.min(W - u.r, u.x));
  u.y = Math.max(u.r, Math.min(H - u.r, u.y));
}

function update(dt) {
  if (state !== 'play') return;

  /* игрок */
  if (player.hp > 0) {
    var dx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    var dy = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
    if (dx || dy) {
      var l = Math.hypot(dx, dy);
      moveUnit(player, dx / l * player.speed, dy / l * player.speed);
    }
    player.aim = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    if (mouse.down) fire(player);
  }

  /* боты и техника */
  for (var i = 0; i < units.length; i++) {
    var u = units[i];
    if (u.isPlayer || u.hp <= 0) continue;
    var foe = nearest(u);
    if (!foe) continue;
    var range = u.type === 'vehicle'
      ? (u.kind === 'tank' ? 550 : 400)
      : WEAPONS[u.weapons[u.wi].key].range * 0.85;
    var d = dist(u, foe);
    u.aim = Math.atan2(foe.y - u.y, foe.x - u.x);
    u.aiT -= dt;
    if (u.aiT <= 0) { // меняем направление манёвра
      u.aiT = 800 + Math.random() * 1500;
      var a = Math.random() * Math.PI * 2;
      u.dest = { x: u.x + Math.cos(a) * 160, y: u.y + Math.sin(a) * 160 };
    }
    if (d > range * 0.7) {
      var tx = (u.dest ? u.dest.x : foe.x) - u.x;
      var ty = (u.dest ? u.dest.y : foe.y) - u.y;
      var tl = Math.hypot(tx, ty) || 1;
      moveUnit(u, tx / tl * u.speed, ty / tl * u.speed);
    }
    if (u.type === 'vehicle') {
      u.cool -= dt;
      if (u.cool <= 0 && d < range) {
        u.cool = u.rate;
        var va = u.aim + (Math.random() - 0.5) * 0.12;
        bullets.push({
          x: u.x + Math.cos(u.aim) * (u.r + 10), y: u.y + Math.sin(u.aim) * (u.r + 10),
          vx: Math.cos(va) * u.spd * 6, vy: Math.sin(va) * u.spd * 6,
          team: u.team, dmg: u.dmg, splash: u.splash, life: range / (u.spd * 6)
        });
      }
    } else if (d < range) {
      fire(u);
    }
  }

  /* перезарядка и кулдауны */
  for (i = 0; i < units.length; i++) {
    var su = units[i];
    if (su.hp <= 0 || !su.weapons) continue;
    for (var j = 0; j < su.weapons.length; j++) {
      var g = su.weapons[j];
      if (g.cool > 0) g.cool -= dt;
      if (g.reloading > 0) {
        g.reloading -= dt;
        if (g.reloading <= 0) {
          var c = WEAPONS[g.key], need = c.mag - g.ammo, take = Math.min(need, g.nowReserve);
          g.ammo += take; g.nowReserve -= take;
        }
      }
    }
  }

  /* пули */
  for (i = bullets.length - 1; i >= 0; i--) {
    var b = bullets[i];
    b.x += b.vx * dt / 16.7; b.y += b.vy * dt / 16.7;
    b.life -= dt / 16.7;
    var dead = b.life <= 0 || b.x < 0 || b.x > W || b.y < 0 || b.y > H || hitWall(b.x, b.y);
    if (!dead) {
      for (var k = 0; k < units.length; k++) {
        var t2 = units[k];
        if (t2.team === b.team || t2.hp <= 0) continue;
        if (Math.hypot(t2.x - b.x, t2.y - b.y) < t2.r + 2) { hurt(t2, b.dmg, b.team); dead = true; break; }
      }
    }
    if (dead) {
      if (b.splash > 0) boom(b.x, b.y, b.dmg, b.splash, b.team);
      bullets.splice(i, 1);
    }
  }

  /* гранаты */
  for (i = nades.length - 1; i >= 0; i--) {
    var n = nades[i];
    n.x += n.vx * dt / 16.7; n.y += n.vy * dt / 16.7;
    n.vx *= 0.93; n.vy *= 0.93; n.t -= dt;
    if (n.t <= 0 || hitWall(n.x, n.y)) {
      boom(n.x, n.y, n.dmg, n.splash, n.team);
      nades.splice(i, 1);
    }
  }

  /* взрывы */
  for (i = booms.length - 1; i >= 0; i--) {
    booms[i].t -= dt;
    if (booms[i].t <= 0) booms.splice(i, 1);
  }

  /* итог раунда */
  var alive = function (team) {
    var n = 0;
    for (var m = 0; m < units.length; m++) if (units[m].team === team && units[m].hp > 0) n++;
    return n;
  };
  if (alive(1) === 0) {
    state = 'win';
    document.getElementById('msg').textContent =
      'ПОБЕДА! Время: ' + Math.round((performance.now() - timeStart) / 1000) + ' с';
  } else if (player.hp <= 0) {
    state = 'lose';
    document.getElementById('msg').textContent = 'ВЫ ПОГИБЛИ';
  }
  if (state !== 'play') document.getElementById('btn').style.display = 'block';
}

/* ---------- РИСОВАНИЕ ---------- */
function drawSoldier(u) {
  ctx.save();
  ctx.translate(u.x, u.y); ctx.rotate(u.aim);
  ctx.fillStyle = u.team === 0 ? '#4a90d9' : '#d94a4a';
  ctx.beginPath(); ctx.arc(0, 0, u.r, 0, 7); ctx.fill();
  ctx.fillStyle = u.isPlayer ? '#ffe08a' : '#222';
  ctx.fillRect(4, -3, u.r + 7, 6);
  ctx.restore();
  if (u.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(u.x + Math.cos(u.aim) * 60, u.y + Math.sin(u.aim) * 60);
    ctx.stroke();
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(u.x - 12, u.y - u.r - 8, 24, 4);
  ctx.fillStyle = u.team === 0 ? '#3f6' : '#f55';
  ctx.fillRect(u.x - 12, u.y - u.r - 8, 24 * u.hp / u.maxhp, 4);
}

function drawVehicle(u) {
  ctx.save();
  ctx.translate(u.x, u.y); ctx.rotate(u.aim);
  ctx.fillStyle = u.team === 0 ? '#3d6fb8' : '#b83d3d';
  if (u.kind === 'tank') {
    ctx.fillRect(-u.r, -u.r * 0.7, u.r * 2, u.r * 1.4);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, -3, u.r + 16, 6);
    ctx.fillStyle = '#333';
    ctx.fillRect(-u.r - 2, -u.r * 0.8, 6, u.r * 1.6);
    ctx.fillRect(u.r - 4, -u.r * 0.8, 6, u.r * 1.6);
  } else {
    ctx.fillRect(-u.r, -u.r * 0.55, u.r * 2, u.r * 1.1);
    ctx.fillStyle = '#222';
    ctx.fillRect(0, -2, u.r + 12, 4);
  }
  ctx.restore();
  ctx.fillStyle = '#000';
  ctx.fillRect(u.x - 16, u.y - u.r - 10, 32, 4);
  ctx.fillStyle = u.team === 0 ? '#3f6' : '#f55';
  ctx.fillRect(u.x - 16, u.y - u.r - 10, 32 * u.hp / u.maxhp, 4);
}

function draw() {
  ctx.fillStyle = '#3d5a3d';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  var x, y;
  for (x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.fillStyle = '#5a4a32';
  for (var i = 0; i < walls.length; i++) ctx.fillRect(walls[i].x, walls[i].y, walls[i].w, walls[i].h);
  for (i = 0; i < units.length; i++) {
    var u = units[i];
    if (u.hp <= 0) continue;
    if (u.type === 'vehicle') drawVehicle(u); else drawSoldier(u);
  }
  ctx.fillStyle = '#ffd54a';
  for (i = 0; i < bullets.length; i++) {
    ctx.beginPath();
    ctx.arc(bullets[i].x, bullets[i].y, bullets[i].splash > 0 ? 4 : 2, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#7a5a2a';
  for (i = 0; i < nades.length; i++) {
    ctx.beginPath(); ctx.arc(nades[i].x, nades[i].y, 4, 0, 7); ctx.fill();
  }
  for (i = 0; i < booms.length; i++) {
    var bm = booms[i];
    ctx.globalAlpha = bm.t / bm.max;
    ctx.fillStyle = '#ff9040';
    ctx.beginPath();
    ctx.arc(bm.x, bm.y, bm.r * (1 - bm.t / bm.max) + 10, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (player) {
    var g = player.weapons[player.wi], c = WEAPONS[g.key];
    var s = 'HP: ' + Math.max(0, Math.round(player.hp)) + '\n';
    s += c.name + '  ' + g.ammo + '/' + c.mag + '  (запас: ' + g.nowReserve + ')\n';
    s += 'Гранаты: ' + player.nadesLeft + '   Слот 1–5 — оружие, R — перезарядка, G — граната';
    if (g.reloading > 0) s += '\nПЕРЕЗАРЯДКА...';
    document.getElementById('hud').textContent = s;
  }
}

/* ---------- ЦИКЛ ---------- */
var last = performance.now();
function loop(t) {
  var dt = Math.min(50, t - last);
  last = t;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
newGame();
requestAnimationFrame(loop);
