class Input {
    constructor(canvas) {
        this.keys = {};
        this.prevKeys = {};
        this.mouse = {
            left: false,
            right: false,
            x: 0,
            y: 0
        };
        this.prevMouse = {
            left: false,
            right: false
        };
        this.canvas = canvas;

        // Double-tap dash detection
        this._lastTapTime = {};   // code -> timestamp of last press
        this._dashDir = 0;        // -1 = left dash, +1 = right dash, 0 = none
        this._dashConsumed = false;
        this._activeDirKeys = []; // Stack for direction keys (A/D/Arrows)

        window.addEventListener('keydown', (e) => {
            if (!this.keys[e.code]) {
                // Tracking order for direction keys
                if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                    this._activeDirKeys.push(e.code);
                }
                // Detect double-tap for A and D keys
                if (e.code === 'KeyA' || e.code === 'KeyD') {
                    const now = performance.now();
                    const last = this._lastTapTime[e.code] || 0;
                    if (now - last < 250) { // 250ms window for double-tap
                        this._dashDir = e.code === 'KeyA' ? -1 : 1;
                        this._dashConsumed = false;
                    }
                    this._lastTapTime[e.code] = now;
                }
            }
            this.keys[e.code] = true;
        });
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
            this._activeDirKeys = this._activeDirKeys.filter(k => k !== e.code);
        });

        canvas.addEventListener('mousedown', (e) => {
            if (e.button === 0) this.mouse.left = true;
            if (e.button === 2) this.mouse.right = true;
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.mouse.left = false;
            if (e.button === 2) this.mouse.right = false;
        });

        canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.canvas.width / rect.width;
            const scaleY = this.canvas.height / rect.height;
            this.mouse.x = (e.clientX - rect.left) * scaleX;
            this.mouse.y = (e.clientY - rect.top) * scaleY;
        });
        
        // Prevent context menu on right click on the canvas
        canvas.addEventListener('contextmenu', event => event.preventDefault());
        
        const setupBtn = (id, key) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.addEventListener('touchstart', (e) => { 
                e.preventDefault(); 
                if (!this.keys[key]) this._activeDirKeys.push(key);
                this.keys[key] = true; 
            });
            btn.addEventListener('touchend', (e) => { 
                e.preventDefault(); 
                this.keys[key] = false; 
                this._activeDirKeys = this._activeDirKeys.filter(k => k !== key);
            });
            btn.addEventListener('mousedown', (e) => { 
                if (!this.keys[key]) this._activeDirKeys.push(key);
                this.keys[key] = true; 
            });
            btn.addEventListener('mouseup', (e) => { 
                this.keys[key] = false; 
                this._activeDirKeys = this._activeDirKeys.filter(k => k !== key);
            });
            btn.addEventListener('mouseleave', (e) => { 
                this.keys[key] = false; 
                this._activeDirKeys = this._activeDirKeys.filter(k => k !== key);
            });
        };
        setupBtn('btn-left', 'KeyA');
        setupBtn('btn-right', 'KeyD');
        setupBtn('btn-jump', 'KeyW');
        setupBtn('btn-crouch', 'KeyS');
        setupBtn('btn-block', 'Space');
        setupBtn('btn-atk1', 'MouseLeft');
        setupBtn('btn-atk2', 'MouseRight');
        setupBtn('btn-sprint', 'ShiftLeft');
    }

    update() {
        this.prevKeys = { ...this.keys };
        this.prevMouse = { ...this.mouse };

        // Update virtual button visual states
        const setBtnGlow = (id, isActive) => {
            const btn = document.getElementById(id);
            if (btn) {
                if (isActive) btn.classList.add('active-btn');
                else btn.classList.remove('active-btn');
            }
        };

        setBtnGlow('btn-left', this.isDown('KeyA') || this.isDown('ArrowLeft'));
        setBtnGlow('btn-right', this.isDown('KeyD') || this.isDown('ArrowRight'));
        setBtnGlow('btn-jump', this.isDown('KeyW') || this.isDown('ArrowUp'));
        setBtnGlow('btn-crouch', this.isDown('KeyS') || this.isDown('ArrowDown'));
        setBtnGlow('btn-block', this.isDown('Space'));
        setBtnGlow('btn-sprint', this.isShift());
        setBtnGlow('btn-atk1', this.mouse.left || this.isDown('MouseLeft'));
        setBtnGlow('btn-atk2', this.mouse.right || this.isDown('MouseRight'));
    }

    isDown(code) { return !!this.keys[code]; }
    isPressed(code) { return !!this.keys[code] && !this.prevKeys[code]; }
    isReleased(code) { return !this.keys[code] && !!this.prevKeys[code]; }
    isShift() { return !!this.keys['ShiftLeft'] || !!this.keys['ShiftRight']; }
    
    isMouseLeftDown() { return this.mouse.left; }
    isMouseLeftPressed() { return this.mouse.left && !this.prevMouse.left; }
    
    isMouseRightDown() { return this.mouse.right; }
    isMouseRightPressed() { return this.mouse.right && !this.prevMouse.right; }
    
    // Get primary movement direction based on LAST key pressed
    getMovementDir() {
        if (this._activeDirKeys.length === 0) return 0;
        const last = this._activeDirKeys[this._activeDirKeys.length - 1];
        if (last === 'KeyA' || last === 'ArrowLeft') return -1;
        if (last === 'KeyD' || last === 'ArrowRight') return 1;
        return 0;
    }

    // Dash helpers
    consumeDash() {
        const dir = this._dashDir;
        this._dashDir = 0;
        this._dashConsumed = true;
        return dir;
    }
    hasDash() {
        return this._dashDir !== 0 && !this._dashConsumed;
    }
}
