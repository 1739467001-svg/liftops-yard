import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
const ink = 0x203543,
  amber = 0xffb51b,
  white = 0xe5e9df,
  steel = 0x586975
const dx = 3.22,
  dy = 2.53,
  X = (i) => dx * (i - 2.5) - 1.5,
  exit = 11.1
const smooth = (t) => {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
export function yard(el) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(36, 1, 0.2, 190),
    gl = new T.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
  gl.setPixelRatio(Math.min(1.7, devicePixelRatio))
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFSoftShadowMap
  const sky = 0xb0daeb
  scene.background = new T.Color(sky)
  scene.fog = new T.Fog(sky, 37, 90)
  el.appendChild(gl.domElement)
  const orbit = new OrbitControls(cam, gl.domElement)
  orbit.enableDamping = true
  orbit.enablePan = false
  orbit.minDistance = 15
  orbit.maxDistance = 68
  orbit.maxPolarAngle = Math.PI * 0.478
  const sun = new T.DirectionalLight(0xffedd1, 2.4)
  sun.position.set(-16, 30, 17)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 86 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00025
  const fill = new T.HemisphereLight(0xe8f6ff, 0xffe0bd, 1.54)
  scene.add(sun, fill)
  const cube = new T.BoxGeometry(),
    cy = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateZ(Math.PI / 2),
    mats = new Map()
  function mat(c) {
    if (c.isMaterial) return c
    if (!mats.has(c)) mats.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.74 }))
    return mats.get(c)
  }
  function add(parent, obj, x = 0, y = 0, z = 0) {
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  const group = (...v) => add(v[0], new T.Group(), ...v.slice(1))
  function box(g, c, x, y, z, w, h, d, geo = cube) {
    let o = add(g, new T.Mesh(geo, mat(c)), x, y, z)
    o.scale.set(w, h, d)
    o.receiveShadow = true
    o.castShadow = h > 0.035
    return o
  }
  function sign(g, t, x, y, z, w, h, fg = '#fff', bg = '#142f36', horizontal = false) {
    const ca = document.createElement('canvas')
    ca.width = 512
    ca.height = Math.min(512, Math.round((512 * h) / w))
    const ctx = ca.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 512, ca.height)
    ctx.fillStyle = fg
    ctx.font = 'bold ' + ca.height * 0.8 + 'px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(t, 256, ca.height * 0.55, 470)
    let tex = new T.CanvasTexture(ca)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 4
    let o = add(
      g,
      new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex })),
      x,
      y,
      z,
    )
    if (horizontal) o.rotation.x = -Math.PI / 2
    return o
  }
  // Consolidate identical static meshes into instance buffers, including the ribs on each movable box.
  function batch(parent) {
    let sets = new Map()
    for (let obj of parent.children.slice()) {
      if (!obj.isMesh || (obj.geometry !== cube && obj.geometry !== cy)) continue
      const id = obj.geometry.uuid + obj.material.uuid + obj.castShadow
      if (!sets.has(id)) sets.set(id, [])
      sets.get(id).push(obj)
    }
    for (let arr of sets.values()) {
      if (arr.length < 2) continue
      let m = new T.InstancedMesh(arr[0].geometry, arr[0].material, arr.length)
      m.receiveShadow = true
      m.castShadow = arr[0].castShadow
      arr.forEach((obj, i) => {
        obj.updateMatrix()
        m.setMatrixAt(i, obj.matrix)
        parent.remove(obj)
      })
      parent.add(m)
    }
  }
  let seed = 8
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let ground = group(scene)
  // Coarse asphalt aggregate and expansion seams, deterministic across replays.
  const asphalt = document.createElement('canvas')
  asphalt.width = asphalt.height = 512
  const ac = asphalt.getContext('2d')
  ac.fillStyle = '#eeeeee'
  ac.fillRect(0, 0, 512, 512)
  for (let k = 0; k < 33000; k++) {
    ac.fillStyle = k % 3 ? '#222a311d' : '#3236432a'
    ac.fillRect(rand() * 512, rand() * 512, rand() * 2 + 0.4, rand() + 0.4)
  }
  const noise = new T.CanvasTexture(asphalt)
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.repeat.set(15, 6)
  mat(0x60717c).map = noise
  const windows = new T.MeshBasicMaterial({ color: 0xffda80 }),
    lights = []
  for (let x of [-11, -2, 8, 13]) {
    let l = add(scene, new T.PointLight(0xffe7bc, 0, 28, 1.65), x, 13.15, 4)
    lights.push(l)
    box(ground, windows, x, 13.76, 3.8, 1.32, 0.11, 0.36)
  }
  function night(on) {
    fill.intensity = on ? 0.83 : 1.54
    fill.color.set(on ? 0x93bcff : 0xe8f6ff)
    sun.intensity = on ? 0.88 : 2.4
    sun.color.set(on ? 0x8ebafa : 0xffedd1)
    scene.background.set(on ? 0x152841 : sky)
    scene.fog.color.copy(scene.background)
    scene.fog.near = on ? 29 : 37
    scene.fog.far = on ? 78 : 90
    lights.forEach((l) => (l.intensity = on ? 79 : 0))
    windows.color.set(on ? 0xffdd80 : 0x506579)
  }
  night(false)
  box(ground, 0x60717c, 0, -0.47, 15, 154, 0.91, 60)
  box(ground, 0x435664, 0, -0.025, 0, 34, 0.05, 10.5)
  for (let i = -6; i < 7; i++) box(ground, 0x65777c, i * 6, 0.005, 10, 0.026, 0.01, 50)
  for (let i = 0; i < 5; i++) box(ground, 0x65777c, 0, 0.005, i * 6 + 5.8, 95, 0.01, 0.027)
  for (let z of [-9.4, 6.45, 12.5, 19.4])
    for (let i = -12; i < 13; i++) box(ground, white, i * 3, 0.019, z, 1.6, 0.012, 0.085)
  for (let z of [-13, 5.42, 13.55]) box(ground, 0xffca64, 0, 0.02, z, 92, 0.015, 0.13)
  for (let i = 0; i < 6; i++) {
    let x = X(i)
    for (let side of [-1, 1]) {
      box(ground, white, x + 1.45 * side, 0.024, 0, 0.045, 0.019, 6.64)
      box(ground, white, x, 0.024, 3.3 * side, 2.94, 0.02, 0.066)
    }
    sign(ground, 'ABCDEF'[i], x, 0.038, 4.25, 1.56, 1.39, '#f7f5d7', '#344956', true)
  }
  for (let i = -6; i < 12; i++)
    box(ground, amber, 8.36, 0.035, i * 0.49 - 1, 0.52, 0.012, 0.19).rotation.y = -0.48
  box(ground, 0x187990, 0, -1.45, -69, 240, 0.5, 108)
  for (let i = 0; i < 470; i++)
    box(
      ground,
      i % 2 ? 0x419aa9 : 0x347f96,
      rand() * 118 - 59,
      -1.19,
      -15.1 - rand() * 42,
      0.2 + rand() * 2,
      0.01,
      rand() * 0.1 + 0.01,
    )
  for (let i = -10; i <= 10; i++) {
    box(ground, ink, i * 5, 0.14, -14.4, 1.05, 0.29, 0.69)
    box(ground, amber, i * 5, 0.41, -14.4, 0.48, 0.29, 0.4)
  }
  const paint = [0xc95034, 0x137184, 0x255793, 0xe4922d, 0xb4422c, 0x248587, 0x87949e]
  for (let x = -39; x <= 39; x += 2.8)
    for (let z of [-11, 1, 18]) {
      if (((Math.abs(x) < 18 || (x > 0 && z === 18)) && z !== -11) || (z === -11 && Math.abs(x) < 19))
        continue
      for (let j = 0; j < 1 + Math.floor(rand() * 3); j++) {
        box(ground, paint[~~(rand() * 7)], x, 1.23 + j * 2.51, z, 2.49, 2.46, 5.9)
        for (let t = -1; t <= 1; t += 0.32)
          box(ground, steel, x + t, 1.23 + j * 2.51, z + 2.98, 0.048, 2.35, 0.075)
      }
    }
  // Shoreline and berthed barge
  for (let j = -14; j < 18; j++) {
    let z = -48 - rand() * 7,
      h = 12 + rand() * 20
    box(ground, 0x78909c, j * 5, -2, z, 4.7, h, 8)
    for (let y = 1; y < h / 2 - 2; y += 1.37)
      for (let k = -1; k <= 1; k++)
        if (rand() > 0.27) box(ground, windows, j * 5 + k * 1.2, y, z + 4.05, 0.6, 0.49, 0.02)
  }
  box(ground, ink, 0, -0.67, -29, 49, 2.8, 10)
  box(ground, white, -20, 3, -29, 5, 6, 8)
  box(ground, steel, -20, 5, -29, 5.2, 1, 8.1)
  for (let i = 0; i < 6; i++)
    for (let z of [-32, -29, -26])
      for (let j = 0; j < (i % 3) + 1; j++) {
        let c = paint[(j + i + ~~-z) % 7]
        box(ground, c, -13 + i * 6.1, 2 + j * 2.46, z, 6, 2.41, 2.5)
        if (z === -26)
          for (let r = -2.8; r < 3; r += 0.3)
            box(ground, c, -13 + i * 6.1 + r, 2 + j * 2.46, z + 1.27, 0.12, 2.25, 0.09)
      }
  for (let x of [-15, 15.8]) {
    for (let z of [-5, 5]) {
      box(ground, steel, x, 0.066, 0, 0.35, 0.1, 40)
      box(ground, ink, x, 0.81, z, 0.95, 1.24, 3.5)
      for (let t of [-1, 0, 1]) box(ground, steel, x, 0.62, z + t, 0.93, 1, 1, cy)
      box(ground, amber, x, 1.62, z, 1.35, 0.54, 4)
      box(ground, amber, x, 7.72, z, 0.86, 12.3, 0.84)
      for (let j = 0; j < 4; j++) box(ground, ink, x, 2.1 + j * 0.44, z, 0.89, 0.22, 0.86)
    }
    box(ground, amber, x, 13.81, 0, 1.3, 1.42, 11.3)
    box(ground, amber, x, 4.64, 0, 1, 0.62, 10.4)
    for (let k of [-1, 1]) box(ground, amber, x, 8.66, k * 2.65, 0.45, 9.4, 0.43).rotation.x = -k * 0.52
    for (let j = 0; j < 32; j++) box(ground, white, x - 0.47, 1.7 + j * 0.36, -4.49, 0.48, 0.046, 0.07)
  }
  // Twin crane rails, counters, walkway and operator cab
  for (let z of [-3.8, 3.8]) {
    box(ground, 0xf89b04, 0.4, 14.39, z, 32.4, 1.06, 0.64)
    for (let y of [13.85, 14.96]) box(ground, amber, 0.4, y, z, 32.5, 0.14, 0.93)
    box(ground, steel, 0.4, 15.09, z, 32, 0.12, 0.16)
    for (let j = -15; j <= 16; j++) box(ground, white, j, 15.5, z + 0.36, 0.039, 0.93, 0.039)
    for (let h of [15.5, 15.97]) box(ground, white, 0.4, h, z + 0.36, 32.4, 0.046, 0.046)
  }
  sign(ground, 'RTG   /   06', -7.7, 14.39, 4.15, 4.65, 0.77, '#222f35', '#ffb646')
  box(ground, white, 14, 12.1, 4.1, 2.06, 3.33, 2.47)
  box(ground, 0x244355, 14, 12.36, 4.12, 2.12, 1.9, 2.56)
  for (let x of [13, 14, 15]) box(ground, white, x, 12.38, 5.43, 0.07, 2, 0.074)
  // Shore cranes with bracing, counterweights, stays and suspended spreaders.
  function beam(a, b, w, c = steel) {
    const u = new T.Vector3(...a),
      v = new T.Vector3(...b),
      dir = v.clone().sub(u)
    const o = box(ground, c, ...u.lerp(v, 0.5).toArray(), w, dir.length(), w)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  }
  for (const [x, z] of [
    [-32, -41],
    [-13, -40],
    [19, -41],
    [37, -42],
  ]) {
    for (const k of [-1, 1]) {
      beam([x + 4 * k, 0, z], [x + 2 * k, 15, z], 0.48, 0x386e83)
      beam([x + 4 * k, 1, z], [x - 2 * k, 14, z], 0.18, 0x386e83)
      beam([x + 2 * k, 15, z], [x, 23, z], 0.36, 0x386e83)
      beam([x, 23, z], [x + 12 * k, 15, z], 0.084)
      box(ground, windows, x + 12 * k, 15.57, z, 0.19, 0.22, 0.3)
      beam([x + 8 + 0.9 * k, 15, z], [x + 8 + 0.9 * k, 7, z], 0.052)
    }
    box(ground, 0x386e83, x, 15, z, 25, 0.87, 1.45)
    box(ground, amber, x + 8, 7, z, 3, 0.36, 0.69)
    box(ground, white, x - 9, 16.5, z, 4.2, 2.45, 1.78)
  }
  for (let k of [-1, 1]) {
    for (let j = 0; j < 8; j++)
      box(ground, ink, (10.1 + j * 0.46) * k, 14.4, 4.13, 0.22, 1.03, 0.03).rotation.z = -0.43
  }
  sign(
    ground,
    'LIFTOPS    •    AUTONOMOUS DISPATCH',
    0.6,
    14.39,
    4.15,
    10.2,
    0.74,
    '#202c36',
    '#ffbb41',
  )
  for (let x of [-14, 9.1, 13.3]) {
    for (let j = -4; j <= 9; j++) box(ground, white, x, 0.042, j * 1.35, 0.09, 0.025, 0.91)
  }
  for (let z of [7.6, 10]) {
    for (let x of [
      -12, -11.25, -10.5, -9.75, -9, -8.25, -7.5, -6.75, -6, -5.25, -4.5, -3.75, -3, -2.25, -1.5, -0.75,
      0,
    ]) {
      box(ground, white, x, 0.029, z, 0.39, 0.024, 1.74).rotation.y = -0.46
    }
  }
  sign(ground, '06', 4.2, 0.047, 9, 4.6, 3.4, '#edf0da', '#586973', true)
  sign(ground, 'OUT', 11.1, 0.044, 9, 3.4, 1.64, '#ffe677', '#465760', true)
  batch(ground)
  let trolley = group(scene),
    bar = group(scene),
    ropes = []
  for (let z of [-2.72, 2.72])
    for (let x of [-0.96, 0.96]) {
      box(trolley, ink, x, 15.61, z, 1.19, 0.77, 1.79)
      ropes.push([box(scene, ink, 0, 0, z, 0.05, 1, 0.05), x])
      box(bar, ink, x, 0.13, z, 0.25, 0.29, 0.28)
    }
  box(trolley, amber, 0, 16, 0, 3.63, 0.69, 8.5)
  box(trolley, white, 0, 16.84, -1.13, 2.8, 1.16, 4.34)
  box(bar, amber, 0, 0.36, 0, 2.51, 0.52, 5.98)
  for (let i = -4; i <= 4; i++) box(bar, ink, i * 0.26, 0.36, 3, 0.135, 0.52, 0.035).rotation.z = -0.4
  for (let z of [-2.4, 2.4]) box(bar, ink, 0, 0.7, z, 2.26, 0.21, 0.65)
  batch(bar)
  batch(trolley)
  function truck(x, z) {
    const tr = group(scene, x, 0.01, z)
    box(tr, ink, 0, 0.91, 1.2, 2.38, 0.39, 9.5)
    box(tr, white, 0, 2.12, 4.61, 2.44, 2.69, 2.55)
    box(tr, 0x1e3744, 0, 2.58, 4.83, 2.47, 1.06, 2.18)
    box(tr, ink, 0, 1.34, 5.91, 1.55, 0.51, 0.1)
    for (let u of [-1, 1]) {
      box(tr, windows, u * 0.89, 1.46, 5.93, 0.37, 0.25, 0.1)
      for (let v of [-2.35, -1.18, 2.1, 4.77]) {
        box(tr, 0x1c2c34, u * 1, 0.55, v, 0.49, 1.09, 1.09, cy)
        box(tr, steel, u * 1.26, 0.55, v, 0.04, 0.54, 0.54, cy)
      }
    }
    batch(tr)
    return tr
  }
  let lorry = truck(exit, 0),
    distant = truck(-5, -8.05)
  distant.rotation.y = -Math.PI / 2
  const boxes = [null]
  for (let i = 1; i <= 17; i++) {
    let g = group(scene),
      col = i === 1 ? 0xfad554 : i === 16 ? 0xef502d : paint[(i * 2 + 1) % 7]
    box(g, col, 0, 1.24, 0, 2.51, 2.46, 5.95)
    for (let u of [-1, 1]) {
      for (let j = 0; j < 24; j++) box(g, col, 1.265 * u, 1.23, j * 0.244 - 2.81, 0.065, 2.27, 0.124)
      for (let x of [-1.21, 1.21]) box(g, ink, x, 1.24, 3 * u, 0.083, 2.47, 0.1)
      for (let y of [0.08, 2.42]) box(g, col, 0, y, 3 * u, 2.5, 0.119, 0.11)
      box(g, white, u * 1.018, 1.22, 3, 0.053, 2.31, 0.065)
      box(g, white, u * 0.96, 0.52, 3.04, 0.21, 0.04, 0.04)
    }
    for (let j = 0; j < 20; j++) box(g, col, 0, 2.486, -2.76 + j * 0.29, 2.24, 0.057, 0.127)
    let s = String(i).padStart(2, '0')
    sign(g, 'YDU   330' + s + '   /   22G1', 0, 0.32, 3.03, 1.61, 0.255, '#e5e1cd', '#273743')
    const logo = sign(g, 'PACIFIC   /   ' + s, 1.304, 1.39, 0, 3.33, 0.65, '#f4eee1', '#273743')
    logo.rotation.y = Math.PI / 2
    sign(
      g,
      s,
      0,
      1.34,
      3.028,
      1.63,
      1.33,
      i === 1 ? '#192936' : '#fcfafa',
      i === 1 ? '#ffe475' : '#203344',
    )
    sign(g, s, 0, 2.524, 0, 1.86, 1.65, 'white', '#263b48', true)
    batch(g)
    boxes.push(g)
  }
  const dest = box(scene, 0x66ffcd, 0, 0, 0, 2.75, 0.05, 6.22)
  dest.material = new T.MeshBasicMaterial({ color: 0x66ffcd })
  const basic = (color, opacity = 1) =>
    new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })
  const mint = basic(0x22f8b6),
    red = basic(0xff4a36),
    gold = basic(0xffd52c)
  function outline(parent, w, h, d, c, r) {
    const g = group(parent)
    for (let k of [-1, 1]) {
      for (let y of [0, h]) {
        box(g, c, 0, y, (k * d) / 2, w, r, r)
        box(g, c, (k * w) / 2, y, 0, r, r, d)
      }
      for (let z of [-d / 2, d / 2]) box(g, c, (k * w) / 2, h / 2, z, r, h, r)
    }
    batch(g)
    return g
  }
  const selected = outline(scene, 2.68, dy, 6.18, mint, 0.057)
  const target = outline(scene, 2.68, dy, 6.18, basic(0x6fffd1, 0.85), 0.036)
  const lanes = Array.from({ length: 6 }, (_, i) => {
    const blocked = group(scene, X(i), 0, 0)
    box(blocked, basic(0xff3118, 0.21), 0, 5.1, 0, 2.97, 10.2, 6.52)
    outline(blocked, 2.97, 10.2, 6.52, red, 0.047)
    for (let side of [-1, 1]) box(blocked, red, 0, 8, 3.29, 0.11, 4.12, 0.071).rotation.z = side * 0.74
    sign(blocked, '×   ' + 'ABCDEF'[i] + '   CLOSED', 0, 1.15, 3.57, 3.05, 0.84, 'white', '#da3a22')
    const warning = group(scene, X(i), 0, 0)
    for (let j of [-1, 1]) box(warning, gold, j * 1.48, 0.08, 0, 0.12, 0.08, 6.8)
    sign(warning, 'WATCH  ' + 'ABCDEF'[i], 0, 0.69, 3.46, 2.86, 0.66, '#292916', '#ffd132')
    return { blocked, warning }
  })
  const alternative = outline(scene, 2.64, dy, 6.05, basic(0xffce43, 0.78), 0.036)
  const arc = group(scene)
  for (let i = 0; i < 3; i++) box(arc, mint, 0, 0, 0, 0.104, 0.104, 0.104).castShadow = false
  const arrow = add(arc, new T.Mesh(new T.ConeGeometry(0.32, 0.7, 8), mint))
  arrow.rotation.z = Math.PI
  let route = new T.Line(
    new T.BufferGeometry(),
    new T.LineDashedMaterial({
      color: 0xffd953,
      dashSize: 0.39,
      gapSize: 0.17,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    }),
  )
  route.renderOrder = 6
  scene.add(route)
  let prev = '',
    width = 1
  function draw(b, m, f = 0, ban = [], from = null, watch = null, alternate = null) {
    lanes.forEach(({ blocked, warning }, i) => {
      blocked.visible = ban.includes(i)
      warning.visible = i === watch
    })
    selected.visible = target.visible = arc.visible = !!m
    route.visible = alternative.visible = false
    for (let g of boxes.slice(1)) g.visible = false
    b.forEach((s, i) =>
      s.forEach((id, j) => {
        boxes[id].visible = true
        boxes[id].position.set(X(i), j * dy, 0)
      }),
    )
    let x = from && from.d >= 0 ? X(from.d) : exit,
      y = 10.61 + dy,
      z = 0
    dest.visible = !!m
    if (m) {
      let a = X(m.a),
        d = m.d < 0 ? exit : X(m.d),
        h = (b[m.a].length - 1) * dy,
        end = m.d < 0 ? 1.11 : b[m.d].length * dy
      let begin = from ? (from.d < 0 ? exit : X(from.d)) : a
      const height = 11.28,
        front = 0
      const [left, top, right] = arc.children
      left.position.set(a, (height + h + dy) / 2, front)
      left.scale.y = height - h - dy
      top.position.set((a + d) / 2, height, front)
      top.scale.x = Math.abs(a - d)
      right.position.set(d, (height + end + 0.35) / 2, front)
      right.scale.y = height - end - 0.35
      arrow.position.set(d, end + 0.41, front)
      target.position.set(d, end + 0.035, 0)
      target.visible = f < 0.68
      arc.visible = f < 0.71
      route.visible = alternate !== null && alternate >= 0 && alternate !== m.d && f < 0.4
      if (route.visible) {
        alternative.visible = true
        alternative.position.set(X(alternate), b[alternate].length * dy + 0.02, 0)
        const alt = X(alternate),
          h2 = b[alternate].length * dy
        const key = [a, alt, h, h2].join('/')
        if (key !== prev) {
          route.geometry.dispose()
          route.geometry = new T.BufferGeometry().setFromPoints([
            new T.Vector3(a, h + dy, 0),
            new T.Vector3(a, 10.53, 1.3),
            new T.Vector3(alt, 10.53, 1.3),
            new T.Vector3(alt, h2 + 0.1, 0),
          ])
          route.computeLineDistances()
          prev = key
        }
      }
      dest.position.set(d, end + 0.025, 0)
      dest.visible = f < 0.72
      const mix = (a, b, t) => a + (b - a) * smooth(t),
        up = 10.61
      let lift = mix(h, up, (f - 0.22) / 0.18),
        hh = mix(lift, end, (f - 0.61) / 0.16)
      x = mix(mix(begin, a, f / 0.105), d, (f - 0.4) / 0.21)
      y =
        f < 0.22 ? mix(up + dy, h + dy, (f - 0.105) / 0.115) : mix(hh + dy, up + dy, (f - 0.77) / 0.12)
      if (m.d < 0) z = 58 * smooth((f - 0.86) / 0.14)
      boxes[m.id].position.set(f < 0.22 ? a : x, hh, z)
      selected.position.copy(boxes[m.id].position)
    }
    lorry.position.z = from?.d === -1 && f < 0.21 ? -12 * (1 - smooth(f / 0.21)) : z
    trolley.position.x = x
    bar.position.set(x, y, 0)
    for (let [rope, u] of ropes) {
      rope.position.x = x + u
      rope.scale.y = 15.4 - y
      rope.position.y = (15.4 + y) / 2
    }
  }
  let turn = null,
    pose = 0
  function view(i, now = false) {
    pose = i
    let k = Math.max(1, 1.48 / (el.clientWidth / el.clientHeight)),
      p = [
        [10, 17.5, 34],
        [0, 8.6, 31],
        [0, 36, 15],
        [-12, 11.4, 23],
      ][i]
    const to = new T.Vector3(...p)
        .sub(new T.Vector3(0, 6, 0))
        .multiplyScalar(Math.min(1.85, k))
        .add(new T.Vector3(0, 6, 0)),
      look = new T.Vector3(i === 3 ? -2 : 0, i === 2 ? 1 : 7.25, 0)
    if (now) {
      turn = null
      cam.position.copy(to)
      orbit.target.copy(look)
      orbit.update()
    } else
      turn = {
        at: performance.now(),
        start: cam.position.clone(),
        focus: orbit.target.clone(),
        to,
        look,
      }
  }
  orbit.addEventListener('start', () => (turn = null))
  function resize() {
    let w = el.clientWidth,
      h = el.clientHeight
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    gl.setSize(w, h)
    view(pose, true)
  }
  new ResizeObserver(resize).observe(el)
  resize()
  function frame(t) {
    if (turn) {
      let p = smooth((t - turn.at) / 780)
      cam.position.lerpVectors(turn.start, turn.to, p)
      orbit.target.lerpVectors(turn.focus, turn.look, p)
      if (p >= 1) turn = null
    }
    distant.position.x = 34 - ((t * 0.0027) % 68)
    orbit.update()
    gl.render(scene, cam)
  }
  return { draw, view, frame, night }
}
