const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// === ОРУЖИЕ ===
const weaponsConfig = {
    pistol:  { name: 'Пистолет',  damage: 30, ammo: 60,  maxAmmo: 60,  magSize: 10, reloadTime: 1000, fireRate: 300, spread: 0.02 },
    smg:     { name: 'ПП',        damage: 25, ammo: 180, maxAmmo: 180, magSize: 30, reloadTime: 1200, fireRate: 100, spread: 0.08 },
    shotgun: { name: 'Дробовик',  damage: 20, ammo: 60,  maxAmmo: 60,  magSize: 10, reloadTime: 1500, fireRate: 800, spread: 0.25, pellets: 5 },
    rifle:   { name: 'Автомат',   damage: 35, ammo: 180, maxAmmo: 180, magSize: 30, reloadTime: 1300, fireRate: 150, spread: 0.06 }
};
const weaponOrder = ['pistol', 'smg', 'shotgun', 'rifle'];

const game = {
    player: { x: 800, y: 600, health: 100, speed: 4 },
    enemies: [],
    allies: [],
    bullets: [],
    keys: {},
    mouse: { x: 0, y: 0 },
    currentWeapon: 'pistol',
    mag: {},          // патроны в обойме для каждого оружия
    lastShotTime: 0,
    isReloading: false
};
weaponOrder.forEach(w => game.mag[w] = weaponsConfig[w].magSize);

// === ИНИЦИАЛИЗАЦИЯ ===
function init() {
    for (let i = 0; i < 15; i++) {
        game.enemies.push({
            x: Math.random() * 1400 + 100,
            y: Math.random() * 1000 + 100,
            health: 100,
            speed: 1 + Math.random() * 1.5
        });
    }
    for (let i = 0; i < 3; i++) {
        game.allies.push({
            x: game.player.x + (Math.random() - 0.5) * 120,
            y: game.player.y + (Math.random() - 0.5) * 120,
            health: 100,
            speed: 3.5
        });
    }
}

// === УПРАВЛЕНИЕ ===
document.addEventListener('keydown', e => {
    game.keys[e.key.toLowerCase()] = true;
    const num = parseInt(e.key);
    if (num >= 1 && num <= weaponOrder.length && !game.isReloading) {
        game.currentWeapon = weaponOrder[num - 1];
        updateHUD();
    }
    if (e.key.toLowerCase() === 'r' && !game.isReloading) startReload();
});
document.addEventListener('keyup', e => game.keys[e.key.toLowerCase()] = false);
document.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    game.mouse.x = e.clientX - rect.left;
    game.mouse.y = e.clientY - rect.top;
});
canvas.addEventListener('mousedown', shoot);

function startReload() {
    const w = weaponsConfig[game.currentWeapon];
    if (game.mag[game.currentWeapon] >= w.magSize || w.ammo <= 0) return;
    game.isReloading = true;
    setTimeout(() => {
        const need = w.magSize - game.mag[game.currentWeapon];
        const take = Math.min(need, w.ammo);
        game.mag[game.currentWeapon] += take;
        w.ammo -= take;
        game.isReloading = false;
        updateHUD();
    }, w.reloadTime);
}

function shoot() {
    if (game.isReloading) return;
    const now = Date.now();
    const key = game.currentWeapon;
    const w = weaponsConfig[key];
    if (now - game.lastShotTime < w.fireRate) return;
    if (game.mag[key] <= 0) { startReload(); return; }
    game.mag[key]--;
    game.lastShotTime = now;

    // Мышь в координатах мира (с учётом камеры)
    const camX = canvas.width / 2 - game.player.x;
    const camY = canvas.height / 2 - game.player.y;
    const worldMx = game.mouse.x - camX;
    const worldMy = game.mouse.y - camY;
    const angle = Math.atan2(worldMy - game.player.y, worldMx - game.player.x);

    const pellets = w.pellets || 1;
    for (let i = 0; i < pellets; i++) {
        const a = angle + (Math.random() - 0.5) * w.spread * 2;
        game.bullets.push({
            x: game.player.x,
            y: game.player.y,
            vx: Math.cos(a) * 10,
            vy: Math.sin(a) * 10,
            damage: w.damage,
            life: 80,
            friendly: true
        });
    }
    updateHUD();
}

// === ЛОГИКА ===
function update() {
    const p = game.player;
    if (game.keys['w']) p.y -= p.speed;
    if (game.keys['s']) p.y += p.speed;
    if (game.keys['a']) p.x -= p.speed;
    if (game.keys['d']) p.x += p.speed;
    p.x = Math.max(20, Math.min(canvas.width - 20, p.x));
    p.y = Math.max(20, Math.min(canvas.height - 20, p.y));

    // Враги идут к ближайшей цели (игрок или союзник)
    game.enemies.forEach(enemy => {
        if (enemy.health <= 0) return;
        const targets = [p, ...game.allies.filter(a => a.health > 0)];
        let best = targets[0], bestD = Infinity;
        targets.forEach(t => {
            const d = (t.x - enemy.x) ** 2 + (t.y - enemy.y) ** 2;
            if (d < bestD) { bestD = d; best = t; }
        });
        const a = Math.atan2(best.y - enemy.y, best.x - enemy.x);
        enemy.x += Math.cos(a) * enemy.speed;
        enemy.y += Math.sin(a) * enemy.speed;
        enemy.angle = a;

        // Враг бьёт вплотную
        if (bestD < 400) {
            best.health -= 0.5;
            if (best.health <= 0) updateHUD();
        }
    });

    // Союзники держатся рядом с игроком
    game.allies.forEach(ally => {
        if (ally.health <= 0) return;
        const d = Math.hypot(ally.x - p.x, ally.y - p.y);
        if (d > 120) {
            const a = Math.atan2(p.y - ally.y, p.x - ally.x);
            ally.x += Math.cos(a) * ally.speed;
            ally.y += Math.sin(a) * ally.speed;
        }
    });

    // Пули
    for (let i = game.bullets.length - 1; i >= 0; i--) {
        const b = game.bullets[i];
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        if (b.life <= 0) { game.bullets.splice(i, 1); continue; }

        for (let j = game.enemies.length - 1; j >= 0; j--) {
            const e = game.enemies[j];
            if (e.health <= 0) continue;
            if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < 400) {
                e.health -= b.damage;
                game.bullets.splice(i, 1);
                if (e.health <= 0) game.enemies.splice(j, 1);
                break;
            }
        }
    }
    updateHUD();
}

// === ОТРИСОВКА ===
function drawSoldier(x, y, angle, bodyColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    // Ствол
    ctx.fillStyle = '#333';
    ctx.fillRect(8, -2, 14, 4);
    // Тело
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

function draw() {
    const camX = canvas.width / 2 - game.player.x;
    const camY = canvas.height / 2 - game.player.y;

    // Фон — шахматная трава
    const tile = 60;
    for (let tx = 0; tx < canvas.width; tx += tile) {
        for (let ty = 0; ty < canvas.height; ty += tile) {
            ctx.fillStyle = ((tx / tile + ty / tile) % 2 === 0) ? '#5a7a35' : '#55732f';
            ctx.fillRect(tx, ty, tile, tile);
        }
    }

    // Враги
    game.enemies.forEach(e => {
        if (e.health <= 0) return;
        drawSoldier(e.x + camX, e.y + camY, e.angle, '#c0392b');
        // Полоска здоровья
        ctx.fillStyle = '#000';
        ctx.fillRect(e.x + camX - 12, e.y + camY - 18, 24, 4);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(e.x + camX - 12, e.y + camY - 18, 24 * (e.health / 100), 4);
    });

    // Союзники
    game.allies.forEach(a => {
        if (a.health <= 0) return;
        drawSoldier(a.x + camX, a.y + camY, a.angle || 0, '#2980b9');
    });

    // Игрок
    const ma = Math.atan2(game.mouse.y - (game.player.y + camY), game.mouse.x - (game.player.x + camX));
    drawSoldier(game.player.x + camX, game.player.y + camY, ma, '#f1c40f');

    // Пули
    ctx.fillStyle = '#ffe97a';
    game.bullets.forEach(b => ctx.fillRect(b.x + camX - 2, b.y + camY - 2, 4, 4));

    // Прицел
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.arc(game.mouse.x, game.mouse.y, 8, 0, Math.PI * 2);
    ctx.stroke();

    // Перезарядка
    if (game.isReloading) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px Arial';
        ctx.fillText('ПЕРЕЗАРЯДКА...', canvas.width / 2 - 70, 30);
    }
}

function updateHUD() {
    const key = game.currentWeapon;
    const w = weaponsConfig[key];
    document.getElementById('health').textContent = Math.max(0, Math.ceil(game.player.health));
    document.getElementById('weapon').textContent = w.name + ' [1-4]';
    document.getElementById('ammo').textContent = game.mag[key] + ' / ' + w.ammo;
    document.getElementById('allies').textContent = game.allies.filter(a => a.health > 0).length;
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

init();
updateHUD();
loop();
