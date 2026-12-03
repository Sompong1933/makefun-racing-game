// Keyboard input: held keys for driving, one-shot flags for actions.
// Arrow keys / WASD drive, Space / Enter confirm, P / Esc pause, M mute.

export function createInput() {
  const held = new Set();
  let confirm = false;
  let pause = false;
  let mute = false;

  const DRIVE_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space',
  ]);

  function onKeyDown(e) {
    if (DRIVE_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') confirm = true;
    if (e.code === 'KeyP' || e.code === 'Escape') pause = true;
    if (e.code === 'KeyM') mute = true;
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function attach() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }

  function drive() {
    return {
      throttle: held.has('ArrowUp') || held.has('KeyW') ? 1 : 0,
      brake: held.has('ArrowDown') || held.has('KeyS') ? 1 : 0,
      steer: (held.has('ArrowLeft') || held.has('KeyA') ? -1 : 0)
        + (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0),
    };
  }

  // One-shot flags: reading one clears it.
  function consumeConfirm() {
    const v = confirm;
    confirm = false;
    return v;
  }

  function consumePause() {
    const v = pause;
    pause = false;
    return v;
  }

  function consumeMute() {
    const v = mute;
    mute = false;
    return v;
  }

  return { attach, drive, consumeConfirm, consumePause, consumeMute };
}
