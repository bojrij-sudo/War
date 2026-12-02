// ===== Игровой цикл =====
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const game = {
    player: { x: 400, y: 300, health: 100 },
    enemies: [],
    bullets: [],
    running: false,
    weapons: {
        pistol: { name: 'Пистолет', damage: 30, ammo: 60 },
        shotgun: { name: 'Дробовик', damage: 5 * 20, ammo: 60 },
        rifle: { name: 'Автомат', damage: 35, ammo: 180 }
    },
    currentWeapon: 'pistol'
};

// Спавним пару тестовых врагов
for (let i = 0; i < 5; i++) {
    game.enemies.push({
        x: Math.random() * 700 + 50,
        y: Math.random() * 500 + 50,
        health: 100
    });
}

function update() {
    // Пока не двигаемся и не стреляем
}

function draw() {
    // Земля
    ctx.fillStyle = '#556b2f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Игрок — синий квадрат
    ctx.fillStyle = '#4a90d9';
    ctx.fillRect(game.player.x - 10, game.player.y - 10, 20, 20);

    // Враги — красные квадраты
    ctx.fillStyle = '#d94a4a';
    game.enemies.forEach(e => ctx.fillRect(e.x - 10, e.y - 10, 20, 20));

    // Здоровье
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px Arial';
    ctx.fillText('HP: ' + game.player.health, 10, 20);

    // Боезапас и оружие
    document.getElementById('health').textContent = game.player.health;
    document.getElementById('weapon').textContent = game.currentWeapon;
    document.getElementById('ammo').textContent = game.weapons[game.currentWeapon].ammo + '/' + game.weapons[game.currentWeapon].ammoMax;
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();

// Обработчики клавиш
document.addEventListener('keydown', e => {
    switch (e.key.toLowerCase()) {
        case 'w': game.player.y -= 20; break;
        case 's': game.player.y += 20; break;
        case 'a': game.player.x -= 20; break;
        case 'd': game
