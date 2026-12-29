// sensors.js
// Senzory mobilu:
//  - naklonenie doľava (DeviceOrientation) -> zobraziť riešenie
//  - dve krátke zatrasenia (DeviceMotion)  -> resetovať úlohu
// iOS 13+ vyžaduje povolenie (requestPermission) po kliknutí používateľa.
// Senzory fungujú iba cez HTTPS (alebo localhost).

const TILT_ON = 35;          // stupne: od koľko je mobil naklonený doľava
const TILT_OFF = 15;         // návrat k rovine: pod túto hodnotu sa gesto znova "nabije"
const TILT_HOLD = 350;       // ms, ako dlho treba náklon držať
const SHAKE_G = 13;          // m/s², náraz bez gravitácie, ktorý berieme ako trasenie
const SHAKE_CLUSTER = 320;   // nárazy bližšie ako toto patria k jednému zatraseniu
const SHAKE_WINDOW = 1500;   // dve zatrasenia musia prísť v tomto okne
const COOLDOWN = 1500;      // ms pauza po spustení gesta, aby sa nespustilo dvakrát

export function isTouchDevice() {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export function sensorsSupported() {
  return 'DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window;
}

export function needsPermission() {
  return typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
}

let granted = false;

/** Povolenie už bolo udelené v tejto relácii (netreba znova ukazovať tlačidlo). */
export function permissionGranted() {
  return granted || !needsPermission();
}

/** Na iOS si vypýta povolenie. Volať iba z obsluhy kliknutia. */
export async function requestPermission() {
  if (!needsPermission()) return true;
  if (granted) return true;
  try {
    const a = await DeviceOrientationEvent.requestPermission();
    const b = typeof DeviceMotionEvent.requestPermission === 'function' ? await DeviceMotionEvent.requestPermission() : 'granted';
    granted = a === 'granted' && b === 'granted';
    return granted;
  } catch (err) {
    console.warn('sensors: povolenie zamietnuté', err);
    return false;
  }
}

/** Náklon doľava v stupňoch, s ohľadom na otočenie obrazovky (na výšku aj na šírku). */
function leftTilt(e) {
  const angle = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  switch ((angle + 360) % 360) {
    case 90: return -(e.beta ?? 0);  // na šírku (vrch mobilu vľavo): doľava klesá horná hrana
    case 270: return e.beta ?? 0;    // na šírku (vrch mobilu vpravo)
    case 180: return e.gamma ?? 0;
    default: return -(e.gamma ?? 0); // na výšku: doľava = záporná gamma
  }
}

/**
 * Začne počúvať senzory. Vráti funkciu na zastavenie.
 * @param {{onTiltLeft?: Function, onDoubleShake?: Function, onActivity?: Function}} hooks
 */
export function startSensors(hooks) {
  let armed = true;           // náklon sa znova spustí až po návrate mobilu k rovine
  let tiltSince = 0;          // odkedy je mobil naklonený (0 = nie je)
  let lastFire = -Infinity;   // posledné spustené gesto (kvôli pauze COOLDOWN)
  let lastPeak = -Infinity;   // posledný náraz pri trasení
  let shakes = [];            // časy začiatkov zatrasení v okne SHAKE_WINDOW

  function onOrientation(e) {
    if (e.gamma === null && e.beta === null) return;
    hooks.onActivity?.();
    const tilt = leftTilt(e);
    const now = performance.now();
    if (armed && tilt > TILT_ON) {
      if (!tiltSince) tiltSince = now;
      if (now - tiltSince > TILT_HOLD && now - lastFire > COOLDOWN) {
        armed = false;
        tiltSince = 0;
        lastFire = now;
        hooks.onTiltLeft?.();
      }
    } else {
      tiltSince = 0;
      if (tilt < TILT_OFF) armed = true;
    }
  }

  function onMotion(e) {
    let mag;
    if (e.acceleration && e.acceleration.x !== null) {
      const a = e.acceleration;
      mag = Math.hypot(a.x, a.y, a.z);
    } else if (e.accelerationIncludingGravity && e.accelerationIncludingGravity.x !== null) {
      const a = e.accelerationIncludingGravity;
      mag = Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81);
    } else {
      return;
    }
    if (mag < SHAKE_G) return;
    const now = performance.now();
    if (now - lastFire < COOLDOWN) return;
    // Viac nárazov tesne po sebe = jedno zatrasenie (ruka ide tam a späť).
    if (now - lastPeak > SHAKE_CLUSTER) shakes.push(now);
    lastPeak = now;
    shakes = shakes.filter(t => now - t < SHAKE_WINDOW);
    if (shakes.length >= 2) {
      shakes = [];
      lastFire = now;
      hooks.onDoubleShake?.();
    }
  }

  window.addEventListener('deviceorientation', onOrientation);
  window.addEventListener('devicemotion', onMotion);
  return () => {
    window.removeEventListener('deviceorientation', onOrientation);
    window.removeEventListener('devicemotion', onMotion);
  };
}
