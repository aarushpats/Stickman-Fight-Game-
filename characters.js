class Projectile {
    constructor(engine, x, y, vx, vy, w, h, damage, color, isPlayer1, life = 2) {
        this.engine = engine;
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.w = w;
        this.h = h;
        this.damage = damage;
        this.color = color;
        this.isPlayer1 = isPlayer1;
        this.life = life;
        this.dead = false;
    }
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
        if (this.life <= 0) this.dead = true;
        
        const opponent = this.isPlayer1 ? this.engine.player2 : this.engine.player1;
        if (opponent && !opponent.dead) {
            const ox = opponent.x - opponent.width/2;
            const oy = opponent.y - opponent.height;
            const ow = opponent.width;
            const oh = opponent.height;
            if (this.x < ox + ow && this.x + this.w > ox && this.y < oy + oh && this.y + this.h > oy) {
                opponent.takeDamage(this.damage, { x: this.vx > 0 ? 200 : -200, y: -100 });
                spawnHitParticles(this.engine, this.x, this.y, this.color, 15);
                this.dead = true;
            }
        }
    }
    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.w, this.h);
    }
}

// Helper: check if player1's no-delay setting is active
function isNoDelay(fighter) {
    return fighter.isPlayer1 && fighter.engine.getPlayerSettings && fighter.engine.getPlayerSettings().noDelay;
}

// Helper: check if fighter is moving/running
function isRunning(fighter) {
    return fighter.isPlayer1 ? (fighter.engine.input.isDown('KeyA') || fighter.engine.input.isDown('KeyD')) : Math.abs(fighter.vx) > 50;
}

// Projectile speed multiplier (5x when no-delay is on, only for projectile vx, NOT character body)
function projSpeedMult(fighter) {
    return isNoDelay(fighter) ? 5 : 1;
}

class Brawler extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.maxHealth = 150;
        this.health = 150;
        this.speed = 280;
        this.color = '#ffaa00';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.15 : (moving ? 0.3 : 0.8);
        this.vy = -500;
        this.vx = this.facingRight ? 400 : -400;
        
        this.hitbox = {
            active: true, duration: nd ? 0.1 : 0.3,
            x: this.facingRight ? this.x + this.width/2 : this.x - this.width/2 - 80,
            y: this.y - this.height, w: 80, h: 100,
            damage: 20, knockback: { x: this.facingRight ? 300 : -300, y: -600 }
        };
    }
}

class Ninja extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.maxHealth = 80;
        this.health = 80;
        this.speed = 330;
        this.jumpForce = -850;
        this.color = '#ff0000';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.08 : (moving ? 0.15 : 0.4);
        if (!nd) this.vx = 0;
        
        const m = projSpeedMult(this);
        const vx = (this.facingRight ? 800 : -800) * m;
        this.engine.entities.push(new Projectile(this.engine, this.x, this.y - this.height/2, vx, 0, 15, 15, 10, '#ddd', this.isPlayer1));
    }
}

class Mage extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.maxHealth = 70;
        this.health = 70;
        this.color = '#aa00ff';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.1 : (moving ? 0.25 : 0.7);
        if (!nd) this.vx = 0;
        
        const m = projSpeedMult(this);
        const vx = (this.facingRight ? 400 : -400) * m;
        this.engine.entities.push(new Projectile(this.engine, this.x, this.y - this.height*0.8, vx, 0, 25, 25, 25, '#aa00ff', this.isPlayer1));
    }
}

class Brute extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.width = 70;
        this.height = 150;
        this.maxHealth = 200;
        this.health = 200;
        this.speed = 240; // Standard is 300
        this.walkSpeed = 130; // Standard is 150
        this.jumpForce = -850;
        this.color = '#555555';
        this.isHeavy = true;
    }


    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        if (!nd && this.y < this.engine.groundY) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.15 : (moving ? 0.4 : 1.0);
        if (!nd) this.vx = 0;
        
        this.hitbox = {
            active: true, duration: nd ? 0.12 : 0.5,
            x: this.x - 200, y: this.engine.groundY - 60, w: 400, h: 60,
            damage: 30, knockback: { x: this.facingRight ? 200 : -200, y: -500 }
        };
    }
}

class Acrobat extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.jumpForce = -870;
        this.gravity = 1500;
        this.color = '#00ffcc';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.08 : (moving ? 0.35 : 0.7);
        this.vy = -700;
        this.vx = this.facingRight ? 800 : -800;
        
        this.hitbox = {
            active: true, duration: nd ? 0.08 : 0.7,
            x: this.facingRight ? this.x : this.x - 80, y: this.y - 60, w: 80, h: 60,
            damage: 15, knockback: { x: this.facingRight ? 300 : -300, y: -200 }
        };
    }
}

class Sniper extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.color = '#00aa00';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.1 : (moving ? 0.3 : 1.0);
        if (!nd) this.vx = 0;
        
        const m = projSpeedMult(this);
        const vx = (this.facingRight ? 1500 : -1500) * m;
        this.engine.entities.push(new Projectile(this.engine, this.x, this.y - this.height*0.7, vx, 0, 40, 5, 30, '#ffff00', this.isPlayer1));
    }
}

class Boxer extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.speed = 320;
        this.color = '#ff6600';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.1 : (moving ? 0.3 : 0.8);
        if (!nd) this.vx = 0;
        
        this.hitbox = {
            active: true, duration: nd ? 0.08 : 0.5,
            x: this.facingRight ? this.x : this.x - 100, y: this.y - this.height*0.8, w: 100, h: 80,
            damage: 25, knockback: { x: this.facingRight ? 100 : -100, y: -100 }
        };
    }
}

class Cyborg extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.color = '#00ccff';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.1 : (moving ? 0.3 : 0.8);
        if (!nd) this.vx = 0;
        
        this.hitbox = {
            active: true, duration: nd ? 0.1 : 0.8, piercing: true, hasHit: false,
            x: this.facingRight ? this.x : this.x - 1000, y: this.y - this.height*0.8, w: 1000, h: 20,
            damage: 20, knockback: { x: this.facingRight ? 100 : -100, y: 0 }
        };
    }
    draw(ctx) {
        super.draw(ctx);
        if (this.state === 'ATTACK2' && this.hitbox.active) {
            ctx.fillStyle = 'rgba(0, 204, 255, 0.7)';
            ctx.fillRect(this.hitbox.x, this.hitbox.y, this.hitbox.w, this.hitbox.h);
        }
    }
}

class Ghost extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.color = 'rgba(255, 255, 255, 0.5)';
        this.health = 80;
        this.maxHealth = 80;
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.05 : (moving ? 0.15 : 0.3);
        
        const opponent = this.isPlayer1 ? this.engine.player2 : this.engine.player1;
        if (opponent) {
            this.x = opponent.facingRight ? opponent.x + 100 : opponent.x - 100;
            this.y = opponent.y;
            this.facingRight = !opponent.facingRight;
        }
    }
}

class King extends Fighter {
    constructor(engine, x, y, isPlayer1) {
        super(engine, x, y, isPlayer1);
        this.health = 120;
        this.maxHealth = 120;
        this.color = '#ffd700';
    }
    secondaryAttack() {
        const nd = isNoDelay(this);
        const moving = isRunning(this);
        if (!nd && (this.state === 'ATTACK1' || this.state === 'ATTACK2' || this.state === 'HIT')) return;
        this.state = 'ATTACK2';
        this.stateTimer = nd ? 0.1 : (moving ? 0.3 : 1.0);
        if (!nd) this.vx = 0;
        
        const m = projSpeedMult(this);
        const vx = (this.facingRight ? 200 : -200) * m;
        this.engine.entities.push(new Projectile(this.engine, this.x, this.engine.groundY - 50, vx, 0, 30, 50, 15, '#ffd700', this.isPlayer1, 5));
    }
}

function createCharacter(id, engine, x, y, isPlayer1) {
    switch (parseInt(id)) {
        case 0: return new Brawler(engine, x, y, isPlayer1);
        case 1: return new Ninja(engine, x, y, isPlayer1);
        case 2: return new Mage(engine, x, y, isPlayer1);
        case 3: return new Brute(engine, x, y, isPlayer1);
        case 4: return new Acrobat(engine, x, y, isPlayer1);
        case 5: return new Sniper(engine, x, y, isPlayer1);
        case 6: return new Boxer(engine, x, y, isPlayer1);
        case 7: return new Cyborg(engine, x, y, isPlayer1);
        case 8: return new Ghost(engine, x, y, isPlayer1);
        case 9: return new King(engine, x, y, isPlayer1);
        default: return new Fighter(engine, x, y, isPlayer1);
    }
}
