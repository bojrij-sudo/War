const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// === КОНФИГУРАЦИЯ ОРУЖИЯ ===
const weaponsConfig = {
    pistol: { name: 'Пистолет', damage: 30, ammo: 60, maxAmmo: 60, reloadTime: 1000, fireRate: 200, spread: 0 },
    shotgun: { name: 'Дробовик', damage: 20, ammo: 60, maxAmmo: 60, reloadTime: 1500, fireRate: 800, spread: 0.2 }, // 5 дробинок
    rifle: { name: 'Автомат', damage: 35, ammo: 180, maxAmmo: 180, reloadTime: 1200, fireRate: 150, spread: 0.05 }
};

// === СОСТОЯНИЕ ИГРЫ ===
const game = {
    player: { x: 800, y: 600, health: 100, speed: 4, width: 20, height: 20 },
    enemies: ,
    allies: ,
    bullets: ,
    keys: {},
    mouse: { x: 0, y: 0 },
    currentWeapon: 'pistol',
    lastShotTime: 0,
    isReloading: false,
    score: 0
};

// === ИНИЦИАЛИЗАЦИЯ ===
function init() {
    // Создаем врагов
    for (let i = 0; i < 15; i++) {
        game.enemies.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            health: 100,
            speed: 1.5 + Math.random() * 1.5,
            width: 20,
            height: 20
        });
    }

    // Создаем союзников
    for (let i = 0; i < 3; i++) {
        game.allies.push({
            x: game.player.x + (Math.random() - 0.5) * 100,
            y: game.player.y + (Math.random() - 0.5) * 100,
            health: 100,
            speed: 3,
            target: null
        });
    }
}

// === УПРАВЛЕНИЕ ===
document.addEventListener('keydown', e => game.keys[e.key.toLowerCase()] = true);
document.addEventListener('keyup', e => game.keys[e.key.toLowerCase()] = false);
document.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    game.mouse.x = e.clientX - rect.left;
    game.mouse.y = e.clientY - rect.top;
});
document.addEventListener('mousedown', shoot);

function shoot() {
    if (game.isReloading) return;
    const now = Date.now();
    const weapon = weaponsConfig[game.currentWeapon];
    
    if (now - game.lastShotTime > weapon.fireRate && weapon.ammo > 0) {
        const angle = Math.atan2(game.mouse.y - game.player.y, game.mouse.x - game.player.x);
        const spread = (Math.random() - 0.5) * weapon.spread;
        
        // Логика для дробовика (множественные выстрелы)
        const shots = game.currentWeapon === 'shotgun' ? 5 : 1;
        
        for(let i=0; i<shots; i++) {
            const bulletAngle = angle + (Math.random() - 0.5) * 0.2 + spread;
            game.bullets.push({
                x: game.player.x,
                y: game.player.y,
                vx: Math.cos(bulletAngle) * 10,
                vy: Math.sin(bulletAngle) * 10,
                damage: weapon.damage,
                life: 60
            });
        }
        
        weapon.ammo--;
        game.lastShotTime = now;
        updateHUD();
    }
}

// === ОБНОВЛЕНИЕ ЛОГИКИ ===
function update() {
    // Движение игрока
    if (game.keys['w'] && game.player.y > 0) game.player.y -= game.player.speed;
    if (game.keys['s'] && game.player.y < canvas.height) game.player.y += game.player.speed;
    if (game.keys['a'] && game.player.x > 0) game.player.x -= game.player.speed;
    if (game.keys['d'] && game.player.x < canvas.width) game.player.x += game.player.speed;

    // Движение врагов к игроку
    game.enemies.forEach(enemy => {
        const angle = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x);
        enemy.x += Math.cos(angle) * enemy.speed;
        enemy.y += Math.sin(angle) * enemy.speed;
    });

    // Движение союзников
    game.allies.forEach(ally => {
        if (ally.health <= 0) return;
        // Союзники следуют за игроком
        const angle = Math.atan2(game.player.y - ally.y, game.player.x - ally.x);
        ally.x += Math.cos(angle) * ally.speed;
        ally.y += Math.sin(angle) * ally.speed;
    });

    // Обновление пуль
    game.bullets.forEach((bullet, index) => {
        bullet.x += bullet.vx;
        bullet.y += bullet.vy;
        bullet.life--;
        
        // Проверка столкновений с врагами
        game.enemies.forEach((enemy, eIndex) => {
            if (bullet.life <= 0) return;
            const dx = bullet.x - enemy.x;
            const dy = bullet.y - enemy.y;
            if (dx*dx + dy*dy < 400) { // Радиус столкновения
                enemy.health -= bullet.damage;
                game.bullets.splice(index, 1);
                if (enemy.health <= 0) {
                    game.enemies.splice(eIndex, 1);
                    game.score++;
                }
            }
        });

        // Проверка столкновений с союзниками (чтобы не стрелять в своих)
        game.allies.forEach((ally, aIndex) => {
             if (bullet.life <= 0) return;
             const dx = bullet.x - ally.x;
             const dy = bullet.y - ally.y;
             if (dx*dx + dy*dy < 400) {
                 ally.health -= bullet.damage;
                 game.bullets.splice(index, 1);
                 if (ally.health <= 0) {
                     game.allies.splice(aIndex, 1);
                     updateHUD();
                 }
             }
        });
    });
}

// === ОТРИСОВКА ===
function draw() {
    // Очистка экрана (камера центрируется на игроке, но рисуем статичный фон)
    ctx.fillStyle = '#556b2f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Смещение камеры (чтобы игрок был в центре)
    const camX = canvas.width / 2 - game.player.x;
    const camY = canvas.height / 2 - game.player.y;

    // Рисуем врагов
    ctx.fillStyle = '#d94a4a';
    game.enemies.forEach(enemy => {
        ctx.save();
        ctx.translate(enemy.x + camX, enemy.y + camY);
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // Рисуем союзников
    ctx.fillStyle = '#4a90d9'; // Синий цвет
    game.allies.forEach(ally => {
        if (ally.health > 0) {
            ctx.save();
            ctx.translate(ally.x + camX, ally.y + camY);
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    });

    // Рисуем игрока
    ctx.save();
    ctx.translate(game.player.x + camX, game.player.y + camY);
    ctx.fillStyle = '#2a2a2a'; // Темный силуэт
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Рисуем пули
    ctx.fillStyle = '#ffff00';
    game.bullets.forEach(bullet => {
        ctx.save();
        ctx.translate(bullet.x + camX, bullet.y + camY);
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
    });
}

function updateHUD() {
    document.getElementById('health').textContent = game.player.health;
    document.getElementById('weapon').textContent = weaponsConfig[game.currentWeapon].name;
    const w = weaponsConfig[game.currentWeapon];
    document.getElementById('ammo').textContent = `${w.ammo}/${w.maxAmmo}`;
    document.getElementById('allies').textContent = game.allies.filter(a => a.health > 0).length;
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

init();
loop();
