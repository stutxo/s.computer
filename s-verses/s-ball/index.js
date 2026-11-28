// S-Ball: Free Trial Slugger. A retro computer pitches free AOL CD-ROMs instead of baseballs.
// Drag the keyboard into position and release to swing, or use the arrow keys and space.
// Hits advance runners around the diamond. Score two runs to open a wormhole beside home plate;
// deliberately slide right into it to travel on, or keep batting. Three outs start a fresh inning.

export default {
  id: 's-ball',
  name: 'S-Ball: Free Trial Slugger',
  verb: 'swing for the S!',
  author: 'sbddesign',
  theme: { font: 'Bungee', ink: '#ffffff', glow: '#28114d', card: '#28114d', cardInk: '#ffffff', accent: '#ffc21a', stick: '#61f4ff' },
  create(ctx) { return createSBall(ctx); },
};

const GOAL = 2;
const MAX_OUTS = 3;
const HOME_Z = 5.1;
const PITCH_Z = 1.55;
const CONTACT_Z = 4.7;
const WORM_X = 4.9;
const WORM_Z = 5.4;
const BAT_LIMIT = 3.35;
const SWING_TIME = 0.38;
const STEP = 1 / 120;

function createSBall(ctx) {
  const { THREE, S, audio, hud } = ctx;
  const { clamp } = S;
  const { lerp, pick } = ctx;
  const hard = Math.min(ctx.loop, 3);

  /* ---------- the ballpark ---------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x86d8ed);
  scene.fog = new THREE.Fog(0x86d8ed, 35, 85);
  scene.environment = ctx.envTexture();
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 220);
  scene.add(new THREE.HemisphereLight(0xe8f8ff, 0x31572e, 1.35));
  const sun = new THREE.DirectionalLight(0xfff3d6, 2.0);
  sun.position.set(-5, 14, 9);
  scene.add(sun);

  const grassTex = ctx.canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#438b50'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = x % 128 ? 'rgba(18,74,39,0.12)' : 'rgba(215,255,196,0.07)';
      g.fillRect(x, 0, 64, h);
    }
    for (let i = 0; i < 1000; i++) {
      g.fillStyle = i % 2 ? 'rgba(10,55,25,0.08)' : 'rgba(255,255,220,0.05)';
      g.fillRect(Math.random() * w, Math.random() * h, 1, 2);
    }
  });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(3, 4);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(17, 22), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  field.rotation.x = -Math.PI / 2;
  field.position.set(0, -0.08, 0.6);
  scene.add(field);

  const dirtMat = new THREE.MeshStandardMaterial({ color: 0xc89264, roughness: 0.95 });
  const dirt = new THREE.Mesh(new THREE.CircleGeometry(3.75, 48).rotateX(-Math.PI / 2), dirtMat);
  dirt.scale.set(1, 1.15, 1);
  dirt.position.set(0, -0.055, 2.35);
  scene.add(dirt);
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.14, 32), dirtMat);
  mound.position.set(0, 0, 0.85);
  scene.add(mound);

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xfff7df, roughness: 0.8 });
  function chalk(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, len), lineMat);
    m.position.set((ax + bx) / 2, -0.025, (az + bz) / 2);
    m.rotation.y = Math.atan2(bx - ax, bz - az);
    scene.add(m);
  }
  const BASE_POS = [[2.65, 2.0], [0, -1.3], [-2.65, 2.0]];
  chalk(0, HOME_Z, 2.65, 2); chalk(2.65, 2, 0, -1.3);
  chalk(0, -1.3, -2.65, 2); chalk(-2.65, 2, 0, HOME_Z);
  chalk(0, HOME_Z, 5.5, -4.5); chalk(0, HOME_Z, -5.5, -4.5);

  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.34, -0.28); plateShape.lineTo(0.34, -0.28);
  plateShape.lineTo(0.34, 0.12); plateShape.lineTo(0, 0.4); plateShape.lineTo(-0.34, 0.12); plateShape.closePath();
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(plateShape).rotateX(-Math.PI / 2), lineMat);
  plate.position.set(0, 0.015, HOME_Z);
  scene.add(plate);

  const baseOff = new THREE.MeshStandardMaterial({ color: 0xf6f2dc, roughness: 0.55 });
  const baseOn = new THREE.MeshStandardMaterial({ color: 0xffc21a, emissive: 0xff9d00, emissiveIntensity: 0.7, metalness: 0.35, roughness: 0.3 });
  const baseGeo = new THREE.BoxGeometry(0.46, 0.08, 0.46);
  const baseMeshes = BASE_POS.map(([x, z]) => {
    const m = new THREE.Mesh(baseGeo, baseOff);
    m.position.set(x, 0.03, z); m.rotation.y = Math.PI / 4;
    scene.add(m); return m;
  });

  /* ---------- the giant Cool S outfield wall ---------- */
  const wall = new THREE.Mesh(new THREE.BoxGeometry(12.4, 6.2, 0.35), new THREE.MeshStandardMaterial({ color: 0x28114d, roughness: 0.6, metalness: 0.15 }));
  wall.position.set(0, 2.85, -6.75);
  scene.add(wall);
  const wallTrim = new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.16, 0.48), new THREE.MeshStandardMaterial({ color: 0x61f4ff, emissive: 0x1b8ca0, emissiveIntensity: 0.6, roughness: 0.3 }));
  wallTrim.position.set(0, 5.94, -6.72);
  scene.add(wallTrim);
  const bigSMat = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x2656b8, emissiveIntensity: 0.5, metalness: 0.35, roughness: 0.25 });
  const bigS = new THREE.Mesh(ctx.miniS(0.53, 0.24, 0.055).geo, bigSMat);
  bigS.position.set(0, 2.65, -6.48);
  scene.add(bigS);
  // The 14 ink strokes are what make this unmistakably the schoolyard Cool S.
  const sInk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.055, 0.06), new THREE.MeshBasicMaterial({ color: 0x28114d }), S.STROKES.length);
  const im = new THREE.Matrix4(), ip = new THREE.Vector3(), iq = new THREE.Quaternion(), is = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  S.STROKES.forEach((st, i) => {
    ip.set((st.ax + st.bx) * 0.5 * 0.53, 2.65 - (st.az + st.bz) * 0.5 * 0.53, -6.28);
    iq.setFromAxisAngle(zAxis, Math.atan2(-(st.bz - st.az), st.bx - st.ax));
    is.set(Math.hypot(st.bx - st.ax, st.bz - st.az) * 0.53, 1, 1);
    sInk.setMatrixAt(i, im.compose(ip, iq, is));
  });
  scene.add(sInk);
  const sGlow = new THREE.Mesh(ctx.miniS(0.55, 0.08, 0.06).geo, new THREE.MeshBasicMaterial({ color: 0x617cff, transparent: true, opacity: 0.18, depthWrite: false }));
  sGlow.position.set(0, 2.65, -6.55);
  scene.add(sGlow);
  const signTex = ctx.canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#28114d'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffc21a'; g.font = 'bold 42px sans-serif'; g.fillText('FREE TRIAL FIELD', w / 2, h * 0.38);
    g.fillStyle = '#ffffff'; g.font = 'bold 21px sans-serif'; g.fillText('GO LONG. GO COOL S.', w / 2, h * 0.73);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 1.17), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 0.35, -6.51);
  scene.add(sign);

  /* ---------- the opposing retro computer ---------- */
  const computer = new THREE.Group();
  computer.position.set(0, 0.12, 0.85);
  scene.add(computer);
  const beige = new THREE.MeshStandardMaterial({ color: 0xd8cfb3, roughness: 0.7 });
  const beigeDark = new THREE.MeshStandardMaterial({ color: 0x8f8978, roughness: 0.65 });
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.25, 1.15), beige);
  monitor.position.y = 1.12;
  computer.add(monitor);
  const monitorBack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.75), beigeDark);
  monitorBack.position.set(0, 1.12, -0.65);
  computer.add(monitorBack);
  const screenTex = ctx.canvasTexture(256, 192, (g, w, h) => {
    g.fillStyle = '#071b28'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#61f4ff'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const st of S.STROKES) {
      g.beginPath(); g.moveTo(w / 2 + st.ax * 12, h / 2 + st.az * 12); g.lineTo(w / 2 + st.bx * 12, h / 2 + st.bz * 12); g.stroke();
    }
    g.fillStyle = '#9bc7cf'; g.font = '15px monospace'; g.textAlign = 'center'; g.fillText('READY TO PITCH', w / 2, h - 10);
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.88), new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.set(0, 1.16, 0.581);
  computer.add(screen);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 0.35, 12), beige);
  stand.position.y = 0.36;
  computer.add(stand);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.85), beige);
  tower.position.set(1.22, 0.51, 0.03);
  computer.add(tower);
  const drive = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.1, 0.025), beigeDark);
  drive.position.set(1.22, 0.69, 0.47);
  computer.add(drive);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x69ff75 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.028), ledMat);
  led.position.set(1.38, 0.5, 0.475);
  computer.add(led);

  /* ---------- one very reusable free trial CD-ROM ---------- */
  const disc = new THREE.Group();
  scene.add(disc);
  const discEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.065, 40), new THREE.MeshStandardMaterial({ color: 0xd9f2ff, metalness: 0.95, roughness: 0.16, envMapIntensity: 1.5 }));
  disc.add(discEdge);
  const labelTex = ctx.canvasTexture(256, 256, (g, w, h) => {
    const c = w / 2;
    const grad = g.createRadialGradient(c, c, 15, c, c, c);
    grad.addColorStop(0, '#f7f2df'); grad.addColorStop(0.72, '#eef8ff'); grad.addColorStop(1, '#75c8f0');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.lineWidth = 9;
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = ['#f04454', '#ff9f2d', '#ffe85e', '#53c775', '#4585e8', '#9a59c7'][i];
      g.beginPath(); g.arc(c, c, 112 - i * 6, Math.PI * (1.05 + i * 0.03), Math.PI * (1.48 + i * 0.03)); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#17489b'; g.font = 'bold 68px sans-serif'; g.fillText('AOL', c, 82);
    g.fillStyle = '#df283d'; g.font = 'bold 30px sans-serif'; g.fillText('FREE', c, 125);
    g.fillStyle = '#17489b'; g.font = 'bold 17px sans-serif'; g.fillText('1000 HOURS', c, 153);
    g.fillStyle = '#26364b'; g.font = 'bold 15px monospace'; g.fillText('CD-ROM', c, 187);
    g.fillStyle = '#15202b'; g.beginPath(); g.arc(c, c, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d4d9db'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, 22, 0, Math.PI * 2); g.stroke();
  });
  const label = new THREE.Mesh(new THREE.CircleGeometry(0.465, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.38, metalness: 0.15 }));
  label.position.y = 0.036;
  disc.add(label);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.065, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x101820 }));
  hole.position.y = 0.039;
  disc.add(hole);
  disc.visible = false;

  /* ---------- the keyboard bat and its googly slugger ---------- */
  const bat = new THREE.Group();
  scene.add(bat);
  const keyboard = new THREE.Group();
  keyboard.position.set(0, 0.32, 0.1);
  bat.add(keyboard);
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.2, 1.12), new THREE.MeshStandardMaterial({ color: 0x37374b, metalness: 0.25, roughness: 0.45 }));
  keyboard.add(board);
  const keyMat = new THREE.MeshStandardMaterial({ color: 0xe9e0c7, roughness: 0.55 });
  const keyGeo = new THREE.BoxGeometry(0.19, 0.09, 0.18);
  const keyPositions = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 12; col++) keyPositions.push([-1.32 + col * 0.24 + row * 0.035, 0.14, -0.34 + row * 0.24]);
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, keyPositions.length);
  const km = new THREE.Matrix4(), kp = new THREE.Vector3(), kq = new THREE.Quaternion(), ks = new THREE.Vector3(1, 1, 1);
  keyPositions.forEach((p, i) => keys.setMatrixAt(i, km.compose(kp.set(p[0], p[1], p[2]), kq, ks)));
  keyboard.add(keys);
  const spacebar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.09, 0.18), keyMat);
  spacebar.position.set(0, 0.14, 0.39);
  keyboard.add(spacebar);
  const sKey = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.21), new THREE.MeshStandardMaterial({ color: 0xffc21a, emissive: 0x9d5c00, emissiveIntensity: 0.4, roughness: 0.35 }));
  sKey.position.set(-0.35, 0.16, 0.14);
  keyboard.add(sKey);
  const tinyS = new THREE.Mesh(ctx.miniS(0.015, 0.008, 0.002).geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x28114d }));
  tinyS.position.set(-0.35, 0.225, 0.14);
  keyboard.add(tinyS);
  const googly = ctx.makeGoogly({ radius: 0.27, faceUp: [0, 1, 0], castShadow: false });
  googly.root.position.set(0.6, 0.66, 0.35);
  bat.add(googly.root);

  const timingMat = new THREE.MeshBasicMaterial({ color: 0x61f4ff, transparent: true, opacity: 0.35, depthWrite: false });
  const timingRing = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.025, 8, 48).rotateX(-Math.PI / 2), timingMat);
  timingRing.position.set(0, 0.035, CONTACT_Z);
  scene.add(timingRing);

  const portal = ctx.makeWormhole({ radius: 0.58 });
  scene.add(portal.root);
  const fx = ctx.makeParticles(scene, 320, -0.06);

  /* ---------- responsive framing ---------- */
  const FIT = [];
  for (const x of [-5.7, 5.7]) for (const z of [-6.65, 6.1]) FIT.push(new THREE.Vector3(x, 0, z));
  for (const x of [-1.6, 1.6]) FIT.push(new THREE.Vector3(x, 5.9, -6.65));
  let fit = null, pxPerUnit = 50, shake = 0;
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), sh = new THREE.Vector3();
  function resize() {
    const aspect = innerWidth / innerHeight;
    fit = ctx.fitPerspective(camera, FIT, { pitch: THREE.MathUtils.degToRad(aspect < 0.7 ? 61 : 54), fovTall: 40, fovWide: 34 });
    camera.position.copy(fit.target).addScaledVector(fit.dir, fit.dist);
    camera.lookAt(fit.target);
    camera.updateMatrixWorld();
    pa.set(-1, 0, HOME_Z).project(camera); pb.set(1, 0, HOME_Z).project(camera);
    pxPerUnit = Math.max(10, ((pb.x - pa.x) / 2) * innerWidth * 0.5);
  }
  resize();

  /* ---------- game state ---------- */
  let state = 'intro', stateT = 0, t = 0, acc = 0;
  let runs = 0, outs = 0, strikes = 0, inning = 0, pitches = 0, wallPulse = 0;
  let bases = [false, false, false];
  let batX = 0, targetX = 0, batV = 0, drag = null, swingT = 0;
  const ball = { on: false, mode: 'pitch', x: 0, y: 0.8, z: PITCH_Z, vx: 0, vy: 0, vz: 0, fromX: 0, toX: 0, hitT: 0, bounced: false, wall: false };
  const setState = (s) => { state = s; stateT = 0; };

  function status() {
    hud.status(`RUNS ${runs}/${GOAL}   OUTS ${outs}/${MAX_OUTS}   STRIKES ${strikes}/3${portal.isOpen ? '   WORMHOLE →' : ''}`);
  }
  function updateBases() { bases.forEach((on, i) => { baseMeshes[i].material = on ? baseOn : baseOff; }); }

  function launchPitch() {
    pitches++;
    ball.on = true; ball.mode = 'pitch'; ball.fromX = (Math.random() - 0.5) * 0.35;
    ball.toX = (Math.random() - 0.5) * 2.25;
    ball.x = ball.fromX; ball.y = 0.88; ball.z = PITCH_Z;
    ball.vx = 0; ball.vy = 0; ball.vz = 2.55 + hard * 0.22 + Math.min(inning, 4) * 0.08;
    ball.hitT = 0; ball.bounced = false; ball.wall = false;
    disc.visible = true;
    swingT = 0;
    setState('play');
    status();
    audio.tone(220, 420, 0.09, { type: 'square', vol: 0.035 });
  }

  function swing() {
    if (state !== 'play' || !ball.on || ball.mode !== 'pitch' || swingT > 0) return;
    swingT = SWING_TIME;
    audio.noise(0.035, { vol: 0.11, freq: 2400, q: 0.8, type: 'highpass' });
    audio.tone(150, 85, 0.055, { type: 'square', vol: 0.08 });
    googly.kick(-1.2);
  }

  function advance(n) {
    let scored = n === 4 ? 1 : 0;
    const next = [false, false, false];
    for (let i = 0; i < 3; i++) if (bases[i]) {
      const destination = i + 1 + n;
      if (destination >= 4) scored++;
      else next[destination - 1] = true;
    }
    if (n < 4) next[n - 1] = true;
    bases = next;
    runs += scored;
    updateBases();
    if (scored) {
      const total = ctx.addScore(scored);
      audio.collect(total);
      hud.popXY(`+${scored} RUN${scored > 1 ? 'S' : ''}!`, innerWidth / 2, innerHeight * 0.47, 'big gold');
    }
    return scored;
  }

  function hitDisc() {
    const timing = 1 - clamp(Math.abs(ball.z - CONTACT_Z) / 1.15, 0, 1);
    const placement = 1 - clamp(Math.abs(ball.x - batX) / 1.65, 0, 1);
    const quality = timing * 0.72 + placement * 0.28;
    const n = quality > 0.81 ? 4 : quality > 0.62 ? 3 : quality > 0.42 ? 2 : 1;
    ball.mode = 'hit'; ball.hitT = 0; ball.bounced = false; ball.wall = false;
    ball.vx = (ball.x - batX) * 2.2 + (Math.random() - 0.5) * 0.8;
    ball.vy = 2.35 + n * 1.08;
    ball.vz = -(5.8 + n * 2.05);
    swingT = 0;
    const label = ['', 'SINGLE!', 'DOUBLE!', 'TRIPLE!', 'HOME RUN!'][n];
    hud.popXY(label, innerWidth / 2, innerHeight * 0.36, n === 4 ? 'gold' : 'big');
    audio.noise(0.07, { vol: 0.19, freq: 2600, q: 0.7 });
    audio.tone(180 + n * 70, 640 + n * 130, 0.18, { type: 'triangle', vol: 0.14 });
    ctx.haptic(n === 4 ? 35 : 15);
    fx.burst(ball.x, ball.y, ball.z, 22 + n * 5, [0xffc21a, 0x61f4ff, 0xffffff], 3.5, 3, 0.075, 0.65, 5);
    googly.kick(2.5); googly.happy();
    shake = 0.04 + n * 0.025;
    advance(n);
    if (runs >= GOAL) win();
    else { setState('result'); status(); }
  }

  function strike() {
    strikes++;
    ball.on = false; disc.visible = false; swingT = 0;
    audio.whistle();
    hud.popXY(strikes >= 3 ? 'OUT!' : pick(['STRIKE!', 'SWING?', 'NOT QUITE!']), innerWidth / 2, innerHeight * 0.39, strikes >= 3 ? 'big red' : 'red');
    if (strikes >= 3) {
      strikes = 0; outs++;
      audio.bonk(4);
    }
    if (outs >= MAX_OUTS) { lose(); return; }
    setState('result'); status();
  }

  function win() {
    setState('won');
    openWormhole('won');
    audio.tada();
    hud.flash('rgba(255,210,26,0.3)', 400);
    hud.status('WORMHOLE → · DRAG RIGHT');
    for (let i = 0; i < 75; i++) fx.spawn((Math.random() - 0.5) * 8, 3 + Math.random() * 3, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 2, -1.2, (Math.random() - 0.5) * 2, pick([0xffc21a, 0x61f4ff, 0xff4f93, 0xffffff]), 0.1, 2.6, 3, 0.9);
  }

  function lose() {
    setState('lost');
    audio.sad();
    hud.status('THREE OUTS — FRESH INNING COMING UP');
    hud.popXY('STRUCK OUT!', innerWidth / 2, innerHeight * 0.43, 'big red');
  }

  function again() {
    const won = state === 'won';
    if (won) inning++; else inning = 0;
    runs = 0; outs = 0; strikes = 0; bases = [false, false, false];
    updateBases();
    ball.on = false; disc.visible = false; swingT = 0;
    targetX = clamp(targetX, -BAT_LIMIT, portal.isOpen ? WORM_X : BAT_LIMIT);
    setState('ready');
    hud.popXY(won ? 'NEXT INNING!' : 'TRY AGAIN!', innerWidth / 2, innerHeight * 0.38, 'big');
    hud.status(ctx.coarse ? 'DRAG TO MOVE · RELEASE TO SWING' : 'DRAG + RELEASE · OR ARROWS + SPACE');
  }

  function openWormhole(why) {
    if (portal.isOpen) return;
    portal.open(WORM_X, 0.015, WORM_Z);
    hud.popXY(why === 'time' ? "TIME'S UP! WORMHOLE →" : 'WORMHOLE →', innerWidth * 0.62, innerHeight * 0.64, 'gold');
    if (why === 'time') hud.status('WORMHOLE → · DRAG RIGHT');
  }

  function enterWormhole() {
    if (state === 'warp') return;
    setState('warp');
    ball.on = false; disc.visible = false; swingT = 0; drag = null;
    portal.take(bat);
  }

  /* ---------- fixed-step pitching and batting ---------- */
  function physStep(dt) {
    if (state === 'warp') return;
    if (state === 'play') {
      const k = ctx.keys;
      if (ctx.input.active && drag) targetX = drag.bat0 + (ctx.input.x - drag.x0) / pxPerUnit * 1.2;
      else if (k.l || k.r) targetX = batX + (k.r - k.l) * 0.58;
      targetX = clamp(targetX, -BAT_LIMIT, portal.isOpen ? WORM_X : BAT_LIMIT);
      const prev = batX;
      batX = lerp(batX, targetX, 1 - Math.exp(-(ctx.input.active ? 20 : 10) * dt));
      batV = (batX - prev) / dt;
      if (portal.isOpen && portal.contains(batX, WORM_Z, 0.43)) { enterWormhole(); return; }
      swingT = Math.max(0, swingT - dt);
    } else batV = 0;

    if (!ball.on) return;
    if (ball.mode === 'pitch') {
      ball.z += ball.vz * dt;
      const p = clamp((ball.z - PITCH_Z) / (HOME_Z + 0.65 - PITCH_Z), 0, 1);
      ball.x = lerp(ball.fromX, ball.toX, p);
      ball.y = 0.68 + (1 - p) * 0.35 + Math.sin(p * Math.PI) * 0.18;
      if (state === 'play' && swingT > 0) {
        const phase = (SWING_TIME - swingT) / SWING_TIME;
        if (phase > 0.12 && phase < 0.66 && Math.abs(ball.z - CONTACT_Z) < 1.15 && Math.abs(ball.x - batX) < 1.65) hitDisc();
      }
      if (ball.mode === 'pitch' && ball.z > HOME_Z + 0.72) strike();
    } else {
      ball.hitT += dt;
      ball.vy -= 7.4 * dt;
      ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
      if (ball.y < 0.25 && ball.vy < 0 && ball.hitT > 0.15) {
        ball.y = 0.25; ball.vy = -ball.vy * 0.3; ball.vx *= 0.72; ball.vz *= 0.72;
        if (!ball.bounced) { audio.thud(1.5); ball.bounced = true; }
      }
      if (ball.z < -6.15 && !ball.wall) {
        ball.z = -6.15; ball.vz = Math.abs(ball.vz) * 0.2; ball.vy = Math.max(1.4, ball.vy * 0.25);
        ball.wall = true; wallPulse = 1;
        fx.burst(ball.x, Math.max(0.5, ball.y), -6.1, 38, [0x61f4ff, 0x7c4dff, 0xffc21a], 4, 2.5, 0.08, 0.8, 5);
        audio.tada();
      }
    }
  }

  /* ---------- input ---------- */
  function onPress(e) {
    if (state === 'warp') return;
    drag = { x0: e.clientX, bat0: targetX };
  }
  function onRelease() {
    drag = null;
    targetX = batX;
    swing();
  }
  function onKey(e, dir, up) {
    if (up) { if (dir) targetX = batX; return; }
    if (dir) drag = null;
    if (e.code === 'Space' || e.code === 'Enter') swing();
  }

  /* ---------- drawing ---------- */
  const eyeLook = new THREE.Vector3();
  function update(dt) {
    t += dt; stateT += dt;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 12) { physStep(STEP); acc -= STEP; n++; }
    if (n === 12) acc = 0;

    if (state === 'ready' && stateT > 0.85) launchPitch();
    else if (state === 'result' && stateT > 1.55) { ball.on = false; disc.visible = false; setState('ready'); hud.status(ctx.coarse ? 'DRAG TO MOVE · RELEASE TO SWING' : 'DRAG + RELEASE · OR ARROWS + SPACE'); }
    else if ((state === 'won' || state === 'lost') && stateT > 2.65) again();

    if (state !== 'warp') {
      bat.position.set(batX, 0, HOME_Z + 0.38);
      const phase = swingT > 0 ? (SWING_TIME - swingT) / SWING_TIME : 0;
      bat.rotation.y = phase ? -Math.sin(phase * Math.PI) * 1.35 : 0;
      bat.updateMatrixWorld();
      eyeLook.copy(camera.position);
      bat.worldToLocal(eyeLook);
      googly.update(dt, [batV, 0, 0], eyeLook, { scared: state === 'lost', dizzy: strikes === 2, lean: 0.08 });
    }

    disc.visible = ball.on;
    if (ball.on) {
      disc.position.set(ball.x, ball.y, ball.z);
      disc.rotation.y = t * (ball.mode === 'pitch' ? 8 : 17);
      disc.rotation.x = ball.mode === 'hit' ? Math.sin(ball.hitT * 9) * 0.8 : 0.1;
      disc.rotation.z = ball.mode === 'hit' ? ball.hitT * 5 : 0;
    }

    const near = ball.on && ball.mode === 'pitch' ? 1 - clamp(Math.abs(ball.z - CONTACT_Z) / 2.0, 0, 1) : 0;
    timingMat.opacity = 0.2 + near * 0.65;
    timingMat.color.setHex(near > 0.72 ? 0xffc21a : 0x61f4ff);
    timingRing.position.x = ball.mode === 'pitch' && ball.on ? ball.toX : 0;
    timingRing.scale.setScalar(1 + near * 0.15 + Math.sin(t * 7) * 0.025);

    wallPulse = Math.max(0, wallPulse - dt * 2.2);
    bigSMat.emissiveIntensity = 0.45 + wallPulse * 1.5 + Math.sin(t * 1.7) * 0.08;
    sGlow.material.opacity = 0.14 + wallPulse * 0.35 + Math.sin(t * 2) * 0.03;
    ledMat.color.setHex(Math.sin(t * 8) > 0 ? 0x69ff75 : 0x267b38);
    computer.rotation.z = Math.sin(t * 2.4) * 0.008;

    portal.update(dt);
    fx.update(dt);
    camera.position.copy(fit.target).addScaledVector(fit.dir, fit.dist);
    if (shake > 0.002 && !ctx.reduceMotion) camera.position.add(sh.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
    shake *= Math.exp(-8 * dt);
    camera.lookAt(fit.target);
  }

  update(0);

  return {
    scene, camera, update, resize, onPress, onRelease, onKey,
    showsStick: () => false,
    start() {
      runs = 0; outs = 0; strikes = 0; inning = 0; pitches = 0;
      bases = [false, false, false]; updateBases();
      batX = 0; targetX = 0; ball.on = false; disc.visible = false;
      setState('ready');
      hud.status(ctx.coarse ? 'DRAG TO MOVE · RELEASE TO SWING' : 'DRAG + RELEASE · OR ARROWS + SPACE');
      hud.popXY('PLAY BALL!', innerWidth / 2, innerHeight * 0.36, 'big');
    },
    openWormhole,
    dispose() {},
    debug: () => ({ state, runs, outs, strikes, inning, pitches, bases, batX, targetX, swingT, ball, wormhole: portal.isOpen ? { x: WORM_X, z: WORM_Z } : null }),
  };
}
