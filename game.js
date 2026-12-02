'use strict';

/* ---------- ХОЛСТ, СЦЕНА, КАМЕРА ---------- */
var cv = document.getElementById('cv');
if (!cv) {
  console.error('Элемент <canvas id="cv"> не найден в HTML!');
  throw new Error('Проверьте index.html');
}

var renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.shadowMap.enabled = true;
var scene = new THREE.Scene();
scene.background = new THREE.Color(0x87a9d6);
scene.fog = new THREE.Fog(0x87a9d6, 60, 160);

var camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

/* свет */
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x4a5a3a, 0.9));
var sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(30, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);

/* земля */
var ARENA = 70; // половина стороны поля
var ground = new THREE.Mesh(
  new THREE.PlaneGeometry(ARENA * 2, ARENA * 2),
  new THREE.MeshLambertMaterial({ color: 0x4a7c3a })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ---------- ОРУЖИЕ ---------- */
var WEAPONS = {
  rifle:   { name: 'Автомат',    dmg: 14, rate: 0.11, mag: 30, reserve: 150, spread: 0.05, spd: 70, pellets: 1, reload: 1.6, splash: 0,   range: 35 },
  pistol:  { name: 'Пистолет',   dmg: 18, rate: 0.28, mag: 12, reserve: 72,  spread: 0.03, spd: 65, pellets: 1, reload: 1.1, splash: 0,   range: 28 },
  shotgun: { name: 'Дробовик',   dmg: 9,  rate: 0.8,  mag: 6,  reserve: 36,  spread: 0.16, spd: 50, pellets: 7, reload: 2.2, splash: 0,   range: 13 },
  gl:      { name: 'Гранатомёт', dmg: 80, rate: 1.4,  mag: 1,  reserve: 12,  spread: 0.01, spd: 30, pellets: 1, reload: 2.4, splash: 4.2, range: 30 },
  grenade: { name: 'Граната',    dmg: 70, rate: 0.9,  mag: 3,  reserve: 6,   spread: 0.01, spd: 16, pellets: 1, reload: 0,   splash: 4.8, range: 9999 }
};

var BOT_LOADOUTS = [
  ['rifle'], ['rifle', 'pistol'], ['shotgun'],
  ['shotgun', 'pistol'], ['rifle', 'shotgun'], ['pistol']
];

/* ---------- СОСТОЯНИЕ ---------- */
var units = , bullets = , nades = , booms = , walls = ;
var mouse = { down: false }, keys = {};
var player = null, state = 'menu', timeStart = 0; // Изменил на 'menu' для безопасности
var yaw = 0;

function makeWeapon(key) {
  var w = WEAPONS[key];
  return { key: key, ammo: w.mag, cool: 0, reloading: 0, nowReserve: w.reserve };
}

/* ---------- ПОЛОСКИ ЗДОРОВЬЯ ---------- */
function barGroup(width) {
  var g = new THREE.Group();
  var bg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.22),
    new THREE.MeshBasicMaterial({ color: 0x000000 }));
  var fill = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
  fill.position.z = 0.01;
  g.add(bg); g.add(fill);
  g.userData.fill = fill;
  return g;
}

function updateBar(u) {
  if (!u || !u.bar) return;
  var fill = u.bar.userData.fill;
  if (!fill) return;
  var w = u.bar.children.geometry.parameters.width;
  var frac = Math.max(0.01, u.hp / u.maxhp);
  fill.scale.x = frac;
  fill.position.x = -(w * (1 - frac)) / 2;
  fill.material.color.set(u.team === 0 ? 0x33ff66 : 0xff4444);
}

/* ---------- СОЛДАТ ---------- */
function soldier(x, z, team, slots, isPlayer) {
  var u = {
    type: 'soldier', x: x, z: z, r: 0.6, h: 1.8,
    hp: 100, maxhp: 100, team: team,
    speed: isPlayer ? 8 : 5, aim: 0,
    weapons: slots.map(makeWeapon), wi: 0,
    nadesLeft: isPlayer ? 5 : 0,
    isPlayer: isPlayer,
    aiT: Math.random() * 1.5, dest: null
  };
  var matBody = new THREE.MeshLambertMaterial({ color: team === 0 ? 0x3d6fb8 : 0xb83d3d });
  var mesh = new THREE.Group();
  var body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.15, 10), matBody);
  body.position.y = 0.85;
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshLambertMaterial({ color: isPlayer ? 0xf0c070 : (team === 0 ? 0x2c4f80 : 0x802c2c) }));
  head.position.y = 1.6;
  var gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.9),
    new THREE.MeshLambertMaterial({ color: 0x222222 }));
  gun.position.set(0.3, 1.25, 0.5);
  body.castShadow = head.castShadow = true;
  mesh.add(body); mesh.add(head); mesh.add(gun);
  u.mesh = mesh;
  u.bar = barGroup(1.4);
  scene.add(mesh); scene.add(u.bar);
  return u;
}

/* ---------- ТЕХНИКА ---------- */
function vehicle(x, z, kind, team) {
  var t;
  if (kind === 'tank') {
    t = { r: 2.4, hp: 500, maxhp: 500, speed: 3, dmg: 90, rate: 1.8, spd: 40, splash: 5, name: 'Танк' };
  } else {
    t = { r: 1.9, hp: 260, maxhp: 260, speed: 4, dmg: 16, rate: 0.2, spd: 70, splash: 0, name: 'БМП' };
  }
  t.type = 'vehicle'; t.kind = kind; t.x = x; t.z = z; t.team = team;
  t.aim = 0; t.cool = 0; t.aiT = 0; t.h = kind === 'tank' ? 2.6 : 2.2;
  t.isPlayer = false;

  var col = team === 0 ? 0x3d6fb8 : 0xb83d3d;
  var mesh = new THREE.Group();
  var body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 5.2),
    new THREE.MeshLambertMaterial({ color: col }));
  body.position.y = 1.1; body.castShadow = true;
  mesh.add(body);
  if (kind === 'tank') {
    var turret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.9, 12),
      new THREE.MeshLambertMaterial({ color: col }));
    turret.position.y = 2.1; turret.castShadow = true;
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 8),
      new THREE.MeshLambertMaterial({ color: 0x222222 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.1, 2.4);
    mesh.add(turret); mesh.add(barrel);
  } else {
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1, 2),
      new THREE.MeshLambertMaterial({ color: col }));
    cabin.position.set(0, 2.1, -1); cabin.castShadow = true;
    var mg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8),
      new THREE.MeshLambertMaterial({ color: 0x222222 }));
    mg.rotation.x = Math.PI / 2;
    mg.position.set(0, 2.4, 0.6);
    mesh.add(cabin); mesh.add(mg);
  }
  t.mesh = mesh;
  t.bar = barGroup(2.6);
  scene.add(mesh); scene.add(t.bar);
  return t;
}

/* ---------- УКРЫТИЯ ---------- */
function wallBox(x, z, w, d, h) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color: 0x6b5a3e }));
  m.position.set(x, h / 2, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return { x: x - w / 2, z: z - d / 2, w: w, d: d, mesh: m };
}

/* ---------- СОЗДАНИЕ БОЯ ---------- */
function clearWorld() {
  var i;
  if (units) {
    for (i = 0; i < units.length; i++) {
      if (units[i].mesh) scene.remove(units[i].mesh);
      if (units[i].bar) scene.remove(units[i].bar);
    }
  }
  if (bullets) {
    for (i = 0; i < bullets.length; i++) if (bullets[i].mesh) scene.remove(bullets[i].mesh);
  }
  if (nades) {
    for (i = 0; i < nades.length; i++) if (nades[i].mesh) scene.remove(nades[i].mesh);
  }
  if (booms) {
    for (i = 0; i < booms.length; i++) if (booms[i].mesh) scene.remove(booms[i].mesh);
  }
  if (walls) {
    for (i = 0; i < walls.length; i++) if (walls[i].mesh) scene.remove(walls[i].mesh);
  }
  
  units = ; bullets = ; nades = ; booms = ; walls = ;
}

function newGame() {
  clearWorld();
  state = 'play'; timeStart = performance.now();
  yaw = 0;
  
  var btn = document.getElementById('btn');
  var msg = document.getElementById('msg');
  var hint = document.getElementById('hint');
  
  if (btn) btn.style.display = 'none';
  if (msg) msg.textContent = '';
  if (hint) hint.style.opacity = 0.85;

  var i, w, d;
  for (i = 0; i < 10; i++) {
    w = 3 + Math.random() * 5;
    d = 3 + Math.random() * 4;
    walls.push(wallBox(
      (Math.random() - 0.5) * (ARENA * 1.6),
      (Math.random() - 0.5) * (ARENA * 1.6),
      w, d, 1.6 + Math.random() * 1.4
    ));
  }

  player = soldier(0, 45, 0, ['rifle', 'pistol', 'shotgun', 'gl', 'grenade'], true);
  units.push(player);

  for (i = 0; i < 3; i++) { // союзники
    units.push(soldier(-20 + i * 20, 50, 0, BOT_LOADOUTS[i % BOT_LOADOUTS.length], false));
  }
  for (i = 0; i < 9; i++) { // вражеские солдаты
    units.push(soldier(-50 + Math.random() * 100, -60 + Math.random() * 30, 1,
      BOT_LOADOUTS[Math.floor(Math.random() * BOT_LOADOUTS.length)], false));
  }
  units.push(vehicle(-35, -45, 'tank', 1));
  units.push(vehicle(35, -40, 'tank', 1));
  units.push(vehicle(0, -25, 'bmp', 1));
}

/* ---------- ВВОД ---------- */
window.addEventListener('keydown', function (e) {
  keys[e.code] = true;
  if (state !== 'play' || !player) return;
  var map = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[e.code];
  if (map !== undefined && map < player.weapons.length) {
    player.wi = map; player.weapons[map].reloading = 0;
  }
  if (e.code === 'KeyR') startReload(player);
  if (e.code === 'KeyG' && player.nadesLeft > 0) {
    player.nadesLeft--;
    throwNade(player.x, player.z, yaw, 0);
  }
});
window.addEventListener('keyup', function (e) { keys[e.code] = false; });

cv.addEventListener('click', function () {
  if (state === 'play') {
    try { cv.requestPointerLock(); } catch (err) { /* браузер может отказать */ }
  } else {
    // Если кликнули по кнопке "Начать" (если она есть на канвасе) или просто хотим начать
    if (state === 'menu' || state === 'lose' || state === 'win') {
       newGame();
    }
  }
});
document.addEventListener('pointerlockchange', function () {
  var locked = document.pointerLockElement === cv;
  var hint = document.getElementById('hint');
  if (hint) hint.style.opacity = locked ? 0 : 0.85;
});
document.addEventListener('mousemove', function (e) {
  if (document.pointerLockElement === cv) {
    yaw -= e.movementX * 0.0025;
    if (yaw > Math.PI * 2) yaw -= Math.PI * 2;
    if (yaw < 0) yaw += Math.PI * 2;
  }
});
document.addEventListener('mousedown', function () { mouse.down = true; });
document.addEventListener('mouseup', function () { mouse.down = false; });
window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

var btn = document.getElementById('btn');
if (btn) {
  btn.addEventListener('click', function () { newGame(); });
}

/* ---------- ЛОГИКА ---------- */
function startReload(u) {
  if (!u || !u.weapons || u.wi === undefined) return;
  var w = u.weapons[u.wi], c = WEAPONS[w.key];
  if (w.reloading > 0 || w.ammo >= c.mag || w.nowReserve <= 0) return;
  w.reloading = c.reload;
}

function throwNade(x, z, dir, team) {
  var mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0x4a5a20 }));
  mesh.position.set(x, 1.4, z);
  scene.add(mesh);
  nades.push({ x: x, z: z, y: 1.4,
    vx: Math.sin(dir) * 18, vz: Math.cos(dir) * 18, vy: 6,
    t: 1.6, team: team, dmg: 70, splash: 4.8, mesh: mesh });
}

function fire(u) {
  if (!u || !u.weapons || u.wi === undefined) return;
  var g = u.weapons[u.wi], c = WEAPONS[g.key];
  if (g.cool > 0 || g.reloading > 0 || g.ammo <= 0) return;
  g.cool = c.rate; g.ammo--;
  if (g.key === 'grenade') { throwNade(u.x, u.z, u.aim, u.team); return; }
  var y = u.type === 'vehicle' ? (u.kind === 'tank' ? 2.1 : 2.4) : 1.25;
  for (var p = 0; p < c.pellets; p++) {
    var a = u.aim + (Math.random() - 0.5) * c.spread * 2;
    var size = c.splash > 0 ? 0.28 : 0.1;
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 6, 5),
      new THREE.MeshBasicMaterial({ color: c.splash > 0 ? 0x90ff50 : 0xffd54a }));
    mesh.position.set(u.x + Math.sin(u.aim) * u.r, y, u.z + Math.cos(u.aim) * u.r);
    scene.add(mesh);
    bullets.push({
      x: mesh.position.x, z: mesh.position.z, y: y,
      vx: Math.sin(a) * c.spd, vz: Math.cos(a) * c.spd,
      team: u.team, dmg: c.dmg, splash: c.splash,
      life: c.range / c.spd, mesh: mesh
    });
  }
  if (g.ammo <= 0) startReload(u);
}

function boom(x, z, dmg, splash, team) {
  var mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff9040, transparent: true, opacity: 0.8 }));
  mesh.position.set(x, 0.5, z);
  scene.add(mesh);
  booms.push({ x: x, z: z, t: 0.35, max: 0.35, r: splash, mesh: mesh });
  
  if (!units) return;
  for (var i = 0; i < units.length; i++) {
    var v = units[i];
    if (!v) continue;
    if (v.team === team || v.hp <= 0) continue;
    var d = Math.hypot(v.x - x, v.z - z);
    if (d < splash + v.r) hurt(v, dmg * (1 - d / (splash + v.r) * 0.6), team);
  }
  for (i = nades.length - 1; i >= 0; i--) {
    var n = nades[i];
    if (!n) continue;
    if (Math.hypot(n.x - x, n.z - z) < splash) { scene.remove(n.mesh); nades.splice(i, 1); }
  }
}

function hurt(v, dmg, fromTeam) {
  if (!v) return;
  if (v.hp <= 0) return;
  v.hp -= dmg;
  if (v.hp <= 0) {
    v.hp = 0;
    if (v.mesh) scene.remove(v.mesh); 
    if (v.bar) scene.remove(v.bar);
    boom(v.x, v.z, 10, 1.6, fromTeam);
  }
}

function dist(a, b) { 
  if (!a || !b) return 9999;
  return Math.hypot(a.x - b.x, a.z - b.z); 
}

function nearest(u) {
  if (!u || !units) return null;
  var best = null, bd = 1e9;
  for (var i = 0; i < units.length; i++) {
    var t = units[i];
    if (!t) continue;
    if (t.team === u.team || t.hp <= 0) continue;
    var d = dist(u, t);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function hitWall(x, z) {
  if (!walls) return false;
  for (var i = 0; i < walls.length; i++) {
    var w = walls[i];
    if (!w) continue;
    if (x > w.x && x < w.x + w.w && z > w.z && z < w.z + w.d) return true;
  }
  return false;
}

function moveUnit(u, dx, dz) {
  if (!u) return;
  if (!hitWall(u.x + dx, u.z)) u.x += dx;
  if (!hitWall(u.x, u.z + dz)) u.z += dz;
  u.x = Math.max(-ARENA + u.r, Math.min(ARENA - u.r, u.x));
  u.z = Math.max(-ARENA + u.r, Math.min(ARENA - u.r, u.z));
}

function update(dt) {
  if (state !== 'play') return;
  if (!player) return; // Защита: если игрока нет, не обновляем физику

  /* игрок */
  if (player.hp > 0) {
    player.aim = yaw;
    var fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    var rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    var mx = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    var my = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    if (mx || my) {
      var dx = fwdX * mx + rightX * my;
      var dz = fwdZ * mx + rightZ * my;
      var l = Math.hypot(dx, dz);
      if (l > 0) moveUnit(player, dx / l * player.speed * dt, dz / l * player.speed * dt);
    }
    if (mouse.down) fire(player);
  }

  /* боты и техника */
  if (units) {
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u) continue;
      if (u.isPlayer || u.hp <= 0) continue;
      var foe = nearest(u);
      if (!foe) continue;
      var range = u.type === 'vehicle'
        ? (u.kind === 'tank' ? 30 : 22)
        : WEAPONS[u.weapons[u.wi].key].range * 0.85;
      var d = dist(u, foe);
      u.aim = Math.atan2(foe.x - u.x, foe.z - u.z);
      u.aiT -= dt;
      if (u.aiT <= 0) {
        u.aiT = 0.8 + Math.random() * 1.5;
        var a = Math.random() * Math.PI * 2;
        u.dest = { x: u.x + Math.cos(a) * 12, z: u.z + Math.sin(a) * 12 };
      }
      if (d > range * 0.7) {
        var tx = (u.dest ? u.dest.x : foe.x) - u.x;
        var tz = (u.dest ? u.dest.z : foe.z) - u.z;
        var tl = Math.hypot(tx, tz) || 1;
        moveUnit(u, tx / tl * u.speed * dt, tz / tl * u.speed * dt);
      }
      if (u.type === 'vehicle') {
        u.cool -= dt;
        if (u.cool <= 0 && d < range) { u.cool = u.rate; fire(u); }
      } else if (d < range) fire(u);
    }
  }

  /* перезарядка и кулдауны */
  if (units) {
    for (var i = 0; i < units.length; i++) {
      var su = units[i];
      if (!su || !su.weapons) continue;
      if (su.hp <= 0) continue;
      for (var j = 0; j < su.weapons.length; j++) {
        var g = su.weapons[j];
        if (!g) continue;
        if (g.cool > 0) g.cool -= dt;
        if (g.reloading > 0) {
          g.reloading -= dt;
          if (g.reloading <= 0) {
            var c = WEAPONS[g.key];
            if (!c) continue;
            var need = c.mag - g.ammo, take = Math.min(need, g.nowReserve);
            g.ammo += take; g.nowReserve -= take;
          }
        }
      }
    }
  }

  /* пули */
  if (bullets) {
    for (var i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      if (!b) continue;
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.life -= dt;
      var dead = b.life <= 0 || hitWall(b.x, b.z) ||
        Math.abs(b.x) > ARENA || Math.abs(b.z) > ARENA;
      if (!dead) {
        if (units) {
          for (var k = 0; k < units.length; k++) {
            var t2 = units[k];
            if (!t2) continue;
            if (t2.team === b.team || t2.hp <= 0) continue;
            if (Math.hypot(t2.x - b.x, t2.z - b.z) < t2.r + 0.4 && b.y < t2.h + 1) {
              hurt(t2, b.dmg, b.team); dead = true; break;
            }
          }
        }
      }
      if (dead) {
        if (b.splash > 0) boom(b.x, b.z, b.dmg, b.splash, b.team);
        if (b.mesh) scene.remove(b.mesh);
        bullets.splice(i, 1);
      } else if (b.mesh) b.mesh.position.set(b.x, b.y, b.z);
    }
  }

  /* гранаты */
  if (nades) {
    for (var i = nades.length - 1; i >= 0; i--) {
      var n = nades[i];
      if (!n) continue;
      n.x += n.vx * dt; n.z += n.vz * dt;
      n.y += n.vy * dt; n.vy -= 20 * dt;
      n.vx *= 0.97; n.vz *= 0.97; n.t -= dt;
      if (n.y <= 0.2) { n.y = 0.2; n.vx *= 0.7; n.vz *= 0.7; }
      if (n.t <= 0 || hitWall(n.x, n.z)) {
        boom(n.x, n.z, n.dmg, n.splash, n.team);
        if (n.mesh) scene.remove(n.mesh);
        nades.splice(i, 1);
      } else if (n.mesh) n.mesh.position.set(n.x, n.y, n.z);
    }
  }

  /* взрывы */
  if (booms) {
    for (var i = booms.length - 1; i >= 0; i--) {
      var bm = booms[i];
      if (!bm) continue;
      bm.t -= dt;
      var k2 = 1 - bm.t / bm.max;
      bm.mesh.scale.setScalar(1 + k2 * bm.r);
      bm.mesh.material.opacity = 0.8 * (1 - k2);
      if (bm.t <= 0) { 
        if (bm.mesh) scene.remove(bm.mesh); 
        booms.splice(i, 1); 
      }
    }
  }

  /* итог раунда */
  if (!units) return;
  var alive = function (team) {
    var cnt = 0;
    for (var m = 0; m < units.length; m++) {
      var u = units[m];
      if (u && u.team === team && u.hp > 0) cnt++;
    }
    return cnt;
  };
  if (alive(1) === 0) {
    state = 'win';
    var msg = document.getElementById('msg');
    if (msg) msg.textContent =
      'ПОБЕДА! Время: ' + Math.round((performance.now() - timeStart) / 1000) + ' с';
  } else if (player.hp <= 0) {
    state = 'lose';
    var msg = document.getElementById('msg');
    if (msg) msg.textContent = 'ВЫ ПОГИБЛИ';
  }
  if (state !== 'play') {
    var btn = document.getElementById('btn');
    if (btn) btn.style.display = 'block';
    if (document.pointerLockElement === cv) document.exitPointerLock();
  }
}

/* ---------- ОБНОВЛЕНИЕ МОДЕЛЕЙ И КАМЕРЫ ---------- */
function syncMeshes() {
  if (!units) return;
  for (var i = 0; i < units.length; i++) {
    var u = units[i];
    if (!u) continue;
    if (u.hp <= 0) continue;
    if (u.mesh) u.mesh.position.set(u.x, 0, u.z);
    if (u.mesh) u.mesh.rotation.y = u.aim;
    if (u.bar) u.bar.position.set(u.x, u.h + 0.9, u.z);
    updateBar(u);
    if (u.bar && camera) u.bar.lookAt(camera.position);
  }
  /* камера за спиной игрока */
  if (!player) return;
  var back = 9, up = 5;
  camera.position.set(player.x - Math.sin(yaw) * back, up, player.z - Math.cos(yaw) * back);
  camera.lookAt(player.x + Math.sin(yaw) * 6, 1.4, player.z + Math.cos(yaw) * 6);
}

/* ---------- HUD ---------- */
function drawHud() {
  if (!player) return;
  var g = player.weapons[player.wi];
  if (!g) return;
  var c = WEAPONS[g.key];
  if (!c) return;
  var s = 'HP: ' + Math.max(0, Math.round(player.hp)) + '\n';
  s += c.name + '  ' + g.ammo + '/' + c.mag + '  (запас: ' + g.nowReserve + ')\n';
  s += 'Гранаты: ' + player.nadesLeft;
  if (g.reloading > 0) s += '\nПЕРЕЗАРЯДКА...';
  var hud = document.getElementById('hud');
  if (hud) hud.textContent = s;
}

/* ---------- ЦИКЛ ---------- */
var last = performance.now();
function loop(t) {
  var dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  syncMeshes();
  drawHud();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// Инициализация
newGame();
requestAnimationFrame(loop);
