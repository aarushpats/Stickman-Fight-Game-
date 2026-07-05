class AI {
    constructor(engine, player, opponent, difficulty = 'medium') {
        this.engine = engine;
        this.player = player;
        this.opponent = opponent;
        this.difficulty = difficulty;
        this.actionTimer = 0;
    }
    update(dt) {
        if (this.player.dead || this.opponent.dead) return;
        
        this.player.targetVx = 0;

        if (this.player.state === 'HIT' || this.player._isAttacking() || this.player.state === 'ROLLING' || this.player.state === 'DASHING') return;

        this.actionTimer -= dt;
        const dist = this.opponent.x - this.player.x;
        const absDist = Math.abs(dist);
        this.player.facingRight = dist > 0;

        const settings = this.engine.getAISettings ? this.engine.getAISettings() : {};
        if (settings.idle) {
            this.player.state = 'IDLE';
            return;
        }

        if (this.actionTimer <= 0) {
            // DIFFICULTY PARAMETERS
            let minTimer = 0.1, maxTimer = 0.3;
            let reactChance = 0.4;
            let dashChance = 0.15;
            let lungeChance = 0.2;

            if (this.difficulty === 'easy') {
                minTimer = 0.4; maxTimer = 0.8;
                reactChance = 0.1;
                dashChance = 0.05;
                lungeChance = 0.1;
            } else if (this.difficulty === 'hard') {
                minTimer = 0.05; maxTimer = 0.15;
                reactChance = 0.7;
                dashChance = 0.35;
                lungeChance = 0.4;
            }

            this.actionTimer = minTimer + Math.random() * maxTimer;

            // React to nearby opponent attacks
            if (absDist < 120 && this.opponent._isAttacking()) {
                const reaction = Math.random();
                if (reaction < reactChance * 0.6) {
                    this.player.state = 'BLOCKING';
                    this.player.blocking = true;
                    this.actionTimer = (this.difficulty === 'hard') ? 0.15 : 0.3;
                    return;
                } else if (reaction < reactChance) {
                    this.player.roll(dist > 0 ? -1 : 1);
                    return;
                }
            }
            
            if (this.player.state === 'BLOCKING') {
                this.player.blocking = false;
                this.player.state = 'IDLE';
            }

            if (absDist > 200) {
                if (Math.random() < dashChance) {
                    this.player.dash(dist > 0 ? 1 : -1);
                } else {
                    this.player.targetVx = this.player.facingRight ? this.player.speed : -this.player.speed;
                    this.player.state = 'RUN';
                    const jumpChance = (this.difficulty === 'easy') ? 0.05 : 0.1;
                    if (Math.random() < jumpChance && this.player.y === this.engine.groundY) {
                        this.player.vy = this.player.jumpForce;
                        this.player.state = 'JUMP';
                    }
                }
            } else if (absDist > 100) {
                this.player.targetVx = this.player.facingRight ? this.player.speed : -this.player.speed;
                this.player.state = 'RUN';
                if (Math.random() < lungeChance) {
                    this.player.lungePunch();
                }
            } else {
                const r = Math.random();
                if (this.difficulty === 'easy') {
                    if (r < 0.6) this.player.jab();
                    else if (r < 0.9) this.player.sweepKick();
                    else this.player.lungePunch();
                } else {
                    if (r < 0.4) this.player.jab();
                    else if (r < 0.6) this.player.sweepKick();
                    else if (r < 0.75) this.player.lungePunch();
                    else this.player.secondaryAttack();
                }
            }
        } else {
            if (this.player.state === 'RUN') {
                this.player.targetVx = this.player.facingRight ? this.player.speed : -this.player.speed;
            }
        }
    }
}
