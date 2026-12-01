// Unified input handler: Keyboard (WASD/Arrows), Gamepad left stick, and floating touch joystick.

export interface TouchJoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  maxRadius: number;
}

export interface InputCallbacks {
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
  onUserGesture?: () => void;
}

export class InputManager {
  private keys = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private callbacks: InputCallbacks;

  private activeTouchId: number | null = null;
  private joystick: TouchJoystickVisual = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    maxRadius: 56,
  };

  private gamepadPauseHeld = false;

  // Reusable movement vector output
  public moveX = 0;
  public moveY = 0;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('contextmenu', this.preventDefault);
    canvas.addEventListener('touchstart', this.preventTouchDefault, { passive: false });
    canvas.addEventListener('touchmove', this.preventTouchDefault, { passive: false });
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      this.canvas.removeEventListener('contextmenu', this.preventDefault);
      this.canvas.removeEventListener('touchstart', this.preventTouchDefault);
      this.canvas.removeEventListener('touchmove', this.preventTouchDefault);
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas = null;
    this.clear();
  }

  public clear(): void {
    this.keys.clear();
    this.activeTouchId = null;
    this.joystick.active = false;
    this.moveX = 0;
    this.moveY = 0;
  }

  public getJoystickVisual(): Readonly<TouchJoystickVisual> {
    return this.joystick;
  }

  public poll(): void {
    let x = 0;
    let y = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    // Normalize keyboard diagonal
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }

    // Touch floating joystick overrides if active
    if (this.joystick.active) {
      const dx = this.joystick.currentX - this.joystick.originX;
      const dy = this.joystick.currentY - this.joystick.originY;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const mag = Math.min(1, dist / this.joystick.maxRadius);
        x = (dx / dist) * mag;
        y = (dy / dist) * mag;
      }
    }

    // Gamepad left stick
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        const mag = Math.hypot(ax, ay);
        if (mag > 0.18) {
          const scaled = Math.min(1, (mag - 0.18) / 0.82);
          x = (ax / mag) * scaled;
          y = (ay / mag) * scaled;
        }
        // Start button (index 9) pause toggle edge trigger
        const pausePressed = Boolean(pad.buttons[9]?.pressed);
        if (pausePressed && !this.gamepadPauseHeld) {
          this.callbacks.onPauseToggle?.();
        }
        this.gamepadPauseHeld = pausePressed;
        break;
      }
    }

    this.moveX = x;
    this.moveY = y;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUserGesture?.();

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      // Prevent page scroll
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
      }
    }

    if (!e.repeat) {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.callbacks.onPauseToggle?.();
      } else if (e.code === 'KeyM') {
        this.callbacks.onMuteToggle?.();
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clear();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.callbacks.onUserGesture?.();
    if (!this.canvas) return;
    // Floating touch joystick activates on touch/pen in left 60% of screen (comfortable for both portrait & landscape)
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      const rect = this.canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      if (this.activeTouchId === null && localX <= rect.width * 0.65) {
        this.activeTouchId = e.pointerId;
        this.joystick.active = true;
        this.joystick.originX = localX;
        this.joystick.originY = localY;
        this.joystick.currentX = localX;
        this.joystick.currentY = localY;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activeTouchId === null || e.pointerId !== this.activeTouchId || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const dx = localX - this.joystick.originX;
    const dy = localY - this.joystick.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.joystick.maxRadius) {
      // Gently pull origin along if finger drifts far, making mobile steering effortless
      const excess = dist - this.joystick.maxRadius;
      const nx = dx / dist;
      const ny = dy / dist;
      this.joystick.originX += nx * excess * 0.45;
      this.joystick.originY += ny * excess * 0.45;
      this.joystick.currentX = this.joystick.originX + nx * this.joystick.maxRadius;
      this.joystick.currentY = this.joystick.originY + ny * this.joystick.maxRadius;
    } else {
      this.joystick.currentX = localX;
      this.joystick.currentY = localY;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activeTouchId !== null && e.pointerId === this.activeTouchId) {
      this.activeTouchId = null;
      this.joystick.active = false;
    }
  };

  private preventDefault = (e: Event): void => {
    e.preventDefault();
  };

  private preventTouchDefault = (e: TouchEvent): void => {
    e.preventDefault();
  };
}
