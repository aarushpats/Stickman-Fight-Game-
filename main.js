const GameState = {
    TITLE: 'TITLE',
    SETTINGS: 'SETTINGS',
    SELECT: 'SELECT',
    COMBAT: 'COMBAT',
    GAMEOVER: 'GAMEOVER'
};

class Game {
    constructor() {
        this.state = GameState.TITLE;
        this.ui = {
            title: document.getElementById('title-screen'),
            settings: document.getElementById('settings-screen'),
            select: document.getElementById('select-screen'),
            combat: document.getElementById('combat-ui'),
            gameOver: document.getElementById('game-over-screen')
        };

        this.canvas = document.getElementById('game-canvas');
        this.canvas.width = 1280;
        this.canvas.height = 720;
        this.ctx = this.canvas.getContext('2d');

        this.input = new Input(this.canvas);
        this.audio = new AudioSynth();
        this.engine = new Engine(this.canvas, this.ctx, this.input, this, this.audio);

        this.player1Char = null;
        this.player2Char = null;
        this.selectStep = 1;
        this.musicOn = true;
        this.timerOn = true;
        this.aiDifficulty = 'medium';

        this.initUI();

        window.addEventListener('keydown', (e) => {
            if (e.code === 'Escape') {
                if (this.state === GameState.COMBAT) this.togglePause();
                else if (this.state === GameState.SELECT) this.undoCharacterSelect();
                else if (this.state === GameState.SETTINGS) this.changeState(GameState.TITLE);
            } else if (e.code === 'KeyC') {
                if (this.state === GameState.SELECT && this.selectStep === 3) {
                    const btn = document.getElementById('start-fight-btn');
                    if (btn && !btn.classList.contains('hidden')) btn.click();
                }
            }
        });

        // Start loop
        requestAnimationFrame((ts) => this.loop(ts));
    }

    initUI() {
        // UI click sounds for all interactive elements
        document.addEventListener('click', (e) => {
            if (e.target.closest('.glow-btn, .diff-btn, .char-card')) {
                if (this.audio) this.audio.playClick();
            }
        }, true);
        // Title screen buttons
        document.getElementById('btn-play').addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.audio && this.musicOn) this.audio.playTitleBGM();
            this.changeState(GameState.SELECT);
        });

        document.getElementById('btn-settings').addEventListener('click', (e) => {
            e.stopPropagation();
            this.changeState(GameState.SETTINGS);
        });

        // Settings screen
        document.getElementById('settings-music-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.musicOn = !this.musicOn;
            e.target.innerText = this.musicOn ? 'MUSIC: ON' : 'MUSIC: OFF';
            document.getElementById('music-toggle-btn').innerText = this.musicOn ? 'MUSIC: ON' : 'MUSIC: OFF';
            if (this.audio) {
                if (!this.musicOn) this.audio.stopBGM();
                else this.audio.playTitleBGM();
            }
        });

        document.getElementById('settings-back-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.changeState(GameState.TITLE);
        });

        // Character select
        document.getElementById('back-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.changeState(GameState.TITLE);
        });



        // Pause screen buttons
        document.getElementById('resume-btn').addEventListener('click', (e) => { e.stopPropagation(); this.togglePause(); });
        document.getElementById('pause-rematch-btn').addEventListener('click', (e) => { e.stopPropagation(); this.togglePause(); this.startCombat(); });

        const exitPause = () => {
            document.getElementById('pause-screen').classList.add('hidden');
            document.getElementById('pause-screen').style.display = 'none';
            this.engine.paused = false;
        };

        document.getElementById('pause-char-select-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            exitPause();
            if (this.audio && this.musicOn) this.audio.playTitleBGM();
            this.changeState(GameState.SELECT);
        });

        document.getElementById('pause-home-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            exitPause();
            if (this.audio && this.musicOn) this.audio.playTitleBGM();
            this.changeState(GameState.TITLE);
        });

        document.getElementById('music-toggle-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.musicOn = !this.musicOn;
            e.target.innerText = this.musicOn ? 'MUSIC: ON' : 'MUSIC: OFF';
            document.getElementById('settings-music-btn').innerText = this.musicOn ? 'MUSIC: ON' : 'MUSIC: OFF';
        });

        document.getElementById('timer-toggle-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.timerOn = !this.timerOn;
            e.target.innerText = this.timerOn ? 'TIMER: ON' : 'TIMER: OFF';
        });

        // Battle button
        document.getElementById('start-fight-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.startCombat();
        });

        // Difficulty Selector Logic
        const diffButtons = document.querySelectorAll('.diff-btn');
        diffButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.aiDifficulty = btn.dataset.diff;
                diffButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Game over buttons
        document.getElementById('title-redirect-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.audio && this.musicOn) this.audio.playTitleBGM();
            this.changeState(GameState.TITLE);
        });

        document.getElementById('rematch-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.startCombat();
        });

        document.getElementById('char-select-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.audio && this.musicOn) this.audio.playTitleBGM();
            this.changeState(GameState.SELECT);
        });

        // Populate Select Screen
        this.populateCharacterSelect();
    }

    populateCharacterSelect() {
        const grid = document.getElementById('character-grid');
        const chars = ['Brawler', 'Ninja', 'Mage', 'Brute', 'Acrobat', '?', 'Sniper', 'Boxer', 'Cyborg', 'Ghost', 'King'];
        const colors = ['#ffaa00', '#ff0000', '#aa00ff', '#555555', '#00ffcc', '#ffffff', '#00aa00', '#ff6600', '#00ccff', 'rgba(255, 255, 255, 0.5)', '#ffd700'];

        grid.innerHTML = '';
        const charDescriptions = ["Charging Uppercut", "Ranged Shuriken", "Homing Magic Bolt", "Ground Slam", "Dive Kick", "RANDOM FIGHTER", "Sniper Shot", "Counter Flurry", "Laser Beam", "Teleport", "Summon Minion"];

        chars.forEach((charName, index) => {
            const card = document.createElement('div');
            card.className = 'char-card';
            card.dataset.id = index;

            card.innerHTML = `<canvas width="70" height="70" class="face-canvas"></canvas><div class="char-name">${charName}</div>`;
            card.addEventListener('click', () => this.handleCharacterSelect(index, card, chars[index]));
            card.addEventListener('mouseenter', () => document.getElementById('char-desc').innerText = "SPECIAL: " + charDescriptions[index]);
            card.addEventListener('mouseleave', () => document.getElementById('char-desc').innerText = "");
            grid.appendChild(card);

            const faceCtx = card.querySelector('canvas').getContext('2d');
            const c = colors[index];
            faceCtx.strokeStyle = c;
            faceCtx.fillStyle = c;
            faceCtx.lineWidth = 6;
            faceCtx.lineCap = 'round';
            faceCtx.lineJoin = 'round';

            if (charName === '?') {
                // Cycling random name text
                const nameEl = card.querySelector('.char-name');
                const allNames = ['BRAWLER', 'NINJA', 'MAGE', 'BRUTE', 'ACROBAT', 'SNIPER', 'BOXER', 'CYBORG', 'GHOST', 'KING'];
                setInterval(() => {
                    nameEl.textContent = allNames[Math.floor(Math.random() * allNames.length)];
                    nameEl.style.color = `hsl(${Math.floor(Math.random() * 360)}, 80%, 65%)`;
                }, 250);
                faceCtx.font = "bold 40px Arial";
                faceCtx.textAlign = "center";
                faceCtx.textBaseline = "middle";
                faceCtx.fillText("?", 35, 35);
                return;
            }

            // Head (circular)
            faceCtx.beginPath();
            faceCtx.arc(35, 18, 9, 0, Math.PI * 2);
            faceCtx.fill();

            // Neck to pelvis (spine)
            faceCtx.beginPath();
            faceCtx.moveTo(35, 27);
            faceCtx.lineTo(35, 48);
            faceCtx.stroke();

            // Shoulder joint
            faceCtx.beginPath();
            faceCtx.arc(35, 31, 2.5, 0, Math.PI * 2);
            faceCtx.fill();

            // Left arm (shoulder → elbow → hand)
            faceCtx.beginPath();
            faceCtx.moveTo(35, 31);
            faceCtx.quadraticCurveTo(23, 35, 20, 41);
            faceCtx.quadraticCurveTo(19, 45, 17, 49);
            faceCtx.stroke();
            // Elbow joint
            faceCtx.beginPath();
            faceCtx.arc(23, 41, 1.5, 0, Math.PI * 2);
            faceCtx.fill();

            // Right arm
            faceCtx.beginPath();
            faceCtx.moveTo(35, 31);
            faceCtx.quadraticCurveTo(47, 35, 50, 41);
            faceCtx.quadraticCurveTo(51, 45, 53, 49);
            faceCtx.stroke();
            // Elbow joint
            faceCtx.beginPath();
            faceCtx.arc(47, 41, 1.5, 0, Math.PI * 2);
            faceCtx.fill();

            // Hip joint
            faceCtx.beginPath();
            faceCtx.arc(35, 48, 2.5, 0, Math.PI * 2);
            faceCtx.fill();

            // Left leg (hip → knee → foot)
            faceCtx.beginPath();
            faceCtx.moveTo(35, 48);
            faceCtx.quadraticCurveTo(27, 56, 25, 60);
            faceCtx.quadraticCurveTo(23, 65, 23, 72);
            faceCtx.stroke();
            // Knee joint
            faceCtx.beginPath();
            faceCtx.arc(27, 56, 1.5, 0, Math.PI * 2);
            faceCtx.fill();

            // Right leg
            faceCtx.beginPath();
            faceCtx.moveTo(35, 48);
            faceCtx.quadraticCurveTo(43, 56, 45, 60);
            faceCtx.quadraticCurveTo(47, 65, 47, 72);
            faceCtx.stroke();
            // Knee joint
            faceCtx.beginPath();
            faceCtx.arc(43, 56, 1.5, 0, Math.PI * 2);
            faceCtx.fill();

        });
    }

    handleCharacterSelect(id, element, charName) {
        let finalId = id;
        let finalName = charName;

        if (charName === '?') {
            const list = ['Brawler', 'Ninja', 'Mage', 'Brute', 'Acrobat', 'Sniper', 'Boxer', 'Cyborg', 'Ghost', 'King'];
            const rIdx = Math.floor(Math.random() * list.length);
            finalName = list[rIdx];
            // The actual fighter logic uses IDs 0-9 for these 10 chars. 
            // In the new array, '?' is index 5, so chars 5-10 shift.
            // But Engine/Fighter probably expect original indices or just names.
            // Let's find the true original index for the selected name.
            finalId = ['Brawler', 'Ninja', 'Mage', 'Brute', 'Acrobat', 'Sniper', 'Boxer', 'Cyborg', 'Ghost', 'King'].indexOf(finalName);
        } else {
            // Adjust ID if it's after index 5
            if (id > 5) finalId = id - 1;
        }

        if (this.selectStep === 1) {
            this.player1Char = { id: finalId, name: finalName };
            this.player1Card = element;
            element.classList.add('selected-p1');
            document.getElementById('select-instruction').innerText = "PLAYER 2: SELECT OPPONENT";
            document.getElementById('select-instruction').style.color = "var(--accent-red)";
            document.getElementById('esc-deselect-text').classList.remove('hidden');
            if (this.audio) this.audio.playSelect();
            this.selectStep = 2;
        } else if (this.selectStep === 2) {
            this.player2Char = { id: finalId, name: finalName };
            this.player2Card = element;
            element.classList.add('selected-p2');
            document.getElementById('select-instruction').innerText = "PREPARE FOR BATTLE!";
            document.getElementById('select-instruction').style.color = "#fff";
            document.getElementById('esc-deselect-text').classList.remove('hidden');
            document.getElementById('c-battle-text').classList.remove('hidden');
            if (this.audio) this.audio.playSelect();
            this.selectStep = 3;
            document.getElementById('start-fight-btn').classList.remove('hidden');
        }
    }

    undoCharacterSelect() {
        if (this.selectStep === 3) {
            // Undo P2 selection
            if (this.player2Card) this.player2Card.classList.remove('selected-p2');
            this.player2Char = null;
            this.player2Card = null;
            this.selectStep = 2;
            document.getElementById('start-fight-btn').classList.add('hidden');
            document.getElementById('select-instruction').innerText = "PLAYER 2: SELECT OPPONENT";
            document.getElementById('select-instruction').style.color = "var(--accent-red)";
            document.getElementById('c-battle-text').classList.add('hidden');
        } else if (this.selectStep === 2) {
            // Undo P1 selection
            if (this.player1Card) this.player1Card.classList.remove('selected-p1');
            this.player1Char = null;
            this.player1Card = null;
            this.selectStep = 1;
            document.getElementById('select-instruction').innerText = "PLAYER 1: SELECT";
            document.getElementById('select-instruction').style.color = "var(--accent-blue)";
            document.getElementById('esc-deselect-text').classList.add('hidden');
        } else if (this.selectStep === 1) {
            this.changeState(GameState.TITLE);
        }
    }

    changeState(newState) {
        // Hide all screens
        Object.values(this.ui).forEach(screen => {
            screen.classList.remove('active');
            screen.style.display = 'none';
        });

        // Always hide mobile controls when leaving combat
        const mobileControls = document.getElementById('mobile-controls');
        if (mobileControls) {
            mobileControls.style.display = 'none';
            mobileControls.classList.remove('active');
        }

        // Clear timer when leaving combat
        if (this.state === GameState.COMBAT && newState !== GameState.COMBAT) {
            this.engine.stopTimer();
        }

        this.state = newState;

        switch (newState) {
            case GameState.TITLE:
                this.ui.title.classList.remove('hidden');
                this.ui.title.style.display = 'flex';
                this.ui.title.classList.add('active');
                if (this.audio && this.musicOn) this.audio.playTitleBGM();
                break;
            case GameState.SETTINGS:
                this.ui.settings.classList.remove('hidden');
                this.ui.settings.style.display = 'flex';
                this.ui.settings.classList.add('active');
                break;
            case GameState.SELECT:
                this.player1Char = null;
                this.player2Char = null;
                this.selectStep = 1;
                document.getElementById('select-instruction').innerText = "PLAYER 1: SELECT";
                document.getElementById('select-instruction').style.color = "var(--accent-blue)";
                const escTextEl = document.getElementById('esc-deselect-text');
                if (escTextEl) escTextEl.classList.add('hidden');
                const cTextEl = document.getElementById('c-battle-text');
                if (cTextEl) cTextEl.classList.add('hidden');
                document.getElementById('start-fight-btn').classList.add('hidden');
                document.querySelectorAll('.char-card').forEach(c => c.classList.remove('selected-p1', 'selected-p2'));
                this.ui.select.classList.remove('hidden');
                this.ui.select.style.display = 'flex';
                this.ui.select.classList.add('active');
                break;
            case GameState.COMBAT:
                if (mobileControls) {
                    mobileControls.style.display = 'flex';
                    mobileControls.classList.add('active');
                }
                this.ui.combat.classList.remove('hidden');
                this.ui.combat.style.display = 'flex';
                this.ui.combat.classList.add('active');
                if (this.audio && this.musicOn) this.audio.playCombatBGM();
                break;
            case GameState.GAMEOVER:
                // Hide mobile controls on game over too
                if (mobileControls) {
                    mobileControls.style.display = 'none';
                    mobileControls.classList.remove('active');
                }
                this.ui.gameOver.classList.remove('hidden');
                this.ui.gameOver.style.display = 'flex';
                this.ui.gameOver.classList.add('active');
                if (this.audio) this.audio.stopBGM();
                break;
        }
    }

    togglePause() {
        if (this.state !== GameState.COMBAT) return;
        this.engine.paused = !this.engine.paused;
        const ps = document.getElementById('pause-screen');
        if (this.engine.paused) {
            ps.classList.remove('hidden');
            ps.style.display = 'flex';
            if (this.audio) this.audio.stopBGM();
        } else {
            ps.classList.add('hidden');
            ps.style.display = 'none';
            if (this.audio && this.musicOn) this.audio.playCombatBGM();
        }
    }

    startCombat() {
        if (!this.player1Char || !this.player2Char) return;

        // Force-clear ALL pending state — override any game-over timers, KO timers, etc.
        this.engine.paused = false;
        this.engine.matchOver = false;
        this.engine.koTimer = 0;
        this.engine.winner = 0;
        if (this.engine.timerInterval) {
            clearInterval(this.engine.timerInterval);
            this.engine.timerInterval = null;
        }

        document.getElementById('pause-screen').classList.add('hidden');
        document.getElementById('pause-screen').style.display = 'none';
        // Cancel any pending endCombat setTimeout
        if (this._endCombatTimeout) {
            clearTimeout(this._endCombatTimeout);
            this._endCombatTimeout = null;
        }

        this.changeState(GameState.COMBAT);

        document.getElementById('p1-name').innerText = this.player1Char.name.toUpperCase();
        document.getElementById('p2-name').innerText = this.player2Char.name.toUpperCase();
        document.getElementById('p1-health').style.width = '100%';
        document.getElementById('p2-health').style.width = '100%';
        document.getElementById('p1-health').style.backgroundColor = 'var(--health-green)';
        document.getElementById('p2-health').style.backgroundColor = 'var(--health-green)';
        const p1txt = document.getElementById('p1-health-text');
        const p2txt = document.getElementById('p2-health-text');
        if (p1txt) p1txt.innerText = '100/100';
        if (p2txt) p2txt.innerText = '100/100';

        const msg = document.getElementById('combat-message');
        msg.innerText = "FIGHT!";
        msg.classList.remove('hidden');

        if (this._fightMsgTimeout) clearTimeout(this._fightMsgTimeout);
        this._fightMsgTimeout = setTimeout(() => {
            msg.classList.add('hidden');
        }, 1500);

        this.engine.initCombat(this.player1Char, this.player2Char, this.aiDifficulty);
    }

    endCombat(winner) {
        document.getElementById('pause-screen').classList.add('hidden');
        document.getElementById('pause-screen').style.display = 'none';

        const textArea = document.getElementById('winner-text');
        if (winner === 1) {
            textArea.innerText = "PLAYER 1 WINS!";
            textArea.style.color = "var(--accent-blue)";
        } else {
            textArea.innerText = "CPU WINS!";
            textArea.style.color = "var(--accent-red)";
        }

        if (this._endCombatTimeout) clearTimeout(this._endCombatTimeout);
        this._endCombatTimeout = setTimeout(() => {
            if (this.state === GameState.COMBAT) {
                this.changeState(GameState.GAMEOVER);
            }
        }, 2000);
    }

    loop(timestamp) {
        if (!this.lastTime) this.lastTime = timestamp;
        let dt = (timestamp - this.lastTime) / 1000;
        if (dt > 0.1) dt = 0.1;
        this.lastTime = timestamp;

        this.update(dt);
        this.draw();

        requestAnimationFrame((ts) => this.loop(ts));
    }

    update(dt) {
        if (this.state === GameState.COMBAT) {
            this.engine.update(dt);
            // Animate buttons during active combat — correct key mappings
            const keyBtnMap = {
                'KeyA': 'btn-left',
                'KeyD': 'btn-right',
                'KeyW': 'btn-jump',
                'KeyS': 'btn-crouch',
                'Space': 'btn-block',
                'ShiftLeft': 'btn-sprint',
                'MouseLeft': 'btn-atk1',
                'MouseRight': 'btn-atk2'
            };
            for (const [key, btnId] of Object.entries(keyBtnMap)) {
                const btn = document.getElementById(btnId);
                if (btn) {
                    if (key === 'MouseLeft' || key === 'MouseRight') {
                        const isMouseKey = key === 'MouseLeft' ? this.input.mouse.left : this.input.mouse.right;
                        if (isMouseKey || this.input.keys[key]) btn.classList.add('active-key');
                        else btn.classList.remove('active-key');
                    } else {
                        if (this.input.keys[key]) btn.classList.add('active-key');
                        else btn.classList.remove('active-key');
                    }
                }
            }
        }
        this.input.update();
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        if (this.state === GameState.COMBAT || this.state === GameState.GAMEOVER) {
            this.engine.draw();
        } else {
            // Draw grid in menus
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
            this.ctx.lineWidth = 1;
            for (let i = 0; i < this.canvas.width; i += 40) {
                this.ctx.beginPath(); this.ctx.moveTo(i, 0); this.ctx.lineTo(i, this.canvas.height); this.ctx.stroke();
            }
            for (let j = 0; j < this.canvas.height; j += 40) {
                this.ctx.beginPath(); this.ctx.moveTo(0, j); this.ctx.lineTo(this.canvas.width, j); this.ctx.stroke();
            }
        }
    }
}

window.onload = () => {
    window.game = new Game();
};
