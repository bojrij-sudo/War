// ===== Игровой цикл =====
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const game = {
    player: { x: 400, y: 300, health: 100 },
    enemies: [],
    bullets: [],
    running: true
};

// Спавним пару тестовых врагов
for (let i = 0; i < 5; i++) {
    game.enemies.push({
        x: Math.random() * 700 + 50,
        y: Math.random() * 500 + 50,
        health: 100
    });
}

const keys = {};

document.addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
document.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

function update() {
    const p = game.player;
    const speed = 4;
    if (keys['w']) p.y -= speed;
    if (keys['s']) p.y += speed;
    if (keys['a']) p.x -= speed;
    if (keys['d']) p.x += speed;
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
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
