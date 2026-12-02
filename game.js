// Основной файл логики игры
class Game {
    constructor() {
        this.mode = 'battle'; // Начальный режим
        this.player = new Player();
        this.enemies = [];
        this.weapons = {
            pistol: new Pistol(),
            shotgun: new Shotgun(),
            // Другие оружия
        };
    }

    start() {
        // Инициализация сцены и начало игры
    }

    update() {
        // Обновление состояния игры
    }
}

// Пример оружия
class Pistol {
    shoot() {
        console.log('Выстрел из пистолета!');
    }
}

class Shotgun {
    shoot() {
        console.log('Выстрел из дробовика!');
    }
}

// Экспорт класса игры
export default Game;
