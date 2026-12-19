// Keyboard and mouse together: arrows or A/D bank, arrows pitch,
// W/S throttle, mouse position steers when held, C camera, Space brake,
// P pause, R restart, Enter starts. One snapshot object per frame.
export function makeInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0 };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) hooks.onKey(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => { mouse.down = true; setMouse(e); hooks.onGesture(); });
  addEventListener('pointerup', () => { mouse.down = false; });
  addEventListener('pointermove', (e) => { if (mouse.down) setMouse(e); });
  function setMouse(e) {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
  }
  return {
    read() {
      let pitch = 0, roll = 0, throttle = 0;
      if (keys.has('ArrowUp')) pitch += 1;
      if (keys.has('ArrowDown')) pitch -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('KeyW') || keys.has('ShiftLeft')) throttle += 1;
      if (keys.has('KeyS') || keys.has('ControlLeft')) throttle -= 1;
      if (mouse.down) { roll += mouse.x * 1.1; pitch += -mouse.y * 0.9; }
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttle,
        brake: keys.has('Space'),
      };
    },
  };
}
