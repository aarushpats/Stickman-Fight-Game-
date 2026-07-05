class AudioSynth {
    constructor() {
        this.enabled = false;
        this.bgmTimeoutId = null;
        
        this.titleBGM = new Audio('assets/title-bgm.mp3?v=5');
        this.titleBGM.volume = 0.4;
        
        // Loop back to 6s whenever the track finishes naturally
        this.titleBGM.addEventListener('ended', () => {
            this.titleBGM.currentTime = 6;
            this.titleBGM.play().catch(e => console.warn(e));
        });

        // Enforce the 6s skip dynamically
        this.titleBGM.addEventListener('timeupdate', () => {
            if (this.titleBGM.currentTime < 5.9 && this.titleBGM.currentTime > 0) {
                this.titleBGM.currentTime = 6;
            }
        });
        
        // Also catch it on initial play
        this.titleBGM.addEventListener('play', () => {
            if (this.titleBGM.currentTime < 6) {
                this.titleBGM.currentTime = 6;
            }
        });
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
                window.addEventListener('click', () => {
                    if (this.ctx && this.ctx.state === 'suspended') {
                        this.ctx.resume();
                    }
                    this.enabled = true;
                }, { once: true, capture: true });
            }
        } catch (e) {
            console.error('Audio initialization failed:', e);
        }
    }

    playTitleBGM() {
        if (!this.enabled) return;
        
        // Fully stop combat oscillators and reset active flags
        this.stopBGM();
        this._bgmActive = true;
        
        // Start from 6s (timeupdate listener will catch any buffer delays)
        if (this.titleBGM.readyState >= 1 && this.titleBGM.currentTime < 6) {
            this.titleBGM.currentTime = 6;
        }
        
        // If it's already playing because we're on the select screen, this is safe and does nothing
        if (this.titleBGM.paused) {
            this.titleBGM.play().catch(e => console.warn('Title audio blocked', e));
        }
    }

    playCombatBGM() {
        if (!this.enabled) return;
        this.stopBGM();
        const notes = [220, 220, 261.63, 293.66, 220, 220, 196, 220];
        let noteIndex = 0;
        this._bgmActive = true;
        const playNext = () => {
            if (!this._bgmActive) return;
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'square';
            o.frequency.value = notes[noteIndex] / 2;
            o.connect(g);
            g.connect(this.ctx.destination);
            g.gain.setValueAtTime(0.05, this.ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
            o.start();
            o.stop(this.ctx.currentTime + 0.15);
            noteIndex = (noteIndex + 1) % notes.length;
            this.bgmTimeoutId = setTimeout(playNext, 200);
        };
        playNext();
    }

    stopBGM() {
        this._bgmActive = false;
        if (this.bgmTimeoutId) {
            clearTimeout(this.bgmTimeoutId);
            this.bgmTimeoutId = null;
        }
        if (this.titleBGM) {
            this.titleBGM.pause();
        }
    }

    playJump() {
        if (!this.enabled) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(300, this.ctx.currentTime + 0.1);
        
        g.gain.setValueAtTime(0.3, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 0.1);
    }

    playWoosh() {
        if (!this.enabled) return;
        
        // Generate short burst of white noise
        const bufferSize = this.ctx.sampleRate * 0.2; // 0.2 seconds
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        // Bandpass filter to create the 'wind' texture
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 1.0;
        // Sweep frequency to simulate the fast swing arc
        filter.frequency.setValueAtTime(300, this.ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.1);
        filter.frequency.exponentialRampToValueAtTime(300, this.ctx.currentTime + 0.2);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(1.5, this.ctx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        noise.start();
        noise.stop(this.ctx.currentTime + 0.2);
    }

    playHit() {
        if (!this.enabled) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(100, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + 0.1);
        
        g.gain.setValueAtTime(0.5, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
        
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 0.1);
    }
    
    playHeavyHit() {
        if (!this.enabled) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(80, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(5, this.ctx.currentTime + 0.2);
        
        g.gain.setValueAtTime(0.8, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 0.2);
    }

    playKO() {
        if (!this.enabled) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(50, this.ctx.currentTime);
        o.frequency.linearRampToValueAtTime(20, this.ctx.currentTime + 1.0);
        
        g.gain.setValueAtTime(1.0, this.ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 1.0);
        
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 1.0);
    }

    playClick() {
        if (!this.enabled || !this.ctx) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(880, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(580, this.ctx.currentTime + 0.06);
        g.gain.setValueAtTime(0.2, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.06);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 0.06);
    }

    playSelect() {
        if (!this.enabled || !this.ctx) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(400, this.ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(1100, this.ctx.currentTime + 0.12);
        g.gain.setValueAtTime(0.25, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start();
        o.stop(this.ctx.currentTime + 0.15);
    }
}
