class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 600;
        this.vy = (Math.random() - 0.5) * 600 - 200;
        this.life = 0.3 + Math.random() * 0.3;
        this.maxLife = this.life;
        this.color = color || '#fff';
        this.size = Math.random() * 6 + 2;
        this.dead = false;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vy += 800 * dt; // gravity
        this.life -= dt;
        if (this.life <= 0) {
            this.dead = true;
        }
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
        ctx.fillRect(this.x, this.y, this.size, this.size);
        ctx.globalAlpha = 1.0;
    }
}

function spawnHitParticles(engine, x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
        engine.particles.push(new Particle(x, y, color));
    }
}

class TextParticle {
    constructor(x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color || '#ff003c';
        this.vy = -150;
        this.life = 1.0;
        this.maxLife = 1.0;
        this.dead = false;
    }
    update(dt) {
        this.y += this.vy * dt;
        this.life -= dt;
        if (this.life <= 0) this.dead = true;
    }
    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.font = '24px "Press Start 2P"';
        ctx.fillText(this.text, this.x, this.y);
        ctx.globalAlpha = 1.0;
    }
}

class RagdollPart {
    constructor(x, y, vx, vy, type, color, sizeMultiplier=1) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.type = type; // 'head', 'torso', 'arm', 'leg'
        this.color = color;
        this.sizeMultiplier = sizeMultiplier;
        this.rotation = Math.random() * Math.PI * 2;
        this.angularVelocity = (Math.random() - 0.5) * 40; // Extremely fast spin
        this.bounces = 0;
        this.dead = false;
        this.life = 4.0;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vy += 1500 * dt; // Heavy gravity for fast falling
        this.rotation += this.angularVelocity * dt;

        if (this.y > 600) { // groundY
            this.y = 600;
            this.vy *= -0.65; // High bounce restitution
            this.vx *= 0.8; // friction
            this.angularVelocity *= 0.6;
            this.bounces++;
            if (this.bounces > 10 || Math.abs(this.vy) < 30) {
                this.vy = 0;
                this.vx *= 0.9;
                if (Math.abs(this.vx) < 10) this.vx = 0;
                this.angularVelocity = 0;
            }
        }
        
        // Wall bounces
        if (this.x < 0) { this.x = 0; this.vx *= -0.7; }
        if (this.x > 1280) { this.x = 1280; this.vx *= -0.7; }
        
        this.life -= dt;
        if (this.life <= 0) this.dead = true;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.strokeStyle = this.color;
        ctx.fillStyle = this.color;
        ctx.lineWidth = 6 * this.sizeMultiplier;
        ctx.lineCap = 'round';

        ctx.globalAlpha = Math.max(0, this.life / 3.0);

        if (this.type === 'head') {
            ctx.beginPath();
            ctx.arc(0, 0, 10 * this.sizeMultiplier, 0, Math.PI * 2);
            ctx.stroke();
        } else if (this.type === 'torso') {
            ctx.beginPath();
            ctx.moveTo(0, -15 * this.sizeMultiplier);
            ctx.lineTo(0, 15 * this.sizeMultiplier);
            ctx.stroke();
        } else if (this.type === 'arm' || this.type === 'leg') {
            ctx.beginPath();
            ctx.moveTo(0, -10 * this.sizeMultiplier);
            ctx.lineTo(0, 10 * this.sizeMultiplier);
            ctx.stroke();
        }

        ctx.restore();
    }
}

function spawnRagdoll(engine, x, y, color, scale) {
    const burstX = 1400;
    const burstY = 1800;
    const spawnPart = (type, oy) => {
        engine.particles.push(new RagdollPart(
            x, y + oy * scale, 
            (Math.random() - 0.5) * burstX, 
            -(Math.random() * burstY) - 500, // Always shoot UP violently
            type, color, scale
        ));
    };
    
    spawnPart('head', -50);
    spawnPart('torso', -20);
    spawnPart('arm', -30);
    spawnPart('arm', -30);
    spawnPart('leg', -5);
    spawnPart('leg', -5);
}
