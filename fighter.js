class Fighter {
    constructor(engine, x, y, isPlayer1) {
        this.engine = engine;
        this.x = x;
        this.y = y;
        this.isPlayer1 = isPlayer1;
        this.width = 55;
        this.height = 130;

        this.vx = 0;
        this.targetVx = 0;
        this.vy = 0;
        this.gravityRise = 1500;
        this.gravityFall = 3000;
        this.gravity = this.gravityRise;

        this.acceleration = 2400;
        this.friction = 1800;
        this.airAcceleration = 1000;
        this.airFriction = 300;

        this.speed = 360; // Sprint speed
        this.walkSpeed = 180; // Walk speed
        this.jumpForce = -1050;
        this._jumpBuffering = 0;

        this.health = 100;
        this.maxHealth = 100;
        this.dead = false;

        this.color = isPlayer1 ? '#00d2ff' : '#ff4444';
        this.facingRight = isPlayer1;
        this.isHeavy = false;

        // Animation cycles and factors
        this.moveTimer = 0;
        this.crouchFactor = 0;
        this.idleCycle = 0;
        this.landingTimer = 0;


        // States: IDLE, RUN, JUMP, FALL, CROUCHING, ROLLING, DASHING, BLOCKING,
        //         JAB, LUNGE, SWEEP, UPPERCUT, JUMP_KICK, ROLL_STRIKE, DASH_ATTACK,
        //         HIT, DEAD, PRE_JUMP, CROUCH_ATTACK
        // Legacy states kept for character subclass compatibility:
        //         ATTACK1, ATTACK2, AIR_ATTACK
        this.state = 'IDLE';
        this.stateTimer = 0;
        this.maxStateTimer = 0;
        this.lastStateTimer = 0;

        this.hitbox = { x: 0, y: 0, w: 0, h: 0, active: false };
        this.alternatePunch = false;

        // Roll tracking
        this._rollDir = 0;
        this._rollStartTime = 0; // For single-spin tracking
        this._dashDir = 0;

        // Blocking
        this.blocking = false;
        this.blockDamageReduction = 0.7;

        this.comboStep = 0;
        this.lastInputTime = 0;
    }
    // Convert angle-based pose → limb positions. All angles defined for RIGHT-facing, auto-mirrored.
    // p = { fl (front-leg thigh angle), fk (front-leg knee bend), bl (back-leg thigh), bk (back-leg knee),
    //        fa (front-arm angle), fe (front-arm elbow), ba (back-arm angle), be (back-arm elbow),
    //        lean (torso X offset), dropPelvis (extra pelvis Y), dropNeck (extra neck Y) }
    _mkPose(p, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen) {
        const lean = (p.lean || 0) * scale * dir;
        const nx = lean;
        const ny = neckY + (p.dropNeck || 0) * scale;
        const py = pelvisY + (p.dropPelvis || 0) * scale;

        // Front leg = right side when facing right (legs always originate from pelvisX=0)
        const frx1 = Math.sin(p.fl) * thighLen * dir;
        const fry1 = py + Math.cos(p.fl) * thighLen;
        const frx2 = frx1 + Math.sin(p.fl + p.fk) * shinLen * dir;
        const fry2 = fry1 + Math.cos(p.fl + p.fk) * shinLen;
        const frx3 = frx2 + 8 * scale * dir;
        const fry3 = fry2;

        // Back leg = left side when facing right
        const blx1 = Math.sin(p.bl) * thighLen * dir;
        const bly1 = py + Math.cos(p.bl) * thighLen;
        const blx2 = blx1 + Math.sin(p.bl + p.bk) * shinLen * dir;
        const bly2 = bly1 + Math.cos(p.bl + p.bk) * shinLen;
        const blx3 = blx2 + 8 * scale * dir;
        const bly3 = bly2;

        // Arms from shoulder (neckY + 4*scale)
        const sY = ny + 4 * scale;
        const fax1 = nx + Math.sin(p.fa) * upperArmLen * dir;
        const fay1 = sY + Math.cos(p.fa) * upperArmLen;
        const fax2 = fax1 + Math.sin(p.fa + p.fe) * foreArmLen * dir;
        const fay2 = fay1 + Math.cos(p.fa + p.fe) * foreArmLen;

        const bax1 = nx + Math.sin(p.ba) * upperArmLen * dir;
        const bay1 = sY + Math.cos(p.ba) * upperArmLen;
        const bax2 = bax1 + Math.sin(p.ba + p.be) * foreArmLen * dir;
        const bay2 = bay1 + Math.cos(p.ba + p.be) * foreArmLen;

        return {
            neckX: nx, neckY: ny, pelvisY: py,
            // Front leg → rx, back leg → lx (when facing right)
            rx1: frx1, ry1: fry1, rx2: frx2, ry2: fry2, rx3: frx3, ry3: fry3,
            lx1: blx1, ly1: bly1, lx2: blx2, ly2: bly2, lx3: blx3, ly3: bly3,
            // Front arm → rax, back arm → lax
            rax1: fax1, ray1: fay1, rax2: fax2, ray2: fay2,
            lax1: bax1, lay1: bay1, lax2: bax2, lay2: bay2,
        };
    }

    // Apply pose result to local vars. Returns modified neckX, neckY, pelvisY.
    _applyPose(r) {
        return r; // caller destructures
    }

    _getPose(cycle, poses) {
        // cycle: 0.0 to 1.0 (normalized)
        // poses: array of { time: 0..1, angles: { ... } }
        if (poses.length === 0) return null;
        if (poses.length === 1) return poses[0].angles;

        // Find the two poses we are between
        let p1 = poses[poses.length - 1];
        let p2 = poses[0];

        for (let i = 0; i < poses.length; i++) {
            if (cycle >= poses[i].time) {
                p1 = poses[i];
                p2 = poses[(i + 1) % poses.length];
            }
        }

        // Calculate t (0..1) between p1 and p2
        let t = 0;
        let p1Time = p1.time;
        let p2Time = p2.time;

        if (p2Time < p1Time) p2Time += 1.0; // Handle wrap around
        const adjustedCycle = (cycle < p1Time) ? cycle + 1.0 : cycle;

        t = (adjustedCycle - p1Time) / (p2Time - p1Time);

        // Interpolate all angles
        const result = {};
        for (let key in p1.angles) {
            const a1 = p1.angles[key];
            const a2 = p2.angles[key];
            result[key] = a1 + (a2 - a1) * t;
        }
        return result;
    }

    // ===== 1-BUTTON COMBAT SYSTEM =====
    // All attacks dispatched from a single LMB press based on movement state

    jab() {
        // Neutral LMB: Fast straight punch or COMBO sequence (1-2-kick)
        const nd = this._noDelay();
        if (!nd && this._isAttacking()) return;

        // Reset combo if too much time passed
        const now = Date.now();
        if (now - this.lastInputTime > 600) this.comboStep = 0;
        this.lastInputTime = now;

        if (this.comboStep === 2) {
            // STEP 3: The Kick Finisher (re-use SWEEP logic for 1:1 replica)
            this.sweepKick();
            this.comboStep = 0; // Reset
            return;
        }

        // STEP 1 & 2: Punches
        this.state = 'JAB';
        this.stateTimer = nd ? 0.08 : 0.22;
        this.maxStateTimer = this.stateTimer;
        if (!nd) { this.targetVx = 0; this.vx *= 0.3; }

        // Toggle punch arm based on combo step
        this.alternatePunch = (this.comboStep === 1);
        this.comboStep = (this.comboStep + 1) % 3;

        const range = 55;
        this.hitbox = {
            active: true, duration: 0.1,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.75,
            w: range, h: 25, damage: 5,
            knockback: { x: this.facingRight ? 150 : -150, y: -50 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    lungePunch() {
        // Forward + LMB: Heavy lunge punch with high impact
        const nd = this._noDelay();
        if (!nd && this._isAttacking()) return;
        this.state = 'LUNGE';
        this.stateTimer = nd ? 0.12 : 0.4;
        this.maxStateTimer = this.stateTimer;
        // Lunge forward
        this.vx = (this.facingRight ? 1 : -1) * this.speed * 1.5;
        this.targetVx = 0;

        const range = 75;
        this.hitbox = {
            active: true, duration: 0.15,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.7,
            w: range, h: 35, damage: 12,
            knockback: { x: this.facingRight ? 400 : -400, y: -200 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    sweepKick() {
        // Backward + LMB: Defensive roundhouse kick to create space
        const nd = this._noDelay();
        if (!nd && this._isAttacking()) return;
        this.state = 'SWEEP';
        this.stateTimer = nd ? 0.1 : 0.35;
        this.maxStateTimer = this.stateTimer;
        this.targetVx = 0;
        this.vx *= 0.2;

        const range = 70;
        this.hitbox = {
            active: true, duration: 0.12,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.3,
            w: range, h: 30, damage: 8,
            knockback: { x: this.facingRight ? 350 : -350, y: -150 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    uppercut() {
        // Crouching + LMB: Rising fist — attacker STAYS on ground, opponent flies up
        if (this.state === 'HIT' || this.state === 'ROLLING') return;
        this.state = 'UPPERCUT';
        this.stateTimer = 0.45;
        this.maxStateTimer = 0.45;
        this.targetVx = 0;
        this.vx = 0;
        // Attacker does NOT get vy — stays grounded

        const range = 65;
        this.hitbox = {
            active: true, duration: 0.12,
            x: this.facingRight ? this.x + this.width / 4 : this.x - this.width / 4 - range,
            y: this.y - this.height,
            w: range, h: 70, damage: 16,
            knockback: { x: this.facingRight ? 120 : -120, y: -900 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    airPunch() {
        // Airborne LMB: Sharp forward punch
        if (this.state === 'HIT') return;
        this.state = 'AIR_PUNCH';
        this.stateTimer = 0.25;
        this.maxStateTimer = 0.25;

        const range = 60;
        this.hitbox = {
            active: true, duration: 0.12,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.75,
            w: range, h: 30, damage: 7,
            knockback: { x: this.facingRight ? 180 : -180, y: 50 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    jumpKick() {
        // Airborne neutral + LMB: Leg extends outward, preserves momentum
        if (this.state === 'HIT') return;
        this.state = 'JUMP_KICK';
        this.stateTimer = 0.25;
        this.maxStateTimer = 0.25;
        // Preserve momentum — don't touch vx or vy

        const range = 65;
        this.hitbox = {
            active: true, duration: 0.12,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.4,
            w: range, h: 35, damage: 8,
            knockback: { x: this.facingRight ? 200 : -200, y: 80 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    rollStrike() {
        // During air roll + LMB: Cancel roll into aerial strike
        if (this.state === 'HIT') return;
        this.state = 'ROLL_STRIKE';
        this.stateTimer = 0.2;
        this.maxStateTimer = 0.2;
        // Preserve all momentum from the roll

        const range = 60;
        this.hitbox = {
            active: true, duration: 0.1,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.5,
            w: range, h: 40, damage: 10,
            knockback: { x: this.facingRight ? 250 : -250, y: 50 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    dashAttack() {
        // During dash + LMB: Shoulder charge / sliding kick
        if (this.state === 'HIT') return;
        this.state = 'DASH_ATTACK';
        this.stateTimer = 0.25;
        this.maxStateTimer = 0.25;
        // Keep dash momentum

        const range = 80;
        this.hitbox = {
            active: true, duration: 0.15,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.5,
            w: range, h: 50, damage: 14,
            knockback: { x: this.facingRight ? 500 : -500, y: -100 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }

    // Legacy methods for character subclass compatibility
    primaryAttack() { this.jab(); }
    secondaryAttack() {
        // Special attack for character subclasses
        if (this._isAttacking() && !this._noDelay()) return;
        this.state = 'ATTACK2';
        this.stateTimer = 0.6;
        this.maxStateTimer = 0.6;
        this.targetVx = 0; this.vx = 0;

        const range = 100;
        this.hitbox = {
            active: true, duration: 0.3,
            x: this.facingRight ? this.x + this.width / 2 : this.x - this.width / 2 - range,
            y: this.y - this.height * 0.6,
            w: range, h: 40, damage: 20,
            knockback: { x: this.facingRight ? 500 : -500, y: -400 }
        };
        if (this.engine.audio) this.engine.audio.playWoosh();
    }
    crouchingAttack() { this.uppercut(); }
    airAttack() { this.airPunch(); }

    // Helper methods
    _noDelay() {
        return this.isPlayer1 && this.engine.getPlayerSettings && this.engine.getPlayerSettings().noDelay;
    }
    _isAttacking() {
        return this.state === 'JAB' || this.state === 'LUNGE' || this.state === 'SWEEP' ||
            this.state === 'UPPERCUT' || this.state === 'JUMP_KICK' || this.state === 'ROLL_STRIKE' ||
            this.state === 'DASH_ATTACK' || this.state === 'ATTACK1' || this.state === 'ATTACK2' ||
            this.state === 'CROUCH_ATTACK' || this.state === 'AIR_ATTACK' || this.state === 'HIT';
    }

    roll(direction) {
        if (this.state === 'ROLLING' || this.state === 'HIT') return;
        this.state = 'ROLLING';
        this._rollDir = direction;
        this._rollStartTime = Date.now();
        this.stateTimer = 0.45;
        this.maxStateTimer = 0.45;
        this.facingRight = direction > 0;
        if (this.y >= this.engine.groundY - 2) {
            this.vy = this.jumpForce * 0.85;
        }
        this.vx = direction * 620;
        this.targetVx = this.vx;
        if (this.engine.audio) this.engine.audio.playJump();
    }

    dash(direction) {
        if (this.state === 'ROLLING' || this.state === 'HIT' || this.state === 'DASHING') return;
        this.state = 'DASHING';
        this._dashDir = direction;
        this.stateTimer = 0.15;
        this.maxStateTimer = 0.15;
        this.facingRight = direction > 0;
        this.vx = direction * this.speed * 3;
        this.targetVx = this.vx;
    }

    takeDamage(damage, knockback) {
        if (this.dead) return;

        // Settings Check: Invincible (Allow impact/knockback, but reset HP later)
        const pSettings = this.engine.getPlayerSettings();
        const aiSettings = this.engine.getAISettings();

        if (this.blocking || this.state === 'BLOCKING') {
            damage = Math.floor(damage * (1 - this.blockDamageReduction));
            knockback = { x: knockback.x * 0.3, y: knockback.y * 0.3 };
        }

        if (this.engine.audio) {
            if (damage > 10) this.engine.audio.playHeavyHit();
            else this.engine.audio.playHit();
        }

        this.engine.particles.push(new TextParticle(this.x, this.y - this.height, `-${damage}`));
        spawnHitParticles(this.engine, this.x, this.y - this.height / 2, this.color, 10);

        this.health -= damage;

        // Handle Death vs Invincibility Reset
        if (this.health <= 0) {
            this.health = 0;
            if ((this.isPlayer1 && pSettings.invincible) || (!this.isPlayer1 && aiSettings.noDamage)) {
                this.health = this.maxHealth; // Reset to full immediately at 0
            } else {
                this.die();
            }
        }

        this.engine.updateHealthUI(this.isPlayer1 ? 1 : 2, this.health, this.maxHealth);


        this.vx = knockback.x;
        this.vy = knockback.y;
        this.hitbox.active = false;
        this.state = 'HIT';
        // Scale hitstun with knockback
        if (knockback.y < -600) {
            this.stateTimer = 0.9; // launched high — long airborne time
        } else if (damage > 10) {
            this.stateTimer = 0.3;
        } else {
            this.stateTimer = 0.15;
        }
        this.maxStateTimer = this.stateTimer;
    }

    die() {
        this.dead = true;
        this.state = 'DEAD';
        this.stateTimer = 0;
        this.vx = this.facingRight ? -200 : 200;
        this.vy = -400;
        const scale = this.height / 120;
        spawnRagdoll(this.engine, this.x, this.y - this.height / 2, this.color, scale);
        this.engine.triggerKO(this.isPlayer1 ? 2 : 1);
    }

    update(dt) {


        if (this.dead) {
            this.vy += this.gravity * dt;
            this.x += this.vx * dt;
            this.y += this.vy * dt;
            if (this.y > this.engine.groundY) {
                this.y = this.engine.groundY;
                this.vy = 0;
                this.vx = 0;
            }
            return;
        }

        // 0.2s Input buffering for jump
        if (this.engine.input.isPressed('KeyW')) this._jumpBuffering = 0.2;
        if (this._jumpBuffering > 0) this._jumpBuffering -= dt;

        // Tick down state timer
        if (this.stateTimer > 0) {
            this.stateTimer -= dt;
            if (this.stateTimer <= 0) {
                if (this.state === 'PRE_JUMP') {
                    this.vy = this.jumpForce;
                    this.state = 'JUMP';
                    this.stateTimer = 0.2;
                    if (this.engine.audio) this.engine.audio.playJump();
                } else if (this.state === 'ROLLING') {
                    if (this.y < this.engine.groundY - 2) this.state = 'FALL';
                    else { this.state = 'IDLE'; this.vx *= 0.3; }
                } else if (this.state === 'DASHING') {
                    this.state = (Math.abs(this.targetVx) > 0) ? 'RUN' : 'IDLE';
                    this.vx *= 0.3;
                } else if (this.state === 'JUMP_KICK' || this.state === 'AIR_PUNCH' || this.state === 'ROLL_STRIKE' || this.state === 'AIR_ATTACK') {
                    this.state = (this.y < this.engine.groundY - 2) ? (this.vy < 0 ? 'JUMP' : 'FALL') : 'IDLE';
                } else if (this.state === 'UPPERCUT') {
                    this.state = (this.y < this.engine.groundY - 2) ? 'FALL' : 'IDLE';
                } else if (this.state === 'CROUCH_ATTACK') {
                    if (this.isPlayer1 && this.engine.input.isDown('KeyS')) this.state = 'CROUCHING';
                    else this.state = 'IDLE';
                } else {
                    this.state = (Math.abs(this.targetVx) > 0) ? 'RUN' : 'IDLE';
                }
            }
        }

        const onGround = this.y >= this.engine.groundY - 2;
        const wasAirborne = this._wasAirborne || false;
        this._wasAirborne = !onGround;

        // Landing recovery
        if (onGround && wasAirborne && !['HIT', 'DEAD', 'PRE_JUMP'].includes(this.state)) {
            this.landingTimer = 0.12;
        }
        if (this.landingTimer > 0) this.landingTimer -= dt;

        const isLocked = this.state === 'ROLLING' || this.state === 'DASHING' || this.state === 'HIT' || this.state === 'PRE_JUMP';
        const isAttacking = this._isAttacking();
        const isAirborne = !onGround;

        // ===== PLAYER INPUT =====
        if (this.isPlayer1 && !isLocked) {
            const input = this.engine.input;
            const wDown = input.isDown('KeyW');
            const sDown = input.isDown('KeyS');
            const aDown = input.isDown('KeyA');
            const dDown = input.isDown('KeyD');
            const spaceDown = input.isDown('Space');

            // 1. ROLL CHECK
            if (this.state !== 'ROLLING') {
                const rollKeyPress = (input.isPressed('KeyW') && (input.isDown('KeyA') || input.isDown('KeyD'))) ||
                    ((input.isPressed('KeyA') || input.isPressed('KeyD')) && (input.isDown('KeyW') || this._jumpBuffering > 0));
                if (rollKeyPress) {
                    this.roll(input.isDown('KeyD') ? 1 : -1);
                    this._jumpBuffering = 0;
                }
            }

            if (this.state === 'ROLLING' && (input.isMouseLeftPressed() || input.isPressed('MouseLeft'))) this.rollStrike();
            if (this.state === 'DASHING' && (input.isMouseLeftPressed() || input.isPressed('MouseLeft'))) this.dashAttack();

            if (this.state !== 'ROLLING' && this.state !== 'DASHING') {
                // 2. JUMP
                if (onGround && !isAirborne && this.state !== 'CROUCHING' && this.state !== 'BLOCKING' && this.state !== 'PRE_JUMP') {
                    if (this._jumpBuffering > 0) {
                        this._jumpBuffering = 0;
                        this.state = 'PRE_JUMP';
                        this.stateTimer = 0.05;
                        this.maxStateTimer = 0.05;
                    }
                }

                // 3. DASH (Disabled for heavy characters)
                if (onGround && !isAttacking && !isAirborne && !this.isHeavy && input.hasDash()) {
                    this.dash(input.consumeDash());
                }

                if (this.state !== 'DASHING') {
                    // 4. BLOCK
                    if (spaceDown && onGround && !isAttacking) {
                        this.state = 'BLOCKING';
                        this.blocking = true;
                        this.targetVx = 0;
                    } else {
                        this.blocking = false;
                        if (this.state === 'BLOCKING') this.state = 'IDLE';
                    }

                    // 5. CROUCH & CRAWL (S hold)
                    if (sDown && onGround && this.state !== 'BLOCKING') {
                        if (!isAttacking) {
                            const mvDir = input.getMovementDir();
                            if (mvDir !== 0) {
                                this.state = 'CRAWL'; // Custom state for MK-style shuffle
                                this.targetVx = mvDir * this.walkSpeed * 0.6;
                                this.facingRight = (mvDir === 1);
                            } else {
                                this.state = 'CROUCHING';
                                this.targetVx = 0;
                            }
                        }
                    } else if (this.state === 'CROUCHING' || this.state === 'CRAWL') {
                        this.state = 'IDLE';
                    }

                    // 6. MOVEMENT (A/D) with Manual Shift Sprint
                    if (this.state !== 'CROUCHING' && this.state !== 'CRAWL' && this.state !== 'BLOCKING' && !isAttacking) {
                        this.targetVx = 0;
                        const mvDir = input.getMovementDir();
                        if (mvDir !== 0) {
                            this.facingRight = (mvDir === 1);

                            // Determine speed based on Shift key
                            const isSprinting = input.isShift();
                            const currentMaxSpeed = isSprinting ? this.speed : this.walkSpeed;

                            this.targetVx = mvDir * currentMaxSpeed;
                            if (!isAirborne) this.state = 'RUN';
                        } else {
                            if (!isAirborne && this.state !== 'PRE_JUMP') this.state = 'IDLE';
                        }
                    }

                    // 7. CONTEXTUAL ATTACK
                    if (this.state !== 'BLOCKING') {
                        const noDelay = this._noDelay();
                        const canAttack = noDelay || (!isAttacking);
                        if (canAttack) {
                            const lmb = noDelay ? (input.isMouseLeftDown() || input.isDown('MouseLeft')) : (input.isMouseLeftPressed() || input.isPressed('MouseLeft'));
                            const rmb = noDelay ? (input.isMouseRightDown() || input.isDown('MouseRight')) : (input.isMouseRightPressed() || input.isPressed('MouseRight'));
                            if (lmb) {
                                if (this.state === 'CROUCHING' || this.state === 'CRAWL' || (sDown && onGround)) this.uppercut();
                                else if (isAirborne) this.airPunch();
                                else if (aDown || dDown) {
                                    const forward = (dDown && this.facingRight) || (aDown && !this.facingRight);
                                    if (forward) this.lungePunch(); else this.sweepKick();
                                } else this.jab();
                            } else if (rmb) this.secondaryAttack();
                        }
                    }
                }
            }
        }

        // ===== PHYSICS & SMOOTHING =====
        const currentAccel = onGround ? this.acceleration : this.airAcceleration;
        const currentFriction = onGround ? this.friction : this.airFriction;

        if (!isLocked) {
            if (Math.abs(this.targetVx) > 1) {
                const diff = this.targetVx - this.vx;
                this.vx += diff * currentAccel * dt / Math.max(1, Math.abs(this.targetVx));
            } else {
                const sign = Math.sign(this.vx);
                const decel = currentFriction * dt;
                if (Math.abs(this.vx) < decel) this.vx = 0;
                else this.vx -= sign * decel;
            }
        }

        // Normal gravity: rise slower, fall faster
        this.gravity = this.vy < 0 ? this.gravityRise : this.gravityFall;
        this.vy += this.gravity * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        if (this.y > this.engine.groundY) {
            this.y = this.engine.groundY;
            this.vy = 0;
            if (this.state === 'ROLLING') { this.state = 'IDLE'; this.vx *= 0.3; }
            if (['JUMP_KICK', 'AIR_PUNCH', 'ROLL_STRIKE', 'AIR_ATTACK'].includes(this.state)) this.state = 'IDLE';
            if (this.state === 'UPPERCUT' && this.stateTimer <= 0) this.state = 'IDLE';
            // MK-style: cap ground recovery when landing from a launch
            if (this.state === 'HIT' && isAirborne) {
                this.stateTimer = Math.min(this.stateTimer, 0.35);
                this.vx *= 0.2;
            }
            if (isAirborne && this.isPlayer1 && this.state !== 'HIT') {
                this.state = (this.engine.input.isDown('KeyA') || this.engine.input.isDown('KeyD')) ? 'RUN' : 'IDLE';
            }
        }

        // Crouch factor ONLY for landing squish, NOT for CROUCHING pose (handled in draw directly)
        const targetCrouch = (this.landingTimer > 0) ? 1 : 0;
        this.crouchFactor += (targetCrouch - this.crouchFactor) * 18 * dt;
        this.idleCycle += dt * 4;

        const padding = 25;
        if (this.x - this.width / 2 < padding) { this.x = this.width / 2 + padding; this.vx = 0; }
        if (this.x + this.width / 2 > this.engine.canvas.width - padding) { this.x = this.engine.canvas.width - this.width / 2 - padding; this.vx = 0; }
        // ===== HITBOX MANAGEMENT =====
        if (isAttacking) {
            if (this.hitbox.duration <= 0) {
                this.hitbox.active = false;
            } else {
                this.checkHitboxCollision();
            }
        } else if (this.y < this.engine.groundY && this.state !== 'HIT' && this.state !== 'ROLLING') {
            this.state = this.vy < 0 ? 'JUMP' : 'FALL';
        } else if (this.hitbox.active) {
            this.hitbox.duration -= dt;
            if (this.hitbox.duration <= 0) {
                this.hitbox.active = false;
            }
        }
    }


    checkHitboxCollision() {
        if (this.hitbox.hasHit) return;
        const opponent = this.isPlayer1 ? this.engine.player2 : this.engine.player1;
        if (!opponent || opponent.dead) return;

        const hx = this.hitbox.x;
        const hy = this.hitbox.y;
        const hw = this.hitbox.w;
        const hh = this.hitbox.h;

        const ox = opponent.x - opponent.width / 2;
        const oy = opponent.y - opponent.height;
        const ow = opponent.width;
        const oh = opponent.height;

        if (hx < ox + ow && hx + hw > ox && hy < oy + oh && hy + hh > oy) {
            opponent.takeDamage(this.hitbox.damage, this.hitbox.knockback);
            this.hitbox.hasHit = true;
            if (!this.hitbox.piercing) this.hitbox.active = false;
        }
    }

    draw(ctx) {
        if (this.dead && this.stateTimer <= 0) return;
        ctx.globalAlpha = 1.0; // Ensure full opacity
        ctx.strokeStyle = this.state === 'HIT' ? '#fff' : (this.color || '#fff');
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const scale = this.height / 120;
        const headR = Math.max(10, this.height * 0.10);
        const bodyH = 60 * scale;
        const thighLen = 30 * scale;
        const shinLen = 28 * scale;
        const upperArmLen = 28 * scale;
        const foreArmLen = 20 * scale;
        const footLen = 10 * scale;

        ctx.save();
        ctx.translate(this.x, this.y);

        // Player indicator triangle
        ctx.save();
        const triColor = this.isPlayer1 ? '#00d2ff' : '#ff4444';
        ctx.strokeStyle = triColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const triY = -this.height - 25;
        ctx.moveTo(0, triY);
        ctx.lineTo(-8, triY - 12);
        ctx.lineTo(8, triY - 12);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Character stroke
        ctx.strokeStyle = this.state === 'HIT' ? '#fff' : (this.color || '#fff');
        if (this.state === 'HIT') ctx.globalAlpha = 0.8;
        if (this.state === 'ROLLING') ctx.globalAlpha = 0.5;
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (this.state === 'DEAD') {
            ctx.rotate((this.facingRight ? 1 : -1) * Math.PI / 2);
            ctx.translate(this.height / 2, -this.height / 2);
        }

        let neckX = 0;
        let pelvisX = 0;
        const dirState = this.facingRight ? 1 : -1;

        // Spine
        let neckY = -this.height + headR * 2.5;
        let pelvisY = neckY + bodyH;

        // Breathing in IDLE
        if (this.state === 'IDLE' && !this.dead) {
            const breath = Math.sin(this.idleCycle) * 3 * scale;
            neckY += breath;
            pelvisY += breath * 0.5;
        }

        // Default limb positions (straight standing)
        let lx1 = pelvisX - 12 * scale, ly1 = pelvisY + thighLen;
        let lx2 = pelvisX - 20 * scale, ly2 = ly1 + shinLen;
        let lx3 = lx2 + 8 * scale * dirState, ly3 = ly2;
        let rx1 = pelvisX + 12 * scale, ry1 = pelvisY + thighLen;
        let rx2 = pelvisX + 20 * scale, ry2 = ry1 + shinLen;
        let rx3 = rx2 + 8 * scale * dirState, ry3 = ry2;
        let lax1 = neckX - 12 * scale, lay1 = neckY + upperArmLen;
        let lax2 = neckX - 20 * scale, lay2 = lay1 + foreArmLen;
        let rax1 = neckX + 12 * scale, ray1 = neckY + upperArmLen;
        let rax2 = neckX + 20 * scale, ray2 = ray1 + foreArmLen;

        const time = Date.now();
        const dir = this.facingRight ? 1 : -1;

        // Helper to apply _mkPose result to local limb vars
        const apply = (r) => {
            neckX = r.neckX; neckY = r.neckY; pelvisY = r.pelvisY;
            lx1 = r.lx1; ly1 = r.ly1; lx2 = r.lx2; ly2 = r.ly2; lx3 = r.lx3; ly3 = r.ly3;
            rx1 = r.rx1; ry1 = r.ry1; rx2 = r.rx2; ry2 = r.ry2; rx3 = r.rx3; ry3 = r.ry3;
            lax1 = r.lax1; lay1 = r.lay1; lax2 = r.lax2; lay2 = r.lay2;
            rax1 = r.rax1; ray1 = r.ray1; rax2 = r.rax2; ray2 = r.ray2;
        };

        // ═══════════ MK POSE DEFINITIONS (matching Sub-Zero sprite sheet) ═══════════
        // Angles: 0=down, +=forward, -=backward. fl/fk=front leg, bl/bk=back leg
        //         fa/fe=front arm, ba/be=back arm, lean=torso forward

        if (this.state === 'IDLE') {
            // MK Stand: Front arm bent 90deg forward, back arm tight near chest, back leg slightly bent.
            apply(this._mkPose({
                fl: 0.1, fk: 0.0, bl: -0.3, bk: -0.1,
                fa: 0.5, fe: 1.2, ba: 0.0, be: 2.0,
                lean: 2
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'PRE_JUMP') {
            // MK pre-jump squat
            pelvisY += 30 * scale;
            neckY += 15 * scale;
            neckX = 2 * scale * dir;
            apply(this._mkPose({
                fl: 0.4, fk: -1.2, bl: -0.4, bk: -1.2,
                fa: -0.3, fe: 0.8, ba: 0.3, be: 0.8,
                lean: 2
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'RUN') {
            // MK walk/run cycle
            const isSprint = (Math.abs(this.vx) >= this.speed * 0.7);
            const cycleSpeed = isSprint ? 400 : 700;
            const cycle = (time % cycleSpeed) / cycleSpeed;

            let poses;
            if (isSprint) {
                // MK Sprint: aggressive lean, high knees
                neckX = 20 * scale * dirState;
                poses = [
                    { time: 0.0,  angles: { fl: 1.2, fk: -1.5, bl: -1.2, bk: 0.0,  fa: -1.2, fe: 1.2, ba: 1.0, be: 1.6 } },
                    { time: 0.25, angles: { fl: 0.4, fk: -0.4, bl: -0.4, bk: -1.5, fa: 0.2, fe: 1.0, ba: -0.2, be: 1.0 } },
                    { time: 0.5,  angles: { fl: -1.2, fk: 0.0, bl: 1.2, bk: -1.5, fa: 1.0, fe: 1.6, ba: -1.2, be: 1.2 } },
                    { time: 0.75, angles: { fl: -0.4, fk: -1.5, bl: 0.4, bk: -0.4, fa: -0.2, fe: 1.0, ba: 0.2, be: 1.0 } }
                ];
            } else {
                // MK Walk: upright shuffle
                neckX = 4 * scale * dirState;
                const bob = Math.sin(time * 0.01) * 2 * scale;
                pelvisY += bob;
                neckY += bob * 0.5;
                poses = [
                    { time: 0.0,  angles: { fl: 0.6, fk: -0.2, bl: -0.5, bk: -0.1, fa: -0.4, fe: 0.5, ba: 0.4, be: 0.5 } },
                    { time: 0.25, angles: { fl: -0.1, fk: -0.1, bl: 0.1, bk: -0.8, fa: 0.1, fe: 0.4, ba: -0.1, be: 0.4 } },
                    { time: 0.5,  angles: { fl: -0.5, fk: -0.1, bl: 0.6, bk: -0.2, fa: 0.4, fe: 0.5, ba: -0.4, be: 0.5 } },
                    { time: 0.75, angles: { fl: 0.1, fk: -0.8, bl: -0.1, bk: -0.1, fa: -0.1, fe: 0.4, ba: 0.1, be: 0.4 } }
                ];
            }

            const p = this._getPose(cycle, poses);
            apply(this._mkPose({
                fl: p.fl, fk: p.fk, bl: p.bl, bk: p.bk,
                fa: p.fa, fe: p.fe, ba: p.ba, be: p.be,
                lean: neckX / (scale * dir) // preserve computed lean
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'JUMP' || this.state === 'FALL') {
            // MK Jump Up: knees tucked compact / Fall: legs extending
            if (this.vy < 0) {
                // Ascending — tucked knees, arms at sides (MK jump up pose)
                apply(this._mkPose({
                    fl: 0.8, fk: -2.0, bl: -0.8, bk: -2.0,
                    fa: -0.5, fe: 0.3, ba: 0.5, be: 0.3,
                    lean: 3
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            } else {
                // Descending — legs drop, arms out (MK fall pose)
                apply(this._mkPose({
                    fl: 0.3, fk: -0.3, bl: -0.3, bk: -0.3,
                    fa: -0.8, fe: 0.2, ba: 0.8, be: 0.2,
                    lean: 0
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            }

        } else if (this.state === 'AIR_PUNCH') {
            // MK Jump Punch: Front hand punches down-forward, body angled forward
            apply(this._mkPose({
                fl: 0.8, fk: -1.2, bl: -0.5, bk: -0.5,
                fa: 1.2, fe: 0.0, ba: -0.4, be: 0.8,
                lean: 15
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'JUMP_KICK' || this.state === 'AIR_ATTACK') {
            // MK Jump Kick: Horizontal fly kick style. Front leg out horizontal, back leg bent up.
            apply(this._mkPose({
                fl: 1.5, fk: 0.0, bl: 0.0, bk: -1.5,
                fa: -0.2, fe: 0.8, ba: -1.0, be: 1.2,
                lean: 5
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'ROLL_STRIKE') {
            apply(this._mkPose({
                fl: 1.8, fk: -1.8, bl: -1.2, bk: -1.8,
                fa: 2.4, fe: 0.4, ba: -0.4, be: 1.2,
                lean: 12
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'CROUCHING' || this.state === 'CRAWL') {
            // MK Crouch: torso hunches forward, knees deeply bent, pelvis stays fixed
            // Reference: Crouch/Block sprite — body low, torso angled forward at ~45°
            if (this.state === 'CRAWL') {
                // Crawl shuffle: legs animate in a slow walk cycle, body stays crouched
                const crawlCycle = (time % 700) / 700;
                const crawlPoses = [
                    { time: 0.0,  angles: { fl: 0.9, fk: -1.6, bl: -0.4, bk: -1.8, fa: 0.6, fe: 1.5, ba: -0.3, be: 1.2 } },
                    { time: 0.25, angles: { fl: 0.5, fk: -1.4, bl: -0.1, bk: -2.0, fa: 0.5, fe: 1.4, ba: -0.2, be: 1.3 } },
                    { time: 0.5,  angles: { fl: 0.3, fk: -1.8, bl: 0.2,  bk: -1.6, fa: 0.6, fe: 1.5, ba: -0.3, be: 1.2 } },
                    { time: 0.75, angles: { fl: 0.7, fk: -2.0, bl: -0.2, bk: -1.4, fa: 0.5, fe: 1.4, ba: -0.2, be: 1.3 } }
                ];
                const cp = this._getPose(crawlCycle, crawlPoses);
                apply(this._mkPose({
                    fl: cp.fl, fk: cp.fk, bl: cp.bl, bk: cp.bk,
                    fa: cp.fa, fe: cp.fe, ba: cp.ba, be: cp.be,
                    lean: 18, dropPelvis: 35, dropNeck: 28
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            } else {
                // Static crouch: deep squat, torso hunched forward
                apply(this._mkPose({
                    fl: 0.7, fk: -1.8, bl: -0.6, bk: -1.6,
                    fa: 0.6, fe: 1.5, ba: -0.3, be: 1.2,
                    lean: 18, dropPelvis: 35, dropNeck: 28
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            }

        } else if (this.state === 'UPPERCUT' || this.state === 'CROUCH_ATTACK') {
            // MK Uppercut: FRONT hand rises from crouch, fist swings up in front of body
            const prog = 1.0 - (this.stateTimer / (this.maxStateTimer || 0.45));
            const windup = Math.min(1, prog / 0.3);
            const extend = Math.max(0, Math.min(1, (prog - 0.3) / 0.3));
            const sq = (1 - extend) * windup;
            // Positive angle = arm swings FORWARD then UP (stays visually in front)
            const punchAng = Math.PI * 0.85 * extend;

            // During windup: crouch low. During extend: body rises.
            const dp = sq * 30;
            const dn = sq * 18;

            apply(this._mkPose({
                fl: 0.4, fk: -0.9, bl: -0.3, bk: -0.8,
                // FRONT arm (fa) punches forward-up (stays in front of body)
                fa: punchAng, fe: -0.3 * (1 - extend),
                // BACK arm (ba) tucks behind body
                ba: -0.5, be: 1.0,
                lean: extend * 8, dropPelvis: dp, dropNeck: dn
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'ROLLING') {
            const elapsed = (Date.now() - this._rollStartTime) / 1000;
            const rollAngle = (elapsed / 0.45) * Math.PI * 2 * (this.facingRight ? 1 : -1);
            const radius = this.height * 0.35;

            ctx.save();
            ctx.translate(0, -this.height * 0.4);
            ctx.rotate(rollAngle);

            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.fillStyle = ctx.strokeStyle;
            ctx.globalAlpha = 0.6;
            ctx.fill();
            ctx.stroke();

            // Interior cross
            ctx.lineWidth = 3 * scale;
            ctx.beginPath();
            ctx.moveTo(-radius * 0.7, 0); ctx.lineTo(radius * 0.7, 0);
            ctx.moveTo(0, -radius * 0.7); ctx.lineTo(0, radius * 0.7);
            ctx.stroke();

            ctx.restore();
            ctx.restore();
            return; // Rolling draws its own shape

        } else if (this.state === 'DEAD') {
            // Flat on ground
            apply(this._mkPose({
                fl: 0.1, fk: -0.1, bl: -0.1, bk: -0.1,
                fa: 0.8, fe: 0.2, ba: -0.8, be: 0.2,
                lean: 0
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'DASHING') {
            // MK dash: lean back, legs spread in stride
            apply(this._mkPose({
                fl: 0.2, fk: -0.2, bl: -0.2, bk: -0.2,
                fa: -1.0, fe: 0.2, ba: 1.0, be: 0.2,
                lean: -12
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'DASH_ATTACK') {
            // Shoulder charge: leaning hard forward
            apply(this._mkPose({
                fl: 0.8, fk: -0.6, bl: -0.4, bk: -1.0,
                fa: -1.2, fe: 1.8, ba: -1.2, be: 1.8,
                lean: 18
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'BLOCKING') {
            // MK Block: arms crossed in front of face, slight lean back, stable stance
            apply(this._mkPose({
                fl: 0.5, fk: -0.4, bl: -0.5, bk: -0.3,
                fa: -0.8, fe: -1.5, ba: -0.5, be: -1.3,  // both arms raised, forearms cross in front
                lean: -8, dropNeck: 2
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'JAB' || this.state === 'ATTACK1') {
            // MK Stand Punch Far: body leans, front arm extends straight out horizontally
            const p = 1.0 - (this.stateTimer / (this.maxStateTimer || 0.22));
            let poses = [
                { time: 0.0,  angles: { fl: 0.1, fk: 0.0, bl: -0.3, bk: -0.1, fa: 0.5, fe: 1.2, ba: 0.0, be: 2.0 } },
                { time: 0.2,  angles: { fl: 0.4, fk: 0.0, bl: -0.2, bk: -0.1, fa: 1.5, fe: 0.0, ba: -0.5, be: 1.8 } },
                { time: 0.6,  angles: { fl: 0.4, fk: 0.0, bl: -0.2, bk: -0.1, fa: 1.5, fe: 0.0, ba: -0.5, be: 1.8 } },
                { time: 1.0,  angles: { fl: 0.1, fk: 0.0, bl: -0.3, bk: -0.1, fa: 0.5, fe: 1.2, ba: 0.0, be: 2.0 } }
            ];
            const pose = this._getPose(p, poses);
            const leanAmt = (p > 0.15 && p < 0.7) ? 8 : 2;
            apply(this._mkPose({
                fl: pose.fl, fk: pose.fk, bl: pose.bl, bk: pose.bk,
                fa: pose.fa, fe: pose.fe, ba: pose.ba, be: pose.be,
                lean: leanAmt
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'LUNGE') {
            // MK far punch — deep lunge forward
            const p = 1.0 - (this.stateTimer / (this.maxStateTimer || 0.4));
            let poses = [
                { time: 0.0, angles: { fl: -0.5, fk: -0.5, bl: 0.5, bk: -0.5, fa: -1.5, fe: 1.5, ba: 0.5, be: 0.5 } },
                { time: 0.4, angles: { fl: -1.0, fk: -0.2, bl: 1.0, bk: -0.2, fa: 1.5, fe: 0.1, ba: -1.5, be: 1.5 } },
                { time: 1.0, angles: { fl: -0.5, fk: -0.5, bl: 0.5, bk: -0.5, fa: -0.5, fe: 0.5, ba: 0.5, be: 0.5 } }
            ];
            const pose = this._getPose(p, poses);
            apply(this._mkPose({
                fl: pose.fl, fk: pose.fk, bl: pose.bl, bk: pose.bk,
                fa: pose.fa, fe: pose.fe, ba: pose.ba, be: pose.be,
                lean: 16
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'SWEEP') {
            // MK Slide Kick: crouch low, front leg extended forward along ground
            const p = 1.0 - (this.stateTimer / (this.maxStateTimer || 0.35));
            let poses = [
                { time: 0.0, angles: { fl: -1.0, fk: -0.5, bl: -0.2, bk: -0.5, fa: 0.5, fe: 0.5, ba: -0.5, be: 0.5 } },
                { time: 0.4, angles: { fl: 1.5, fk: 0.0, bl: -0.5, bk: -0.2, fa: -1.0, fe: 0.5, ba: -1.0, be: 0.5 } },
                { time: 1.0, angles: { fl: -1.0, fk: -0.5, bl: -0.2, bk: -0.5, fa: 0.5, fe: 0.5, ba: -0.5, be: 0.5 } }
            ];
            const pose = this._getPose(p, poses);
            apply(this._mkPose({
                fl: pose.fl, fk: pose.fk, bl: pose.bl, bk: pose.bk,
                fa: pose.fa, fe: pose.fe, ba: pose.ba, be: pose.be,
                lean: -10, dropPelvis: 20
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'ATTACK2') {
            // Stand kick: MK Far Kick. Back leaning, front leg very high, arms swinging back.
            apply(this._mkPose({
                fl: 1.8, fk: 0.0, bl: -0.1, bk: -0.1,
                fa: -0.8, fe: 0.8, ba: -0.3, be: 1.0,
                lean: -10
            }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));

        } else if (this.state === 'HIT') {
            const airHit = this.y < this.engine.groundY - 5;
            if (airHit) {
                // MK Flying/launched: body arches backward, limbs trail
                apply(this._mkPose({
                    fl: 0.6, fk: -0.6, bl: -0.9, bk: -0.5,
                    fa: -1.5, fe: 0.3, ba: -1.8, be: 0.4,
                    lean: -18
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            } else {
                // MK Hit stagger: recoil backward
                apply(this._mkPose({
                    fl: 0.2, fk: -0.3, bl: -0.4, bk: -0.2,
                    fa: -1.0, fe: 0.5, ba: -1.2, be: 0.3,
                    lean: -12
                }, dir, scale, pelvisY, neckY, thighLen, shinLen, footLen, upperArmLen, foreArmLen));
            }
        }



        // ═══════════ LAYERED DRAWING (back → body → front) ═══════════
        const shoulderY = neckY + 4 * scale;
        const neckLen = (this.height * 0.08) * scale;
        const headBaseY = neckY - neckLen;
        const baseLineW = 11.5 * scale;

        // --- Layer 1: BACK limbs (drawn first, appear behind) ---
        // lx = back leg, lax = back arm (from _mkPose mapping)
        ctx.beginPath();
        ctx.lineWidth = baseLineW;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(pelvisX, pelvisY); ctx.lineTo(lx1, ly1); ctx.lineTo(lx2, ly2); ctx.lineTo(lx3, ly3);
        ctx.moveTo(neckX, shoulderY); ctx.lineTo(lax1, lay1); ctx.lineTo(lax2, lay2);
        ctx.stroke();

        // --- Layer 2: Body (spine, neck, head) ---
        ctx.beginPath();
        ctx.lineWidth = baseLineW;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Spine
        ctx.moveTo(neckX, neckY); ctx.lineTo(pelvisX, pelvisY);
        // Neck
        ctx.moveTo(neckX, neckY); ctx.lineTo(neckX, headBaseY);
        ctx.stroke();

        // Head (slightly larger for premium feel)
        ctx.beginPath();
        const finalHeadR = headR * 1.15;
        const isSprint = (this.state === 'RUN' && Math.abs(this.vx) > this.speed * 0.7);
        const isWalk = (this.state === 'RUN' && !isSprint);
        const headTiltX = (isSprint ? 4 : (isWalk ? 3 : 0)) * scale * dirState;
        ctx.arc(neckX + headTiltX, headBaseY - finalHeadR + (2 * scale), finalHeadR, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
        ctx.stroke();

        // --- Layer 3: FRONT limbs (drawn last, appear on top) ---
        // rx = front leg, rax = front arm (from _mkPose mapping)
        ctx.beginPath();
        ctx.lineWidth = baseLineW;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(pelvisX, pelvisY); ctx.lineTo(rx1, ry1); ctx.lineTo(rx2, ry2); ctx.lineTo(rx3, ry3);
        ctx.moveTo(neckX, shoulderY); ctx.lineTo(rax1, ray1); ctx.lineTo(rax2, ray2);
        ctx.stroke();

        // Dash speed lines
        if (this.state === 'DASHING' || this.state === 'DASH_ATTACK') {
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                const ly = -this.height * 0.3 + i * 15 * scale;
                const sx = -dirState * (20 + i * 10) * scale;
                ctx.beginPath();
                ctx.moveTo(sx, ly);
                ctx.lineTo(sx - dirState * 30 * scale, ly);
                ctx.stroke();
            }
        }

        ctx.restore();
    }

}
