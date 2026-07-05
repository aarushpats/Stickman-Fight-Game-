class Engine {
    constructor(canvas, ctx, input, game, audio) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.input = input;
        this.game = game;
        this.audio = audio;

        this.entities = [];
        this.particles = [];

        this.player1 = null;
        this.player2 = null;

        // Ground level for collision
        this.groundY = 600;

        // Match timer state
        this.matchTime = 99;
        this.timerInterval = null;
        this.matchOver = false;
        this.koTimer = 0;
        this.winner = 0;

        // Dynamic parallax background
        this._bg = this._genBG();
    }

    _genBG() {
        const stars = [];
        for (let i = 0; i < 130; i++) {
            stars.push({
                x: Math.random() * 2400 - 600,
                y: Math.random() * 500,
                s: Math.random() * 2.2 + 0.4,
                b: Math.random() * 0.5 + 0.15,
                sp: 1 + Math.random() * 3
            });
        }

        const far = [];
        let bx = -500;
        while (bx < 2200) {
            const w = 45 + Math.random() * 130;
            const h = 100 + Math.random() * 320;
            const wins = [];
            for (let wy = 14; wy < h - 12; wy += 17) {
                for (let wx = 7; wx < w - 7; wx += 13) {
                    if (Math.random() > 0.3) {
                        wins.push({ x: wx, y: wy, on: Math.random() > 0.2 });
                    }
                }
            }
            far.push({ x: bx, w, h, wins });
            bx += w + 2 + Math.random() * 28;
        }

        const mid = [];
        bx = -350;
        while (bx < 1900) {
            const w = 22 + Math.random() * 55;
            const h = 35 + Math.random() * 120;
            const hasAntenna = Math.random() > 0.6;
            mid.push({ x: bx, w, h, ant: hasAntenna });
            bx += w + 18 + Math.random() * 50;
        }

        return { stars, far, mid };
    }

    initCombat(p1Char, p2Char, aiDifficulty) {
        // Clear previous state
        this.entities = [];
        this.particles = [];
        this.matchOver = false;
        this.koTimer = 0;
        this.winner = 0;

        // Reset inputs
        if (this.input && this.input.reset) this.input.reset();

        // Start Timer
        this.matchTime = 99;
        const timerEl = document.getElementById('match-timer');
        if (timerEl) timerEl.innerText = this.matchTime;
        
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            if (this.matchOver || this.paused || !this.game.timerOn) return;
            this.matchTime--;
            if (this.matchTime < 0) this.matchTime = 0;
            const tEl = document.getElementById('match-timer');
            if (tEl) tEl.innerText = this.matchTime;

            if (this.matchTime === 0) {
                this.timeOver();
            }
        }, 1000);

        this.player1 = createCharacter(p1Char.id, this, 200, this.groundY, true);
        this.player2 = createCharacter(p2Char.id, this, this.canvas.width - 200, this.groundY, false);
        this.player2.facingRight = false;

        this.entities.push(this.player1);
        this.entities.push(this.player2);

        this.ai = new AI(this, this.player2, this.player1, aiDifficulty);

        // Reset health UI
        this.updateHealthUI(1, this.player1.maxHealth, this.player1.maxHealth);
        this.updateHealthUI(2, this.player2.maxHealth, this.player2.maxHealth);
    }

    update(dt) {
        if (this.paused) return;

        // Stop AI from attacking the air if match is over, but keep player input running
        if (this.ai && !this.matchOver) this.ai.update(dt);

        if (this.matchOver && this.koTimer > 0) {
            this.koTimer -= dt;
            if (this.koTimer <= 0 && this.game.state === 'COMBAT') {
                this.game.endCombat(this.winner);
            }
        }

        // Update entities
        for (let i = this.entities.length - 1; i >= 0; i--) {
            this.entities[i].update(dt);
            if (this.entities[i].dead) {
                this.entities.splice(i, 1);
            }
        }

        // Update particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update(dt);
            if (this.particles[i].dead) {
                this.particles.splice(i, 1);
            }
        }
    }

    draw() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        // Camera offset based on fighter midpoint
        let camOff = 0;
        if (this.player1 && this.player2) {
            const midX = (this.player1.x + this.player2.x) / 2;
            camOff = midX - w / 2;
        }

        // === SKY GRADIENT ===
        const sky = ctx.createLinearGradient(0, 0, 0, this.groundY);
        sky.addColorStop(0, '#020208');
        sky.addColorStop(0.25, '#050512');
        sky.addColorStop(0.6, '#08081e');
        sky.addColorStop(1, '#0c0c2a');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, this.groundY);

        // === STARS (parallax 0.02) ===
        const t = Date.now() * 0.001;
        for (const s of this._bg.stars) {
            const sx = s.x - camOff * 0.02;
            if (sx < -5 || sx > w + 5) continue;
            const twinkle = 0.5 + 0.5 * Math.sin(t * s.sp);
            ctx.fillStyle = `rgba(255,255,255,${s.b * twinkle})`;
            ctx.fillRect(sx, s.y, s.s, s.s);
        }

        // === MOON (parallax 0.03) ===
        const mx = 220 - camOff * 0.03;
        const mg = ctx.createRadialGradient(mx, 65, 14, mx, 65, 150);
        mg.addColorStop(0, 'rgba(80,100,200,0.1)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(mx - 150, 0, 300, 220);
        ctx.fillStyle = 'rgba(200,215,245,0.65)';
        ctx.beginPath();
        ctx.arc(mx, 65, 18, 0, Math.PI * 2);
        ctx.fill();

        // === FAR BUILDINGS (parallax 0.08) ===
        for (const b of this._bg.far) {
            const bx = b.x - camOff * 0.08;
            if (bx + b.w < -20 || bx > w + 20) continue;
            // Building body
            ctx.fillStyle = '#07071a';
            ctx.fillRect(bx, this.groundY - b.h, b.w, b.h);
            // Roof line accent
            ctx.fillStyle = '#0b0b28';
            ctx.fillRect(bx, this.groundY - b.h, b.w, 3);
            // Windows
            for (const win of b.wins) {
                ctx.fillStyle = win.on ? 'rgba(255,195,55,0.1)' : 'rgba(15,15,35,0.4)';
                ctx.fillRect(bx + win.x, this.groundY - b.h + win.y, 5, 7);
            }
        }

        // === MID BUILDINGS (parallax 0.18) ===
        for (const b of this._bg.mid) {
            const bx = b.x - camOff * 0.18;
            if (bx + b.w < -20 || bx > w + 20) continue;
            ctx.fillStyle = '#0b0b1e';
            ctx.fillRect(bx, this.groundY - b.h, b.w, b.h);
            // Edge highlights
            ctx.fillStyle = 'rgba(0,210,255,0.025)';
            ctx.fillRect(bx, this.groundY - b.h, 2, b.h);
            ctx.fillRect(bx + b.w - 2, this.groundY - b.h, 2, b.h);
            // Antenna
            if (b.ant) {
                ctx.strokeStyle = 'rgba(0,210,255,0.06)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(bx + b.w / 2, this.groundY - b.h);
                ctx.lineTo(bx + b.w / 2, this.groundY - b.h - 20);
                ctx.stroke();
                // Blinking light
                const blink = Math.sin(t * 2.5 + bx) > 0.7;
                if (blink) {
                    ctx.fillStyle = 'rgba(255,60,60,0.6)';
                    ctx.fillRect(bx + b.w / 2 - 1, this.groundY - b.h - 22, 3, 3);
                }
            }
        }

        // === ATMOSPHERIC HAZE ===
        const haze = ctx.createLinearGradient(0, this.groundY - 80, 0, this.groundY);
        haze.addColorStop(0, 'rgba(10,10,30,0)');
        haze.addColorStop(1, 'rgba(10,10,30,0.4)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, this.groundY - 80, w, 80);

        // === GROUND ===
        const grd = ctx.createLinearGradient(0, this.groundY, 0, h);
        grd.addColorStop(0, '#12122a');
        grd.addColorStop(1, '#070710');
        ctx.fillStyle = grd;
        ctx.fillRect(0, this.groundY, w, h - this.groundY);

        // Ground accent line (neon glow)
        ctx.save();
        ctx.shadowColor = '#00d2ff';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = '#00d2ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, this.groundY);
        ctx.lineTo(w, this.groundY);
        ctx.stroke();
        ctx.restore();

        // === PERSPECTIVE GRID ON GROUND (parallax 0.35) ===
        const gs = camOff * 0.35;
        ctx.strokeStyle = 'rgba(0,210,255,0.05)';
        ctx.lineWidth = 1;
        // Vertical perspective lines
        for (let i = -5; i <= 25; i++) {
            const baseX = i * 75 - (gs % 75);
            ctx.beginPath();
            ctx.moveTo(baseX, h);
            const topX = w / 2 + (baseX - w / 2) * 0.12;
            ctx.lineTo(topX, this.groundY);
            ctx.stroke();
        }
        // Horizontal depth lines
        for (let d = 0; d < 6; d++) {
            const ly = this.groundY + 8 + d * d * 5.5;
            if (ly > h) break;
            ctx.globalAlpha = Math.max(0.01, 0.05 - d * 0.008);
            ctx.beginPath();
            ctx.moveTo(0, ly);
            ctx.lineTo(w, ly);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // === DRAW ENTITIES ===
        for (const entity of this.entities) {
            entity.draw(ctx);
        }

        // === DRAW PARTICLES ===
        for (const particle of this.particles) {
            particle.draw(ctx);
        }
    }

    updateHealthUI(playerNum, currentHealth, maxHealth) {
        const percent = Math.max(0, (currentHealth / maxHealth) * 100);
        const bar = document.getElementById(playerNum === 1 ? 'p1-health' : 'p2-health');
        if (bar) bar.style.width = `${percent}%`;
        const txt = document.getElementById(playerNum === 1 ? 'p1-health-text' : 'p2-health-text');
        if (txt) txt.innerText = Math.max(0, Math.floor(currentHealth)) + '/' + maxHealth;
        
        // Color transition
        if (bar) {
            if (percent > 50) {
                bar.style.backgroundColor = 'var(--health-green)';
            } else if (percent > 20) {
                bar.style.backgroundColor = 'var(--health-yellow)';
            } else {
                bar.style.backgroundColor = 'var(--health-red)';
            }
        }
    }

    triggerKO(winner) {
        if (this.matchOver) return;
        this.matchOver = true;
        this.winner = winner;
        this.koTimer = 2.5;
        if (this.timerInterval) clearInterval(this.timerInterval);

        if (this.audio) this.audio.playKO();
    }

    timeOver() {
        if (this.matchOver) return;
        this.matchOver = true;
        if (this.timerInterval) clearInterval(this.timerInterval);

        let winner = 1;
        if (this.player2 && this.player1) {
            if (this.player2.health > this.player1.health) {
                winner = 2;
            } else if (this.player1.health === this.player2.health) {
                winner = 0; // tie
            }
        }

        this.game.endCombat(winner);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        this.matchTime = 99;
        const timerEl = document.getElementById('match-timer');
        if (timerEl) timerEl.innerText = '99';
    }

    getAISettings() {
        const noDmg = document.getElementById('ai-nodamage');
        const idle = document.getElementById('ai-idle');
        return {
            noDamage: noDmg ? noDmg.checked : false,
            idle: idle ? idle.checked : false
        };
    }

    getPlayerSettings() {
        const inv = document.getElementById('player-invincible');
        const noDelay = document.getElementById('player-nodelay');
        return {
            invincible: inv ? inv.checked : false,
            noDelay: noDelay ? noDelay.checked : false
        };
    }
}
