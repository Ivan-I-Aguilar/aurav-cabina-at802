// Taller de motores del AT-802 en VR (PLAN_TALLER.md). T1 (15/11/2026): la página base en una sala gris, con el motor del
// simulador de turbohélice de escritorio como holograma sobre la mesa, su proyector y la leyenda fija. T2 (adelantada en el bloque
// de la T1): la mesa del GLB (herramientas/taller_mesa.py) con el cuadrante de tres palancas como el del AT-802 (potencia, hélice,
// condición), dos botones y tres lámparas; el panel de INSTRUMENTOS y FALLAS; el cartel de la estación y la alerta.
// PC: WASD camina, arrastrar mira; las palancas se arrastran con el mouse; clic en botones y panel; teclas en la ayuda (H).
// VR: joystick izquierdo camina, derecho gira de a 30°; grip cerca de una palanca la agarra; gatillo con el rayo = botón.
// ?holo=0 muestra el motor con sus materiales originales (para comparar con el escritorio).
// La lógica de las palancas, el arranque y las fallas es la de live.js del escritorio; las cifras, las de la cabina (motor.js).
import * as THREE from '../three.module.js';
import {GLTFLoader} from '../GLTFLoader.js';
import {mergeGeometries} from '../BufferGeometryUtils.js';
import {Controles} from '../controles.js?v=20261022e';
import {Audio} from '../audio.js?v=20261112d';
import {crearPanelVR} from '../panelvr.js?v=20261112d';
import {buildEngine, STATIONS as CONJUNTOS} from './engine.js?v=20261122d';
import {sumarAgregados, PARTS_AGREGADAS, LUGAR_PIEZA} from './agregados.js?v=20261122d';
import {initState, step, readout, FAULTS, GAUGES, CL_NAMES, FEATHER} from './motor.js?v=20261130b';
import {STATIONS, LEGEND, QUIZ, ORDER} from './content.js?v=20261122d';
import {crearHolograma, crearProyector, envolverMotor} from './holograma.js?v=20261130b';
import {crearPanel, crearPanelMotor, crearPanelEstaciones, crearPanelPreguntas, crearCartel, crearPlacaCuadrante, crearPanelAtril, crearPanelMecanico} from './paneles.js?v=20261130b';
import {INSPECCION, TAREAS, AVISO_MECANICO} from './mecanico.js?v=20261122d';
import {crearFamiliarizacion, PUNTOS as PUNTOS_AVION} from './familiarizacion.js?v=20261130b';
import {crearPiezaHolo} from './piezaholo.js?v=20261122d';
import {LECCIONES} from './lecciones.js?v=20261122d';
import {avanceDeLeccion, textoAvance, crearPanelResumen, leerCurso, guardarCurso, borrarCurso} from './curso.js?v=20261130b';
import {crearPanelLeccion, crearRotulosPartes, crearRepaso} from './leccion.js?v=20261130b';
import {crearLlamadas} from './llamadas.js?v=20261122d';
import {DURATION, FAULT_T, RESET_T, inpAt, stationAt, poseHolograma, POSE_BASE} from './recorrido.js?v=20261122d';
import {DESAFIOS, LIMITES, PIEZAS_BANCO, SECCIONES_MOTOR, crearArranque, crearReparacion, crearArmado, azarDe, crearPanelDesafios, leerDesafios, guardarDesafios, borrarDesafios, anotarResultado, nivelAbierto, estrellasTotales, estrellasPosibles} from './desafios.js?v=20261130b';

export const VERSION = '20261130b';
const PARAM = new URLSearchParams(location.search);
// el modo mecánico se abre sólo en local (la PC o la red de la casa), nunca en la página publicada, hasta la validación de AAXOD (3b)
const EN_LOCAL = /^(localhost|127(\.\d+){3}|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/.test(location.hostname) || location.hostname.endsWith('.local');
const MECANICO = PARAM.get('mecanico') === '1' && EN_LOCAL;
const HOLO = PARAM.get('holo') !== '0';
const PASO = 1 / 120;
const ALTURA_OJOS = 1.6;
const MESA = {ancho: 1.6, fondo: 0.8, alto: 0.9};
const CENTRO_HOLO = new THREE.Vector3(0, 1.27, 0);
const ESCALA_HOLO = 0.35;
// hasta dónde se achica o se agranda el holograma del motor (rueda del mouse, dos manos), en veces el tamaño real: del 20 % al
// doble («después uno lo achica o lo agranda según lo que considere», Iván, 16/11). Hasta la T11 el tope era el tamaño real
const ESCALA_MIN = 0.2;
const ESCALA_MAX = 2;
const FAULT_KEYS = ['hot', 'hung', 'stall', 'fod', 'overtemp', 'none'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const suave = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => suave((t - a) / (b - a));

// ------------------------------------------------------------ renderer, escena, jugador
const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true; // el plano de corte de engine.js (llama, chorros, partículas; con ?holo=0, todo): el holograma corta en su sombreador
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
const escena = new THREE.Scene();
escena.background = new THREE.Color(0x2a2e34);
const jugador = new THREE.Group();
jugador.name = 'jugador';
escena.add(jugador);
const camara = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 700);
camara.rotation.order = 'YXZ';
jugador.add(camara);
const INICIO = {pos: new THREE.Vector3(0, 0, 0.95), yaw: 0, pitch: -0.07}; // mirando al motor a tamaño real (con -0,32 miraba la mesa)
let yaw = INICIO.yaw;
let pitch = INICIO.pitch;
jugador.position.copy(INICIO.pos);
camara.position.set(0, ALTURA_OJOS, 0);

// sin sombras ni luces que se muevan: hemisferio + una direccional suave. El «suelo» del hemisferio es claro (el rebote del piso de
// hormigón y las luminarias): con uno oscuro, el techo y los arcos de la nave quedaban negros, y con 0xa3a8ae, gris oscuro (15/11)
const hemisferio = new THREE.HemisphereLight(0xe8eef5, 0xcfd3d8, 1.25);
escena.add(hemisferio);
const sol = new THREE.DirectionalLight(0xffffff, 0.7);
sol.position.set(2.5, 6, 3.5);
escena.add(sol);

// ------------------------------------------------------------ la sala gris (provisoria hasta el hangar, T4)
function crearSala() {
  const g = new THREE.Group();
  g.name = 'sala-gris';
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#585d64';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = 'rgba(255,255,255,0.09)';
  c.lineWidth = 3;
  c.strokeRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshLambertMaterial({map: tex}));
  piso.rotation.x = -Math.PI / 2;
  piso.name = 'piso';
  g.add(piso);
  const pared = new THREE.MeshLambertMaterial({color: 0x737981});
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.5), pared);
    const a = (i * Math.PI) / 2;
    p.position.set(Math.sin(a) * -7, 2.25, Math.cos(a) * -7);
    p.rotation.y = a;
    g.add(p);
  }
  return g;
}

/** la leyenda fija, como cartel de mesa vuelto hacia el ojo (en la T3 se suma al canto de la mesa y al pie de cada panel) */
function placaLeyenda(texto, ancho) {
  const W = 2048;
  const H = 400;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#16181b';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffcf4a';
  c.fillRect(0, 0, W, 12);
  const [a, ...b] = texto.split('. ');
  const resto = b.join('. ');
  const corte = resto.indexOf(', el ') > 0 ? resto.indexOf(', el ') + 1 : Math.floor(resto.length / 2);
  const lineas = [`⚠  ${a}.`, resto.slice(0, corte), resto.slice(corte).trim()];
  let t = 96;
  c.font = `bold ${t}px Arial`;
  while (Math.max(...lineas.map((l) => c.measureText(l).width)) > W - 90 && t > 20) c.font = `bold ${--t}px Arial`;
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lineas.forEach((l, i) => c.fillText(l, W / 2, H * (0.3 + i * 0.25)));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const alto = (ancho * H) / W;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshBasicMaterial({map: tex, toneMapped: false}));
  m.name = 'leyenda';
  m.userData.letra = (t / W) * ancho; // alto de la letra en metros
  return m;
}
/** el cartel de la leyenda sobre el canto izquierdo de la mesa, inclinado hacia un ojo de 1,6 m parado a 0,95 m */
function crearLeyenda() {
  const g = new THREE.Group();
  g.name = 'leyenda-mesa';
  const ley = placaLeyenda(LEGEND, 0.74);
  const pos = new THREE.Vector3(-0.42, 0, MESA.fondo / 2 - 0.08);
  const elev = Math.atan2(ALTURA_OJOS - MESA.alto, INICIO.pos.z - pos.z);
  const alto = ley.geometry.parameters.height;
  pos.y = MESA.alto + 0.004 + (alto / 2) * Math.cos(elev);
  ley.position.copy(pos);
  ley.rotation.x = -elev; // la normal (+z) sube elev grados: mira al ojo
  g.add(ley);
  const atril = new THREE.Mesh(new THREE.BoxGeometry(0.76, alto + 0.012, 0.012), new THREE.MeshStandardMaterial({color: 0x2b3036, roughness: 0.55, metalness: 0.45}));
  atril.position.copy(pos).addScaledVector(new THREE.Vector3(0, Math.sin(elev), Math.cos(elev)), -0.0075);
  atril.rotation.x = -elev;
  g.add(atril);
  return {grupo: g, leyenda: ley};
}
/** la mesa de la T1, por si mesa.glb no carga */
function crearMesaProvisoria() {
  const g = new THREE.Group();
  g.name = 'mesa-provisoria';
  const metal = new THREE.MeshStandardMaterial({color: 0x2b3036, roughness: 0.55, metalness: 0.45});
  const tapa = new THREE.Mesh(new THREE.BoxGeometry(MESA.ancho, 0.05, MESA.fondo), new THREE.MeshStandardMaterial({color: 0x1b1e22, roughness: 0.35, metalness: 0.25}));
  tapa.position.y = MESA.alto - 0.025;
  g.add(tapa);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, MESA.alto - 0.05, 0.06), metal);
      p.position.set(sx * (MESA.ancho / 2 - 0.07), (MESA.alto - 0.05) / 2, sz * (MESA.fondo / 2 - 0.07));
      g.add(p);
    }
  return g;
}

// ------------------------------------------------------------ la nave del hangar (T4: herramientas/taller_hangar.py → hangar.glb)
// En el marco del hangar el portón está en z 0 y el fondo en z −60; se corre +45 m para que el sector del taller (z −45) caiga en la
// mesa (el origen del mundo). El alumno en la mesa mira hacia el fondo: el portón abierto, lo más claro, le queda a la espalda.
const DESPLAZAR_HANGAR = 45;
let hangar = null;
/** la chapa acanalada: bandas claras y oscuras (las coordenadas de textura del GLB están en metros; 5 ondas por metro) */
function texturaAcanalada() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const v = Math.round(222 + 33 * Math.sin((x / 64) * Math.PI * 2)); // con 200 ± 55 el techo quedaba gris oscuro (15/11)
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** las almas de los arcos, caladas: un agujero redondo por paso (u del GLB = metros de arco / 0,75; v = 0 abajo … 1 arriba) */
function texturaCalada() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(64, 64, 39, 0, Math.PI * 2); // Ø 0,46 m en un alma de 0,74
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** el cartel de AURAV en la pared del fondo (la marca del escenario; nada de AAXOD) */
function cartelAurav() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 300;
  const c = cv.getContext('2d');
  c.fillStyle = '#082440';
  c.fillRect(0, 0, 1024, 300);
  c.fillStyle = '#c8e63a';
  c.fillRect(0, 0, 1024, 14);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 120px Arial';
  c.fillText('AURAV', 512, 120);
  c.font = 'bold 46px Arial';
  c.fillStyle = '#c8e63a';
  c.fillText('TALLER DE MOTORES · VER PARA VOLAR', 512, 228, 980);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.34), new THREE.MeshBasicMaterial({map: t, toneMapped: false}));
  m.name = 'cartel-aurav';
  return m;
}
try {
  const gltf = await new GLTFLoader().loadAsync(`./taller/hangar.glb?v=${VERSION}`);
  hangar = gltf.scene;
  hangar.name = 'hangar';
  hangar.position.z = DESPLAZAR_HANGAR;
  const acanalada = texturaAcanalada();
  hangar.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.material.name || '';
    if (n.includes('hangar_luz')) o.material = new THREE.MeshBasicMaterial({color: 0xffffff, toneMapped: false, side: THREE.DoubleSide});
    else {
      o.material.metalness = 0.05;
      o.material.roughness = 0.85;
      if (n.includes('hangar_chapa')) o.material.map = acanalada;
      if (n.includes('hangar_alma')) {
        o.material.map = texturaCalada();
        o.material.alphaTest = 0.5;
        o.material.alphaToCoverage = true; // bordes suaves con el MSAA del casco
        o.material.side = THREE.DoubleSide;
      }
      o.material.needsUpdate = true;
    }
  });
  escena.add(hangar);
  const cartel = cartelAurav();
  cartel.position.set(0, 6.8, DESPLAZAR_HANGAR - 60 + 0.05); // alto: detrás del holograma, por encima de la línea de los paneles
  escena.add(cartel);
  escena.background = new THREE.Color(0xa9c7e0); // el cielo, que se ve por el portón
} catch (e) {
  console.warn('taller: hangar.glb no cargó; queda la sala gris', e);
  escena.add(crearSala());
}

// ------------------------------------------------------------ juntar lo opaco con color por vértice (T10, rendimiento)
// El piso, la estructura y el afuera de la nave y los muebles usan el mismo tipo de material (color por vértice, sin textura): se
// juntan en el marco del mundo en UNA malla (de 4 llamadas a 1). Lo que lleva textura o transparencia queda aparte.
const JUNTABLES = new Set(['cab_hangar_piso', 'cab_hangar_estructura', 'cab_hangar_afuera', 'cab_muebles']);
function juntarOpacos(raiz) {
  raiz.updateMatrixWorld(true);
  const geos = [];
  const quitar = [];
  raiz.traverse((o) => {
    if (!o.isMesh || !JUNTABLES.has(o.material.name)) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    geos.push(g);
    quitar.push(o);
  });
  const junta = geos.length > 1 ? mergeGeometries(geos) : null;
  if (!junta) return console.warn('taller: no se pudieron juntar las mallas opacas', geos.length);
  for (const o of quitar) o.parent.remove(o);
  // a doble cara, como los materiales del GLB (con una sola cara el piso desaparecía: sus caras miran para abajo)
  const m = new THREE.Mesh(junta, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.82, metalness: 0.06, side: THREE.DoubleSide}));
  m.name = 'nave-opaca-junta';
  escena.add(m);
}

// ------------------------------------------------------------ muebles y utilería (T5: herramientas/taller_muebles.py → muebles.glb)
// En el marco del hangar (cuelgan de él). Los rectángulos de choque vienen en userData.choques; el atril, en userData.atril.
const choquesMuebles = []; // [x0, x1, z0, z1] en el mundo
let datosAtril = null;
let datosPuertaOficina = null; // {x: [x0, x1], z, alto, techo} en el marco del hangar (taller_muebles.py)
function lienzo(w, h, dibujar) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  dibujar(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const texturaSombra = () =>
  lienzo(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,0.9)');
    r.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
const texturaMantenimiento = () =>
  lienzo(512, 768, (g, w, h) => {
    g.fillStyle = '#f2c230';
    g.fillRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.rect(34, 34, w - 68, h - 68);
    g.clip('evenodd');
    g.fillStyle = '#16181b';
    for (let k = -h; k < w + h; k += 64) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + 32, 0);
      g.lineTo(k + 32 - h, h);
      g.lineTo(k - h, h);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#16181b';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 92px Arial';
    g.fillText('EN', w / 2, 230);
    g.font = 'bold 74px Arial';
    g.fillText('MANTENI-', w / 2, 340, w - 90);
    g.fillText('MIENTO', w / 2, 425, w - 90);
    g.font = 'bold 34px Arial';
    g.fillText('AERONAVE FUERA', w / 2, 540, w - 90);
    g.fillText('DE SERVICIO', w / 2, 584, w - 90);
    g.fillText('NO OPERAR', w / 2, 646, w - 90);
  });
// los créditos completos, en el pizarrón de la oficina [PROVISORIO: el del Cessna se suma con el avión, en la T6]
const CREDITOS = [
  ['TALLER DE MOTORES · AURAV', 'Uso interno de prueba. Nada de lo que se ve es un procedimiento aprobado.'],
  ['El motor del holograma', 'El turbohélice genérico del simulador de escritorio de AURAV, con las cifras de la cabina del AT-802 de este proyecto.'],
  ['El AT-802', 'Exterior: modelo freeware de FSX (Flight Sim Nation), sólo para uso interno. Cabina: AURAV.'],
  ['El hangar', 'Ficticio, de AURAV: medidas y distribución inventadas.'],
  ['Programas', 'three.js (licencia MIT) · Blender.'],
];
const texturaCreditos = () =>
  lienzo(1600, 505, (g, w, h) => {
    g.fillStyle = '#f7f8f9';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f86e0';
    g.font = 'bold 54px Arial';
    g.fillText('CRÉDITOS', 40, 70);
    let y = 128;
    for (const [t, d] of CREDITOS) {
      g.fillStyle = '#16181b';
      g.font = 'bold 34px Arial';
      g.fillText(t, 40, y);
      g.fillStyle = '#4a4f55';
      g.font = '28px Arial';
      g.fillText(d, 40, y + 36, w - 80);
      y += 76;
    }
  });
if (hangar)
  try {
    const gm = await new GLTFLoader().loadAsync(`./taller/muebles.glb?v=${VERSION}`);
    gm.scene.name = 'muebles';
    gm.scene.traverse((o) => {
      if (o.userData.choques) for (const [x0, x1, z0, z1] of JSON.parse(o.userData.choques)) choquesMuebles.push([x0, x1, z0 + DESPLAZAR_HANGAR, z1 + DESPLAZAR_HANGAR]);
      if (o.userData.atril) datosAtril = JSON.parse(o.userData.atril);
      if (o.userData.puerta_oficina) datosPuertaOficina = JSON.parse(o.userData.puerta_oficina);
      if (!o.isMesh) return;
      const n = o.material.name || '';
      if (n.includes('muebles_vidrio')) o.material = new THREE.MeshStandardMaterial({color: 0xcfe3ef, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide});
      else if (n.includes('muebles_sombra')) {
        o.material = new THREE.MeshBasicMaterial({color: 0x000000, map: texturaSombra(), transparent: true, opacity: 0.55, depthWrite: false});
        o.renderOrder = 1;
      } else if (n.includes('pizarron') || n.includes('cartel_mantenimiento')) {
        const t = n.includes('pizarron') ? texturaCreditos() : texturaMantenimiento();
        t.flipY = false; // las coordenadas de textura del glTF ya vienen con v hacia abajo (con flipY el texto salía dado vuelta)
        o.material = new THREE.MeshBasicMaterial({map: t, toneMapped: false, side: THREE.DoubleSide});
      } else {
        o.material.metalness = 0.1;
        o.material.roughness = 0.75;
        o.material.needsUpdate = true;
      }
    });
    hangar.add(gm.scene);
    juntarOpacos(hangar); // T10: una sola llamada para el piso, la estructura, el afuera y los muebles
    // Los carteles de la puerta de la oficina (30/11: las paredes son de vidrio y la puerta no se distinguía; quien entraba no
    // encontraba por dónde salir). Sobre el dintel: SALIDA por dentro y OFICINA · CRÉDITOS por fuera. El marco verde y el felpudo
    // vienen en el modelo (herramientas/taller_muebles.py); acá va el texto. En el marco del hangar, como los muebles
    if (datosPuertaOficina) {
      const {x, z, alto, techo} = datosPuertaOficina;
      const cartelPuerta = (texto, fondo, haciaAfuera) => {
        const t = lienzo(512, 128, (g, w, h) => {
          g.fillStyle = fondo;
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#ffffff';
          g.font = 'bold 66px Arial';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(texto, w / 2, h / 2 + 4, w - 36);
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({map: t, toneMapped: false}));
        m.name = 'cartel-puerta-oficina';
        m.position.set((x[0] + x[1]) / 2, (alto + 0.06 + techo - 0.08) / 2, z + (haciaAfuera ? 0.05 : -0.05)); /* por fuera = hacia el portón (+z) */
        if (!haciaAfuera) m.rotation.y = Math.PI;
        hangar.add(m);
      };
      cartelPuerta('OFICINA · CRÉDITOS', '#082440', true);
      cartelPuerta('SALIDA', '#2f9e5b', false);
    }
  } catch (e) {
    console.warn('taller: muebles.glb no cargó', e);
  }
// ------------------------------------------------------------ el banco de componentes (T8, tramo 1 adelantado: taller_piezas.py → piezas.glb)
// Al costado derecho del alumno, de frente a la mesa. Las seis piezas a tamaño real [medidas VERIFICAR], cada una suelta (pieza_*,
// con userData {pieza, nombre, estacion, bandeja}) para agarrarlas en la T8; el riel con los nombres lo dibuja el juego. Marco del mundo.
let banco = null;
const piezasBanco = {};
try {
  const gp = await new GLTFLoader().loadAsync(`./taller/piezas.glb?v=${VERSION}`);
  gp.scene.name = 'banco-componentes';
  gp.scene.traverse((o) => {
    if (o.userData.banco) banco = JSON.parse(o.userData.banco);
    if (o.userData.pieza) {
      // la geometría viene horneada en la bandeja: se centra en la pieza, así se puede llevar y volver a su lugar
      o.geometry.computeBoundingBox();
      const c = o.geometry.boundingBox.getCenter(new THREE.Vector3());
      o.geometry.translate(-c.x, -c.y, -c.z);
      o.position.copy(c);
      o.userData.casa = c.clone();
      piezasBanco[o.userData.pieza] = o;
    }
    if (o.isMesh) {
      o.material.metalness = o.material.name.includes('pieza') ? 0.3 : 0.1; // sin mapa de ambiente, el metal muy metálico se ve negro
      o.material.roughness = o.material.name.includes('pieza') ? 0.42 : 0.75;
      o.material.needsUpdate = true;
    }
  });
  escena.add(gp.scene);
  if (banco) {
    const [x0, x1, z0, z1] = banco.caja;
    choquesMuebles.push([x0, x1, z0, z1]);
    // el riel de los nombres: entre el canto del banco y las bandejas, inclinado 35° hacia el alumno
    const largo = z1 - z0;
    const riel = crearPanel({ancho: largo, alto: 0.1, px: 2400, nombre: 'riel-banco'});
    const {g, W, H} = riel;
    g.fillStyle = '#16181b';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffcf4a';
    g.fillRect(0, 0, W, 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const b of banco.bandejas) {
      // la placa mira a −x: su +u (derecha del que la lee) va hacia +z
      const u = ((b.centro[2] - z0) / largo) * W;
      g.font = 'bold 44px Arial';
      g.fillStyle = '#ffffff';
      g.fillText(b.nombre || '', u, H * 0.42, (W / banco.bandejas.length) * 0.94);
      g.font = 'bold 26px Arial';
      g.fillStyle = '#9fa6ad';
      g.fillText('[VERIFICAR]', u, H * 0.8);
    }
    riel.pintado();
    const inc = THREE.MathUtils.degToRad(35);
    riel.malla.rotation.set(0, -Math.PI / 2, 0, 'YXZ');
    riel.malla.rotateX(-(Math.PI / 2 - inc));
    riel.malla.position.set(x0 + 0.06, banco.tapa_y + 0.03, (z0 + z1) / 2);
    escena.add(riel.malla);
  }
} catch (e) {
  console.warn('taller: piezas.glb no cargó', e);
}

// ------------------------------------------------------------ carteles de seguridad genéricos (reserva de la T5): un atlas, una llamada
// Sin marcas ni logos; los pictogramas son figuras simples [PROVISORIO]. Marco del hangar (cuelgan de él).
function atlasSeguridad() {
  const T = 512;
  return lienzo(4 * T, 2 * T, (g) => {
    const centrado = (t, x, y, tam, color = '#16181b') => {
      g.font = `bold ${tam}px Arial`;
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, x, y, T - 50);
    };
    const tile = (k, fondo) => {
      const x = (k % 4) * T;
      const y = Math.floor(k / 4) * T;
      g.fillStyle = fondo;
      g.fillRect(x + 6, y + 6, T - 12, T - 12);
      return [x, y];
    };
    // 0 · prohibido fumar
    let [x, y] = tile(0, '#ffffff');
    g.fillStyle = '#8a8f96';
    g.fillRect(x + 130, y + 175, 230, 40);
    g.fillStyle = '#e8732a';
    g.fillRect(x + 360, y + 175, 30, 40);
    g.lineWidth = 34;
    g.strokeStyle = '#d6182b';
    g.beginPath();
    g.arc(x + 256, y + 195, 150, 0, Math.PI * 2);
    g.moveTo(x + 150, y + 89);
    g.lineTo(x + 362, y + 301);
    g.stroke();
    centrado('PROHIBIDO', x + 256, y + 400, 64);
    centrado('FUMAR', x + 256, y + 462, 64);
    // 1 · protección auditiva obligatoria
    [x, y] = tile(1, '#ffffff');
    g.fillStyle = '#1f5fae';
    g.beginPath();
    g.arc(x + 256, y + 190, 160, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 26;
    g.beginPath();
    g.arc(x + 256, y + 200, 92, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(x + 140, y + 180, 56, 100, 22);
    g.roundRect(x + 316, y + 180, 56, 100, 22);
    g.fill();
    centrado('USO OBLIGATORIO DE', x + 256, y + 400, 40);
    centrado('PROTECCIÓN AUDITIVA', x + 256, y + 455, 44);
    // 2 y 3 · salida (flecha a la derecha y a la izquierda)
    for (const [k, flecha] of [[2, '→'], [3, '←']]) {
      [x, y] = tile(k, '#1f8f4e');
      g.strokeStyle = '#ffffff';
      g.lineWidth = 16;
      g.strokeRect(x + 176, y + 60, 160, 230);
      centrado(flecha, x + 256, y + 180, 150, '#ffffff');
      centrado('SALIDA', x + 256, y + 400, 92, '#ffffff');
    }
    // 4 · atención hélice
    [x, y] = tile(4, '#ffffff');
    g.fillStyle = '#f2c230';
    g.strokeStyle = '#16181b';
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(x + 256, y + 40);
    g.lineTo(x + 446, y + 330);
    g.lineTo(x + 66, y + 330);
    g.closePath();
    g.fill();
    g.stroke();
    centrado('!', x + 256, y + 222, 190);
    centrado('NO PASAR FRENTE', x + 256, y + 400, 50);
    centrado('A LA HÉLICE', x + 256, y + 458, 50);
  });
}
const CARTELES_SEGURIDAD = [
  // [tile, x, y, z, giro (rad sobre la vertical: 0 = mira a +z), lado (m)]
  [0, -17.5, 2.6, -0.07, Math.PI, 0.6], // prohibido fumar: frente, adentro, a la izquierda del portón
  [0, 10.2, 2.75, -59.93, 0, 0.6], // y sobre los bancos
  [1, -19.93, 2.7, -18.5, Math.PI / 2, 0.6], // protección auditiva: junto al AT-802
  [1, -6.0, 2.75, -59.93, 0, 0.6], // y en el fondo, junto al taller
  [3, -19.93, 2.7, -4.0, Math.PI / 2, 0.55], // salida: el portón queda a la izquierda de quien mira la pared izquierda
  [2, 19.93, 2.7, -4.0, -Math.PI / 2, 0.55], // y a la derecha de quien mira la pared derecha
  [4, -19.93, 2.7, -11.0, Math.PI / 2, 0.6], // atención hélice
];
function crearCartelesSeguridad() {
  const geos = CARTELES_SEGURIDAD.map(([k, x, y, z, giro, lado]) => {
    const g = new THREE.PlaneGeometry(lado, lado);
    const uv = g.attributes.uv;
    const col = k % 4;
    const fila = Math.floor(k / 4);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25 * (col + uv.getX(i)), 0.5 * (1 - fila) + 0.5 * uv.getY(i) - 0.0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(giro).setPosition(x, y, z));
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({map: atlasSeguridad(), color: 0xe4e4e4}));
  m.name = 'carteles-seguridad';
  return m;
}
if (hangar) hangar.add(crearCartelesSeguridad());
const leyenda = crearLeyenda();
escena.add(leyenda.grupo);
const proyector = crearProyector({altoCono: CENTRO_HOLO.y - 0.15 - (MESA.alto + 0.031)});
proyector.grupo.position.set(0, MESA.alto, 0);
escena.add(proyector.grupo);

// ------------------------------------------------------------ la mesa del GLB: palancas (controles.js), botones, lámparas, rótulos
const raizMesa = new THREE.Group();
raizMesa.name = 'mesa';
escena.add(raizMesa);
let controles = null;
let datosCuadrante = null;
const botones3D = {}; // btnARRANCAR, btnRALENTI: {malla, y0, hasta}
const lamparas = {}; // lampARRANQUE, lampIGNITORES, lampCOMBUSTIBLE: material propio
const LAMP_COLOR = {lampARRANQUE: '#e0a100', lampIGNITORES: '#2f86e0', lampCOMBUSTIBLE: '#2f9e5b'};
try {
  const gltf = await new GLTFLoader().loadAsync(`./taller/mesa.glb?v=${VERSION}`);
  const sc = gltf.scene;
  raizMesa.add(sc);
  sc.traverse((o) => {
    if (o.userData && o.userData.cuadrante) datosCuadrante = JSON.parse(o.userData.cuadrante);
  });
  for (const nombre of ['btnARRANCAR', 'btnRALENTI']) {
    const m = sc.getObjectByName(nombre);
    if (m) botones3D[nombre] = {malla: m, y0: m.position.y, hasta: 0};
  }
  for (const nombre of Object.keys(LAMP_COLOR)) {
    const m = sc.getObjectByName(nombre);
    if (!m) continue;
    m.material = new THREE.MeshBasicMaterial({color: 0x3a3d42, toneMapped: false});
    lamparas[nombre] = m;
  }
  controles = new Controles(raizMesa).armar(sc);
  if (datosCuadrante) raizMesa.add(crearPlacaCuadrante(datosCuadrante).malla);
} catch (e) {
  console.warn('taller: mesa.glb no cargó; queda la mesa provisoria', e);
  raizMesa.add(crearMesaProvisoria());
}

// ------------------------------------------------------------ el motor: holograma (o los materiales originales con ?holo=0)
const eng = buildEngine();
sumarAgregados(eng); // el detector de virutas y las termocuplas de ITT (T8): aparte, así engine.js sigue igual a la fuente
// los nombres de pieza en las mallas del motor, sin tocar engine.js (para IDENTIFICAR, T9): por su material y su estación
eng.root.traverse((m) => {
  if (!m.isMesh || !m.userData || m.userData.pieza) return;
  const {tag, mat0} = m.userData;
  if (mat0 === eng.M.screen) m.userData.pieza = 'malla';
  else if (tag === 3 && (mat0 === eng.M.ceramic || mat0 === eng.M.shaftM)) m.userData.pieza = 'ignitor';
  else if (tag === 3 && mat0 === eng.M.brass) m.userData.pieza = 'inyector';
  else if (tag === 4 && mat0 === eng.M.turb) m.userData.pieza = 'alabe';
});
let s = initState(false); // llega PARADO y en silencio (T11): lo primero que hace el alumno es arrancarlo
let holo = null;
let motorGrupo;
const planoLocal = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
if (HOLO) {
  holo = crearHolograma(eng, {estado0: initState(true), conjuntos: CONJUNTOS});
  motorGrupo = holo.grupo;
} else {
  motorGrupo = envolverMotor(eng.root).grupo;
  eng.setCut('section');
}
const motorCentro = motorGrupo.children[0]; // grupo → centro (la caja del motor centrada) → raíz de engine.js
escena.add(motorGrupo);

// ------------------------------------------------------------ la pose del holograma en la mesa
// Base: la hélice a la izquierda del alumno y el costado cortado hacia él (la vista «hero» del escritorio). El recorrido la cambia
// por la vista de cada estación (recorrido.js); agarrarlo (grip en VR; rueda y Shift + arrastre en PC) la deja a mano hasta «A LA MESA».
const pose = {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]};
let poseManual = false;
const vPose = new THREE.Vector3();
const ePose = new THREE.Euler(0, 0, 0, 'XYZ');
const tPose = {pos: new THREE.Vector3(), quat: new THREE.Quaternion(), esc: ESCALA_HOLO};
// Las PRESENTACIONES del holograma (T11, pedido de Iván del 16/11: «la primera impresión tiene que ser impactante, a escala, a una
// buena distancia donde se pueda contemplar todo»). REAL: a escala 1:1 sobre el aro de proyección del piso, 2,3 m detrás de la mesa;
// desde el lugar del alumno queda a 3,2 m, entra entero y a la altura de los ojos, apenas inclinado hacia él. MESA: al 35 % sobre el
// proyector de la mesa (lo de las T1–T3). La escala de una pose es relativa al tamaño natural de la presentación (k).
const PRESENTACIONES = {
  real: {centro: new THREE.Vector3(0, 1.45, -2.3), k: 1 / ESCALA_HOLO, inclinar: 0.17, escalaTour: [0.85, 1.15], cartel: {pos: [0, 2.3, -2.3], k: 2.4}, llamadas: 1 / ESCALA_HOLO},
  mesa: {centro: CENTRO_HOLO, k: 1, inclinar: 0, escalaTour: [0.85, 1.6], cartel: {pos: [0, 1.66, -0.12], k: 1}, llamadas: 1},
};
let presentacion = 'real';
const PRES = () => PRESENTACIONES[presentacion];
function ponerPresentacion(cual) {
  presentacion = cual;
  poseManual = false; // el holograma vuela solo a su lugar (seguirPose)
}
/** la transformación del grupo del motor para una pose: giro sobre la vertical, después la inclinación hacia el alumno (eje x del
 *  mundo), la escala, y el punto «objetivo» del motor (m, marco del motor) en el centro de la presentación */
function transformDePose(p, out = tPose) {
  const pr = PRES();
  ePose.set(p.pitch + pr.inclinar, p.yaw, 0, 'XYZ');
  out.quat.setFromEuler(ePose);
  out.esc = ESCALA_HOLO * pr.k * p.escala;
  vPose.set(...p.objetivo).add(motorCentro.position).applyQuaternion(out.quat).multiplyScalar(out.esc);
  out.pos.copy(pr.centro).sub(vPose);
  return out;
}
// el aro de proyección del piso, para el motor a tamaño real (el de la mesa queda para el 35 %)
const proyectorPiso = crearProyector({radio: 1.3, radioLente: 0.5, radioArriba: 1.05, altoCono: 0.98});
proyectorPiso.grupo.name = 'proyector-piso';
proyectorPiso.grupo.position.set(PRESENTACIONES.real.centro.x, 0, PRESENTACIONES.real.centro.z);
escena.add(proyectorPiso.grupo);
// EN EL CAPÓ (T11): cuando el alumno está junto al avión, el mismo holograma va a tamaño real DENTRO del capó del AT-802, parado y
// como una radiografía, para ver dónde va el motor y qué tamaño tiene al lado del avión y de una persona. VER EL MOTOR (o irse
// del avión) lo devuelve al taller. El eje del motor (+z, hacia la hélice) va sobre el eje de la hélice del avión y su cubo
// (0; 0; Z.prop) en el cubo de la hélice. Los números del avión son los de juegos/at802_informe.json. [PROVISORIO: el motor del
// simulador es genérico; cómo entra en este capó, a ojo]
const CAPO = {cubo: [2.3126, 2.5364, -0.0093], eje: [0.99225, 0.12427, 0], atras: 0, t: null};
let enCapo = false;
function transformCapo() {
  if (CAPO.t || !marcoAvion) return CAPO.t;
  marcoAvion.updateWorldMatrix(true, false);
  const qa = marcoAvion.getWorldQuaternion(new THREE.Quaternion());
  const eje = new THREE.Vector3(...CAPO.eje).applyQuaternion(qa).normalize(); // hacia la hélice
  const arriba = new THREE.Vector3(-CAPO.eje[1], CAPO.eje[0], 0).applyQuaternion(qa).normalize();
  const lado = new THREE.Vector3().crossVectors(arriba, eje); // x = y × z
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lado, arriba, eje));
  // dónde cae el cubo del motor con esa orientación y sin mover el grupo; de ahí sale la posición
  const antes = {p: motorGrupo.position.clone(), q: motorGrupo.quaternion.clone(), s: motorGrupo.scale.x};
  motorGrupo.position.set(0, 0, 0);
  motorGrupo.quaternion.copy(quat);
  motorGrupo.scale.setScalar(1);
  motorGrupo.updateMatrixWorld(true);
  const cubo0 = eng.root.localToWorld(new THREE.Vector3(...eng.PARTS.propHub).setX(0).setY(0));
  const cuboAvion = marcoAvion.localToWorld(new THREE.Vector3(...CAPO.cubo)).addScaledVector(eje, -CAPO.atras);
  motorGrupo.position.copy(antes.p);
  motorGrupo.quaternion.copy(antes.q);
  motorGrupo.scale.setScalar(antes.s);
  CAPO.t = {pos: cuboAvion.sub(cubo0), quat, esc: 1, nariz: marcoAvion.localToWorld(new THREE.Vector3(...CAPO.cubo))};
  return CAPO.t;
}
function ponerEnCapo() {
  const t = transformCapo();
  motorGrupo.position.copy(t.pos);
  motorGrupo.quaternion.copy(t.quat);
  motorGrupo.scale.setScalar(t.esc);
}
/** entra o sale del capó según dónde esté el alumno: a menos de 9 m de la nariz del avión entra; a más de 11 m, sale */
function pasoCapo(ojo) {
  const t = transformCapo();
  if (!t || !holo) return;
  const d = Math.hypot(ojo.x - t.nariz.x, ojo.z - t.nariz.z);
  const debe = enCapo ? d < 11 : d < 9;
  if (debe === enCapo) return;
  enCapo = debe;
  holo.rayos(enCapo);
  agarreHolo.length = 0;
  giroRayo = null;
  poseManual = false;
  if (enCapo) {
    // junto al avión no hay motores en marcha: se para, sin estación ni recorrido ni preguntas
    pararRecorrido();
    cerrarPreguntas();
    apagar();
    inp.fault = 'none';
    estacion = 0;
    CAPO.corteAntes = corte;
    corte = false; // dentro del capó, el motor entero (con el corte faltaba la mitad vista desde arriba)
    ponerEnCapo();
  } else {
    corte = CAPO.corteAntes ?? corte;
    Object.assign(pose, {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]});
    aplicarPose(); // de una: no cruza el hangar volando
  }
}
function aplicarPose() {
  transformDePose(pose);
  motorGrupo.position.copy(tPose.pos);
  motorGrupo.quaternion.copy(tPose.quat);
  motorGrupo.scale.setScalar(tPose.esc);
}
/** va de a poco hacia la pose meta desde donde esté el grupo (también desde donde lo dejó la mano) */
function seguirPose(meta, dt) {
  transformDePose(meta);
  const k = 1 - Math.exp(-dt / 0.6);
  motorGrupo.position.lerp(tPose.pos, k);
  motorGrupo.quaternion.slerp(tPose.quat, k);
  motorGrupo.scale.setScalar(motorGrupo.scale.x + (tPose.esc - motorGrupo.scale.x) * k);
  Object.assign(pose, {yaw: meta.yaw, pitch: meta.pitch, escala: meta.escala, objetivo: [...meta.objetivo]});
}
aplicarPose();

// ------------------------------------------------------------ paneles: INSTRUMENTOS + FALLAS a la derecha, el cartel arriba
// 0,68 × 0,97 m a 1,2 m del ojo: la letra más chica (30 px de 1024) da 2 cm (con 0,56 m a 1,3 m daba 1,6 cm: chica para el casco)
const PANEL = {ancho: 0.68, alto: 0.97};
const metalPanel = new THREE.MeshStandardMaterial({color: 0x2b3036, roughness: 0.55, metalness: 0.45});
/** un panel de pie, de cara al alumno parado frente a la mesa, con su marco, su poste y su base */
function montarPanel(p, x, y, z) {
  p.position.set(x, y, z);
  p.rotation.y = Math.atan2(INICIO.pos.x - x, INICIO.pos.z - z);
  escena.add(p);
  // el marco, el poste y la base van a una sola malla con los del otro panel (T11: de 6 llamadas a 1)
  const pm = p.position.clone().addScaledVector(new THREE.Vector3(Math.sin(p.rotation.y), 0, Math.cos(p.rotation.y)), -0.014);
  soportesPanel.push(
    new THREE.BoxGeometry(PANEL.ancho + 0.02, PANEL.alto + 0.02, 0.025).applyMatrix4(new THREE.Matrix4().makeRotationY(p.rotation.y).setPosition(pm)),
    new THREE.CylinderGeometry(0.025, 0.025, y - PANEL.alto / 2, 16).translate(pm.x, (y - PANEL.alto / 2) / 2, pm.z),
    new THREE.CylinderGeometry(0.2, 0.22, 0.03, 32).translate(pm.x, 0.015, pm.z),
  );
}
const soportesPanel = [];
const panelMotor = crearPanelMotor({gauges: GAUGES, faults: FAULTS, faultKeys: FAULT_KEYS, leyenda: LEGEND, ...PANEL});
montarPanel(panelMotor.malla, 0.92, 1.4, 0.18);
const panelEstaciones = crearPanelEstaciones({estaciones: STATIONS, leyenda: LEGEND, ...PANEL});
montarPanel(panelEstaciones.malla, -0.92, 1.4, 0.18);
// la placa de los DESAFÍOS (30/11): en ese mismo pie, en lugar de las estaciones mientras está abierta
const panelDesafios = crearPanelDesafios({leyenda: LEGEND, ...PANEL});
panelDesafios.malla.position.copy(panelEstaciones.malla.position);
panelDesafios.malla.rotation.copy(panelEstaciones.malla.rotation);
panelDesafios.malla.visible = false;
escena.add(panelDesafios.malla);
{
  const soportes = new THREE.Mesh(mergeGeometries(soportesPanel), metalPanel);
  soportes.name = 'soportes-paneles';
  escena.add(soportes);
}
const cartel = crearCartel();
cartel.malla.position.set(0, 1.66, -0.12);
cartel.malla.visible = false;
escena.add(cartel.malla);
// las preguntas: delante del holograma, a la altura de los ojos (el holograma se atenúa mientras están abiertas)
// el camino del modo piloto (T7, adelantado): lo que el alumno ya vio e hizo, para el resumen del final y la pausa [PROVISORIO]
// «lecciones» (T13): por cada pieza con lección, los estados que el alumno ya puso y su mejor puntaje en el repaso
const camino = {estaciones: new Set(), fallas: new Set(), arranco: false, enCurso: false, preguntas: null, lecciones: {}};
const avanceLeccion = (clave) => (camino.lecciones[clave] ??= {estados: new Set(), repaso: null});
/** una lección queda hecha cuando el alumno puso todos sus estados (los que tienen botón) e hizo el repaso */
const leccionesHechas = () => Object.entries(LECCIONES).filter(([k, l]) => camino.lecciones[k] && camino.lecciones[k].repaso !== null && l.estados.every((e) => !e.boton || camino.lecciones[k].estados.has(e.id))).length;
function resumenCamino(conPreguntas = true) {
  const p = camino.preguntas === null ? 'sin hacer' : `${camino.preguntas} de ${QUIZ.length}`;
  return `${fam ? `Avión: ${fam.vistos.size} de ${PUNTOS_AVION.length} puntos · Lecciones: ${leccionesHechas()} de ${Object.keys(LECCIONES).length} · ` : ''}Estaciones vistas: ${camino.estaciones.size} de ${STATIONS.length} · Fallas probadas: ${camino.fallas.size} de 5 · Arranque normal: ${camino.arranco ? 'hecho' : 'falta'}` + (conPreguntas ? ` · Preguntas: ${p}` : '');
}
// La VOZ del curso (T17): la frase de la tarjeta al llegar a cada punto, y la de cada estado de una lección al tocar su botón.
// Usa audio.decir() de la cabina: si la frase está grabada (voz/<clave>.wav) suena la grabación; si no, en la PC la dice la voz
// del navegador y en el casco no suena nada (el navegador del Quest no trae voces). Las frases del curso TODAVÍA NO ESTÁN
// GRABADAS: los textos son un borrador sin validar; se graban con «herramientas/voces.py --curso» cuando Iván los apruebe.
let vozDelMotor = false; // la última frase dicha es del motor (se oye sólo cerca del holograma) o del curso (se oye siempre)
let puntoDicho = -1; // el punto del recorrido cuya tarjeta ya se dijo
function decirCurso(texto) {
  vozDelMotor = false;
  audio.decir(texto);
}
// El CURSO (T17): cada punto del recorrido es una lección, y su avance sale del camino del alumno: en las piezas con lección, de
// los estados que puso y de su repaso; en el motor, de las estaciones que vio y de sus preguntas
function avanceDePunto(i) {
  const p = PUNTOS_AVION[i];
  if (p.holo === 'motor') {
    const vistos = camino.estaciones.size;
    return {vistos, total: STATIONS.length, repaso: camino.preguntas, preguntas: QUIZ.length, empezada: vistos > 0 || camino.preguntas !== null || camino.arranco, hecha: vistos === STATIONS.length && camino.preguntas !== null};
  }
  return LECCIONES[p.holo] ? avanceDeLeccion(LECCIONES[p.holo], camino.lecciones[p.holo]) : null;
}
const SIN_AVANCE = {vistos: 0, total: 0, repaso: null, preguntas: 0, empezada: false, hecha: false};
/** un renglón por lección, en el orden del recorrido: lo que muestra el resumen */
const filasCurso = () =>
  PUNTOS_AVION.map((p, i) => {
    const a = avanceDePunto(i) || SIN_AVANCE;
    const loVisto = p.holo === 'motor' ? `estaciones ${a.vistos} de ${a.total} · fallas ${camino.fallas.size} de 5` : a.total ? `viste ${a.vistos} de ${a.total}` : '';
    return {titulo: p.titulo, ...a, loVisto, visitada: !!fam && fam.vistos.has(i)};
  });
/** la primera lección que no está hecha (por ahí se sigue); si están todas, la primera */
const primerPendiente = () => Math.max(0, PUNTOS_AVION.findIndex((_, i) => !(avanceDePunto(i) || SIN_AVANCE).hecha));
const cursoCompleto = () => PUNTOS_AVION.every((_, i) => (avanceDePunto(i) || SIN_AVANCE).hecha);
// el avance QUEDA GUARDADO en el aparato (curso.js): se lee al cargar el avión y se guarda cuando cambia (desde el bucle de
// dibujo, no desde avanzar(): las pruebas, que corren de un tirón, no guardan nada). Las pruebas usan otra clave
let claveCurso = undefined;
let cursoGuardado = '';
let cursoAvisado = false; // ya se le mostró el resumen del curso completo
const estadoCurso = () => ({
  vistos: fam ? [...fam.vistos] : [],
  lecciones: Object.fromEntries(Object.entries(camino.lecciones).map(([k, v]) => [k, {estados: [...v.estados], repaso: v.repaso}])),
  motor: {estaciones: [...camino.estaciones], fallas: [...camino.fallas], arranco: camino.arranco, preguntas: camino.preguntas},
  avisado: cursoAvisado,
});
function restaurarCurso(d) {
  if (!d) return;
  for (const [k, v] of Object.entries(d.lecciones || {})) if (LECCIONES[k]) camino.lecciones[k] = {estados: new Set(v.estados || []), repaso: v.repaso ?? null};
  const m = d.motor || {};
  for (const e of m.estaciones || []) camino.estaciones.add(e);
  for (const f of m.fallas || []) camino.fallas.add(f);
  camino.arranco = camino.arranco || !!m.arranco;
  camino.preguntas = m.preguntas ?? camino.preguntas;
  cursoAvisado = !!d.avisado;
  if (fam) fam.marcar(d.vistos || []);
}
/** borra todo el avance del alumno: lo anotado y lo guardado */
function reiniciarCurso() {
  camino.estaciones.clear();
  camino.fallas.clear();
  Object.assign(camino, {arranco: false, enCurso: false, preguntas: null, lecciones: {}});
  cursoAvisado = false;
  if (fam) fam.reiniciar();
  borrarCurso(claveCurso);
  cursoGuardado = JSON.stringify(estadoCurso());
}
const preguntas = crearPanelPreguntas({quiz: QUIZ, orden: ORDER, resumen: () => resumenCamino(false)}); // el puntaje ya está grande arriba
preguntas.malla.position.set(0, 1.48, 0.2); // delante de la cara del holograma (z 0,17): en 0,1 el flujo tapaba «Otra vez»
preguntas.malla.visible = false;
preguntas.malla.renderOrder = 12;
escena.add(preguntas.malla);
const paneles = [panelMotor, panelEstaciones, panelDesafios, preguntas];
// el panel del atril de partida (T5): sobre la cabeza inclinada del atril de muebles.glb
let panelAtril = null;
if (datosAtril) {
  panelAtril = crearPanelAtril({leyenda: LEGEND, mecanico: MECANICO});
  const [x, y, z] = datosAtril.centro;
  const inc = THREE.MathUtils.degToRad(datosAtril.inclinacion_grados);
  panelAtril.malla.rotation.x = -(Math.PI / 2 - inc); // la normal queda (0, cos inc, sin inc): hacia el que llega por el portón
  panelAtril.malla.position.set(x, y, z + DESPLAZAR_HANGAR).addScaledVector(new THREE.Vector3(0, Math.cos(inc), Math.sin(inc)), 0.004);
  escena.add(panelAtril.malla);
  panelAtril.actualizar();
  paneles.push(panelAtril);
}
const llamadas = crearLlamadas({escena, parts: eng.PARTS, centro: CENTRO_HOLO});
// la pausa en VR (B/Y): el panel de la cabina (panelvr.js), frente a la cabeza
const panelVR = crearPanelVR();
escena.add(panelVR.malla);
// el sonido de la turbina (audio.js de la cabina: silbido y hélice que siguen a Ng y Np); arranca con el primer gesto
const audio = new Audio();
const iniciarAudio = () => audio.iniciar();
let audioCerca = 0; // 0..1: cuánto se oye el motor según la distancia al holograma (para las pruebas)
addEventListener('pointerdown', iniciarAudio);
addEventListener('keydown', iniciarAudio);

// ------------------------------------------------------------ la lógica de live.js: palancas, arranque, fallas, estaciones
const inp = {pla: 0, cl: 0, prop: 1, fault: 'none', start: false};
let autoCL = false;
let estacion = 0;
let desdeEstacion = -9;
let corte = true;
let flujo = 1;
let reloj = 0;
let tFalla = 0;
let ultimaFalla = 'none';
const conservar = () => ({ga: s.ga, pa: s.pa, pr: s.pr, flow: s.flow, t: s.t});
function aRalenti() {
  s = Object.assign(initState(true), conservar());
  Object.assign(inp, {pla: 0, cl: 1, prop: 1, fault: 'none'});
  autoCL = false;
}
function apagar() {
  s = Object.assign(initState(false), conservar());
  Object.assign(inp, {pla: 0, cl: 0});
}
function pulsarArranque() {
  if (s.ng >= 25) return;
  inp.cl = 0;
  inp.pla = 0;
  inp.start = true;
  autoCL = true;
  camino.enCurso = inp.fault === 'none'; // un arranque normal cuenta cuando llega a ralentí
}
function arrancar() {
  if (s.ng >= 25) return;
  if (inp.fault !== 'none' && !FAULTS[inp.fault].start) inp.fault = 'none';
  apagar();
  pulsarArranque();
}
function ponerFalla(k) {
  if (k === 'none') return aRalenti();
  camino.fallas.add(k);
  if (FAULTS[k].start) {
    apagar();
    inp.fault = k;
    pulsarArranque();
  } else {
    if (!s.lit) aRalenti();
    inp.fault = k;
    if (k === 'stall') inp.pla = Math.max(inp.pla, 0.4);
  }
}
function ponerEstacion(n) {
  estacion = estacion === n ? 0 : n;
  desdeEstacion = reloj;
  if (estacion) {
    camino.estaciones.add(estacion);
    decirEstacion(estacion);
  }
}
// la voz del tutor (T7, tramo 2): la frase de cada estación y el aviso de cada falla, con los WAV de voz/ (Sabina, voces.py)
function decirEstacion(n) {
  const st = STATIONS.find((x) => x.n === n);
  if (st) {
    vozDelMotor = true;
    audio.decir(st.text);
  }
}
let alertaAntes = false;
/** la alerta sale cuando aparece el síntoma (como en la cabina: arranque caliente con ITT > 750; colgado, Ng estancado) */
function alertaVisible() {
  if (enDesafio()) return false; // en un desafío la falla no se anuncia: hay que leerla en los instrumentos
  const f = inp.fault;
  if (f === 'none') return false;
  if (f === 'hot') return s.itt > 750;
  if (f === 'hung') return s.lit && reloj - tFalla > 8;
  return true;
}

// ------------------------------------------------------------ el recorrido automático (recorrido.js: el guion de tour.js en vivo)
// Las estaciones de a 7 s, las palancas que se mueven solas, el arranque caliente y el corte. En VR arranca sólo con el botón
// RECORRIDO (en el casco, solo y sin aviso desorienta); cualquier toque del alumno lo para y el motor sigue desde donde quedó.
const recorrido = {activo: false, t0: 0, tPrev: 0};
function iniciarRecorrido() {
  aRalenti();
  estacion = 0;
  desdeEstacion = reloj;
  poseManual = false;
  Object.assign(recorrido, {activo: true, t0: reloj, tPrev: 0});
}
function pararRecorrido() {
  recorrido.activo = false;
}
function pasoRecorrido() {
  const t = (reloj - recorrido.t0) % DURATION;
  if (t < recorrido.tPrev) aRalenti(); // dio la vuelta
  if (recorrido.tPrev < FAULT_T && t >= FAULT_T) {
    const yaProbada = camino.fallas.has('hot');
    ponerFalla('hot');
    if (!yaProbada) camino.fallas.delete('hot'); // la que muestra el recorrido no cuenta como probada por el alumno
  }
  if (recorrido.tPrev < RESET_T && t >= RESET_T) aRalenti();
  recorrido.tPrev = t;
  const i = inpAt(t);
  inp.pla = i.pla;
  inp.prop = i.prop;
  if (t >= FAULT_T && t < RESET_T) {
    inp.cl = i.cl;
    autoCL = false;
  }
  const st = stationAt(t);
  if (st !== estacion) {
    estacion = st;
    desdeEstacion = reloj;
    if (st) {
      camino.estaciones.add(st);
      decirEstacion(st);
    }
  }
  return poseHolograma(t);
}

// ------------------------------------------------------------ las preguntas
let preguntasAbiertas = false;
function abrirPreguntas() {
  pararRecorrido();
  preguntas.abrir();
  preguntas.malla.visible = preguntasAbiertas = true;
}
function cerrarPreguntas() {
  preguntas.malla.visible = preguntasAbiertas = false;
}

// ------------------------------------------------------------ los DESAFÍOS (30/11; desafios.js, PLAN_TALLER.md §18)
// Iván, al usar el taller: «le falta un motivo para seguir jugando… se aprende haciendo, con desafíos, con resolución de tareas y
// tiempos de respuesta». Un desafío = una tarea con las manos + reloj + estrellas + algo al azar + una marca que mejorar. Acá va lo
// que los engancha al taller: la placa (en el pie de las estaciones mientras está abierta), el MARCADOR (el cartel de arriba del
// motor: el reloj, lo que sigue, cómo salió), los sonidos, y en la PC la mirada, que va sola adonde hace falta (en el casco nunca:
// ahí el alumno mueve la cabeza).
//  - EL ARRANQUE: el botón verde engancha o corta el arrancador y nada más; el combustible lo mete el alumno con la CONDICIÓN.
//  - LA REPARACIÓN: las seis piezas del banco, una por una, a su lugar en el motor a tamaño real (lo de «ubicar» de la T8).
//  - ARMAR EL MOTOR: el motor en penumbra; cada sección se enciende al señalarla, en el orden en que la recorre el aire.
const desafio = {pantalla: 'cerrado', des: DESAFIOS[0], nivel: 0, corrida: null, cuenta: 3, tCuenta: 0, resultado: null, record: false, tFin: -9, tVerde: -9, hechos: 0, tAmbar: -9, aviso: null, tPintado: -9, tMirar: 0};
let marcasDesafios = leerDesafios();
let claveDesafios = undefined; // las pruebas usan otra clave: no tocan las marcas del alumno
let azarDesafio = Math.random; // las pruebas ponen uno que se repite, o las condiciones a mano (forzarDesafio)
let forzarDesafio = null;
let marcadorAhora = null; // lo que dice el marcador en este cuadro
function enDesafio() {
  return desafio.pantalla === 'cuenta' || desafio.pantalla === 'corriendo';
}
const tipoCorrida = () => (desafio.corrida ? desafio.corrida.tipo : null);
const comaD = (x, d = 1) => x.toFixed(d).replace('.', ',');
const SONIDO_DESAFIO = {
  cuenta: () => bip(520, 0.12, 0.25, 'sine'),
  ya: () => bip(1040, 0.4, 0.3, 'sine'),
  paso: () => bip(1320, 0.06, 0.16, 'sine'),
  error: () => bip(170, 0.32, 0.3, 'sawtooth'),
  ambar: () => bip(740, 0.09, 0.2, 'square'),
  bien: (n) => [660, 880, 1100, 1320].slice(0, n + 1).forEach((f, i) => setTimeout(() => bip(f, 0.18, 0.26, 'sine'), i * 130)),
  mal: () => {
    bip(196, 0.45, 0.3, 'sawtooth');
    setTimeout(() => bip(147, 0.7, 0.3, 'sawtooth'), 230);
  },
};
/** un pulso en los mandos del casco, si vibran (no se puede probar en la PC) */
function vibrar(fuerza = 0.6, ms = 90) {
  const ses = renderer.xr.isPresenting ? renderer.xr.getSession() : null;
  if (!ses) return;
  for (const src of ses.inputSources) {
    try {
      const h = src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0];
      if (h && h.pulse) h.pulse(fuerza, ms);
    } catch {
      /* no todos los mandos vibran */
    }
  }
}
// en la PC: adónde mira el alumno en cada momento del desafío (un giro suave; cualquier arrastre del mouse lo corta)
const VISTA_PLACA = {yaw: 0.874, pitch: -0.165, zoom: 1.32}; // la placa de los desafíos desde el lugar del alumno, de cerca (para leerla)
/** desde donde esté la cámara: la mirada a un punto, con `alto` metros alrededor ocupando tres cuartos de la pantalla */
function vistaA(p, alto) {
  camara.getWorldPosition(tmp);
  const dx = p.x - tmp.x;
  const dy = p.y - tmp.y;
  const dz = p.z - tmp.z;
  const dist = Math.hypot(dx, dy, dz);
  return {yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), zoom: clamp((2 * dist * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * 0.75) / alto, 1, 4)};
}
const vistaPlaca = () => vistaA(panelDesafios.malla.position, 0.97);
const vistaBanco = () => (banco ? vistaA(tmp2.set((banco.caja[0] + banco.caja[1]) / 2, 1.12, (banco.caja[2] + banco.caja[3]) / 2), 1.5) : null);
const vistaMotor = () => vistaA(tmp2.copy(PRES().centro).setY(PRES().centro.y - 0.3), 1.4); // el motor arriba y la pieza «en la mano» abajo; el marcador queda fuera (lo repite el HUD)
/** el motor a tamaño real con su marcador arriba, entero (para señalar sus secciones) */
const vistaMotorYMarcador = () => vistaA(tmp2.copy(PRES().centro).setY(PRES().centro.y + 0.2), 1.75);
/** la vista de juego del arranque: que entre ENTERO el panel de instrumentos (su borde derecho queda a 66° del frente) con el
 * cuadrante abajo; en una ventana ancha entran también el motor y el marcador; en una angosta, lo del marcador lo repite el HUD */
function vistaJuego() {
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect);
  return {yaw: -clamp(THREE.MathUtils.degToRad(69) - hfov / 2, 0.3, 0.56), pitch: -0.33};
}
let miraPC = null;
let zoomPC = 1; // el acercamiento de la PC: mientras mira la placa, el banco o el motor
function mirarPC(v) {
  miraPC = v && !renderer.xr.isPresenting ? {...v} : null;
  zoomPC = (miraPC && miraPC.zoom) || 1;
}
function pasoMiraPC(dt) {
  if (Math.abs(camara.zoom - zoomPC) > 0.001) {
    camara.zoom = Math.abs(camara.zoom - zoomPC) < 0.004 ? zoomPC : camara.zoom + (zoomPC - camara.zoom) * (1 - Math.exp(-dt * 7));
    camara.updateProjectionMatrix();
  }
  if (!miraPC) return;
  const k = 1 - Math.exp(-dt * 7);
  const dy = ((((miraPC.yaw - yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  yaw += dy * k;
  pitch += (miraPC.pitch - pitch) * k;
  if (Math.abs(dy) + Math.abs(miraPC.pitch - pitch) < 0.004) miraPC = null;
}
function mostrarPlacaDesafios() {
  const abierta = desafio.pantalla !== 'cerrado';
  panelDesafios.malla.visible = abierta;
  panelEstaciones.malla.visible = !abierta;
  desafio.tPintado = -9; // se pinta en el próximo cuadro
}
function abrirDesafios() {
  pararRecorrido();
  cerrarPreguntas();
  if (desafio.pantalla === 'cerrado') desafio.pantalla = 'lista';
  mostrarPlacaDesafios();
  // desde lejos (el atril) se salta frente a la mesa; ya en la mesa, en la PC, la mirada va a la placa
  (renderer.xr.isPresenting ? renderer.xr.getCamera() : camara).getWorldPosition(tmp);
  if (Math.hypot(tmp.x - INICIO.pos.x, tmp.z - INICIO.pos.z) > 1.6) saltarA('desafios');
  else mirarPC(vistaPlaca());
}
function cerrarDesafios() {
  abandonarDesafio();
  desafio.pantalla = 'cerrado';
  mostrarPlacaDesafios();
  mirarPC(null);
}
/** una corrida nueva del nivel elegido: otro día, otra batería, otra sorpresa, otro orden de piezas */
const nuevaCorrida = () => {
  const nivel = desafio.des.niveles[desafio.nivel].id;
  // LA REPARACIÓN se mide distinto en el casco (hay que caminar con cada pieza del banco al motor) que con el mouse
  if (desafio.des.id === 'reparacion') return crearReparacion(nivel, azarDesafio, {ideal: renderer.xr.isPresenting ? 75 : 30});
  if (desafio.des.id === 'armado') return crearArmado(nivel, azarDesafio, {ideal: nivel === 'funcion' ? 28 : 18});
  return crearArranque(nivel, azarDesafio, forzarDesafio);
};
function elegirNivel(i) {
  if (enDesafio() || !desafio.des.niveles || !desafio.des.niveles[i] || !nivelAbierto(marcasDesafios, desafio.des, i)) return false;
  desafio.nivel = i;
  desafio.corrida = nuevaCorrida(); // se crea acá: las instrucciones dicen cómo viene
  desafio.pantalla = 'instrucciones';
  mirarPC(vistaPlaca());
  return true;
}
/** la pieza que se lleva vuelve a su bandeja, sin contar nada */
function devolverPieza() {
  const p = ubicar.pieza;
  if (!p) return;
  ubicar.pieza = null;
  ubicar.mano = null;
  p.position.copy(p.userData.casa);
  p.quaternion.identity();
}
/** LA REPARACIÓN empieza con el motor a tamaño real y sin ninguna pieza montada */
function prepararBanco(corrida) {
  devolverPieza();
  for (const [k, copia] of Object.entries(ubicar.puestas)) {
    eng.root.remove(copia);
    delete ubicar.puestas[k];
  }
  Object.assign(ubicar, {marcaHasta: 0, sinAyuda: corrida.sinAyuda});
  ponerPresentacion('real');
}
function soltarBanco() {
  ubicar.sinAyuda = false;
  devolverPieza();
}
// ARMAR EL MOTOR: qué secciones del motor cruza un rayo, la de adelante primero. El holograma es transparente y está cortado al
// medio: valen todas las que el rayo cruza del lado que se ve (lo cortado no se dibuja, así que no cuenta)
const mInvRaiz = new THREE.Matrix4();
const vEnRaiz = new THREE.Vector3();
function estacionesApuntadas(r) {
  const secciones = [];
  if (!holo) return secciones;
  eng.root.updateWorldMatrix(true, false);
  mInvRaiz.copy(eng.root.matrixWorld).invert();
  const porArriba = estacion === 7; // el corte del escape es por arriba (como en avanzar)
  for (const h of r.intersectObjects(holo.cuerpos.map((c) => c.malla), false)) {
    if (corte) {
      vEnRaiz.copy(h.point).applyMatrix4(mInvRaiz);
      if ((porArriba ? vEnRaiz.y : vEnRaiz.x) > 0) continue; // del lado cortado
    }
    const rango = h.object.userData.rangos?.find((x) => h.faceIndex >= x.desde && h.faceIndex < x.hasta);
    const n = rango ? rango.malla.userData.tag : 0;
    if (n >= 1 && n <= 7 && !secciones.includes(n)) secciones.push(n);
  }
  return secciones;
}
/** el alumno señaló algo con el rayo o con el mouse: si está armando el motor, cuenta. Devuelve true si el desafío se hizo cargo */
function senalarDesafio(r) {
  const c = desafio.corrida;
  if (!c || c.tipo !== 'armado' || desafio.pantalla !== 'corriendo') return false;
  const q = c.senalar(estacionesApuntadas(r));
  if (q === 'nada') return false;
  if (q === 'acierto') {
    SONIDO.acierto();
    vibrar(0.5, 80);
  } else {
    SONIDO_DESAFIO.error();
    vibrar(0.8, 150);
  }
  return true;
}
/** las secciones que van encendidas, como máscara para el holograma (−1 = todas, lo normal) */
function mascaraDesafio() {
  const c = desafio.corrida;
  if (!c || c.tipo !== 'armado' || !enDesafio()) return -1;
  return c.encendidas.reduce((suma, n) => suma + 2 ** n, 0);
}
/** ¿se puede tomar esa pieza del banco? En LA REPARACIÓN, sólo la que pide el marcador: otra es un error y se queda en su bandeja */
function piezaPermitida(clave) {
  const c = desafio.corrida;
  if (!c || c.tipo !== 'reparacion' || !enDesafio()) return true;
  if (desafio.pantalla === 'cuenta') return false; // todavía no
  if (c.tomar(clave)) {
    mirarPC(vistaMotor());
    return true;
  }
  SONIDO_DESAFIO.error();
  vibrar(0.8, 150);
  return false;
}
/** el alumno dejó una pieza: 'acierto' (montada), 'error' (en otro lugar del motor) o 'lejos' */
function piezaSoltada(clave, resultado) {
  const c = desafio.corrida;
  if (!c || c.tipo !== 'reparacion' || desafio.pantalla !== 'corriendo') return;
  c.soltar(clave, resultado);
  if (resultado === 'acierto') vibrar(0.5, 80);
  else if (resultado === 'error') vibrar(0.8, 150);
  if (!c.estado.fin) mirarPC(vistaBanco());
}
/** deja todo listo y larga la cuenta: 3, 2, 1, ¡YA! */
function empezarDesafio() {
  if (!desafio.corrida || desafio.corrida.estado.fin) desafio.corrida = nuevaCorrida();
  const c = desafio.corrida;
  pararRecorrido();
  cerrarPreguntas();
  estacion = 0; // el motor entero
  desdeEstacion = reloj;
  apagar();
  // el arranque: las palancas llegan desordenadas; la reparación: el motor queda parado
  Object.assign(inp, c.tipo === 'arranque' ? c.palancas : {pla: 0, cl: 0}, {fault: 'none', start: false});
  if (c.tipo === 'reparacion') prepararBanco(c);
  if (c.tipo === 'armado') {
    // el motor a tamaño real, cortado al medio (se ve por dentro) y en penumbra
    ponerPresentacion('real');
    corte = true;
  }
  autoCL = false;
  camino.enCurso = false;
  Object.assign(desafio, {pantalla: 'cuenta', cuenta: 3, tCuenta: 0, resultado: null, record: false, hechos: 0, aviso: null});
  SONIDO_DESAFIO.cuenta();
  mirarPC(c.tipo === 'arranque' ? vistaJuego() : c.tipo === 'reparacion' ? vistaBanco() : vistaMotorYMarcador());
}
/** el motor deja de ser del desafío: sin falla, sin las condiciones del día; parar = además se corta (queda parado) */
function soltarMotorDesafio(parar) {
  inp.fault = 'none';
  for (const k of ['crank', 'ngCrank', 'calor', 'pico']) delete inp[k];
  if (parar) {
    inp.cl = 0;
    s.startOn = false;
  }
}
/** se terminó la corrida: se anota, se guarda y sale el resultado */
function terminarDesafio(r) {
  const d = desafio;
  if (d.corrida.tipo === 'arranque') {
    soltarMotorDesafio(r.tipo !== 'ralenti'); // con el arranque logrado el motor queda en ralentí; si no, se para
    if (r.tipo === 'ralenti') camino.arranco = true; // un arranque a mano vale por el «arranque normal» del curso
  } else if (d.corrida.tipo === 'reparacion') soltarBanco();
  else if (r.tipo === 'armado') arrancar(); // con todas las secciones encendidas, el motor arranca (solo: es el premio)
  d.resultado = r;
  d.tFin = reloj;
  d.record = anotarResultado(marcasDesafios, d.des.id, d.des.niveles[d.nivel].id, r).record;
  guardarDesafios(marcasDesafios, claveDesafios);
  d.pantalla = 'resultado';
  if (r.estrellas) SONIDO_DESAFIO.bien(r.estrellas);
  else SONIDO_DESAFIO.mal();
  vibrar(r.estrellas ? 0.5 : 1, r.estrellas ? 120 : 350);
  // la mirada de la PC vuelve a la placa; después de armar el motor, recién a los 3 s: primero se lo ve arrancar
  if (r.tipo === 'armado') d.tMirar = reloj + 3;
  else mirarPC(vistaPlaca());
}
/** deja la corrida a medias: vuelve a las instrucciones; no cuenta como intento */
function abandonarDesafio() {
  if (!enDesafio()) return;
  const c = desafio.corrida;
  c.abandonar();
  if (c.tipo === 'arranque') soltarMotorDesafio(true);
  else if (c.tipo === 'reparacion') soltarBanco();
  desafio.corrida = nuevaCorrida();
  desafio.pantalla = 'instrucciones';
  mirarPC(vistaPlaca());
}
function avisarDesafio(texto) {
  desafio.aviso = {texto, hasta: reloj + 3};
  SONIDO_DESAFIO.error();
  vibrar(0.8, 150);
}
/** el aviso que hay que mostrar ahora (del taller o de la corrida), o null */
function avisoDesafio() {
  const d = desafio;
  if (d.aviso && reloj < d.aviso.hasta) return d.aviso.texto;
  const a = d.corrida && d.corrida.estado.aviso;
  return a && d.corrida.estado.t - a.t < (d.corrida.tipo === 'arranque' ? 3.5 : 2) ? a.texto : null; // (más corto donde se juega rápido)
}
/** los botones de la mesa (y las teclas Enter y R). Con un desafío abierto, el verde es del desafío */
function apretarBoton(id) {
  const b = botones3D[id];
  if (b) b.hasta = reloj + 0.18;
  if (botonEnDesafio(id)) return;
  if (id === 'btnARRANCAR') arrancar();
  else aRalenti();
}
function botonEnDesafio(id) {
  const d = desafio;
  const verde = id === 'btnARRANCAR';
  if (d.pantalla === 'cuenta') return true; // todavía no
  if (d.pantalla === 'corriendo') {
    if (d.corrida.tipo !== 'arranque') avisarDesafio('EN ESTE DESAFÍO EL MOTOR QUEDA PARADO');
    else if (!verde) avisarDesafio('EN EL DESAFÍO SE ARRANCA A MANO');
    else if (reloj - d.tVerde > 0.6) {
      // (un segundo toque pegado al primero no cuenta: un doble clic cortaría el arrancador recién enganchado)
      d.tVerde = reloj;
      const errores = d.corrida.estado.errores;
      const q = d.corrida.arrancador(s, inp);
      if (d.corrida.estado.errores > errores) {
        SONIDO_DESAFIO.error();
        vibrar(0.8, 150);
      } else if (q !== 'no') vibrar(0.4, 60);
    }
    return true;
  }
  if (verde && d.pantalla === 'instrucciones') {
    empezarDesafio();
    return true;
  }
  if (verde && d.pantalla === 'resultado') {
    if (reloj - d.tFin > 1.2) empezarDesafio(); // (no en seguida: que un toque de más al final no largue otra corrida)
    return true;
  }
  return false;
}
/** cada cuadro: la cuenta regresiva, y lo de cada desafío mientras corre */
function pasoDesafio(dt) {
  const d = desafio;
  if (d.pantalla === 'cuenta') {
    if (d.corrida.tipo === 'arranque') Object.assign(inp, d.corrida.palancas, {start: false}); // hasta el «YA» las palancas quedan como llegaron
    d.tCuenta += dt;
    const c = Math.max(0, 3 - Math.floor(d.tCuenta));
    if (c !== d.cuenta) {
      d.cuenta = c;
      if (c > 0) SONIDO_DESAFIO.cuenta();
    }
    if (d.tCuenta >= 3) {
      d.pantalla = 'corriendo';
      d.tVerde = -9;
      SONIDO_DESAFIO.ya();
      vibrar(0.7, 120);
    }
  } else if (d.pantalla === 'corriendo' && d.corrida.tipo === 'arranque') {
    // los sonidos: un toque por paso cumplido y el pitido de la ITT en ámbar (el reloj lo lleva el bucle del motor)
    const hechos = d.corrida.pasos(s, inp).filter((p) => p.hecho).length;
    if (hechos > d.hechos) SONIDO_DESAFIO.paso();
    d.hechos = hechos;
    if (s.lit && s.itt >= LIMITES.ittAmbar && reloj - d.tAmbar > 0.45) {
      d.tAmbar = reloj;
      SONIDO_DESAFIO.ambar();
      vibrar(0.3, 50);
    }
  } else if (d.pantalla === 'corriendo') {
    const fin = d.corrida.paso(dt);
    if (fin) terminarDesafio(fin);
  } else if (d.tMirar && reloj >= d.tMirar) {
    d.tMirar = 0;
    if (d.pantalla === 'resultado') mirarPC(vistaPlaca());
  }
}
/** lo que pinta la placa de los desafíos */
function estadoPlacaDesafio(hover) {
  const d = desafio;
  return {
    pantalla: d.pantalla,
    hover,
    marcas: marcasDesafios,
    des: d.des,
    nivel: d.nivel,
    caja: d.corrida ? d.corrida.caja : null,
    enVR: renderer.xr.isPresenting,
    cuenta: d.cuenta,
    pasos: d.corrida ? d.corrida.pasos(s, inp) : [],
    resultado: d.resultado,
    record: d.record,
    haySiguiente: !!d.des.niveles && d.nivel + 1 < d.des.niveles.length && nivelAbierto(marcasDesafios, d.des, d.nivel + 1),
  };
}
/** lo que dice el MARCADOR (el cartel de arriba del motor) mientras hay un desafío abierto, o null */
function cartelDesafio() {
  const d = desafio;
  if (d.pantalla === 'cerrado') return null;
  if (d.pantalla === 'lista') return {titulo: 'DESAFÍOS', texto: 'Elegí un desafío en la placa de la izquierda.'};
  if (d.pantalla === 'niveles' || !d.corrida) return {titulo: `DESAFÍOS · ${d.des.titulo}`, texto: 'Elegí un nivel en la placa de la izquierda.'};
  const c = d.corrida;
  const n = d.des.niveles[d.nivel];
  const titulo = `${d.des.titulo} · NIVEL ${d.nivel + 1} · ${n.titulo}${c.caja.rojo ? ` · ${c.caja.grande}` : ''}`;
  if (d.pantalla === 'instrucciones') return {titulo, texto: 'Leé la placa de la izquierda y tocá EMPEZAR.', pie: 'TAMBIÉN EMPIEZA CON EL BOTÓN VERDE DE LA MESA'};
  if (d.pantalla === 'cuenta') return {titulo, texto: d.des.cuenta[0], reloj: String(d.cuenta)};
  if (d.pantalla === 'corriendo') {
    const aviso = avisoDesafio();
    if (c.tipo !== 'arranque') {
      const e = c.estado;
      const bien = e.bien && e.t - e.bien.t < 1.3 ? e.bien.texto : null;
      return {titulo, texto: aviso || bien || c.consigna(), reloj: comaD(e.t), color: aviso ? 'rojo' : bien ? 'verde' : null};
    }
    const ambar = s.lit && s.itt >= LIMITES.ittAmbar;
    const pasos = c.pasos(s, inp);
    const i = pasos.findIndex((p) => !p.hecho);
    return {titulo, texto: aviso || (ambar ? 'ITT EN ÁMBAR' : i < 0 ? '' : `${i + 1} · ${pasos[i].texto}`), reloj: comaD(c.estado.t), color: aviso ? 'rojo' : ambar ? 'ambar' : null};
  }
  const r = d.resultado;
  return {titulo, texto: r.titulo, estrellas: r.estrellas, color: r.estrellas ? 'verde' : 'rojo', pie: `${r.marca === null ? '' : `${comaD(r.marca)} ${r.unidad} · `}BOTÓN VERDE: OTRA VEZ · EL DETALLE, EN LA PLACA DE LA IZQUIERDA`};
}
/** el HUD de la PC con la placa de los desafíos abierta: corto, y en plena corrida repite lo que dice el marcador (el reloj en
 * grande y lo que sigue), que en una ventana angosta queda fuera de la vista */
function hudDesafio() {
  const d = desafio;
  const v = `<span style="opacity:.7">v${VERSION}</span>`;
  // leyendo la placa, sólo las teclas (lo demás lo dice la placa)
  if (d.pantalla === 'lista' || d.pantalla === 'niveles' || !d.corrida) return `<b>DESAFÍOS</b> ${v}<br>J: salir`;
  const n = d.des.niveles[d.nivel];
  if (d.pantalla === 'instrucciones') return '<b>Enter</b>: empezar<br><b>J</b>: salir';
  if (d.pantalla === 'resultado') return '<b>Enter</b>: otra vez<br><b>J</b>: salir';
  const mc = cartelDesafio();
  const color = mc.color === 'rojo' ? '#ff8f9b' : mc.color === 'ambar' ? '#ffcf4a' : mc.color === 'verde' ? '#7fe0a3' : '#c8e63a';
  const marcador = `<b>${d.des.titulo} · NIVEL ${d.nivel + 1} · ${n.titulo}</b><br><span style="font-size:30px;font-weight:bold;color:#fff">${mc.reloj}${d.pantalla === 'corriendo' ? ' s' : ''}</span> &nbsp;<span style="font-size:16px;font-weight:bold;color:${color}">${mc.texto}</span>`;
  if (d.corrida.tipo === 'reparacion') return marcador + (verAyuda && d.pantalla === 'cuenta' ? '<div id="ayuda">Clic en la pieza, en el banco; después, clic en su lugar, en el motor. La vista va sola de uno a otro (también se puede caminar: WASD).</div>' : '');
  if (d.corrida.tipo === 'armado') return marcador + (verAyuda && d.pantalla === 'cuenta' ? '<div id="ayuda">Clic sobre cada sección, en el motor. Está cortado al medio: se ve por dentro.</div>' : '');
  const r = readout(s);
  return (
    `${marcador}<br>` +
    `Ng <b>${r.ng.toFixed(1)}</b> % · ITT <b>${r.itt.toFixed(0)}</b> °C${s.startOn ? ' · <b>ARRANCADOR</b>' : ''}<br>POTENCIA ${Math.round(inp.pla * 100)} % · CONDICIÓN ${CL_NAMES[inp.cl]}` +
    (verAyuda ? '<div id="ayuda">Teclas: ↓ potencia atrás · C condición · Enter arrancador (otra vez: lo corta). Mouse: arrastrar la palanca gris, clic en la roja y en el botón verde.</div>' : '')
  );
}
function accionDesafio(id) {
  const d = desafio;
  if (id === 'des_abandonar') abandonarDesafio();
  else if (enDesafio()) return;
  else if (id === 'des_salir') cerrarDesafios();
  else if (id.startsWith('des_d_')) {
    const des = DESAFIOS[+id.slice(6)];
    if (des && !des.proximamente) Object.assign(d, {des, nivel: 0, corrida: null, pantalla: 'niveles'});
  } else if (id.startsWith('des_n_')) elegirNivel(+id.slice(6));
  else if (id === 'des_empezar' || id === 'des_otra') empezarDesafio();
  else if (id === 'des_volver') d.pantalla = 'niveles';
  else if (id === 'des_lista') d.pantalla = 'lista';
  else if (id === 'des_sig') elegirNivel(d.nivel + 1);
}

// ------------------------------------------------------------ las palancas 3D ↔ las entradas del motor
// controles.js: adelante (−z) = ángulo negativo, de −0,9 (adelante) a 0,15 (atrás). POTENCIA: atrás = ralentí, adelante = máxima.
// HÉLICE: adelante = máx. RPM, atrás = bandera. CONDICIÓN: tres muescas (corte atrás · ralentí bajo · ralentí alto adelante).
const LEV = {levPLA: 'pla', levPROP: 'prop', levCL: 'cl'};
const A_MAX = 0.15;
const A_MIN = -0.9;
const MUESCAS = [0.15, -0.375, -0.9];
const angDe = (k, v) => (k === 'cl' ? MUESCAS[v] : A_MAX - v * (A_MAX - A_MIN));
const valorDe = (k, a) => (k === 'cl' ? MUESCAS.reduce((m, x, i) => (Math.abs(a - x) < Math.abs(a - MUESCAS[m]) ? i : m), 0) : clamp((A_MAX - a) / (A_MAX - A_MIN), 0, 1));
let palancaMouse = null; // la palanca que se arrastra con el mouse (PC)
function sincronizarPalancas(dt) {
  if (!controles) return;
  for (const p of controles.palancas) {
    const k = LEV[p.nombre];
    if (!k) continue;
    if (p.agarre || p === palancaMouse) {
      const v = valorDe(k, p.ang);
      if (k === 'cl') {
        if (v !== inp.cl) {
          inp.cl = v;
          autoCL = false;
        }
      } else inp[k] = v;
    } else {
      const obj = angDe(k, inp[k]);
      if (Math.abs(p.ang - obj) > 1e-4) {
        p.ang += (obj - p.ang) * Math.min(1, dt * 14 || 1);
        controles._aplicarPalanca(p);
      }
    }
  }
}

// ------------------------------------------------------------ apuntar y accionar: paneles, botones de la mesa, palancas
const rayo = new THREE.Raycaster();
const m4 = new THREE.Matrix4();
function rayoDesdeControl(c) {
  m4.identity().extractRotation(c.matrixWorld);
  rayo.ray.origin.setFromMatrixPosition(c.matrixWorld);
  rayo.ray.direction.set(0, 0, -1).applyMatrix4(m4);
  rayo.far = 6;
  return rayo;
}
function rayoDesdeMouse(e) {
  const r = renderer.domElement.getBoundingClientRect();
  rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camara);
  rayo.far = 20;
  return rayo;
}
/** lo primero que toca el rayo: {tipo: 'panel'|'boton'|'palanca', id, distancia, palanca?} */
function apuntado(r) {
  let mejor = null;
  const tomar = (h) => {
    if (h && (!mejor || h.distancia < mejor.distancia)) mejor = h;
  };
  for (const p of paneles) {
    const h = p.impacto(r);
    if (h) tomar({tipo: 'panel', id: h.id, distancia: h.distancia, panel: p, u: h.u, v: h.v});
  }
  for (const [nombre, b] of Object.entries(botones3D)) {
    const h = r.intersectObject(b.malla, false)[0];
    if (h) tomar({tipo: 'boton', id: nombre, distancia: h.distance});
  }
  if (controles) {
    const h = controles.impacto(r);
    if (h) {
      const p = controles.palancas.find((x) => x.malla === h.object);
      if (p) tomar({tipo: 'palanca', id: p.nombre, distancia: h.distance, palanca: p});
    }
  }
  return mejor;
}
function accionar(a) {
  if (!a || !a.id) return false;
  if (recorrido.activo && a.id !== 'v_recorrido') pararRecorrido(); // cualquier toque del alumno toma el control
  if (a.tipo === 'panel' && a.id.startsWith('q_')) {
    const cerro = preguntas.tocar(a.id) === 'cerrar';
    if (cerro) cerrarPreguntas();
    const e = preguntas.estado;
    if (e.pregunta >= QUIZ.length) camino.preguntas = Math.max(camino.preguntas ?? 0, e.puntaje);
    if (cerro) avisarCursoCompleto(); // si con las preguntas del motor quedó hecho todo el curso, sale el resumen
  } else if (a.tipo === 'panel' && a.id.startsWith('f_')) {
    if (enDesafio()) avisarDesafio('EN EL DESAFÍO LAS FALLAS NO SE ELIGEN');
    else ponerFalla(a.id.slice(2));
  }
  else if (a.tipo === 'panel' && /^st\d$/.test(a.id)) ponerEstacion(+a.id.slice(2));
  else if (a.id === 'v_corte') corte = true;
  else if (a.id === 'v_completo') corte = false;
  else if (a.id === 'v_flujo') flujo = flujo ? 0 : 1;
  else if (a.id === 'v_recorrido') recorrido.activo ? pararRecorrido() : iniciarRecorrido();
  else if (a.id === 'v_preguntas') preguntasAbiertas ? cerrarPreguntas() : abrirPreguntas();
  else if (a.id === 'v_mesa' || a.id === 'v_real') ponerPresentacion(a.id === 'v_real' ? 'real' : 'mesa');
  else if (a.id === 'desafios' || a.id === 'v_desafios') abrirDesafios();
  else if (a.id.startsWith('des_')) accionDesafio(a.id);
  else if (a.id === 'recorrer') saltarAPunto(primerPendiente()); // el curso sigue por la primera lección que no está hecha
  else if (a.id === 'ir_at802') saltarAPunto(0);
  else if (a.id === 'fam_avance' || a.id === 'resumen') resumenAbierto ? cerrarResumen() : abrirResumen();
  else if (a.id === 'res_cerrar') cerrarResumen();
  else if (a.id === 'res_borrar') resumenConfirmar = true;
  else if (a.id === 'res_borrar_no') resumenConfirmar = false;
  else if (a.id === 'res_borrar_si') {
    reiniciarCurso();
    resumenConfirmar = false;
  } else if (a.id.startsWith('res_ir_')) {
    cerrarResumen();
    saltarAPunto(+a.id.slice(7));
  }
  else if (a.id === 'fam_sig') saltarAPunto((fam.activo + 1) % PUNTOS_AVION.length);
  else if (a.id === 'fam_motor') saltarA('mesa');
  else if (a.id === 'fam_holo') alternarPieza(PUNTOS_AVION[fam.activo].clave);
  else if (a.id === 'pieza_cerrar') {
    cerrarPieza();
    avisarCursoCompleto(); // si con esa lección quedó hecho todo el curso, sale el resumen
  }
  else if (a.id.startsWith('lec_')) accionLeccion(a.id, a.u);
  else if (a.id === 'pieza_hojas') {
    if (piezaAbierta && piezaAbierta.tieneMoviles) piezaAbierta.abrir(!piezaAbierta.abierta);
  }
  else if (a.id === 'modo_mecanico') {
    // sin publicar hasta la validación de AAXOD (decisión 3b): sólo con ?mecanico=1 y en local (MECANICO); si no, el botón se ve apagado
    if (MECANICO) {
      iniciarMecanico();
      saltarA('mesa');
    }
    return true;
  }
  else if (a.id.startsWith('ir_')) saltarA(a.id.slice(3));
  else if (a.tipo === 'boton') apretarBoton(a.id);
  else if (a.tipo === 'palanca' && a.id === 'levCL') {
    // un toque en la condición la pasa a la muesca siguiente (en VR se agarra con el grip); en un desafío va de corte a ralentí
    // bajo y vuelve: cortar el combustible tiene que ser un solo toque
    inp.cl = desafio.pantalla === 'corriendo' ? (inp.cl ? 0 : 1) : (inp.cl + 1) % 3;
    autoCL = false;
  } else return false;
  return true;
}

// ------------------------------------------------------------ teclado y mouse (PC)
const teclas = {};
const AYUDA = 'WASD caminar · arrastrar = mirar · arrastrar una palanca = moverla · clic en botones y paneles · rueda = tamaño del holograma · Shift + arrastrar = girarlo · ↑↓ potencia · ←→ hélice · C condición · Enter arrancar · R a ralentí · G falla siguiente · 1–8 estación (0 todas) · K corte · L flujo · T recorrido · P preguntas · E tamaño real · M a la mesa · J desafíos · H ayuda';
let verAyuda = true;
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  teclas[k] = true;
  if (k === 'j') return desafio.pantalla === 'cerrado' ? abrirDesafios() : cerrarDesafios();
  if (enDesafio() && (k === 't' || k === 'p')) return; // en plena corrida, ni el recorrido ni las preguntas
  if (k === 't') return recorrido.activo ? pararRecorrido() : iniciarRecorrido();
  if (k === 'p') return preguntasAbiertas ? cerrarPreguntas() : abrirPreguntas();
  if (k === 'm') return ponerPresentacion('mesa');
  if (k === 'e') return ponerPresentacion('real');
  if (recorrido.activo && ['c', 'enter', 'r', 'g', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) pararRecorrido();
  if (k === 'c') {
    inp.cl = desafio.pantalla === 'corriendo' ? (inp.cl ? 0 : 1) : (inp.cl + 1) % 3; // en un desafío: corte ↔ ralentí bajo
    autoCL = false;
  } else if (k === 'enter') apretarBoton('btnARRANCAR');
  else if (k === 'r') apretarBoton('btnRALENTI');
  else if (k === 'g') {
    if (enDesafio()) avisarDesafio('EN EL DESAFÍO LAS FALLAS NO SE ELIGEN');
    else ponerFalla(FAULT_KEYS[(FAULT_KEYS.indexOf(inp.fault) + 1) % FAULT_KEYS.length]);
  }
  else if (k >= '1' && k <= '8') ponerEstacion(+k);
  else if (k === '0') {
    estacion = 0;
    desdeEstacion = reloj;
  } else if (k === 'k') corte = !corte;
  else if (k === 'l') flujo = flujo ? 0 : 1;
  else if (k === 'h') verAyuda = !verAyuda;
  else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => {
  teclas[e.key.toLowerCase()] = false;
});
let arrastre = null;
let hoverPC = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  ultimoMouse = e;
  if (clicPieza(e)) return; // tomar o dejar una pieza del banco (T8)
  const a = apuntado(rayoDesdeMouse(e));
  // arrastrar SOBRE la pieza abierta la gira, sin Shift (pedido de Iván, 21/11: «parece que están un poco fijos»); con Shift,
  // desde cualquier lado, como antes
  const sobrePieza = !(a && a.id) && rayoTocaPieza(rayo);
  arrastre = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, a, girarHolo: sobrePieza || (e.shiftKey && (!enCapo || !!piezaAbierta))};
  // la palanca de la lección se arrastra: desde que se aprieta sobre ella, sigue al mouse
  if (a && a.id && a.id.startsWith('lec_p_')) arrastre.palancaLeccion = ponerPalancaLeccion(a.u, a.id.slice(6)) ? a.id : null;
  if (a && a.tipo === 'palanca' && a.id !== 'levCL') {
    palancaMouse = a.palanca;
    arrastre.ang0 = a.palanca.ang;
    pararRecorrido();
  }
  if (e.shiftKey && !enCapo) {
    poseManual = true;
    pararRecorrido();
  }
  renderer.domElement.setPointerCapture(e.pointerId);
});
// la rueda cambia el tamaño del holograma (de 0,2 a 1:1 del real, como las dos manos en VR)
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (piezaAbierta) {
      const g = piezaAbierta.grupo;
      piezaTocada = reloj;
      g.scale.setScalar(clamp(g.scale.x * Math.exp(-e.deltaY * 0.0012), 0.3 * piezaAbierta.escala0, 3 * piezaAbierta.escala0));
      return;
    }
    if (enCapo) return; // dentro del capó no se toca
    poseManual = true;
    pararRecorrido();
    pose.escala = clamp(pose.escala * Math.exp(-e.deltaY * 0.0012), ESCALA_MIN / (ESCALA_HOLO * PRES().k), ESCALA_MAX / (ESCALA_HOLO * PRES().k)); // del 20 % al doble del tamaño real
    aplicarPose();
  },
  {passive: false},
);
renderer.domElement.addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting) return;
  ultimoMouse = e;
  if (!arrastre) {
    const a = apuntado(rayoDesdeMouse(e));
    hoverPC = a && a.tipo === 'panel' ? a.id : null;
    const m = marcaBajoElRayo(rayo, !!a);
    marcaPC = m ? m.i : -1;
    renderer.domElement.style.cursor = (a && a.id) || m ? 'pointer' : rayoTocaPieza(rayo) ? 'grab' : 'default';
    return;
  }
  if (arrastre.palancaLeccion) {
    const a = apuntado(rayoDesdeMouse(e));
    if (a && a.id === arrastre.palancaLeccion) ponerPalancaLeccion(a.u, a.id.slice(6)); /* sólo la que se agarró */
    return;
  }
  if (palancaMouse) {
    palancaMouse.ang = clamp(arrastre.ang0 + (e.clientY - arrastre.y0) * 0.006, A_MIN, A_MAX); // arrastrar hacia arriba = adelante
    controles._aplicarPalanca(palancaMouse);
    return;
  }
  if (arrastre.girarHolo && piezaAbierta) {
    // la pieza abierta: a los costados gira sobre la vertical; arriba y abajo, sobre el eje que va de izquierda a derecha de la cámara
    const g = piezaAbierta.grupo;
    piezaTocada = reloj;
    g.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), (e.clientX - arrastre.x) * 0.008);
    camara.matrixWorld.extractBasis(tmp, tmp2, new THREE.Vector3());
    g.rotateOnWorldAxis(tmp.setY(0).normalize(), (e.clientY - arrastre.y) * 0.006);
    arrastre.x = e.clientX;
    arrastre.y = e.clientY;
    return;
  }
  if (arrastre.girarHolo) {
    pose.yaw += (e.clientX - arrastre.x) * 0.008;
    pose.pitch = clamp(pose.pitch + (e.clientY - arrastre.y) * 0.006, -1.2, 1.2);
    aplicarPose();
    arrastre.x = e.clientX;
    arrastre.y = e.clientY;
    return;
  }
  miraPC = null; // el alumno mira adonde quiere
  zoomPC = 1;
  yaw -= (e.clientX - arrastre.x) * 0.0045;
  pitch = clamp(pitch - (e.clientY - arrastre.y) * 0.0045, -1.45, 1.45);
  arrastre.x = e.clientX;
  arrastre.y = e.clientY;
});
const soltar = (e) => {
  if (arrastre && !palancaMouse && e && Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) < 5) {
    if (arrastre.a && arrastre.a.id) accionar(arrastre.a);
    else if (senalarDesafio(rayoDesdeMouse(e))) {
      /* armando el motor: el clic señaló una sección */
    } else if (!tocarMarca(rayoDesdeMouse(e), !!arrastre.a)) intentarIdentificar(rayoDesdeMouse(e));
  }
  arrastre = null;
  palancaMouse = null;
};
renderer.domElement.addEventListener('pointerup', soltar);
renderer.domElement.addEventListener('pointercancel', () => soltar(null));
addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
});

/** caminar sin salir de la sala ni meterse en la mesa */
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
function limitar(p) {
  if (hangar) {
    // adentro de la nave (con medio metro a las paredes) o afuera, en la plataforma; el frente se cruza sólo por el portón abierto
    const zPorton = DESPLAZAR_HANGAR;
    if (p.z < zPorton) {
      p.x = clamp(p.x, -19.5, 19.5);
      p.z = Math.max(p.z, DESPLAZAR_HANGAR - 59.5);
      if (p.z > zPorton - 0.5 && Math.abs(p.x) > 5.6) p.z = zPorton - 0.5;
    } else {
      p.x = clamp(p.x, -45, 45);
      p.z = Math.min(p.z, zPorton + 40);
      if (p.z < zPorton + 1.2 && Math.abs(p.x) > 5.6) p.z = zPorton + 1.2;
    }
  } else {
    p.x = clamp(p.x, -6.6, 6.6);
    p.z = clamp(p.z, -6.6, 6.6);
  }
  // la mesa y los muebles: se sale del rectángulo (con 25 cm de cuerpo) por el lado más cercano
  const mx = MESA.ancho / 2;
  const mz = MESA.fondo / 2;
  for (const [x0, x1, z0, z1] of [[-mx, mx, -mz, mz], ...choquesMuebles]) {
    const a = x0 - 0.25;
    const b = x1 + 0.25;
    const c = z0 - 0.25;
    const d = z1 + 0.25;
    if (p.x <= a || p.x >= b || p.z <= c || p.z >= d) continue;
    const salidas = [p.x - a, b - p.x, p.z - c, d - p.z];
    const i = salidas.indexOf(Math.min(...salidas));
    if (i === 0) p.x = a;
    else if (i === 1) p.x = b;
    else if (i === 2) p.z = c;
    else p.z = d;
  }
}
const antesDeCaminar = new THREE.Vector3();
const cabezaAlCaminar = new THREE.Vector3();
function caminar(dt, ejeX, ejeY) {
  if (!ejeX && !ejeY) return;
  camara.getWorldDirection(tmp);
  tmp.y = 0;
  tmp.normalize();
  tmp2.set(-tmp.z, 0, tmp.x);
  // Los choques se miran donde está la CABEZA, no en el origen del jugador. En el casco la cabeza se aparta de ese origen todo lo
  // que el alumno se movió en su habitación (medio metro es común): con el origen como cuerpo, la pared «estaba» corrida y la puerta
  // de la oficina, que deja pasar por medio metro, no se podía embocar («una vez que entrás a la oficina no salís más», Iván,
  // 30/11). En la PC la cabeza está sobre el origen: da lo mismo que antes
  camara.getWorldPosition(cabezaAlCaminar).setY(0);
  antesDeCaminar.copy(cabezaAlCaminar);
  cabezaAlCaminar.addScaledVector(tmp, -ejeY * 1.5 * dt).addScaledVector(tmp2, ejeX * 1.5 * dt);
  limitar(cabezaAlCaminar);
  // el avión: si el paso entra en una celda ocupada, se desliza por el eje que quede libre o no se mueve (si ya estaba adentro, por
  // un salto o al entrar en VR, se lo deja salir)
  if (bloqueado(cabezaAlCaminar.x, cabezaAlCaminar.z) && !bloqueado(antesDeCaminar.x, antesDeCaminar.z)) {
    const {x, z} = cabezaAlCaminar;
    if (!bloqueado(x, antesDeCaminar.z)) cabezaAlCaminar.z = antesDeCaminar.z;
    else if (!bloqueado(antesDeCaminar.x, z)) cabezaAlCaminar.x = antesDeCaminar.x;
    else cabezaAlCaminar.copy(antesDeCaminar);
  }
  /* el jugador se corre lo mismo que pudo correrse la cabeza */
  jugador.position.x += cabezaAlCaminar.x - antesDeCaminar.x;
  jugador.position.z += cabezaAlCaminar.z - antesDeCaminar.z;
}
// ------------------------------------------------------------ el AT-802 en su puesto (T6, tramo 1 adelantado)
// juegos/at802.glb: el MISMO avión del simulador y de los otros juegos (juegos/LEEME.md); en este repo se carga de ahí, no se copia.
// Su marco: +x nariz, +y arriba, +z derecha, origen en el piso entre las ruedas principales. En H3 (marco del hangar: x −19…−1,
// z −24…−11) va con la nariz al portón (rotation.y = −π/2) y las ruedas principales en (−10; −14,5) [PROVISORIO].
const AT802 = {x: -10, z: -14.5, v: '20261115a'};
let avionAT = null;
let marcoAvion = null; // el objeto cuyo marco local es el del avión (+x nariz, +y arriba, +z derecha)
const modelosPiezas = {}; // los modelos propios de las piezas que el avión no trae con detalle (T12): compuerta y tolva
let fam = null; // la familiarización con el avión (taller/familiarizacion.js)
// el choque con el avión: sus triángulos que bajan de 1,9 m (el ala, la cola, el tren), rasterizados en planta en una grilla de 20 cm
const GRILLA = {paso: 0.2, x0: 0, z0: 0, nx: 0, nz: 0, celdas: null};
function bloqueado(x, z, r = 0.25) {
  if (!GRILLA.celdas) return false;
  const {paso, x0, z0, nx, nz, celdas} = GRILLA;
  for (let i = Math.floor((x - r - x0) / paso); i <= Math.floor((x + r - x0) / paso); i++)
    for (let j = Math.floor((z - r - z0) / paso); j <= Math.floor((z + r - z0) / paso); j++)
      if (i >= 0 && j >= 0 && i < nx && j < nz && celdas[j * nx + i]) return true;
  return false;
}
/** ¿hay algo en ese lugar del piso? Los muebles y la mesa, el avión por debajo de 1,9 m y las paredes de la nave (x, z del mundo) */
function lugarOcupado(x, z, margen = 0.05) {
  if (bloqueado(x, z, margen)) return true;
  const mx = MESA.ancho / 2;
  const mz = MESA.fondo / 2;
  if (Math.abs(x) < mx + margen && Math.abs(z) < mz + margen) return true;
  for (const [x0, x1, z0, z1] of choquesMuebles) if (x > x0 - margen && x < x1 + margen && z > z0 - margen && z < z1 + margen) return true;
  if (!hangar) return Math.abs(x) > 6.9 || Math.abs(z) > 6.9;
  const zPorton = DESPLAZAR_HANGAR;
  if (z < zPorton - 60 + margen) return true; /* la pared del fondo */
  if (z < zPorton && Math.abs(x) > 20 - margen) return true; /* las paredes de los lados */
  return Math.abs(z - zPorton) < 0.3 + margen && Math.abs(x) > 5.6; /* el frente, a los lados del portón */
}
function rasterizarChoque(raiz, alto = 1.9) {
  raiz.updateWorldMatrix(true, true);
  const caja = new THREE.Box3().setFromObject(raiz);
  const {paso} = GRILLA;
  GRILLA.x0 = caja.min.x - paso;
  GRILLA.z0 = caja.min.z - paso;
  GRILLA.nx = Math.ceil((caja.max.x - caja.min.x) / paso) + 2;
  GRILLA.nz = Math.ceil((caja.max.z - caja.min.z) / paso) + 2;
  const celdas = new Uint8Array(GRILLA.nx * GRILLA.nz);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const marcar = (x, z) => {
    const i = Math.floor((x - GRILLA.x0) / paso);
    const j = Math.floor((z - GRILLA.z0) / paso);
    if (i >= 0 && j >= 0 && i < GRILLA.nx && j < GRILLA.nz) celdas[j * GRILLA.nx + i] = 1;
  };
  const lado = (px, pz, p, q) => (q.x - p.x) * (pz - p.z) - (q.z - p.z) * (px - p.x);
  raiz.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const pos = o.geometry.attributes.position;
    const idx = o.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      const ia = idx ? idx.getX(t) : t;
      const ib = idx ? idx.getX(t + 1) : t + 1;
      const ic = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      if (Math.min(a.y, b.y, c.y) > alto) continue;
      marcar(a.x, a.z);
      marcar(b.x, b.z);
      marcar(c.x, c.z);
      const area = lado(c.x, c.z, a, b);
      if (Math.abs(area) < 1e-6) continue;
      for (let x = Math.min(a.x, b.x, c.x); x <= Math.max(a.x, b.x, c.x); x += paso)
        for (let z = Math.min(a.z, b.z, c.z); z <= Math.max(a.z, b.z, c.z); z += paso) {
          const s1 = lado(x, z, a, b) * area;
          const s2 = lado(x, z, b, c) * area;
          const s3 = lado(x, z, c, a) * area;
          if (s1 >= 0 && s2 >= 0 && s3 >= 0) marcar(x, z);
        }
    }
  });
  GRILLA.celdas = celdas;
  return celdas.reduce((s, v) => s + v, 0);
}
if (hangar)
  try {
    const ga = await new GLTFLoader().loadAsync(`./juegos/at802.glb?v=${AT802.v}`);
    avionAT = ga.scene;
    avionAT.name = 'AT-802';
    avionAT.rotation.y = -Math.PI / 2; // la nariz (+x) al portón (+z del hangar)
    avionAT.position.set(AT802.x, 0, AT802.z);
    const preparar = (raiz) =>
      raiz.traverse((o) => {
        if (o.isMesh && o.material.transparent) {
          o.material.depthWrite = false; // como prepararAvion de juegos/at802glb.js
          o.renderOrder = 2;
        }
      });
    preparar(avionAT);
    // T10: de lejos (más de 12 m), el LOD de juegos/ (5 llamadas y 15 k tri en vez de 9 y 71 k; los vidrios oscuros, sin cabina)
    try {
      const gl = await new GLTFLoader().loadAsync(`./juegos/at802-lod.glb?v=${AT802.v}`);
      preparar(gl.scene);
      const lod = new THREE.LOD();
      lod.name = 'AT-802 (LOD)';
      lod.rotation.y = avionAT.rotation.y;
      lod.position.copy(avionAT.position);
      avionAT.rotation.set(0, 0, 0);
      avionAT.position.set(0, 0, 0);
      lod.addLevel(avionAT, 0);
      lod.addLevel(gl.scene, 12);
      hangar.add(lod);
      marcoAvion = lod;
    } catch (e) {
      console.warn('taller: juegos/at802-lod.glb no cargó; queda el avión entero', e);
      hangar.add(avionAT);
      marcoAvion = avionAT;
    }
    AT802.celdas = rasterizarChoque(avionAT);
    // la familiarización (T11): los puntos alrededor del avión, con sus marcas, su tarjeta y los saltos
    fam = crearFamiliarizacion({avion: marcoAvion, leyenda: LEGEND});
    escena.add(fam.grupo);
    paneles.push(fam.tarjeta);
    // el avance guardado en el aparato (T17): el curso sigue donde quedó
    restaurarCurso(leerCurso(claveCurso));
    cursoGuardado = JSON.stringify(estadoCurso());
    // T12: las piezas que el modelo del avión no trae con detalle van en un modelo propio, hecho en el MARCO DEL AVIÓN con las
    // fotos del avión real (herramientas/taller_compuerta.py). Quedan escondidas bajo el marco del avión: sólo son la fuente de
    // su holograma
    for (const [clave, ruta] of [
      ['compuerta', './taller/compuerta.glb'],
      ['tolva', './taller/tolva.glb'],
    ])
      try {
        const gp = await new GLTFLoader().loadAsync(`${ruta}?v=${VERSION}`);
        gp.scene.name = `modelo-${clave}`;
        gp.scene.visible = false;
        marcoAvion.add(gp.scene);
        modelosPiezas[clave] = gp.scene;
      } catch (e) {
        console.warn(`taller: ${ruta} no cargó; esa pieza queda recortada del modelo del avión`, e);
      }
  } catch (e) {
    console.warn('taller: juegos/at802.glb no cargó', e);
  }

// En la PC, «Ir al atril» lleva a la entrada desde cualquier lado (30/11: no había forma de volver sin caminar; en el casco está la
// pausa, con B o Y, que tiene los mismos saltos)
document.getElementById('atril')?.addEventListener('click', (e) => {
  saltarA('partida');
  e.currentTarget.blur(); /* que las teclas sigan yendo al juego */
});
// ------------------------------------------------------------ VR: entrar, joysticks (caminar y girar de a 30°), rayos, grip y gatillo
const botonVR = document.getElementById('vr');
if (navigator.xr)
  navigator.xr
    .isSessionSupported('immersive-vr')
    .then((ok) => (botonVR.hidden = !ok))
    .catch(() => {});
botonVR.addEventListener('click', async () => {
  if (renderer.xr.isPresenting) return renderer.xr.getSession()?.end();
  const ses = await navigator.xr.requestSession('immersive-vr', {optionalFeatures: ['local-floor']});
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(ses);
});
renderer.xr.addEventListener('sessionstart', () => {
  botonVR.textContent = 'Salir de VR';
  jugador.rotation.set(0, yaw, 0); // se entra en VR donde se estaba y mirando para el mismo lado
  audio.iniciar(); // el Quest suspende el audio al entrar en VR: se reanuda acá y en cada gesto
  // pausa si se saca el casco (o si el sistema tapa la escena con su menú)
  const ses = renderer.xr.getSession();
  ses.addEventListener('visibilitychange', () => {
    if (ses.visibilityState !== 'visible' && !panelVR.visible) abrirPausa();
  });
});
function abrirPausa() {
  const botones = [{id: 'seguir', texto: 'Seguir'}, {id: 'ralenti', texto: 'Motor a ralentí'}, {id: 'ir_mesa', texto: 'A la mesa'}, {id: 'ir_partida', texto: 'A la partida'}];
  if (hangar) botones.push({id: 'ir_at802', texto: 'Al AT-802'}, {id: 'ir_cessna', texto: 'Al Cessna'}, {id: 'ir_bancos', texto: 'A los bancos'});
  botones.push({id: 'cabina', texto: 'Volver a la cabina'}, {id: 'salir', texto: 'Salir de VR'});
  panelVR.mostrar(
    {titulo: 'TALLER DE MOTORES · PAUSA', texto: `${LEGEND}\n\nEl motor sigue en el estado en que lo dejaste.\n${resumenCamino()}`, botones},
    (id) => {
      panelVR.ocultar();
      if (id === 'ralenti') aRalenti();
      else if (id === 'ir_at802') saltarAPunto(0);
      else if (id.startsWith('ir_')) saltarA(id.slice(3));
      else if (id === 'cabina') { const s = renderer.xr.getSession(); if (s) s.end().finally(() => { location.href = './'; }); else location.href = './'; }
      else if (id === 'salir') renderer.xr.getSession()?.end();
    },
    renderer.xr.isPresenting ? renderer.xr.getCamera() : camara,
  );
}
renderer.xr.addEventListener('sessionend', () => {
  botonVR.textContent = 'Entrar en VR';
  yaw = jugador.rotation.y;
  jugador.rotation.set(0, 0, 0);
  camara.position.set(0, ALTURA_OJOS, 0);
});

// ------------------------------------------------------------ saltos con fundido (T5): partida, mesa, AT-802, Cessna, bancos, oficina
// Nunca un movimiento forzado de la cámara: fundido a negro, se pone la CABEZA en el destino mirando hacia yaw, y se vuelve. Marco del
// mundo (z del hangar + 45); yaw 0 = mirando hacia el fondo (−z). [PROVISORIO: el AT-802 y el Cessna se afinan con los aviones, T6]
const DESTINOS = {
  partida: {x: 0, z: 39.95, yaw: 0, pitch: -0.52}, // a 0,95 m del atril: el panel entero entre 18° y 42° hacia abajo
  mesa: {x: INICIO.pos.x, z: INICIO.pos.z, yaw: INICIO.yaw, pitch: INICIO.pitch},
  desafios: {x: INICIO.pos.x, z: INICIO.pos.z, yaw: INICIO.yaw, pitch: INICIO.pitch, yawPC: VISTA_PLACA.yaw, pitchPC: VISTA_PLACA.pitch, zoomPC: VISTA_PLACA.zoom}, // la mesa; en la PC, mirando a la placa de los desafíos
  at802: {x: -10, z: 37.5, yaw: 0, pitch: -0.12},
  cessna: {x: 9, z: 35.5, yaw: 0, pitch: -0.12},
  bancos: {x: 10.2, z: -12.4, yaw: 0, pitch: -0.1},
  oficina: {x: -17, z: -10.9, yaw: 0, pitch: -0.05},
};
const fundido = new THREE.Mesh(
  new THREE.SphereGeometry(0.25, 16, 8),
  new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false}),
);
fundido.name = 'fundido';
fundido.renderOrder = 999;
fundido.visible = false;
camara.add(fundido);
let salto = null;
let aparicion = 1; // 0..1: el holograma que se enciende al llegar frente al motor (2,2 s)
const eSalto = new THREE.Euler(0, 0, 0, 'YXZ');
function ponerEn(d) {
  if (renderer.xr.isPresenting) {
    eSalto.setFromQuaternion(camara.quaternion, 'YXZ'); // la cabeza, relativa al jugador
    jugador.rotation.set(0, d.yaw - eSalto.y, 0);
    const c = Math.cos(jugador.rotation.y);
    const s_ = Math.sin(jugador.rotation.y);
    const hx = camara.position.x;
    const hz = camara.position.z;
    jugador.position.set(d.x - (hx * c + hz * s_), 0, d.z - (-hx * s_ + hz * c));
  } else {
    jugador.position.set(d.x, 0, d.z);
    yaw = d.yawPC ?? d.yaw;
    pitch = d.pitchPC ?? d.pitch;
    miraPC = null;
    zoomPC = d.zoomPC || 1;
  }
}
/** salta a la marca del piso del punto i del recorrido del avión, mirando a su parte */
function saltarAPunto(i) {
  return fam ? saltarA(fam.destino(i)) : saltarA('at802');
}
// Las MARCAS del recorrido (los discos numerados y las del piso) se señalan con el rayo o el mouse y llevan a su punto. Tienen
// alcance propio y tolerancia (familiarizacion.js, marcaApuntada): con el alcance del rayo de los paneles (6 m en el casco) casi
// ninguna respondía. Con una pieza o el resumen abiertos hay que tocarlas justo (y los discos están escondidos): que un gatillo
// que le erra a un botón no saque al alumno de la lección
const opcionesMarca = () => ({tolerancia: piezaAbierta || resumenAbierto ? 0 : 0.03});
/** el rayo pasa por el motor en holograma, cuando está en la mesa o a tamaño real (no dentro del capó): una esfera */
function rayoTocaMotor(r) {
  if (enCapo || !motorGrupo) return false;
  const radio = 1.1 * motorGrupo.scale.x;
  return r.ray.direction.dot(vRayoPieza.copy(motorGrupo.position).sub(r.ray.origin)) > 0 && r.ray.distanceSqToPoint(motorGrupo.position) < radio * radio;
}
/** la marca que señala el rayo r ({i, distancia}) o null; nada si el rayo da antes en un panel, en la pieza abierta o en el motor */
function marcaBajoElRayo(r, hayPanel) {
  if (!fam || hayPanel || salto || rayoTocaPieza(r) || rayoTocaMotor(r)) return null;
  return fam.marcaApuntada(r, opcionesMarca());
}
let marcaPC = -1; // el punto cuya marca está bajo el mouse (se agranda, y el cursor pasa a ser una mano)
let marcaVR = -1; // lo mismo con el rayo de una mano
function tocarMarca(r, hayPanel = false) {
  const m = marcaBajoElRayo(r, hayPanel);
  if (!m) return false;
  saltarAPunto(m.i);
  return true;
}
// la pieza que está abierta en holograma «en las manos» (§15.2b); la arma piezaholo.js
let piezaAbierta = null;
// La pieza abierta GIRA SOLA, despacio, sobre la vertical, para que se le vean todos los lados sin tocarla; se queda quieta
// mientras el alumno la tiene o la arrastra y vuelve a girar a los 6 s de soltarla
let piezaTocada = 0;
const GIRO_SOLA = 0.22; // rad/s
const DIST_LECCION_PC = 1.1; // m: a cuánto se abre en la PC una pieza con lección (las demás, y todas en el casco, a 0,95); las altas, más lejos: lo que haga falta para que entren en la pantalla
const ESCALA_LECCION_PC = 1.15; // en la PC el panel de la lección va un 15 % más grande (la pantalla es chica; en el casco, 1)
/** en la PC, cuánto se agranda el panel de la lección con la pieza a «dist» metros: más lejos, más grande (se lee igual) */
const escalaLeccionPC = (dist) => ESCALA_LECCION_PC * Math.max(1, dist / DIST_LECCION_PC);
const EJE_Y = new THREE.Vector3(0, 1, 0);
const vRayoPieza = new THREE.Vector3();
/** el rayo (del mouse) pasa por la pieza abierta: por su esfera, achicada un poco */
function rayoTocaPieza(r) {
  if (!piezaAbierta) return false;
  const g = piezaAbierta.grupo;
  const radio = (0.85 * piezaAbierta.radio * g.scale.x) / piezaAbierta.escala0;
  return r.ray.direction.dot(vRayoPieza.copy(g.position).sub(r.ray.origin)) > 0 && r.ray.distanceSqToPoint(g.position) < radio * radio;
}
// De dónde sale cada pieza (de a una, §15.2b). La hélice y la cabina vienen sueltas en el modelo (nodos «helice» y «cabina»); el
// ala, el tren, la cola y los escapes se RECORTAN del exterior con una caja en el marco del avión (+x nariz, +y arriba, +z
// derecha, metros) [cajas PROVISORIAS, puestas mirando el modelo]. «frente» es el lado de la pieza que queda hacia el alumno.
// La tolva por dentro y la compuerta no salen del modelo: se modelan cuando haya fotos o medidas.
const mallasDe = (nombre) => {
  const out = [];
  avionAT.getObjectByName(nombre).traverse((o) => o.isMesh && out.push(o));
  return out;
};
const recorte = (clave, nodos, min, max, tam, frente, inclinar = 0, brillo = 1) => () =>
  Object.assign(crearPiezaHolo({clave, fuentes: nodos.flatMap(mallasDe), marco: avionAT, caja: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)), tam, brillo}), {frente, inclinar});
const PIEZAS_HOLO = {
  // La HÉLICE, la primera pieza con LECCIÓN (T13): las cinco palas vienen sueltas dentro de la malla (islas de 460 a 654
  // triángulos, de 1,3 m de largo; el cono, la placa de atrás y dos piezas chicas quedan fijos) y cada una gira sobre su propio
  // eje, que sale del cubo por el medio de la pala (medido: pasa a 5 mm del origen del nodo): eso es el cambio de PASO. Lleva
  // un flujo de aire a lo largo de su eje. Se abre de tres cuartos, para ver a la vez el disco y el ángulo de las palas
  helice: () => {
    const elegir = (isla) => {
      if (isla.n < 300 || Math.max(isla.max.y - isla.min.y, isla.max.z - isla.min.z) < 0.8) return null;
      const r = Math.hypot(isla.centro.y, isla.centro.z);
      const a = new THREE.Vector3(isla.centro.x, 0, 0);
      return {a, b: new THREE.Vector3(isla.centro.x, isla.centro.y / r, isla.centro.z / r), angulo: 1}; // «valor» = el paso, en radianes
    };
    const pieza = crearPiezaHolo({clave: 'helice', fuentes: mallasDe('helice'), marco: avionAT.getObjectByName('helice'), tam: 0.78, gira: {eje: 'x', vel: 1.1}, elegir, velocidad: 1.1, flujo: {n: 90, radio: 1.2, desde: 0.9, hasta: -1.3, tam: 0.011}});
    return Object.assign(pieza, {frente: [0.75, 0, 0.66]});
  },
  // Las DOS ALAS, vistas desde atrás, con sus flaps y sus alerones, que se mueven (T14: la lección «Ala y flaps»). Dos cajas, una
  // por ala: dejan afuera el fuselaje del medio, la pata y la rueda (el intradós va de 1,30 m para arriba y la rueda llega a
  // 0,92 m). Medido en el modelo (21/11): el flap es la isla de 1,08 a 5,01 m del eje del avión (x −2,44 a −1,94) más sus dos
  // herrajes; el alerón, la de 5,03 a 8,06 m (x −2,46 a −1,83). Las bisagras salen de los herrajes fijos que cuelgan del ala: la
  // del flap pasa POR DEBAJO de él (por eso al bajar también se corre hacia atrás); la del alerón, por dentro de su nariz
  ala: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const caja = (lado) => new THREE.Box3(V(-2.8, 1.0, lado > 0 ? 0.95 : -9.3), V(1.0, 2.4, lado > 0 ? 9.3 : -0.95));
    const BISAGRA_FLAP = [V(-1.9, 1.105, 2.68), V(-1.92, 1.25, 4.78)]; // las del lado derecho; las del izquierdo, en espejo
    const BISAGRA_ALERON = [V(-1.991, 1.63, 5.872), V(-2.039, 1.698, 7.31)];
    const elegir = (isla) => {
      const lado = isla.centro.z > 0 ? 1 : -1;
      const esp = (p) => V(p.x, p.y, p.z * lado);
      const z = Math.abs(isla.centro.z);
      const ancho = isla.max.z - isla.min.z;
      if (isla.max.x > -1.75 || isla.min.x < -2.55) return null; // el ala, sus herrajes fijos y lo de la punta
      // el flap y los dos herrajes que cuelgan de él: con el canal en + bajan los dos (el eje del izquierdo va en espejo; el giro, al revés)
      if (z > 1.0 && z < 5.02 && (ancho > 3 || ancho < 0.1)) return {a: esp(BISAGRA_FLAP[0]), b: esp(BISAGRA_FLAP[1]), angulo: lado, canal: 'flap'};
      // el alerón: con el bastón a la derecha (+) sube el derecho y baja el izquierdo
      if (z > 5.02 && z < 8.1 && ancho > 2.5) return {a: esp(BISAGRA_ALERON[0]), b: esp(BISAGRA_ALERON[1]), angulo: -1, canal: 'aleron'};
      return null;
    };
    const pieza = crearPiezaHolo({clave: 'ala', fuentes: mallasDe('exterior'), marco: avionAT, caja: [caja(1), caja(-1)], tam: 1.5, elegir, velocidad: 0.5, luzMoviles: 0.07, flujo: {n: 110, caja: [[1.25, -9], [2.3, 9]], desde: 0.6, hasta: -3.5, tam: 0.011}});
    // desde atrás y un poco desde arriba (se ven la planta y el borde de fuga); no gira sola: la derecha de la pieza es la del alumno
    return Object.assign(pieza, {frente: [-1, 0, 0], inclinar: 0.6, sinGiroSolo: true});
  },
  // El TREN principal derecho (T15: la lección «Tren de aterrizaje»): la rueda, la pata de ballesta y el freno, hasta donde la
  // pata entra en la panza. Medido en el modelo (22/11): la rueda es de revolución sobre su eje (y 0,46 · z 1,34 a 1,60: la
  // cubierta, los dos flancos, los dos discos y la maza); la pata sale horizontal de la panza (y 1,40 · z 0,43), dobla a 0,9 m y
  // baja casi a plomo hasta el eje; del lado de adentro de la rueda van las dos mordazas del freno. Tres partes que se mueven:
  //  - la PATA (con su carenado y el freno) gira sobre el encastre: «ballesta», + = cede (la rueda sube y se abre). ILUSTRATIVO:
  //    una ballesta de verdad se curva en todo su largo;
  //  - la RUEDA rueda sobre su eje («rueda»: su velocidad; + = hacia adelante) y además va con la pata. Como es de revolución no
  //    se la vería girar: lleva tres MARCAS dibujadas en el flanco;
  //  - el PISO, un marco dibujado bajo la rueda: sube y baja con ella (1,10 m por radián de la pata: medido, la rueda sube
  //    11,5 cm con 6°) y se despega con «piso» (negativo = el avión en el aire). Por el piso pasan estelas a la velocidad del
  //    borde de la rueda (0,46 m de radio): se ve que rueda sin patinar
  tren: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const PATA = {a: V(0, 1.4, 0.43), b: V(1, 1.4, 0.43), angulo: -1, canal: 'ballesta', velocidad: 0.25, junta: 'pata'};
    const RUEDA = {a: V(0, 0.46, 1.3), b: V(0, 0.46, 1.6), angulo: -1, canal: 'rueda', continuo: true, velocidad: 7, sobre: PATA, junta: 'rueda'};
    const elegir = (isla) => {
      if (isla.min.x < -0.5 || isla.min.z < 0.38) return null; // la panza
      const cx = (isla.min.x + isla.max.x) / 2;
      const cy = (isla.min.y + isla.max.y) / 2;
      return isla.min.z > 1.29 && Math.abs(cx) < 0.02 && Math.abs(cy - 0.46) < 0.02 ? RUEDA : PATA;
    };
    // lo dibujado: las marcas de la rueda y el marco del piso (mallas de paso, en el marco del avión)
    const deMas = [];
    const dibujar = (g) => {
      const m = new THREE.Mesh(g);
      avionAT.add(m);
      deMas.push(m);
      return m;
    };
    const marcas = [90, 210, 330].map((gr) => dibujar(new THREE.BoxGeometry(0.03, 0.19, 0.012).translate(0, 0.325, 0).rotateZ(THREE.MathUtils.degToRad(gr)).translate(0, 0.46, 1.617)));
    const piso = [1.08, 1.9].map((z) => dibujar(new THREE.BoxGeometry(1.24, 0.012, 0.025).translate(0, -0.007, z))).concat([-0.62, 0.62].map((x) => dibujar(new THREE.BoxGeometry(0.025, 0.012, 0.845).translate(x, -0.007, 1.49))));
    const pieza = crearPiezaHolo({
      clave: 'tren',
      fuentes: mallasDe('exterior'),
      marco: avionAT,
      caja: [new THREE.Box3(V(-0.7, 0, 0.25), V(0.7, 1.38, 1.75)), new THREE.Box3(V(-0.7, -0.05, 1.0), V(0.7, 0.02, 1.95))], // el tren, y la franja del piso
      tam: 0.85,
      elegir,
      moviles: [
        {fuentes: marcas, ...RUEDA, luz: 0.5},
        {fuentes: piso, mueve: V(0, 1, 0), canal: 'piso', velocidad: 0.6, sobre: {mueve: V(0, 1.1, 0), canal: 'ballesta'}, luz: 0.3},
      ],
      luzMoviles: 0.04,
      flujo: {camino: [[0.6, 0.004, 1.49], [-0.6, 0.004, 1.49]], ancho: 0.36, alto: 0, n: 40, cola: 0.14, tam: 0.011, color: '#fff3b0', lleva: {canal: 'rueda', factor: 0.46}, sigue: [{canal: 'ballesta', mueve: [0, 1.1, 0]}, {canal: 'piso', mueve: [0, 1, 0]}]},
    });
    for (const m of deMas) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    // «piso» va en centímetros (los demás canales, en grados). No gira sola: adelante y atrás tienen que leerse
    return Object.assign(pieza, {frente: [0.6, 0, 0.8], sinGiroSolo: true, unidades: {piso: 0.01}});
  },
  // La TOLVA (T16: la lección «Tolva y boca de carga»): el sistema entero, de arriba abajo. Del avión, sólo el LOMO (de 2,30 m
  // para arriba: el tramo entero, con sus dos costados, sumaba tanta luz que tapaba lo de arriba). Enteros, los dos modelos
  // propios hechos con las fotos (T12): lo de arriba del lomo con la escala de la mirilla (taller/tolva.glb) y la compuerta, con
  // sus dos hojas y la cañería de carga (taller/compuerta.glb). En el medio, el AGUA, en ESQUEMA: del interior no hay fotos, así
  // que el recipiente es una pila de secciones rectangulares puesta entre la compuerta y el lomo [AGREGADO, VERIFICAR]; lleno
  // llega a la marca de 800 galones de la escala (y 2,84). El nivel sube con lo que entra («carga») y baja con lo que sale
  // («descarga»); las hojas («hojas») giran sobre su bisagra [la posición abierta es PROVISORIA]. Dos chorros, al paso de lo que
  // de verdad entra y sale: el de la carga va por la boca izquierda, el caño transversal, la T y el caño que entra por la popa de
  // la compuerta (medidos en herramientas/taller_compuerta.py); el de la descarga cae de la compuerta
  tolva: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const enteras = [];
    const hojas = [];
    for (const modelo of [modelosPiezas.tolva, modelosPiezas.compuerta])
      if (modelo)
        modelo.traverse((o) => {
          if (!o.isMesh || o.name === 'compuerta_panza') return; // la chapa de la panza es contexto para verla sólida: de canto encandila
          if (o.userData.bisagra) {
            const bis = JSON.parse(o.userData.bisagra);
            hojas.push({fuentes: [o], a: V(...bis.a), b: V(...bis.b), angulo: bis.abre, canal: 'hojas', entera: true});
          } else enteras.push(o);
        });
    const AGUA = '#2f7dff';
    const pieza = crearPiezaHolo({
      clave: 'tolva',
      fuentes: mallasDe('exterior'),
      marco: avionAT,
      caja: new THREE.Box3(V(-1.95, 2.3, -0.85), V(0.9, 3.1, 0.85)), // del avión, sólo el lomo
      enteras,
      moviles: hojas,
      tam: 1.3,
      brillo: 0.7, // muchas capas, una dentro de otra: más tenue, para que el agua se lea
      velocidad: 1.5,
      liquido: {
        // [altura, x de atrás, x de adelante, media anchura]: de la quilla de la compuerta a la marca de 800 de la escala
        secciones: [[0.86, -1.84, -1.0, 0.08], [1.0, -1.84, -0.25, 0.2], [1.19, -1.84, -0.1, 0.29], [1.45, -1.8, 0.25, 0.42], [1.75, -1.79, 0.55, 0.46], [2.45, -1.79, 0.6, 0.46], [2.7, -1.79, 0.6, 0.44], [2.84, -1.79, 0.58, 0.4]],
        color: AGUA,
        entra: 'carga',
        sale: 'descarga',
        inicial: 0.25,
        tenue: 0.2,
        luzAgua: 0.13,
        luz: 0.4,
      },
      flujo: {
        cola: 0.12,
        tam: 0.011,
        chorros: [
          {camino: [[-3.19, 0.79, -0.89], [-3.066, 0.881, -0.76], [-3.012, 0.92, -0.7], [-2.95, 0.967, -0.6], [-2.95, 0.967, -0.1], [-2.84, 0.97, 0], [-2.36, 0.982, 0], [-1.95, 1.03, 0], [-1.7, 1.25, 0]], radio: 0.03, n: 90, color: '#bfe1ff', cola: 0.2, lleva: {liquido: 'entra', factor: 9}}, // más claro que el agua: tiene que verse sobre el caño
          {camino: [[-0.97, 0.98, 0], [-0.97, -0.3, 0]], ancho: 0.1, alto: 0.82, abre: 1.3, n: 120, color: AGUA, lleva: {liquido: 'sale', factor: 6}},
        ],
      },
    });
    // «hojas» va de 0 a 100 (lo que abren); «carga» y «descarga», en centésimas del recipiente por segundo. Desde atrás y a la
    // izquierda (la escala mira hacia la cabina, y la boca de carga de ese lado queda a la vista); no gira sola
    return Object.assign(pieza, {frente: [-0.78, 0, -0.62], inclinar: 0.22, sinGiroSolo: true, telon: 1.2, unidades: {hojas: 0.01, carga: 0.01, descarga: 0.01}});
  },
  // La COMPUERTA (T16: la lección «Compuerta de descarga»): el modelo propio (taller/compuerta.glb, T12, hecho con las fotos del
  // avión real), con sus dos hojas, sus rieles, el venteo y la cañería de carga. Las hojas giran sobre su bisagra
  // (userData.bisagra de cada una; «hojas», de 0 a 100) y de la boca cae el agua: tres cortinas, una más ancha que la otra, que
  // se van sumando con el flujo (más cobertura, más agua). Si el modelo no cargó, queda la panza recortada del avión, por fuera
  compuerta: () => {
    const modelo = modelosPiezas.compuerta;
    if (!modelo) return recorte('compuerta', ['exterior'], [-2.55, 0.6, -0.72], [0.2, 1.22, 0.72], 0.9, [0.2, 0, 1], -0.75)();
    const fijas = [];
    const moviles = [];
    modelo.traverse((o) => {
      if (!o.isMesh || o.name === 'compuerta_panza') return; // la chapa de la panza es contexto para verla sólida: de canto encandila
      if (o.userData.bisagra) {
        const bis = JSON.parse(o.userData.bisagra);
        moviles.push({fuentes: [o], a: new THREE.Vector3(...bis.a), b: new THREE.Vector3(...bis.b), angulo: bis.abre, canal: 'hojas'});
      } else fijas.push(o);
    });
    const cortina = (ancho, n, minimo) => ({camino: [[-0.97, 0.96, 0], [-0.97, -0.25, 0]], ancho, alto: 0.82, n, color: '#58b6ff', minimo});
    const pieza = crearPiezaHolo({clave: 'compuerta', fuentes: fijas, moviles, marco: marcoAvion, tam: 1.2, velocidad: 1.5, flujo: {cola: 0.12, tam: 0.011, chorros: [cortina(0.03, 50, 0), cortina(0.12, 80, 1.2), cortina(0.24, 110, 2.2)]}});
    return Object.assign(pieza, {frente: [0.3, 0, 1], inclinar: -0.45, sinGiroSolo: true, unidades: {hojas: 0.01}});
  },
  // La COLA, con sus timones, que se mueven (T14: la lección «Cola»): deriva, estabilizador, timón de dirección, timones de
  // profundidad y rueda de cola. Medido en el modelo (21/11): los dos timones de profundidad vienen sueltos (x −7,38 a −6,27, con
  // su cuerno de compensación en la punta) y giran sobre el borde de atrás del estabilizador (x −6,92 · y 1,53). El timón de
  // dirección viene PEGADO a la deriva y al fuselaje (una sola isla): se parte por el codaste (lo que queda detrás de x −7,0) y
  // gira sobre x −6,94, de 0,9 a 3,4 m de alto
  cola: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const elegir = (isla) => {
      const lado = isla.centro.z > 0 ? 1 : -1;
      const ancho = isla.max.z - isla.min.z;
      // con el bastón atrás (+) suben los dos timones de profundidad
      if (isla.min.x < -7.3 && isla.max.x < -6.2 && ancho > 2.5 && isla.min.y > 1.4 && isla.max.y < 1.75) return {a: V(-6.92, 1.53, lado * 0.1), b: V(-6.92, 1.53, lado * 2.96), angulo: -lado, canal: 'profundidad'};
      // con el pedal derecho (+) el timón de dirección va a la derecha
      if (isla.n > 2000) return {a: V(-6.94, 0.9, 0), b: V(-6.94, 3.4, 0), angulo: 1, canal: 'direccion', dentro: (c) => c.x < -7.0 && Math.abs(c.z) < 0.2};
      return null;
    };
    const pieza = crearPiezaHolo({clave: 'cola', fuentes: mallasDe('exterior'), marco: avionAT, caja: new THREE.Box3(V(-8.0, 0, -3.1), V(-5.4, 4.3, 3.1)), tam: 0.95, elegir, velocidad: 0.6, luzMoviles: 0.07, flujo: {n: 70, caja: [[1.0, -3], [3.4, 3]], desde: -5.5, hasta: -8.3, tam: 0.011}});
    return Object.assign(pieza, {frente: [-0.75, 0, 0.65], sinGiroSolo: true}); // no gira sola: izquierda y derecha tienen que leerse
  },
  // La NARIZ (T15: la lección «Escapes y toma de aire»): el capó (de x 0,55 al frente), los dos escapes y el cono de la
  // hélice (de la hélice se quitan las palas: lo que se aleja más de medio metro del eje). No trae partes que se muevan: lo que
  // se ve es el CAMINO DEL AIRE, tres chorros [AGREGADO, VERIFICAR]: el aire entra por la toma, debajo del cono; va por abajo
  // hasta el fondo del capó, da la vuelta y cruza el motor de atrás hacia adelante (ahí pasa de celeste a naranja); y los gases
  // salen por los dos escapes, hacia los costados y hacia atrás. Medido en el modelo (22/11): el eje de la hélice, a y 2,54; el
  // piso del capó, a y 2,0; cada escape sale de (1,80 · 2,46 · ±0,42) y termina en (1,69 · 2,49 · ±0,80)
  escapes: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const elegir = (isla) => {
      // de la hélice, sólo el cono: las palas se quitan
      if (isla.min.x > 2.05 && Math.max(Math.abs(isla.max.y - 2.54), Math.abs(isla.min.y - 2.54), Math.abs(isla.max.z), Math.abs(isla.min.z)) > 0.5) return false;
      // y lo que cuelga de los costados del fuselaje, al fondo (x menor que 0,8, a más de 0,55 m del eje): no es de esta lección y encandila
      if (isla.max.x < 0.8 && Math.abs(isla.centro.z) > 0.55) return false;
      return null;
    };
    const AIRE = '#9fe8ff';
    const GASES = '#ff8a3c';
    const escape = (lado) => ({camino: [[1.74, 2.5, lado * 0.1], [1.8, 2.47, lado * 0.42], [1.69, 2.49, lado * 0.8], [1.3, 2.52, lado * 1.15], [0.95, 2.55, lado * 1.3]], radio: 0.07, radio2: 0.18, n: 60, color: GASES, vel: 1.25});
    const pieza = crearPiezaHolo({
      clave: 'escapes',
      fuentes: [...mallasDe('exterior'), ...mallasDe('helice')],
      marco: avionAT,
      caja: new THREE.Box3(V(0.55, 1.9, -0.95), V(2.8, 3.0, 0.95)), // desde el fondo del capó (la vuelta del aire está en x 0,76) y sin la panza: los costados planos del fuselaje, de canto, eran una chapa encendida
      tam: 1.0,
      brillo: 0.6, // el capó, tenue: lo que tiene que leerse son los chorros
      elegir,
      flujo: {
        cola: 0.16,
        tam: 0.012,
        chorros: [{camino: [[2.95, 2.17, 0], [2.25, 2.17, 0], [1.25, 2.17, 0], [0.86, 2.24, 0], [0.76, 2.42, 0], [0.9, 2.56, 0], [1.3, 2.56, 0], [1.72, 2.54, 0]], radio: 0.085, n: 150, color: AIRE, color2: GASES, cambia: [0.82, 0.93]}, escape(1), escape(-1)],
      },
    });
    return Object.assign(pieza, {frente: [0.55, 0, 0.83], sinGiroSolo: true}); // no gira sola: adelante y atrás tienen que leerse
  },
  // La CABINA (T17: la lección «Cabina»): la cabina liviana con su cúpula (muchas capas: poco brillo). Se mueven el BASTÓN (el
  // caño y la empuñadura vienen sueltos; giran sobre el pivote del piso: a los costados, «bastonLado», y adelante y atrás,
  // «bastonLargo») y los PEDALES (dos almohadillas sueltas que se corren, una hacia adelante y la otra hacia atrás: «pedales»,
  // de −100 a 100). Medido en el modelo (22/11): el caño, de y 2,02 a 2,64 en x −2,2 · z 0; la empuñadura, hasta 2,81; los
  // pedales, en x −1,65 · y 2,11 · z ±0,2. Llevan luz propia: son lo que se mira. El cuadrante, el tablero y la mirilla sólo se
  // señalan (lecciones.js)
  cabina: () => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const BASTON = {a: V(-2.3, 2.03, 0), b: V(-2.1, 2.03, 0), angulo: 1, canal: 'bastonLado', sobre: {a: V(-2.2, 2.03, -0.1), b: V(-2.2, 2.03, 0.1), angulo: 1, canal: 'bastonLargo'}, junta: 'baston', luz: 1.2};
    const elegir = (isla) => {
      // el bastón: el caño y la empuñadura, sobre el eje del avión
      if (Math.abs(isla.centro.z) < 0.03 && isla.min.x > -2.32 && isla.max.x < -2.1 && isla.min.y > 2.0 && isla.max.y < 2.86 && isla.max.y - isla.min.y > 0.14) return BASTON;
      // los pedales: dos almohadillas, adelante y abajo, una de cada lado; con «pedales» en + va adelante el derecho
      if (isla.n >= 150 && isla.min.x > -1.72 && isla.max.x < -1.58 && isla.min.y > 2.02 && isla.max.y < 2.2 && Math.abs(isla.centro.z) > 0.08 && Math.abs(isla.centro.z) < 0.32) return pedal(isla.centro.z > 0 ? 1 : -1);
      return null;
    };
    const pedal = (lado) => ({mueve: V(0.1 * lado, 0, 0), canal: 'pedales', luz: 1.2, junta: lado > 0 ? 'pedalDer' : 'pedalIzq'});
    // Lo DIBUJADO (mallas de paso, en el marco del avión). El caño del bastón mide 2 cm y las almohadillas de los pedales son
    // chicas: dentro de la cabina, con todas sus capas, no se los veía moverse (encontrado al mirarla con el mouse). Van, en
    // grueso: el bastón con una bola en la empuñadura, una placa sobre cada pedal y, quieta, una CRUZ DE GUÍA a la altura de la
    // empuñadura (izquierda–derecha y adelante–atrás) contra la que se lee para dónde se fue el bastón
    const deMas = [];
    const dibujar = (g, luz = 0) => {
      const m = new THREE.Mesh(g);
      m.userData.luz = luz;
      avionAT.add(m);
      deMas.push(m);
      return m;
    };
    const pie = V(-2.17, 2.04, 0);
    const punta = V(-2.237, 2.8, 0);
    const largo = pie.distanceTo(punta);
    const cano = dibujar(new THREE.CylinderGeometry(0.02, 0.02, largo, 10).translate(0, largo / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), punta.clone().sub(pie).normalize())).translate(pie.x, pie.y, pie.z));
    const bola = dibujar(new THREE.SphereGeometry(0.05, 14, 10).translate(punta.x, punta.y - 0.03, punta.z));
    const placas = [-1, 1].map((lado) => ({lado, malla: dibujar(new THREE.BoxGeometry(0.03, 0.15, 0.23).translate(lado > 0 ? -1.67 : -1.65, 2.12, 0.2 * lado))}));
    const guia = [dibujar(new THREE.BoxGeometry(0.012, 0.012, 0.5).translate(punta.x, punta.y, 0), 0.5), dibujar(new THREE.BoxGeometry(0.44, 0.012, 0.012).translate(punta.x, punta.y, 0), 0.5)];
    const pieza = crearPiezaHolo({
      clave: 'cabina',
      fuentes: [...['cabina', 'exterior'].flatMap(mallasDe), ...guia],
      marco: avionAT,
      caja: new THREE.Box3(V(-3.65, 1.85, -0.85), V(-1.55, 3.4, 0.85)), /* de la pared de la tolva al mamparo de atrás del asiento (la cabina termina en x −3,59): con el carenado de atrás, hasta −4,0, todo lo de adentro quedaba un 18 % más chico */
      tam: 0.9,
      brillo: 0.22,
      elegir,
      velocidad: 2,
      moviles: [{fuentes: [cano, bola], ...BASTON}, ...placas.map(({lado, malla}) => ({fuentes: [malla], ...pedal(lado)}))],
    });
    for (const m of deMas) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    // se la mira DESDE ATRÁS y un poco de arriba, como la ve el piloto: la derecha queda a la derecha, y el bastón a los costados
    // se lee de frente (de costado se iba hacia el fondo y no se notaba)
    return Object.assign(pieza, {frente: [-0.85, 0, -0.5], inclinar: 0.4, sinGiroSolo: true, unidades: {pedales: 0.01}});
  },
};
// El RÓTULO de la pieza abierta: su nombre y CERRAR, flotando arriba de la pieza y de cara al alumno. Mientras la pieza está
// abierta la tarjeta de su punto se esconde (familiarizacion.js): en el casco la pieza se abre justo donde el alumno miraba, que es
// el botón de la tarjeta, y encimadas no se leía ninguna de las dos. Va después del holograma en el orden de dibujo, así la luz
// sumada de la pieza no lo lava.
const rotuloPieza = crearPanel({ancho: 0.54, alto: 0.13, px: 864, nombre: 'rotulo-pieza', transparente: true});
rotuloPieza.malla.visible = false;
rotuloPieza.malla.renderOrder = 8;
escena.add(rotuloPieza.malla);
paneles.push(rotuloPieza);
let rotuloFirma = '';
function pintarRotuloPieza(titulo, sobre, nota = '', ayuda = '') {
  const {g, W} = rotuloPieza;
  const H = 160; // el alto de la parte de arriba (título y CERRAR); debajo va la línea de ayuda
  rotuloPieza.botones.length = 0;
  g.clearRect(0, 0, W, rotuloPieza.H);
  g.fillStyle = '#082440';
  g.beginPath();
  g.roundRect(0, 0, W, rotuloPieza.H, 28);
  g.fill();
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillStyle = '#9fe3ff';
  g.font = 'bold 25px Arial';
  g.fillText(ayuda, W / 2, (H + rotuloPieza.H) / 2 - 5, W - 40); // cómo se mueve la pieza
  g.textAlign = 'left';
  g.fillStyle = '#c8e63a';
  g.font = 'bold 44px Arial';
  const bw = 236;
  const bx = W - bw - 20;
  g.fillText(titulo.toUpperCase(), 30, nota ? H * 0.36 : H / 2 + 3, bx - 50);
  if (nota) {
    // lo que la pieza todavía no muestra (la tolva y la compuerta van sólo por fuera hasta la T12)
    g.fillStyle = '#9fb4c8';
    g.font = 'bold 26px Arial';
    g.fillText(nota.toUpperCase(), 30, H * 0.74, bx - 50);
  }
  rotuloPieza.botones.push({id: 'pieza_cerrar', x: bx, y: 20, w: bw, h: H - 40});
  g.beginPath();
  g.roundRect(bx, 20, bw, H - 40, 14);
  g.fillStyle = sobre ? '#b81426' : '#d6182b';
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 40px Arial';
  g.textAlign = 'center';
  g.fillText('CERRAR', bx + bw / 2, H / 2 + 3);
  rotuloPieza.pintado();
}
// El botón de ACCIÓN de la pieza: sólo en las que traen partes que se mueven (la compuerta: ABRIR / CERRAR LAS HOJAS). Va entre
// el rótulo y la pieza, con una línea chica que dice lo que esa acción tiene de provisorio
const accionPieza = crearPanel({ancho: 0.46, alto: 0.1, px: 736, nombre: 'accion-pieza', transparente: true});
accionPieza.malla.visible = false;
accionPieza.malla.renderOrder = 8;
escena.add(accionPieza.malla);
paneles.push(accionPieza);
let accionFirma = '';
function pintarAccionPieza(texto, nota, sobre) {
  const {g, W, H} = accionPieza;
  const hb = Math.round(H * 0.66);
  accionPieza.botones.length = 0;
  g.clearRect(0, 0, W, H);
  accionPieza.botones.push({id: 'pieza_hojas', x: 0, y: 0, w: W, h: hb});
  g.beginPath();
  g.roundRect(3, 3, W - 6, hb - 6, 22);
  g.fillStyle = sobre ? '#e4f77a' : '#c8e63a';
  g.fill();
  g.fillStyle = '#082440';
  g.font = 'bold 46px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(texto, W / 2, hb / 2 + 2, W - 40);
  g.beginPath();
  g.roundRect(60, hb + 4, W - 120, H - hb - 8, 12);
  g.fillStyle = 'rgba(8,36,64,0.88)';
  g.fill();
  g.fillStyle = '#9fb4c8';
  g.font = 'bold 24px Arial';
  g.fillText(nota, W / 2, hb + 4 + (H - hb - 8) / 2 + 1, W - 150);
  accionPieza.pintado();
}
// La LECCIÓN de la pieza abierta (T13; PLAN_TALLER.md §16, pedido de Iván: «ver su funcionamiento, como se hace con el motor»).
// Las piezas que tienen lección en lecciones.js llevan, en lugar del rótulo simple, el PANEL DE LA LECCIÓN: un botón por cada
// cosa que la pieza hace (sus «estados»), la frase de ese estado, con qué se maneja de verdad, y el REPASO. En el estado PARTES
// la pieza se queda quieta y salen los nombres de sus partes, al costado
let leccion = null; // {clave, datos (de lecciones.js), estado, repaso, valores: {campo: v}, palancas: {id: {u, activa}}}
const rotuloLeccion = crearPanelLeccion({leyenda: LEGEND});
rotuloLeccion.malla.visible = false;
rotuloLeccion.malla.renderOrder = 8;
escena.add(rotuloLeccion.malla);
paneles.push(rotuloLeccion);
const rotulosPartes = crearRotulosPartes({escena});
// El RESUMEN del curso («MI AVANCE», T17): una placa con las nueve lecciones, delante del alumno. Se abre desde cualquier tarjeta,
// desde el atril, y sola cuando el curso queda completo. Mientras está abierta se esconden la tarjeta y los discos
const panelResumen = crearPanelResumen({leyenda: LEGEND});
panelResumen.malla.visible = false;
panelResumen.malla.renderOrder = 12;
escena.add(panelResumen.malla);
paneles.push(panelResumen);
let resumenAbierto = false;
let resumenConfirmar = false; // se pidió EMPEZAR DE NUEVO y falta decir que sí
let resumenFirma = '';
function abrirResumen() {
  cerrarPieza();
  resumenAbierto = true;
  resumenConfirmar = false;
  resumenFirma = '';
  const enVR = renderer.xr.isPresenting;
  const cam = enVR ? renderer.xr.getCamera() : camara;
  cam.getWorldPosition(tmp);
  cam.getWorldDirection(tmp2);
  colocarResumen(tmp, tmp2, enVR);
  panelResumen.malla.visible = true;
}
// Dónde va la placa del resumen: ojo y mira (hacia dónde mira el alumno), en el mundo. A 1,2 m la letra de los renglones (1,9 cm)
// queda en algo más de 1,5 cm por metro. Devuelve cuánto hubo que acercarla (1 = nada)
const dirResumen = new THREE.Vector3();
const lugarResumen = new THREE.Vector3();
function colocarResumen(ojo, mira, enVR) {
  const dist = 1.2;
  const m = panelResumen.malla;
  m.scale.setScalar(1);
  if (enVR) {
    /* en el casco: vertical, delante del alumno, con el centro un poco por debajo de los ojos */
    dirResumen.copy(mira).setY(0).normalize();
    m.position.copy(ojo).addScaledVector(dirResumen, dist);
    m.position.y = Math.min(1.55, ojo.y - 0.08);
    m.rotation.set(0, Math.atan2(ojo.x - m.position.x, ojo.z - m.position.z), 0);
  } else {
    /* en la PC: en el centro de la mirada y de frente a ella (mirando hacia abajo, al atril, una placa vertical se veía en trapecio) */
    m.position.copy(ojo).addScaledVector(mira, dist);
    m.lookAt(ojo);
  }
  // Que nada quede entre el ojo y la placa (pedida desde el atril quedaba DETRÁS del atril: lo encontró el clic de verdad; junto
  // al avión puede tocarle un ala). Sin rayos contra las mallas, que en el casco son un cuadro trabado: se mira EN PLANTA lo que
  // el juego ya sabe para caminar (los muebles, la mesa, el avión por debajo de 1,9 m, las paredes), del ojo a quince lugares de
  // la placa; si algo se cruza, la placa se acerca achicándose en la misma proporción: ocupa lo mismo en la vista y se lee igual
  m.updateWorldMatrix(true, false);
  const a = (panelResumen.ancho / 2) * 1.08;
  const h = (panelResumen.alto / 2) * 1.08;
  let s = 1;
  for (const fx of [-1, -0.5, 0, 0.5, 1])
    for (const fy of [-1, 0, 1]) {
      m.localToWorld(lugarResumen.set(a * fx, h * fy, 0));
      const dx = lugarResumen.x - ojo.x;
      const dz = lugarResumen.z - ojo.z;
      const largo = Math.hypot(dx, dz);
      if (largo < 0.3) continue;
      for (let t = 0.3 / largo; t < 1 + 0.05 / largo; t += 0.05 / largo)
        if (lugarOcupado(ojo.x + dx * t, ojo.z + dz * t)) {
          s = Math.min(s, t - 0.1 / largo);
          break;
        }
    }
  s = clamp(s, 0.45, 1);
  if (s < 1) {
    m.position.sub(ojo).multiplyScalar(s).add(ojo);
    m.scale.setScalar(s);
  }
  return s;
}
function cerrarResumen() {
  resumenAbierto = false;
  resumenConfirmar = false;
  panelResumen.malla.visible = false;
}
function pintarResumen(hover) {
  if (!resumenAbierto) return;
  const filas = filasCurso();
  const hv = hover && hover.startsWith('res_') ? hover : '';
  const f = `${JSON.stringify(filas)}|${hv}|${resumenConfirmar}`;
  if (f === resumenFirma) return;
  resumenFirma = f;
  panelResumen.pintar({filas, hover: hv, confirmar: resumenConfirmar});
}
/** la primera vez que el curso queda completo, el resumen sale solo */
function avisarCursoCompleto() {
  if (cursoAvisado || !cursoCompleto()) return;
  cursoAvisado = true;
  abrirResumen();
}
let leccionFirma = '';
// Los CAMPOS de un estado dicen cómo queda la pieza: un canal de sus partes móviles (en grados; si la parte anda sola, en grados
// por segundo; o en la unidad que declare la pieza: «unidades: {canal: cuánto vale 1}»), «giro», «flujo» y la actitud («alabeo»,
// «cabeceo», «guinada», en grados). Un estado o una palanca sólo cambian los campos que nombran (T14)
const CAMPOS_ACTITUD = ['alabeo', 'cabeceo', 'guinada'];
/** cuánto vale, en el canal de la pieza abierta, una unidad del contenido de la lección (por omisión, un grado en radianes) */
const unidadCanal = (c) => (piezaAbierta && piezaAbierta.unidades && piezaAbierta.unidades[c]) || THREE.MathUtils.DEG2RAD;
const esCampo = (c) => c === 'giro' || c === 'flujo' || CAMPOS_ACTITUD.includes(c) || (!!piezaAbierta && (piezaAbierta.canales.includes(c) || (c === 'nivel' && piezaAbierta.tieneLiquido)));
/** lleva a la pieza los valores de unos campos. modo: 'ir' (con arranque y llegada suaves: un botón), 'seguir' (una palanca que
 * se arrastra) o 'ya' (de una vez) */
function aplicarCampos(valores, modo) {
  const pz = piezaAbierta;
  for (const [c, v] of Object.entries(valores)) {
    if (typeof v !== 'number' || !esCampo(c)) continue;
    leccion.valores[c] = v;
    if (c === 'giro') pz.ponerGiro(v, modo === 'ya');
    else if (c === 'flujo') pz.ponerFlujo(v);
    else if (c === 'nivel') pz.ponerNivel(v / 100, modo === 'ya'); // con cuánto líquido arranca el estado (de 0 a 100); después cambia solo
    else if (!CAMPOS_ACTITUD.includes(c)) {
      if (modo === 'seguir') pz.seguir(v * unidadCanal(c), c);
      else pz.irA(v * unidadCanal(c), modo === 'ya', c);
    }
  }
  // la actitud, en el marco del avión (+x nariz, +y arriba, +z derecha): alabeo + = ala derecha abajo (giro sobre x), cabeceo + =
  // nariz arriba (sobre z), guiñada + = nariz a la derecha (sobre y, al revés)
  const g = (c) => THREE.MathUtils.degToRad(leccion.valores[c] || 0);
  pz.ponerActitud(g('alabeo'), -g('guinada'), g('cabeceo'), modo === 'ya');
}
/**
 * Una PALANCA de la lección en u (0 = atrás del todo, 1 = adelante del todo): entre un estado y el que sigue, sus campos cambian
 * de a poco; de la traba para atrás vale el primer punto. Devuelve {valores: {campo: v} (sólo los de esa palanca), cerca: el
 * estado más cercano}
 */
function valoresPalanca(datos, pl, u) {
  const est = (id) => datos.estados.find((e) => e.id === id);
  const pts = pl.puntos;
  const mezcla = (A, B, k) => Object.fromEntries(pl.campos.filter((c) => typeof A[c] === 'number' && typeof B[c] === 'number').map((c) => [c, A[c] + (B[c] - A[c]) * k]));
  if (pl.traba && u < pl.traba) {
    const e = est(pts[0][1]);
    return {valores: mezcla(e, e, 0), cerca: e.id};
  }
  let i = pl.traba ? 1 : 0;
  while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
  const A = est(pts[i][1]);
  const B = est(pts[Math.min(i + 1, pts.length - 1)][1]);
  const k = i + 1 < pts.length ? clamp((u - pts[i][0]) / (pts[i + 1][0] - pts[i][0]), 0, 1) : 0;
  return {valores: mezcla(A, B, k), cerca: k < 0.5 ? A.id : B.id};
}
/** dónde queda la perilla de una palanca con la pieza en un estado: {u, activa}, o null si el estado no dice nada de sus campos.
 * «activa» (llena) cuando el estado es un lugar del recorrido de la palanca; hueca cuando no (las partes, la reversa) */
function perillaEn(pl, e) {
  const datos = leccion.datos;
  const punto = pl.puntos.find(([, id]) => id === e.id);
  if (punto) return {u: punto[0], activa: true};
  if (e.palancas && e.palancas[pl.id] !== undefined) return {u: e.palancas[pl.id], activa: false};
  // el estado no es de la palanca: si lo que dice de su primer campo cae en algún lugar del recorrido, la perilla va ahí
  const c0 = pl.campos[0];
  if (typeof e[c0] !== 'number') return null;
  const est = (id) => datos.estados.find((x) => x.id === id);
  for (let i = pl.traba ? 1 : 0; i + 1 < pl.puntos.length; i++) {
    const a = est(pl.puntos[i][1])[c0];
    const b = est(pl.puntos[i + 1][1])[c0];
    if ((e[c0] - a) * (e[c0] - b) > 0) continue;
    const u = pl.puntos[i][0] + (pl.puntos[i + 1][0] - pl.puntos[i][0]) * (a === b ? 0 : (e[c0] - a) / (b - a));
    const v = valoresPalanca(datos, pl, u).valores;
    return {u, activa: pl.campos.every((c) => typeof e[c] !== 'number' || Math.abs(e[c] - v[c]) < 1e-6)};
  }
  return null;
}
/** pone la pieza en uno de los estados de su lección: las partes móviles van a su posición y cambian el giro, el flujo y la
 * actitud. cuenta: queda anotado en el camino del alumno (no cuando lo pone el repaso para mostrar una respuesta) */
function ponerEstadoLeccion(id, ya = false, cuenta = true) {
  if (!piezaAbierta || !leccion) return false;
  const e = leccion.datos.estados.find((x) => x.id === id);
  if (!e) return false;
  leccion.estado = id;
  aplicarCampos(e, ya ? 'ya' : 'ir');
  // cada perilla va al lugar que le toca en ese estado
  for (const pl of leccion.datos.palancas || []) {
    const q = perillaEn(pl, e);
    if (q) leccion.palancas[pl.id] = q;
  }
  if (e.partes === true) posePieza = ya ? 0 : 1.5; // para señalar las partes, la pieza vuelve a su presentación (no si el estado señala sólo algunas: la cabina)
  if (cuenta) avanceLeccion(leccion.clave).estados.add(id);
  return true;
}
/** el alumno puso una palanca de la lección en u (id: cuál; sin él, la primera): la pieza la sigue, sin el arranque suave de los
 * botones (se puede arrastrar). Las demás palancas quedan como están */
function ponerPalancaLeccion(u, id) {
  if (!piezaAbierta || !leccion || leccion.repaso) return false;
  const pls = leccion.datos.palancas || [];
  const pl = id ? pls.find((x) => x.id === id) : pls[0];
  if (!pl) return false;
  // si se estaban mostrando las partes (la pieza quieta), primero vuelve a funcionar
  const actual = leccion.datos.estados.find((x) => x.id === leccion.estado);
  if (actual && actual.partes === true) ponerEstadoLeccion(leccion.datos.inicial, false, false);
  const uu = clamp(u ?? 0.5, 0, 1);
  const v = valoresPalanca(leccion.datos, pl, uu);
  leccion.palancas[pl.id] = {u: uu, activa: true};
  leccion.estado = v.cerca;
  aplicarCampos(v.valores, 'seguir');
  avanceLeccion(leccion.clave).estados.add(v.cerca);
  return true;
}
/** los botones del panel de la lección: los estados, las palancas, el repaso y sus respuestas (u: dónde cayó el rayo en el botón) */
function accionLeccion(id, u) {
  if (!piezaAbierta || !leccion) return;
  const rp = leccion.repaso;
  if (id.startsWith('lec_p_')) ponerPalancaLeccion(u, id.slice(6));
  else if (id.startsWith('lec_e_')) {
    if (!rp && ponerEstadoLeccion(id.slice(6))) decirCurso(leccion.datos.estados.find((x) => x.id === leccion.estado).texto);
  } else if (id === 'lec_repaso') leccion.repaso = crearRepaso(leccion.datos.preguntas);
  else if (id === 'lec_volver') leccion.repaso = null;
  else if (id.startsWith('lec_r_') && rp) {
    // respondida, la pieza muestra la respuesta
    if (rp.elegir(+id.slice(6)) && rp.actual().muestra) ponerEstadoLeccion(rp.actual().muestra, false, false);
  } else if (id === 'lec_sig' && rp) {
    rp.siguiente();
    if (rp.estado.fin) {
      const av = avanceLeccion(leccion.clave);
      av.repaso = Math.max(av.repaso ?? 0, rp.estado.puntaje);
    }
  }
}
/** cuánto ocupa la pieza abierta vista desde el alumno (ojo): hacia su derecha, hacia arriba y hacia abajo de su centro, en
 * metros (las ocho esquinas de su caja, como está girada y escalada). La esfera que la envuelve exagera en las piezas chatas */
const vDerPieza = new THREE.Vector3();
function extensionPieza(ojo) {
  const g = piezaAbierta.grupo;
  const mt = piezaAbierta.mitad;
  g.updateMatrixWorld(true);
  vDerPieza.set(-(g.position.z - ojo.z), 0, g.position.x - ojo.x).normalize();
  let der = 0;
  let arriba = 0;
  let abajo = 0;
  for (let i = 0; i < 8; i++) {
    tmp2.set(i & 1 ? mt.x : -mt.x, i & 2 ? mt.y : -mt.y, i & 4 ? mt.z : -mt.z).applyMatrix4(g.matrixWorld).sub(g.position);
    der = Math.max(der, Math.abs(tmp2.dot(vDerPieza)));
    arriba = Math.max(arriba, tmp2.y);
    abajo = Math.max(abajo, -tmp2.y);
  }
  return {der, arriba, abajo};
}
// El TELÓN de la pieza: un disco oscuro y difuso detrás de ella, siempre de cara al alumno. La luz sumada del holograma no se ve
// sobre lo blanco (el fuselaje, el capó): con el fondo oscurecido la pieza se lee contra cualquier cosa. No escribe profundidad y
// se dibuja antes que la pieza (y después de las marcas, que quedan atenuadas detrás).
const telonPieza = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(3,10,18,0.9)'); // (con la opacidad de siempre, 0,8, queda en 0,72: una pieza puede pedir más con «telon»)
  grad.addColorStop(0.55, 'rgba(3,10,18,0.75)');
  grad.addColorStop(1, 'rgba(3,10,18,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({map: tex, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false}));
  m.name = 'telon-pieza';
  m.renderOrder = 6.5;
  m.visible = false;
  escena.add(m);
  return m;
})();
/** el rótulo (o el panel de la lección) y el telón siguen a la pieza: el rótulo arriba de ella, los dos de cara al alumno; ojo = la cámara */
function seguirRotuloPieza(ojo, hover) {
  const conLeccion = !!(piezaAbierta && leccion);
  const m = (conLeccion ? rotuloLeccion : rotuloPieza).malla;
  rotuloPieza.malla.visible = !!piezaAbierta && !conLeccion;
  rotuloLeccion.malla.visible = conLeccion;
  telonPieza.visible = !!piezaAbierta;
  if (piezaAbierta) telonPieza.material.opacity = Math.min(1, 0.8 * (piezaAbierta.telon ?? 1)); // una pieza con muchas capas, delante del fuselaje blanco, pide el fondo más oscuro
  // el botón de acción (las hojas de la compuerta) es de las piezas SIN lección: con lección, los estados van en su panel
  const conAccion = !!piezaAbierta && !conLeccion && piezaAbierta.tieneMoviles;
  accionPieza.malla.visible = conAccion;
  if (!piezaAbierta) {
    rotulosPartes.actualizar(null);
    return;
  }
  const g = piezaAbierta.grupo;
  const r = (piezaAbierta.radio * g.scale.x) / piezaAbierta.escala0;
  // hasta dónde sube la pieza, como está girada y escalada (las ocho esquinas de su caja): el rótulo va justo arriba. Con el
  // radio de la esfera quedaba demasiado alto y, mirando hacia abajo (el tren), se salía de la pantalla
  g.updateMatrixWorld(true);
  const mt = piezaAbierta.mitad;
  let tope = g.position.y;
  for (let i = 0; i < 8; i++) tope = Math.max(tope, tmp2.set(i & 1 ? mt.x : -mt.x, i & 2 ? mt.y : -mt.y, i & 4 ? mt.z : -mt.z).applyMatrix4(g.matrixWorld).y);
  const escalaPanel = conLeccion && !renderer.xr.isPresenting ? escalaLeccionPC(Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z)) : 1;
  if (conLeccion) m.scale.setScalar(escalaPanel);
  const medio = conLeccion ? (rotuloLeccion.alto * escalaPanel) / 2 : 0.065; // la mitad del alto del rótulo
  // con botón de acción, el rótulo sube un renglón y el botón queda debajo de él
  const renglon = conAccion ? 0.13 : 0;
  // el tope de altura: el rótulo simple, 2,05 m; el panel de la lección, 1,95 m en el casco (en la PC manda la pantalla)
  let yRot = Math.min(tope + 0.05 + medio + renglon, !conLeccion ? 2.05 : renderer.xr.isPresenting ? 1.95 : 9);
  if (!renderer.xr.isPresenting) {
    // en la PC el rótulo no se sale de la pantalla. El simple: su centro, como mucho 27° por encima del centro de la mirada (la
    // caja de una pieza larga e inclinada, como la compuerta con su cañería, sube más que la pieza y lo mandaba afuera). El panel
    // de la lección, que es alto: su borde de arriba, a 1,5° del borde de la pantalla
    const sube = clamp(camara.getWorldDirection(tmp2).y, -0.7, 0.7);
    const dist = Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z);
    yRot = Math.min(yRot, conLeccion ? ojo.y + dist * Math.tan(Math.asin(sube) + THREE.MathUtils.degToRad(camara.fov / 2 - 1.5)) - medio : ojo.y + dist * Math.tan(Math.asin(sube) + 0.47) - 0.05);
  }
  m.position.set(g.position.x, yRot, g.position.z);
  m.rotation.set(0, Math.atan2(ojo.x - m.position.x, ojo.z - m.position.z), 0);
  if (conAccion) {
    accionPieza.malla.position.set(m.position.x, m.position.y - renglon, m.position.z);
    accionPieza.malla.rotation.copy(m.rotation);
    const fa = `${piezaAbierta.clave}|${piezaAbierta.abierta}|${hover === 'pieza_hojas'}`;
    if (fa !== accionFirma) {
      accionFirma = fa;
      pintarAccionPieza(piezaAbierta.abierta ? 'CERRAR LAS HOJAS' : 'ABRIR LAS HOJAS', 'ABIERTA: SIN FOTO · A VERIFICAR', hover === 'pieza_hojas');
    }
  }
  // el telón, con la forma de la pieza vista desde el alumno (un óvalo): detrás de las dos alas, un disco con el radio de la
  // esfera era una mancha de 2 m
  const ext = extensionPieza(ojo);
  telonPieza.position.copy(g.position);
  telonPieza.lookAt(ojo);
  telonPieza.scale.set(Math.max(0.3, Math.min(r, ext.der) * 1.7), Math.max(0.34, Math.min(r, Math.max(ext.arriba, ext.abajo)) * 1.8), 1);
  const enVR = renderer.xr.isPresenting;
  const pt = PUNTOS_AVION.find((p) => p.clave === piezaAbierta.clave) || {titulo: piezaAbierta.clave};
  const ayuda = enVR ? 'AGARRALA CON EL GRIP · CON LAS DOS MANOS CAMBIA DE TAMAÑO' : 'ARRASTRALA PARA GIRARLA · LA RUEDA CAMBIA EL TAMAÑO';
  if (conLeccion) {
    const rp = leccion.repaso;
    const hv = hover && (hover.startsWith('lec_') || hover === 'pieza_cerrar') ? hover : '';
    const av = avanceLeccion(leccion.clave);
    // (las perillas de las palancas, de a 2 % de su recorrido: mientras se las arrastra el panel no se repinta en cada cuadro)
    const perillas = Object.entries(leccion.palancas).map(([k, q]) => `${k}:${q.activa}:${Math.round(q.u * 50)}`).join(',');
    const f = `${leccion.clave}|${leccion.estado}|${hv}|${enVR}|${rp ? `${rp.estado.i},${rp.estado.elegida},${rp.estado.fin}` : '-'}|${av.estados.size}|${av.repaso}|${perillas}`;
    if (f !== leccionFirma) {
      leccionFirma = f;
      rotuloLeccion.pintar({titulo: pt.titulo, nota: pt.holoNota || '', ayuda, leccion: leccion.datos, estado: leccion.estado, hover: hv, repaso: rp, vistos: av.estados, mejor: av.repaso, palancas: leccion.palancas});
    }
    // los nombres de las partes: en el estado que los pide (PARTES), con la pieza ya quieta y fuera del repaso. En el repaso, sólo
    // después de contestar y si lo que se muestra SEÑALA una parte (la cabina: «mirá la pieza» y el cuadrante no se mueve: sin su
    // nombre no había nada que mirar)
    const estAhora = leccion.datos.estados.find((x) => x.id === leccion.estado);
    const est = !rp ? estAhora : rp.estado.elegida !== null && !rp.estado.fin && estAhora && Array.isArray(estAhora.partes) ? estAhora : null;
    const quieta = Math.abs(piezaAbierta.giro) < 0.1 && piezaAbierta.quieta && piezaAbierta.actitud.equals(piezaAbierta.actitudObjetivo);
    if (est && est.partes && quieta) {
      // en la PC la columna de nombres no se sale de la pantalla aunque el alumno agrande la pieza (encontrado con la rueda del mouse)
      const ladoMax = enVR ? Infinity : Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z) * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect * 0.96 - (rotulosPartes.ancho * escalaPanel) / ESCALA_LECCION_PC / 2;
      // La columna va a la derecha de la pieza, a la altura de su centro. Si la pieza es ancha y chata (las dos alas), va más
      // adentro y por debajo de ella: al costado quedaba a 45° de la mirada, y encima tapaba lo que nombra
      // (la nariz también es ancha, pero alta: debajo, los nombres se iban de la pantalla; va al costado, como las demás)
      const ancha = ext.der > 0.52 && ext.abajo < 0.2;
      // (en la PC, con la pieza más lejos de lo común, los nombres se agrandan lo mismo que el panel: se leen igual)
      const esc = escalaPanel / (enVR ? 1 : ESCALA_LECCION_PC);
      const lado = ancha ? 0.42 : Math.min(r, ext.der) + 0.06 + (rotulosPartes.ancho * esc) / 2;
      // (un estado puede señalar sólo algunas partes, por su nombre: la cabina, un mando por botón)
      const aMostrar = est.partes === true ? leccion.datos.partes : leccion.datos.partes.filter((p) => est.partes.includes(p.nombre));
      const baja = ancha ? ext.abajo + 0.07 + (Math.min(aMostrar.length, 5) * (rotulosPartes.alto + 0.03) * esc) / 2 : 0;
      // (en los puntos donde la tarjeta va a la izquierda del disco porque a la derecha está el ala, los nombres también)
      const haciaDonde = pt.lado === -1 ? -1 : 1;
      rotulosPartes.actualizar(aMostrar, {centro: g.position, radio: r, lado: haciaDonde * lado, baja, escala: esc, aMundo: (p, out) => piezaAbierta.aMundo(p, out), ladoMax}, ojo);
    }
    else rotulosPartes.actualizar(null);
    return;
  }
  rotulosPartes.actualizar(null);
  const f = `${piezaAbierta.clave}|${hover === 'pieza_cerrar'}|${enVR}`;
  if (f !== rotuloFirma) {
    rotuloFirma = f;
    pintarRotuloPieza(pt.titulo, hover === 'pieza_cerrar', pt.holoNota || '', ayuda);
  }
}
function cerrarPieza() {
  if (!piezaAbierta) return;
  piezaAbierta.liberar();
  piezaAbierta = null;
  leccion = null;
  leccionFirma = '';
  posePieza = 0;
  agarrePieza.length = 0;
  dosManosPieza = null;
  rotuloPieza.malla.visible = rotuloLeccion.malla.visible = telonPieza.visible = accionPieza.malla.visible = false;
  rotulosPartes.actualizar(null);
}
// La orientación de PRESENTACIÓN de la pieza abierta, vista desde donde está el alumno (ojo): derecha, con su «frente» hacia él
// (un giro sobre la vertical); las piezas chatas (el ala) además se inclinan hacia el alumno para verles la planta (un giro sobre
// el eje que va de su izquierda a su derecha). Con ella se abre la pieza, y a ella vuelve sola cuando la lección muestra los
// nombres de las partes (posePieza: el giro que falta se hace de a poco, salvo que el alumno la tenga agarrada)
const qPosePieza = new THREE.Quaternion();
const qInclinarPieza = new THREE.Quaternion();
const ePosePieza = new THREE.Euler();
const vPosePieza = new THREE.Vector3();
let posePieza = 0; // segundos que le quedan a la vuelta a la presentación (0 = no se está posando)
function orientacionPieza(ojo, out) {
  const g = piezaAbierta.grupo;
  const dx = g.position.x - ojo.x;
  const dz = g.position.z - ojo.z;
  const n = Math.hypot(dx, dz) || 1;
  const f = piezaAbierta.frente || [1, 0, 0];
  out.setFromEuler(ePosePieza.set(0, Math.atan2(-dx / n, -dz / n) - Math.atan2(f[0], f[2]), 0));
  if (piezaAbierta.inclinar) out.premultiply(qInclinarPieza.setFromAxisAngle(vPosePieza.set(-dz / n, 0, dx / n), piezaAbierta.inclinar));
  return out;
}
/** abre la pieza delante del alumno, a la altura del pecho y con su eje hacia él; si ya estaba abierta, la cierra */
function alternarPieza(clave) {
  const era = piezaAbierta && piezaAbierta.clave;
  cerrarPieza();
  cerrarResumen();
  if (era === clave || !PIEZAS_HOLO[clave] || !avionAT) return;
  piezaAbierta = PIEZAS_HOLO[clave]();
  leccion = LECCIONES[clave] ? {clave, datos: LECCIONES[clave], estado: null, repaso: null, valores: {}, palancas: {}} : null;
  if (leccion) for (const pl of leccion.datos.palancas || []) leccion.palancas[pl.id] = {u: pl.puntos[pl.puntos.length - 1][0], activa: false};
  const enVR = renderer.xr.isPresenting;
  const cam = enVR ? renderer.xr.getCamera() : camara;
  cam.getWorldPosition(tmp);
  cam.getWorldDirection(tmp2);
  const sube = clamp(tmp2.y, -0.6, 0.6); // el cabeceo de la mirada (su seno)
  tmp2.setY(0).normalize();
  const g = piezaAbierta.grupo;
  const ojo = tmp.clone();
  const adelante = tmp2.clone();
  // en la PC la pieza con lección va un poco más lejos: tienen que entrar en la pantalla ella y su panel, uno arriba del otro
  const ubicar = (dist, alTope = false) => {
    g.position.copy(ojo).addScaledVector(adelante, dist);
    if (enVR) g.position.y = leccion ? 1.15 : 1.3; // en el casco, a la altura de las manos (con lección, más abajo: arriba va su panel, que queda a la altura de los ojos, de 1,57 a 1,97 m)
    else {
      // en la PC, al centro de la pantalla (sigue el cabeceo de la mirada), para que entre entera; con lección, lo que queda al
      // centro es el conjunto de la pieza y su panel
      const centroMirada = ojo.y + (dist * sube) / Math.sqrt(1 - sube * sube);
      g.position.y = leccion ? clamp(centroMirada + 0.05 - (0.05 + rotuloLeccion.alto * escalaLeccionPC(dist)) / 2, 0.95, 1.6) : clamp(centroMirada, 1.15, 1.75); // 5 cm más arriba: abajo está la leyenda fija
    }
    g.quaternion.copy(orientacionPieza(ojo, qPosePieza));
    if (alTope) {
      // lo más arriba que entra: el panel contra el borde de arriba de la pantalla, y la pieza justo debajo
      const borde = ojo.y + dist * Math.tan(Math.asin(sube) + THREE.MathUtils.degToRad(camara.fov / 2 - 1.5));
      g.position.y = Math.max(g.position.y, borde - rotuloLeccion.alto * escalaLeccionPC(dist) - 0.05 - extensionPieza(ojo).arriba);
    }
  };
  let dist = !enVR && leccion ? DIST_LECCION_PC : 0.95;
  ubicar(dist);
  if (!enVR && leccion) {
    // una pieza alta (el tren, con el piso dibujado) no entra así: lo de abajo que queda más cerca del alumno es lo que se ve
    // más abajo, y caía detrás de la leyenda fija. Primero sube todo lo que el panel deja (hasta el borde de arriba de la
    // pantalla) y, si no alcanza, se aleja de a 5 cm (como mucho, 35: más lejos quedaría detrás del disco del punto). Se mira
    // con sus vértices (uno de cada dos), no con su caja: las esquinas de la caja del tren están vacías
    const mallas = piezaAbierta.interior.children.filter((o) => o.isMesh);
    const seSaleAbajo = () => {
      g.updateMatrixWorld(true);
      camara.updateMatrixWorld(true);
      for (const m of mallas) {
        const P = m.geometry.attributes.position;
        for (let i = 0; i < P.count; i += 2) if (tmp.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).project(camara).y < -0.86) return true; // la leyenda fija ocupa el 5 % de abajo de la pantalla
      }
      return false;
    };
    let alTope = false;
    while (seSaleAbajo()) {
      if (!alTope) alTope = true;
      else if (dist < DIST_LECCION_PC + 0.35) dist += 0.05;
      else break;
      ubicar(dist, alTope);
    }
  }
  // en el casco, con lección: el panel queda a la altura de los ojos y la pieza debajo, tan abajo como alta sea (entre 1,15 y
  // 1,30 m: las dos alas, que son chatas, van más arriba que la hélice o la cola). Una pieza muy alta (la tolva entera, de
  // arriba abajo) baja hasta 1,0 m: a 1,15 su panel quedaba de 1,71 a 2,10 m
  if (enVR && leccion) {
    const arriba = extensionPieza(ojo).arriba;
    g.position.y = clamp(ojo.y - rotuloLeccion.alto / 2 - 0.05 - arriba, clamp(1.15 - (arriba - 0.38), 1.0, 1.15), 1.3);
  }
  escena.add(g);
  piezaTocada = reloj - 4; // empieza a girar sola a los 2 s
  if (leccion) {
    ponerEstadoLeccion(leccion.datos.inicial, true); // la lección arranca con la pieza funcionando
    decirCurso(leccion.datos.estados.find((x) => x.id === leccion.datos.inicial).texto);
  }
}
// agarrar la pieza abierta (VR): una mano la lleva y la gira; dos manos la agrandan o la achican (de 0,3 a 3 veces)
const agarrePieza = [];
let dosManosPieza = null;
function tomarPiezaHolo(c) {
  if (!piezaAbierta) return false;
  const g = piezaAbierta.grupo;
  if (c.getWorldPosition(tmp).distanceTo(g.position) > (piezaAbierta.radio * g.scale.x) / piezaAbierta.escala0 + 0.12) return false;
  g.updateMatrixWorld(true);
  agarrePieza.push({mano: c, rel: new THREE.Matrix4().copy(c.matrixWorld).invert().multiply(g.matrixWorld)});
  return true;
}
function seguirPiezaHolo() {
  for (let i = agarrePieza.length - 1; i >= 0; i--)
    if (!agarrePieza[i].mano.userData.grip) {
      agarrePieza.splice(i, 1);
      dosManosPieza = null;
    }
  if (!piezaAbierta || !agarrePieza.length) return;
  const g = piezaAbierta.grupo;
  const {mano, rel} = agarrePieza[0];
  mHolo.multiplyMatrices(mano.matrixWorld, rel).decompose(g.position, g.quaternion, vEsc);
  if (agarrePieza.length > 1) {
    const d = agarrePieza[0].mano.getWorldPosition(tmp).distanceTo(agarrePieza[1].mano.getWorldPosition(tmp2));
    if (!dosManosPieza) dosManosPieza = {d0: d, s0: g.scale.x};
    g.scale.setScalar(clamp((dosManosPieza.s0 * d) / Math.max(0.05, dosManosPieza.d0), 0.3 * piezaAbierta.escala0, 3 * piezaAbierta.escala0));
    agarrePieza[0].rel.copy(mano.matrixWorld).invert().multiply(g.updateMatrix() || g.matrix);
  } else g.scale.copy(vEsc);
}
function saltarA(nombre) {
  const d = typeof nombre === 'string' ? DESTINOS[nombre] : nombre;
  if (!d || salto) return false;
  salto = {d, t: 0, movido: false};
  pararRecorrido();
  return true;
}
function pasoSalto(dt) {
  if (!salto) return;
  salto.t += dt;
  if (!salto.movido && salto.t >= 0.25) {
    cerrarPieza(); // un salto a otro lugar cierra la pieza abierta (entre dos puntos vecinos quedaba abierta, con su panel, junto a la tarjeta nueva)
    cerrarResumen();
    ponerEn(salto.d);
    salto.movido = true;
    if (salto.d === DESTINOS.mesa || salto.d === DESTINOS.desafios) aparicion = 0; // al llegar frente al motor, el holograma aparece de a poco (reserva de la T11)
  }
  const t = salto.t;
  fundido.material.opacity = t < 0.25 ? t / 0.25 : t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.3);
  fundido.visible = fundido.material.opacity > 0.001;
  if (t >= 0.65) salto = null;
}
// se arranca en la partida (H2, junto al portón), salvo ?inicio=mesa
if (panelAtril && PARAM.get('inicio') !== 'mesa') ponerEn(DESTINOS.partida);
const manos = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({color: 0x9fe3ff, transparent: true, opacity: 0.7}));
  linea.scale.z = 0.6;
  c.add(linea);
  c.userData = {linea, grip: false, gripNuevo: false, gatillo: false};
  c.addEventListener('selectend', () => (c.userData.gatillo = false));
  c.addEventListener('selectstart', () => {
    c.userData.gatillo = true; // mientras sigue apretado, la palanca de la lección sigue al rayo (manosVR)
    audio.iniciar();
    if (panelVR.visible) return panelVR.gatillo(c);
    const a = apuntado(rayoDesdeControl(c));
    if (a && a.id) accionar(a);
    else if (senalarDesafio(rayoDesdeControl(c))) {
      /* armando el motor: el gatillo señaló una sección */
    } else if (!tocarMarca(rayoDesdeControl(c), !!a)) intentarIdentificar(rayoDesdeControl(c)); // el modo mecánico: el gatillo sobre el holograma responde «señalá…»
  });
  c.addEventListener('squeezestart', () => Object.assign(c.userData, {grip: true, gripNuevo: true}));
  c.addEventListener('squeezeend', () => (c.userData.grip = false));
  jugador.add(c);
  return c;
});
let giroArmado = true;
let pausaPrevia = false;
function leerJoysticks(dt) {
  const ses = renderer.xr.getSession();
  if (!ses) return;
  let pausa = false;
  for (const src of ses.inputSources) {
    const gp = src.gamepad;
    if (gp && gp.buttons[5] && gp.buttons[5].pressed) pausa = true; // B / Y (xr-standard: botón 5)
    if (!gp || gp.axes.length < 2) continue;
    const x = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
    const y = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
    if (src.handedness === 'left') caminar(dt, Math.abs(x) > 0.15 ? x : 0, Math.abs(y) > 0.15 ? y : 0);
    else if (src.handedness === 'right') {
      if (giroArmado && Math.abs(x) > 0.7) {
        camara.getWorldPosition(tmp);
        jugador.rotation.y -= Math.sign(x) * (Math.PI / 6);
        jugador.updateMatrixWorld(true);
        camara.getWorldPosition(tmp2);
        jugador.position.add(tmp.sub(tmp2)).setY(0);
        giroArmado = false;
      } else if (Math.abs(x) < 0.3) giroArmado = true;
    }
  }
  if (pausa && !pausaPrevia) {
    if (panelVR.visible) panelVR.ocultar();
    else abrirPausa();
  }
  pausaPrevia = pausa;
}
let hoverVR = null;
// agarrar el holograma: grip cerca de él (y no de una palanca). Con una mano se lleva y se gira; con las dos, además se agranda o
// se achica (de 0,2 a 1:1 del real). Queda donde se suelta hasta «A LA MESA».
const agarreHolo = [];
let dosManos = null;
const mHolo = new THREE.Matrix4();
const vEsc = new THREE.Vector3();
// «cerca» = dentro de la caja de los cuerpos del motor más 6 cm. Antes era una esfera de 0,5 m alrededor del centro, que llegaba a
// las puntas de las palancas: un grip que erraba la palanca por poco agarraba el holograma (lo encontró probarMandos, 15/11)
const cajaHolo = new THREE.Box3();
const cajaTmp = new THREE.Box3();
function cercaDelHolograma(c) {
  c.getWorldPosition(tmp);
  cajaHolo.makeEmpty();
  for (const o of holo ? holo.cuerpos.map((x) => x.malla) : [motorGrupo]) cajaHolo.union(cajaTmp.setFromObject(o));
  return cajaHolo.expandByScalar(0.06).containsPoint(tmp);
}
// con la cabeza adentro del holograma (agrandado a tamaño real, para caminarlo) las capas aditivas se apilan y no se ve nada: se
// apaga de a poco, hasta el 20 % a 25 cm adentro de la caja de los cuerpos (en el marco del motor: la caja no crece al girarlo)
const cajaLocalHolo = new THREE.Box3();
if (holo) {
  motorGrupo.updateMatrixWorld(true);
  const inv = motorGrupo.matrixWorld.clone().invert();
  for (const {malla} of holo.cuerpos) {
    malla.geometry.computeBoundingBox();
    cajaLocalHolo.union(cajaTmp.copy(malla.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, malla.matrixWorld)));
  }
}
const ojoLocal = new THREE.Vector3();
function brilloPorCabeza() {
  if (!holo) return 1;
  (renderer.xr.isPresenting ? renderer.xr.getCamera() : camara).getWorldPosition(ojoLocal);
  motorGrupo.worldToLocal(ojoLocal);
  const {min, max} = cajaLocalHolo;
  const adentro = Math.min(ojoLocal.x - min.x, max.x - ojoLocal.x, ojoLocal.y - min.y, max.y - ojoLocal.y, ojoLocal.z - min.z, max.z - ojoLocal.z);
  return adentro <= 0 ? 1 : 1 - 0.8 * ss(0, 0.25, adentro * motorGrupo.scale.x);
}
let giroRayo = null;
function angulosDelRayo(c) {
  const d = rayoDesdeControl(c).ray.direction;
  return {yaw: Math.atan2(d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1))};
}
function rayoTocaHolograma(c) {
  const r = rayoDesdeControl(c);
  cajaHolo.makeEmpty();
  for (const o of holo ? holo.cuerpos.map((x) => x.malla) : [motorGrupo]) cajaHolo.union(cajaTmp.setFromObject(o));
  return r.ray.intersectsBox(cajaHolo);
}
function manosVR() {
  hoverVR = null;
  marcaVR = -1;
  for (const c of manos) {
    let agarroControl = false;
    if (ubicar.mano === c && !c.userData.grip) soltarPieza();
    if (c.userData.gripNuevo && !panelVR.visible) agarroControl = tomarPiezaHolo(c); // la pieza abierta en holograma (T11)
    if (c.userData.gripNuevo && !panelVR.visible && !ubicar.pieza && !agarroControl) agarroControl = tomarConMano(c); // las piezas del banco (T8)
    if (controles && !panelVR.visible && !agarroControl) agarroControl = controles.manoVR(c, c.userData.grip, c.userData.gripNuevo);
    const gripLibre = c.userData.gripNuevo && !agarroControl && !panelVR.visible;
    if (gripLibre && !enCapo && cercaDelHolograma(c)) {
      motorGrupo.updateMatrixWorld(true);
      agarreHolo.push({mano: c, rel: new THREE.Matrix4().copy(c.matrixWorld).invert().multiply(motorGrupo.matrixWorld)});
      poseManual = true;
      pararRecorrido();
    } else if (gripLibre && !enCapo && !giroRayo && rayoTocaHolograma(c)) {
      // de lejos (T11): el grip con el rayo sobre el holograma lo gira en su lugar, como un plato
      giroRayo = {mano: c, ...angulosDelRayo(c), yaw0: pose.yaw, pitch0: pose.pitch};
      poseManual = true;
      pararRecorrido();
    }
    if (giroRayo && giroRayo.mano === c && !c.userData.grip) giroRayo = null;
    if (!c.userData.grip)
      for (let i = agarreHolo.length - 1; i >= 0; i--)
        if (agarreHolo[i].mano === c) {
          agarreHolo.splice(i, 1);
          dosManos = null;
        }
    c.userData.gripNuevo = false;
    if (panelVR.visible) {
      const d = panelVR.apuntar(c);
      c.userData.linea.scale.z = d ?? 0.6;
      continue;
    }
    const a = apuntado(rayoDesdeControl(c));
    c.userData.linea.scale.z = a ? a.distancia : 0.6;
    if (a && a.tipo === 'panel') hoverVR = a.id;
    // una marca del recorrido bajo el rayo: se agranda y el rayo se estira hasta ella (así se ve que el gatillo va a llevar ahí)
    const m = marcaBajoElRayo(rayo, !!a);
    if (m) {
      marcaVR = m.i;
      c.userData.linea.scale.z = m.distancia;
    }
    if (c.userData.gatillo && a && a.id && a.id.startsWith('lec_p_')) ponerPalancaLeccion(a.u, a.id.slice(6)); // con el gatillo apretado, la palanca sigue al rayo
  }
  if (controles) controles.actualizar();
  seguirPiezaHolo();
  if (giroRayo && !agarreHolo.length) {
    // mover el rayo a los costados lo gira sobre la vertical; subirlo o bajarlo lo inclina (3 veces el ángulo de la mano)
    const a = angulosDelRayo(giroRayo.mano);
    pose.yaw = giroRayo.yaw0 + (a.yaw - giroRayo.yaw) * 3;
    pose.pitch = clamp(giroRayo.pitch0 - (a.pitch - giroRayo.pitch) * 3, -1.2, 1.2);
    aplicarPose();
  }
  if (agarreHolo.length) {
    const {mano, rel} = agarreHolo[0];
    mHolo.multiplyMatrices(mano.matrixWorld, rel).decompose(motorGrupo.position, motorGrupo.quaternion, vEsc);
    if (agarreHolo.length > 1) {
      const d = agarreHolo[0].mano.getWorldPosition(tmp).distanceTo(agarreHolo[1].mano.getWorldPosition(tmp2));
      if (!dosManos) dosManos = {d0: d, s0: motorGrupo.scale.x};
      motorGrupo.scale.setScalar(clamp((dosManos.s0 * d) / Math.max(0.05, dosManos.d0), ESCALA_MIN, ESCALA_MAX));
      agarreHolo[0].rel.copy(mano.matrixWorld).invert().multiply(motorGrupo.updateMatrix() || motorGrupo.matrix);
    } else motorGrupo.scale.copy(vEsc);
  }
}

// ------------------------------------------------------------ prueba de los mandos de VR sin casco (reserva de la T2)
// Pone los dos controles de renderer.xr (los mismos objetos que mueve el casco: hijos del jugador, con la matriz puesta a mano como la
// pone WebXR) donde iría la mano y corre el mismo código del cuadro de VR: manosVR() y el evento selectstart. Cubre el grip en las
// palancas, el gatillo en los paneles, en los botones de la mesa y en la pausa, y agarrar el holograma con una y con dos manos. No
// cubre el seguimiento real, los botones del gamepad (B/Y, joysticks) ni cómo se siente: eso, sólo en el Quest.
const vUno = new THREE.Vector3(1, 1, 1);
const ADELANTE = new THREE.Vector3(0, 0, -1);
function ponerMano(c, pos, mirarA = null, quat = null) {
  jugador.updateMatrixWorld(true);
  const q = quat ? quat.clone() : new THREE.Quaternion();
  if (mirarA) q.setFromUnitVectors(ADELANTE, mirarA.clone().sub(pos).normalize());
  c.matrix.multiplyMatrices(new THREE.Matrix4().copy(jugador.matrixWorld).invert(), new THREE.Matrix4().compose(pos, q, vUno));
  c.matrix.decompose(c.position, c.quaternion, c.scale);
  c.updateMatrixWorld(true);
}
function cuadroVR(n = 1) {
  for (let i = 0; i < n; i++) {
    manosVR();
    pasoUbicar();
    sincronizarPalancas(1 / 72);
  }
}
const apretarGrip = (c) => Object.assign(c.userData, {grip: true, gripNuevo: true});
const soltarGrip = (c) => (c.userData.grip = false);
/** la punta de una palanca con el ángulo a (lógico, −0,9 adelante … 0,15 atrás), en el mundo */
function puntaCon(p, a) {
  raizMesa.updateWorldMatrix(true, false);
  const t = a * p.escala;
  return raizMesa.localToWorld(p.pivote.clone().add(new THREE.Vector3(0, p.alto * Math.cos(t), p.alto * Math.sin(t))));
}
/** apunta la mano a un punto desde 40 cm (del lado del alumno) y aprieta el gatillo */
function gatilloEn(c, punto, normal) {
  ponerMano(c, punto.clone().addScaledVector(normal, 0.4), punto);
  c.dispatchEvent({type: 'selectstart'});
  cuadroVR();
  c.dispatchEvent({type: 'selectend'});
}
/** las pruebas no tienen que dejar marcas en el camino del alumno */
const guardarCamino = () => ({
  ...camino,
  estaciones: new Set(camino.estaciones),
  fallas: new Set(camino.fallas),
  lecciones: Object.fromEntries(Object.entries(camino.lecciones).map(([k, v]) => [k, {estados: new Set(v.estados), repaso: v.repaso}])),
});
const restaurarCamino = (c) => Object.assign(camino, c);
function probarMandos() {
  const caminoAntes = guardarCamino();
  const sAntes = {...s};
  const inpAntes = {...inp};
  const vozAntes = audio.vozOn;
  audio.vozOn = false; // que la prueba no hable
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  const [m0, m1] = manos;
  const lejos = new THREE.Vector3(0, -5, 0); // bajo el piso: fuera del alcance de todo
  const v = new THREE.Vector3();
  pararRecorrido();
  cerrarPreguntas();
  if (panelVR.visible) panelVR.ocultar();
  // estas pruebas son del motor sobre la mesa: con el alumno parado junto al avión el motor va dentro del capó y fallaban (no era
  // un error del juego sino del lugar). El alumno va frente a la mesa, y al final vuelve a donde estaba
  const lugarAntes = {pos: jugador.position.clone(), yaw, pitch};
  cerrarPieza();
  cerrarResumen();
  ponerEn(DESTINOS.mesa);
  avanzar(1 / 60);
  avanzar(1 / 60);
  poseManual = false;
  for (const c of manos) {
    soltarGrip(c);
    ponerMano(c, lejos);
  }
  cuadroVR();
  if (controles) {
    const pal = (n) => controles.palancas.find((p) => p.nombre === n);
    // 1) POTENCIA: grip en la punta (atrás, ralentí) y la mano la lleva adelante por su arco
    const pla = pal('levPLA');
    inp.pla = 0;
    sincronizarPalancas(1);
    ponerMano(m0, puntaCon(pla, A_MAX));
    apretarGrip(m0);
    cuadroVR();
    ok('grip en la punta de POTENCIA la agarra', pla.agarre === m0);
    for (let k = 1; k <= 12; k++) {
      ponerMano(m0, puntaCon(pla, A_MAX + ((A_MIN - A_MAX) * k) / 12));
      cuadroVR();
    }
    ok('la mano adelante → potencia 100 %', inp.pla > 0.97, +inp.pla.toFixed(3));
    soltarGrip(m0);
    cuadroVR();
    ok('al soltar, la palanca queda suelta y en su lugar', !pla.agarre && inp.pla > 0.97 && Math.abs(pla.ang - A_MIN) < 0.03, +pla.ang.toFixed(3));
    // 2) CONDICIÓN: soltada entre muescas va a la más cercana
    const cl = pal('levCL');
    inp.cl = 0;
    sincronizarPalancas(1);
    ponerMano(m0, puntaCon(cl, MUESCAS[0]));
    apretarGrip(m0);
    cuadroVR();
    for (let k = 1; k <= 8; k++) {
      ponerMano(m0, puntaCon(cl, MUESCAS[0] + ((-0.33 - MUESCAS[0]) * k) / 8));
      cuadroVR();
    }
    soltarGrip(m0);
    cuadroVR(60);
    ok('CONDICIÓN soltada cerca de la muesca del medio → RALENTÍ BAJO', inp.cl === 1 && Math.abs(cl.ang - MUESCAS[1]) < 0.01, {cl: inp.cl, ang: +cl.ang.toFixed(3)});
    // 3) HÉLICE atrás → bandera
    const prop = pal('levPROP');
    inp.prop = 1;
    sincronizarPalancas(1);
    ponerMano(m1, puntaCon(prop, A_MIN));
    apretarGrip(m1);
    cuadroVR();
    for (let k = 1; k <= 12; k++) {
      ponerMano(m1, puntaCon(prop, A_MIN + ((A_MAX - A_MIN) * k) / 12));
      cuadroVR();
    }
    soltarGrip(m1);
    cuadroVR();
    ok('HÉLICE atrás → bandera', inp.prop < FEATHER, +inp.prop.toFixed(3));
    // 4) un grip que no llega (15 cm antes de la punta, del lado del alumno) no agarra nada: ni la palanca ni el holograma. (A 12 cm
    // agarra la HÉLICE, que está a 9 cm: controles.js toma la punta más cercana a menos de 10 cm. Y 12 cm por ENCIMA de la punta de
    // POTENCIA agarra el holograma, y está bien: es 5 cm más allá de su punta derecha)
    ponerMano(m0, puntaCon(pla, -0.4).add(new THREE.Vector3(0, 0, 0.15)));
    apretarGrip(m0);
    cuadroVR();
    ok('grip 15 cm antes de una palanca no agarra nada', controles.palancas.every((p) => !p.agarre) && !agarreHolo.length, {
      palancas: controles.palancas.filter((p) => p.agarre).map((p) => p.nombre),
      holograma: agarreHolo.length,
      mano: m0.getWorldPosition(new THREE.Vector3()).toArray().map((x) => +x.toFixed(3)),
    });
    soltarGrip(m0);
    cuadroVR();
  } else ok('mesa.glb con las palancas', false, 'no cargó');
  // 5) gatillo en los paneles: una estación, una falla, CORTE
  const normal = (m) => new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()));
  for (const [panel, id, cond, txt] of [
    [panelEstaciones, 'st3', () => estacion === 3, 'gatillo en ESTACIÓN 3'],
    [panelEstaciones, 'v_corte', () => corte === true, 'gatillo en CORTE'],
    [panelMotor, 'f_hot', () => inp.fault === 'hot', 'gatillo en ARRANQUE CALIENTE'],
    [panelMotor, 'f_none', () => inp.fault === 'none', 'gatillo en SIN FALLA'],
  ]) {
    gatilloEn(m1, panel.centro(id, v), normal(panel.malla));
    ok(txt, cond(), {id});
  }
  // 6) gatillo en el botón A RALENTÍ de la mesa
  const btn = botones3D.btnRALENTI;
  if (btn) {
    inp.pla = 0.7;
    btn.malla.geometry.computeBoundingSphere();
    const centro = btn.malla.localToWorld(btn.malla.geometry.boundingSphere.center.clone());
    gatilloEn(m1, centro, new THREE.Vector3(0, 0.7, 0.7).normalize());
    ok('gatillo en A RALENTÍ', inp.pla === 0, +inp.pla.toFixed(3));
  }
  // 7) la pausa: el gatillo en «Motor a ralentí»
  inp.pla = 0.7;
  abrirPausa();
  panelVR.malla.updateWorldMatrix(true, false);
  {
    // el botón 1 («Motor a ralentí») con la misma grilla que dibuja panelvr.js (1024 × 680 px; 4 columnas si hay más de 4 botones)
    // tantos botones como arma abrirPausa(): Seguir, Motor a ralentí, A la mesa, A la partida, [Al AT-802, Al Cessna, A los bancos], Volver a la cabina, Salir de VR
    const n = hangar ? 9 : 6;
    const cols = n > 4 ? 4 : n;
    const bw = (1024 - 80 - (cols - 1) * 14) / cols;
    const bh = n > 4 ? 56 : 80;
    const y0 = n > 4 ? 680 - 30 - Math.ceil(n / cols) * (bh + 12) : 680 - 120;
    const u = 40 + (1 % cols) * (bw + 14) + bw / 2;
    const vv = y0 + Math.floor(1 / cols) * (bh + 12) + bh / 2;
    const {width, height} = panelVR.malla.geometry.parameters;
    const enRalenti = panelVR.malla.localToWorld(new THREE.Vector3((u / 1024 - 0.5) * width, (0.5 - vv / 680) * height, 0));
    gatilloEn(m1, enRalenti, normal(panelVR.malla));
  }
  ok('pausa: gatillo en «Motor a ralentí» la cierra y pone ralentí', !panelVR.visible && inp.pla === 0, {pausa: panelVR.visible});
  if (panelVR.visible) panelVR.ocultar(); // que no se coma los gatillos de las pruebas que siguen
  // 8) el holograma con una mano: lo lleva 20 cm y lo gira 30° (en la presentación de la mesa, al 35 %)
  const presAntes = presentacion;
  presentacion = 'mesa';
  Object.assign(pose, {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]});
  aplicarPose();
  for (const c of manos) ponerMano(c, lejos);
  cuadroVR();
  motorGrupo.updateMatrixWorld(true);
  const pMano0 = CENTRO_HOLO.clone().add(new THREE.Vector3(0.12, 0, 0.1));
  ponerMano(m0, pMano0);
  apretarGrip(m0);
  cuadroVR();
  ok('grip junto al holograma lo agarra', agarreHolo.length === 1 && poseManual);
  const antes = motorGrupo.matrixWorld.clone();
  const mano0 = m0.matrixWorld.clone();
  const giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6);
  ponerMano(m0, pMano0.clone().add(new THREE.Vector3(0.2, 0.05, 0)), null, giro);
  cuadroVR();
  motorGrupo.updateMatrixWorld(true);
  const esperado = new THREE.Matrix4().multiplyMatrices(m0.matrixWorld, mano0.clone().invert()).multiply(antes);
  const pe = new THREE.Vector3().setFromMatrixPosition(esperado);
  const pr = new THREE.Vector3().setFromMatrixPosition(motorGrupo.matrixWorld);
  const qe = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(esperado));
  const qr = motorGrupo.getWorldQuaternion(new THREE.Quaternion());
  ok('una mano lo lleva y lo gira con ella', pe.distanceTo(pr) < 0.002 && qe.angleTo(qr) < 0.01, {errorMm: +(pe.distanceTo(pr) * 1000).toFixed(2), errorGrados: +THREE.MathUtils.radToDeg(qe.angleTo(qr)).toFixed(2)});
  // 9) con las dos manos: separarlas al doble lo agranda al doble; al séxtuple, el tope (el doble del tamaño real)
  const s0 = motorGrupo.scale.x;
  const pA = m0.getWorldPosition(new THREE.Vector3());
  const pB = pA.clone().add(new THREE.Vector3(-0.2, 0, 0));
  ponerMano(m1, pB);
  apretarGrip(m1);
  cuadroVR();
  ok('el grip de la otra mano se suma', agarreHolo.length === 2);
  ponerMano(m1, pA.clone().add(new THREE.Vector3(-0.4, 0, 0)));
  cuadroVR();
  ok('manos al doble de distancia → el doble de tamaño', Math.abs(motorGrupo.scale.x - Math.min(ESCALA_MAX, 2 * s0)) < 0.005, {antes: +s0.toFixed(3), despues: +motorGrupo.scale.x.toFixed(3)});
  ponerMano(m1, pA.clone().add(new THREE.Vector3(-1.6, 0, 0)));
  cuadroVR();
  ok('al separarlas mucho, tope: el doble del tamaño real', Math.abs(motorGrupo.scale.x - ESCALA_MAX) < 1e-6, +motorGrupo.scale.x.toFixed(3));
  // de vuelta a tamaño real antes de soltar (las pruebas que siguen están hechas con el motor a 1:1)
  ponerMano(m1, pA.clone().add(new THREE.Vector3(-0.2 / s0, 0, 0)));
  cuadroVR();
  soltarGrip(m0);
  soltarGrip(m1);
  cuadroVR();
  ok('al soltar las dos, queda donde está', agarreHolo.length === 0 && poseManual && Math.abs(motorGrupo.scale.x - 1) < 1e-6);
  // 10) a tamaño real, con la cabeza en el centro del motor se apaga al 20 %; a 1 m de su costado, entero
  if (holo) {
    const camAntes = camara.position.clone();
    const centroMotor = motorGrupo.localToWorld(cajaLocalHolo.getCenter(new THREE.Vector3()));
    jugador.updateMatrixWorld(true);
    camara.position.copy(jugador.worldToLocal(centroMotor.clone()));
    camara.updateMatrixWorld(true);
    const bAdentro = brilloPorCabeza();
    camara.position.copy(jugador.worldToLocal(centroMotor.clone().add(new THREE.Vector3(0, 0, 1.2))));
    camara.updateMatrixWorld(true);
    const bAfuera = brilloPorCabeza();
    camara.position.copy(camAntes);
    camara.updateMatrixWorld(true);
    ok('con la cabeza adentro se apaga (20 %) y afuera vuelve', Math.abs(bAdentro - 0.2) < 0.01 && bAfuera === 1, {adentro: +bAdentro.toFixed(3), afuera: bAfuera});
  }
  // 11) el atril de partida: gatillo en «IR A · BANCOS» → fundido y la cabeza en los bancos; «MODO PILOTO» → a la mesa
  if (panelAtril) {
    const jAntes = jugador.position.clone();
    const yawAntes = yaw;
    const pitchAntes = pitch;
    ponerEn(DESTINOS.partida);
    gatilloEn(m1, panelAtril.centro('ir_bancos', v), normal(panelAtril.malla));
    pasoSalto(0.3);
    pasoSalto(0.4);
    const llego = Math.hypot(jugador.position.x - DESTINOS.bancos.x, jugador.position.z - DESTINOS.bancos.z) < 0.01 && !salto && !fundido.visible;
    ok('atril: gatillo en IR A BANCOS lleva a los bancos (con fundido)', llego, jugador.position.toArray().map((x) => +x.toFixed(2)));
    ponerEn(DESTINOS.partida);
    gatilloEn(m1, panelAtril.centro('recorrer', v), normal(panelAtril.malla));
    pasoSalto(0.3);
    pasoSalto(0.4);
    const d1 = fam ? fam.destino(primerPendiente()) : DESTINOS.at802; // (la primera lección que falta: con avance guardado en el aparato no es la 1)
    ok('atril: el botón del curso lleva a la primera lección que falta', Math.hypot(jugador.position.x - d1.x, jugador.position.z - d1.z) < 0.01);
    jugador.position.copy(jAntes);
    yaw = yawAntes;
    pitch = pitchAntes;
  }
  // 12) ubicar las piezas del banco (T8): acierto, error y suelta lejos
  if (piezasBanco.ignitor) {
    const antes = {aciertos: ubicar.aciertos, errores: ubicar.errores, puestas: {...ubicar.puestas}};
    const llevar = (clave, destino) => {
      const p = piezasBanco[clave];
      ponerMano(m0, p.getWorldPosition(new THREE.Vector3()));
      apretarGrip(m0);
      cuadroVR();
      const tomada = ubicar.pieza === p;
      ponerMano(m0, destino);
      cuadroVR();
      const marca = marcaLugar.visible;
      soltarGrip(m0);
      cuadroVR();
      return {tomada, marca, enCasa: p.position.distanceTo(p.userData.casa) < 1e-6};
    };
    const r1 = llevar('ignitor', lugarEnMundo('ignitor', new THREE.Vector3()));
    ok('ubicar: el ignitor se agarra con el grip, su lugar titila y soltado ahí es acierto', r1.tomada && r1.marca && ubicar.aciertos === antes.aciertos + 1 && !!ubicar.puestas.ignitor && r1.enCasa, r1);
    const r2 = llevar('alabe', lugarEnMundo('ignitor', new THREE.Vector3()));
    ok('ubicar: el álabe soltado en el lugar del ignitor es error y marca su lugar', r2.tomada && ubicar.errores === antes.errores + 1 && ubicar.marca === 'alabe' && r2.enCasa, r2);
    const r3 = llevar('inyector', motorGrupo.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 1.4)));
    ok('ubicar: soltado lejos vuelve a su bandeja sin contar', r3.tomada && ubicar.aciertos === antes.aciertos + 1 && ubicar.errores === antes.errores + 1 && r3.enCasa, r3);
    for (const [k, copia] of Object.entries(ubicar.puestas)) if (!antes.puestas[k]) {
      eng.root.remove(copia);
      delete ubicar.puestas[k];
    }
    Object.assign(ubicar, {aciertos: antes.aciertos, errores: antes.errores, marcaHasta: 0});
  }
  // 13) a tamaño real (T11): 1:1, centrado sobre su aro y entero a la vista desde el lugar del alumno; los botones lo llevan y lo traen
  {
    for (const c of manos) ponerMano(c, lejos);
    cuadroVR();
    accionar({tipo: 'panel', id: 'v_real'});
    Object.assign(pose, {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]});
    aplicarPose();
    motorGrupo.updateMatrixWorld(true); // la caja se mide con las matrices al día (fuera del cuadro no se actualizan solas)
    cajaHolo.makeEmpty();
    for (const o of holo ? holo.cuerpos.map((x) => x.malla) : [motorGrupo]) cajaHolo.union(cajaTmp.setFromObject(o));
    const tam = cajaHolo.getSize(new THREE.Vector3());
    const cen = cajaHolo.getCenter(new THREE.Vector3());
    const C = PRESENTACIONES.real.centro;
    // el ojo del alumno en su lugar, mirando al centro, con el campo de un casco (90° de ancho y de alto)
    const ojo = new THREE.PerspectiveCamera(90, 1, 0.05, 50);
    ojo.position.set(INICIO.pos.x, ALTURA_OJOS, INICIO.pos.z);
    ojo.lookAt(C);
    ojo.updateMatrixWorld(true);
    let peor = 0;
    for (const x of [cajaHolo.min.x, cajaHolo.max.x]) for (const y of [cajaHolo.min.y, cajaHolo.max.y]) for (const z of [cajaHolo.min.z, cajaHolo.max.z]) {
      const q = new THREE.Vector3(x, y, z).project(ojo);
      peor = Math.max(peor, Math.abs(q.x), Math.abs(q.y));
    }
    ok('tamaño real: escala 1:1 y 1,9 m de largo', Math.abs(motorGrupo.scale.x - 1) < 1e-6 && tam.x > 1.8 && tam.x < 2.1, {largo: +tam.x.toFixed(2), alto: +tam.y.toFixed(2), fondo: +tam.z.toFixed(2)});
    ok('tamaño real: centrado sobre el aro del piso', Math.hypot(cen.x - C.x, cen.z - C.z) < 0.2 && Math.abs(cen.y - C.y) < 0.2, cen.toArray().map((x) => +x.toFixed(2)));
    ok('tamaño real: entra entero desde el lugar del alumno', peor < 0.75, {ocupa: +peor.toFixed(2), distancia: +ojo.position.distanceTo(C).toFixed(2)});
    // girarlo de lejos con el rayo: 10° de la mano a la derecha son 30° del motor
    const yaw0 = pose.yaw;
    const desde = new THREE.Vector3(0.25, 1.25, INICIO.pos.z);
    ponerMano(m0, desde, C);
    apretarGrip(m0);
    cuadroVR();
    const tomado = !!giroRayo && !agarreHolo.length;
    const dir = C.clone().sub(desde).applyAxisAngle(new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(10));
    ponerMano(m0, desde, desde.clone().add(dir));
    cuadroVR();
    const girado = THREE.MathUtils.radToDeg(pose.yaw - yaw0);
    soltarGrip(m0);
    cuadroVR();
    ok('tamaño real: el grip con el rayo lo gira en su lugar (10° de la mano → 30°)', tomado && Math.abs(girado - 30) < 1.5 && !giroRayo, {grados: +girado.toFixed(1)});
    accionar({tipo: 'panel', id: 'v_mesa'});
    Object.assign(pose, {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]});
    aplicarPose();
    ok('A LA MESA lo deja al 35 % sobre la mesa', presentacion === 'mesa' && Math.abs(motorGrupo.scale.x - ESCALA_HOLO) < 1e-6 && motorGrupo.position.distanceTo(CENTRO_HOLO) < 0.5, +motorGrupo.scale.x.toFixed(3));
    presentacion = presAntes;
  }
  // CAMINAR (30/11, Iván: «una vez que entrás a la oficina del fondo no salís más»). De la oficina se sale por la puerta; el vidrio
  // no se cruza; y el choque se mide donde está la CABEZA: en el casco la cabeza se aparta del origen del jugador, y midiendo en el
  // origen la puerta no se podía embocar y el vidrio se cruzaba
  if (hangar && datosPuertaOficina) {
    const zP = datosPuertaOficina.z + DESPLAZAR_HANGAR; // la pared del frente de la oficina, en el mundo
    const [x0P, x1P] = datosPuertaOficina.x;
    const xP = (x0P + x1P) / 2;
    const camAntes = {pos: camara.position.clone(), quat: camara.quaternion.clone()};
    const andar = (xCabeza, zCabeza, aparte = [0, 0], seg = 4) => {
      jugador.position.set(xCabeza - aparte[0], 0, zCabeza - aparte[1]);
      camara.position.set(aparte[0], ALTURA_OJOS, aparte[1]); // lo que la cabeza se aparta del origen del jugador (en el casco)
      camara.rotation.set(0, Math.PI, 0); // mirando hacia +z: para donde está la puerta
      let xMin = Infinity;
      let xMax = -Infinity;
      for (let k = 0; k < seg * 60; k++) {
        caminar(1 / 60, 0, -1);
        camara.getWorldPosition(tmp);
        if (Math.abs(tmp.z - zP) < 0.3) {
          xMin = Math.min(xMin, tmp.x);
          xMax = Math.max(xMax, tmp.x);
        }
      }
      return {x: +tmp.x.toFixed(2), z: +tmp.z.toFixed(2), cruzaPor: xMin <= xMax ? [+xMin.toFixed(2), +xMax.toFixed(2)] : null};
    };
    const porLaPuerta = andar(xP, zP - 3);
    const contraElVidrio = andar(x0P - 2, zP - 2);
    const cabezaEnLaPuerta = andar(xP, zP - 3, [0.6, 0.3]);
    const cabezaEnElVidrio = andar(x1P + 0.4, zP - 3, [0.9, 0]); // la cabeza frente al vidrio; el origen del jugador, frente a la puerta
    camara.position.copy(camAntes.pos);
    camara.quaternion.copy(camAntes.quat);
    ok('caminar: de la oficina se sale por la puerta (1 m o más de paso) y el vidrio no se cruza', porLaPuerta.z > zP + 1 && contraElVidrio.z < zP - 0.2 && x1P - x0P - 0.5 >= 1, {porLaPuerta, contraElVidrio, paso: +(x1P - x0P - 0.5).toFixed(2)});
    ok('caminar: el choque se mide en la cabeza (cabeza apartada del origen, como en el casco): pasa si la CABEZA está frente a la puerta y no pasa si está frente al vidrio', cabezaEnLaPuerta.z > zP + 1 && !!cabezaEnLaPuerta.cruzaPor && cabezaEnLaPuerta.cruzaPor[0] > x0P + 0.2 && cabezaEnLaPuerta.cruzaPor[1] < x1P - 0.2 && cabezaEnElVidrio.z < zP - 0.2, {cabezaEnLaPuerta, cabezaEnElVidrio});
  }
  // dejar todo como al principio: el holograma en su lugar, sin estación, sin corte, motor a ralentí
  for (const c of manos) ponerMano(c, lejos);
  cuadroVR();
  poseManual = false;
  Object.assign(pose, {...POSE_BASE, objetivo: [...POSE_BASE.objetivo]});
  aplicarPose(); // de una: sin cuadros (la pestaña de fondo) el holograma quedaba a tamaño real
  estacion = 0;
  corte = false;
  s = sAntes; // el motor, como estaba (parado si nadie lo arrancó)
  Object.assign(inp, inpAntes);
  restaurarCamino(caminoAntes);
  jugador.position.copy(lugarAntes.pos);
  yaw = lugarAntes.yaw;
  pitch = lugarAntes.pitch;
  avanzar(1 / 60);
  audio.vozOn = vozAntes;
  const fallaron = res.filter((r) => !r.ok);
  return {pruebas: res.length, fallaron: fallaron.length, detalle: res};
}

// ------------------------------------------------------------ ubicar las piezas del banco en el holograma (T8, tramo 3 adelantado)
// Se agarra una pieza (VR: grip a menos de 10 cm; PC: clic para tomarla, que sigue al mouse a 45 cm, y otro clic para dejarla). Con
// la pieza a menos de 40 cm del holograma, su lugar se ilumina y titila. Soltada a menos de 12 cm de su lugar: ACIERTO, queda una
// copia a la escala del holograma en su lugar (se mueve con él) y la pieza vuelve a su bandeja. Soltada en otro lado del holograma:
// ERROR, el lugar correcto titila 3 s y la pieza vuelve. Soltada lejos: vuelve sola, sin contar. [PROVISORIO: la forma de ubicar
// la decide Iván al cierre de la T8]
let ultimoMouse = null;
const ubicar = {pieza: null, mano: null, aciertos: 0, errores: 0, puestas: {}, marca: null, marcaHasta: 0, sinAyuda: false}; // sinAyuda: el lugar no se enciende al acercar la pieza (los niveles 2 y 3 de LA REPARACIÓN)
const marcaLugar = new THREE.Mesh(
  new THREE.SphereGeometry(1, 16, 10),
  // mezcla normal, naranja fuerte: sumada (aditiva) sobre el holograma, que ya es casi blanco, no se veía (15/11)
  new THREE.MeshBasicMaterial({color: 0xff8a1a, transparent: true, opacity: 0, depthTest: false, depthWrite: false}),
);
marcaLugar.name = 'marca-lugar';
marcaLugar.renderOrder = 20;
marcaLugar.visible = false;
escena.add(marcaLugar);
const vLugar = new THREE.Vector3();
function lugarEnMundo(clave, out = vLugar) {
  const k = LUGAR_PIEZA[clave];
  const p = eng.PARTS[k] || PARTS_AGREGADAS[k];
  eng.root.updateWorldMatrix(true, false);
  return eng.root.localToWorld(out.set(...p));
}
function cercaDelHologramaPunto(p, margen) {
  cajaHolo.makeEmpty();
  for (const o of holo ? holo.cuerpos.map((x) => x.malla) : [motorGrupo]) cajaHolo.union(cajaTmp.setFromObject(o));
  return cajaHolo.expandByScalar(margen).containsPoint(p);
}
/** el rayo (THREE.Ray) pasa por el motor, con un margen */
function rayoSobreMotor(ray, margen = 0.1) {
  cajaHolo.makeEmpty();
  for (const o of holo ? holo.cuerpos.map((x) => x.malla) : [motorGrupo]) cajaHolo.union(cajaTmp.setFromObject(o));
  return ray.intersectsBox(cajaHolo.expandByScalar(margen));
}
// los sonidos de agarrar y soltar (reserva de la T8): bips cortos sintetizados, sin archivos
function bip(frec, dur = 0.07, vol = 0.22, tipo = 'square') {
  const C = audio.ctx;
  if (!C || !audio.vozOn) return;
  const o = C.createOscillator();
  const g = C.createGain();
  o.type = tipo;
  o.frequency.value = frec;
  g.gain.setValueAtTime(vol, C.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + dur);
  o.connect(g).connect(audio.master || C.destination);
  o.start();
  o.stop(C.currentTime + dur);
}
const SONIDO = {
  tomar: () => bip(660, 0.05),
  acierto: () => {
    bip(880, 0.08);
    setTimeout(() => bip(1320, 0.12), 90);
  },
  error: () => bip(180, 0.22, 0.25, 'sawtooth'),
  volver: () => bip(440, 0.05, 0.15),
};
function tomarPieza(p, mano) {
  if (!piezaPermitida(p.userData.pieza)) return false; // en LA REPARACIÓN, sólo la pieza que pide el marcador
  ubicar.pieza = p;
  ubicar.mano = mano;
  pararRecorrido();
  SONIDO.tomar();
  return true;
}
function tomarConMano(c) {
  c.getWorldPosition(tmp);
  let mejor = null;
  let d0 = 0.1;
  for (const p of Object.values(piezasBanco)) {
    const d = p.getWorldPosition(tmp2).distanceTo(tmp);
    if (d < d0) {
      d0 = d;
      mejor = p;
    }
  }
  if (mejor) tomarPieza(mejor, c);
  return !!mejor;
}
const vPieza = new THREE.Vector3();
function soltarPieza() {
  const p = ubicar.pieza;
  if (!p) return null;
  const mano = ubicar.mano;
  ubicar.pieza = null;
  ubicar.mano = null;
  const clave = p.userData.pieza;
  p.getWorldPosition(vPieza);
  const lugar = lugarEnMundo(clave, new THREE.Vector3());
  let resultado = 'lejos';
  // qué tan cerca de su lugar hay que soltarla: 12 cm con el holograma en la mesa (35 %), hasta 22 cm a tamaño real
  const tolerancia = 0.12 + 0.1 * clamp((motorGrupo.scale.x - ESCALA_HOLO) / (1 - ESCALA_HOLO), 0, 1);
  // En la PC la pieza se deja SEÑALANDO su lugar con el mouse (30/11): iba a 45 cm de la cámara y el motor a tamaño real está a
  // 3 m, así que había que caminar hasta meterse en él. Con la mano (el casco), como siempre: por dónde quedó la pieza
  const porRayo = !mano && !renderer.xr.isPresenting && ultimoMouse ? rayoDesdeMouse(ultimoMouse).ray : null;
  const dLugar = porRayo ? porRayo.distanceToPoint(lugar) : vPieza.distanceTo(lugar);
  const sobreMotor = porRayo ? rayoSobreMotor(porRayo) : cercaDelHologramaPunto(vPieza, 0.25);
  if (dLugar < tolerancia) {
    resultado = 'acierto';
    ubicar.aciertos++;
    if (!ubicar.puestas[clave]) {
      // la copia a la escala del holograma, colgada de la raíz del motor (milímetros): se mueve y se corta con él
      const copia = new THREE.Mesh(p.geometry, p.material);
      copia.name = `puesta_${clave}`;
      copia.scale.setScalar(1000);
      copia.position.set(...(eng.PARTS[LUGAR_PIEZA[clave]] || PARTS_AGREGADAS[LUGAR_PIEZA[clave]]));
      eng.root.add(copia);
      ubicar.puestas[clave] = copia;
    }
  } else if (sobreMotor) {
    resultado = 'error';
    ubicar.errores++;
    ubicar.marca = clave;
    ubicar.marcaHasta = reloj + 3;
  }
  p.position.copy(p.userData.casa);
  p.quaternion.identity();
  (SONIDO[resultado] || SONIDO.volver)();
  piezaSoltada(clave, resultado);
  return resultado;
}
const qMano = new THREE.Quaternion();
const vBaseZ = new THREE.Vector3();
function pasoUbicar() {
  const p = ubicar.pieza;
  if (p) {
    if (ubicar.mano) {
      ubicar.mano.getWorldPosition(p.position);
      ubicar.mano.getWorldQuaternion(qMano);
      p.quaternion.copy(qMano);
    } else if (ultimoMouse) {
      // en la PC va «en la mano»: a medio metro, abajo y a la derecha del cursor (el cursor señala el lugar; la pieza no lo tapa)
      const r = rayoDesdeMouse(ultimoMouse);
      camara.matrixWorld.extractBasis(tmp, tmp2, vBaseZ);
      p.position.copy(r.ray.origin).addScaledVector(r.ray.direction, 0.5).addScaledVector(tmp, 0.07).addScaledVector(tmp2, -0.08);
    }
  }
  // la marca: el lugar de la pieza que se lleva cerca del holograma, o el correcto después de un error
  let clave = null;
  // «cerca del motor»: con la mano, por dónde está la pieza; en la PC, si el mouse señala el motor
  const cercaMotor = !!p && (ubicar.mano || renderer.xr.isPresenting || !ultimoMouse ? cercaDelHologramaPunto(p.getWorldPosition(vPieza), 0.4) : rayoSobreMotor(rayoDesdeMouse(ultimoMouse).ray));
  if (cercaMotor && !ubicar.sinAyuda) clave = p.userData.pieza;
  else if (reloj < ubicar.marcaHasta) clave = ubicar.marca;
  marcaLugar.visible = !!clave;
  if (clave) {
    lugarEnMundo(clave, marcaLugar.position);
    const k = 0.5 + 0.5 * Math.sin(reloj * 9);
    marcaLugar.scale.setScalar((0.022 + 0.01 * k) * Math.max(1, motorGrupo.scale.x / ESCALA_HOLO / 1.6)); // más grande con el motor a tamaño real
    marcaLugar.material.opacity = 0.45 + 0.5 * k;
  }
}
/** PC: un clic sobre una pieza la toma; con una pieza en la mano, el clic la deja. Devuelve true si el clic fue para eso */
function clicPieza(e) {
  if (renderer.xr.isPresenting) return false;
  if (ubicar.pieza) {
    soltarPieza();
    return true;
  }
  const r = rayoDesdeMouse(e);
  const lista = Object.values(piezasBanco);
  let h = r.intersectObjects(lista, false)[0];
  if (!h) {
    // tolerante: las piezas son chicas (5 a 20 cm); vale pasar a menos de 3 cm de su centro
    let d0 = 0.03;
    for (const p of lista) {
      const d = r.ray.distanceToPoint(p.getWorldPosition(tmp));
      if (d < d0) {
        d0 = d;
        h = {object: p};
      }
    }
  }
  if (!h) return false;
  tomarPieza(h.object, null);
  return true;
}

// ------------------------------------------------------------ identificar con el rayo (T9, tramo 1 adelantado)
// La pieza que señala un rayo en el holograma: el holograma es transparente, así que vale la PRIMERA malla con nombre de pieza a lo
// largo del rayo (la carcasa de adelante no la tapa). En el holograma junto, cada triángulo sabe de qué malla vino (userData.rangos).
const rayoPieza = new THREE.Raycaster();
function piezaApuntada(r) {
  const objetos = holo ? holo.cuerpos.map((c) => c.malla) : [eng.root];
  for (const h of r.intersectObjects(objetos, !holo)) {
    let pieza = null;
    if (holo) {
      const rango = h.object.userData.rangos?.find((x) => h.faceIndex >= x.desde && h.faceIndex < x.hasta);
      pieza = rango?.malla.userData.pieza || null;
    } else pieza = h.object.userData?.pieza || null;
    if (pieza) return {pieza, punto: h.point, distancia: h.distance};
  }
  return null;
}
/** prueba: desde el ojo del alumno en la mesa hacia el lugar de cada pieza, ¿el rayo dice esa pieza? */
function probarIdentificar() {
  const ojo = new THREE.Vector3(0, ALTURA_OJOS, INICIO.pos.z);
  const res = {};
  for (const clave of Object.keys(LUGAR_PIEZA)) {
    const lugar = lugarEnMundo(clave, new THREE.Vector3());
    rayoPieza.set(ojo, lugar.clone().sub(ojo).normalize());
    rayoPieza.far = 5;
    res[clave] = piezaApuntada(rayoPieza)?.pieza || null;
  }
  return res;
}

// ------------------------------------------------------------ el modo mecánico, módulo 1 (T9 adelantada; BORRADOR sin validar)
// Sólo con ?mecanico=1: no se publica hasta la validación de AAXOD (decisión 3b). Las tareas de mecanico.js en orden: IDENTIFICAR
// (el cartel de arriba del holograma da la consigna; el gatillo o el clic sobre el holograma responde), UBICAR (las seis piezas del
// banco en su lugar) e INSPECCIONAR (tener cada pieza en la mano: el panel de atrás del banco muestra su tabla). Al final, el
// resultado por tarea en el mismo panel.
const mecanico = {activo: false, i: 0, errores: TAREAS.map(() => 0), vistas: new Set(), mensaje: null, hasta: 0};
let panelMecanico = null;
if (banco) {
  panelMecanico = crearPanelMecanico({leyenda: LEGEND, aviso: AVISO_MECANICO});
  const [, x1, z0, z1] = banco.caja;
  panelMecanico.malla.rotation.y = -Math.PI / 2; // mira a −x, al que está frente al banco
  panelMecanico.malla.position.set(x1 + 0.08, 1.48, (z0 + z1) / 2);
  panelMecanico.malla.visible = false;
  escena.add(panelMecanico.malla);
}
// el marcador del banco (30/11): en LA REPARACIÓN, lo que pide el marcador, detrás de las bandejas, de cara al alumno
let cartelBanco = null;
if (banco) {
  cartelBanco = crearCartel();
  const [, x1, z0, z1] = banco.caja;
  cartelBanco.malla.name = 'cartel-banco';
  cartelBanco.malla.rotation.y = -Math.PI / 2;
  cartelBanco.malla.position.set(x1 + 0.06, 1.36, (z0 + z1) / 2);
  cartelBanco.malla.scale.setScalar(1.3);
  cartelBanco.malla.visible = false;
  escena.add(cartelBanco.malla);
}
function iniciarMecanico() {
  Object.assign(mecanico, {activo: true, i: 0, errores: TAREAS.map(() => 0), mensaje: null, hasta: 0});
  mecanico.vistas.clear();
  for (const [k, copia] of Object.entries(ubicar.puestas)) {
    eng.root.remove(copia);
    delete ubicar.puestas[k];
  }
  Object.assign(ubicar, {aciertos: 0, errores: 0, marcaHasta: 0});
  pararRecorrido();
}
const tareaActual = () => TAREAS[mecanico.i] || null;
function intentarIdentificar(r) {
  const t = tareaActual();
  if (!mecanico.activo || !t || t.tipo !== 'identificar') return false;
  const h = piezaApuntada(r);
  if (!h) return false;
  if (h.pieza === t.pieza) {
    mecanico.mensaje = {titulo: '✓ CORRECTO', texto: INSPECCION[h.pieza].nombre, color: 'verde'};
    mecanico.i++;
    SONIDO.acierto();
  } else {
    mecanico.errores[mecanico.i]++;
    mecanico.mensaje = {titulo: '✗ NO ES ESA', texto: `Eso es: ${INSPECCION[h.pieza].nombre}. ${t.texto}`, color: 'rojo'};
    SONIDO.error();
  }
  mecanico.hasta = reloj + 2.5;
  return true;
}
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
function pasoMecanico() {
  if (!panelMecanico) return;
  panelMecanico.malla.visible = mecanico.activo;
  if (!mecanico.activo) return;
  let t = tareaActual();
  if (t && t.tipo === 'ubicar' && t.piezas.every((k) => ubicar.puestas[k])) {
    mecanico.errores[mecanico.i] = ubicar.errores;
    mecanico.i++;
  }
  if (ubicar.pieza) mecanico.vistas.add(ubicar.pieza.userData.pieza);
  t = tareaActual();
  if (t && t.tipo === 'inspeccionar' && t.piezas.every((k) => mecanico.vistas.has(k))) mecanico.i++;
  const tareas = TAREAS.map((x, j) => {
    const estado = j < mecanico.i ? 'hecha' : j === mecanico.i ? 'actual' : 'pendiente';
    let detalle = '';
    if (estado === 'hecha' && mecanico.errores[j]) detalle = plural(mecanico.errores[j], 'error', 'errores');
    if (estado === 'actual' && x.tipo === 'ubicar') detalle = `${x.piezas.filter((k) => ubicar.puestas[k]).length} de ${x.piezas.length}`;
    if (estado === 'actual' && x.tipo === 'inspeccionar') detalle = `${x.piezas.filter((k) => mecanico.vistas.has(k)).length} de ${x.piezas.length}`;
    return {texto: x.texto, estado, detalle};
  });
  let resultado = null;
  if (mecanico.i >= TAREAS.length) {
    const ident = TAREAS.map((x, j) => [x, j]).filter(([x]) => x.tipo === 'identificar');
    const errId = ident.reduce((sum, [, j]) => sum + mecanico.errores[j], 0);
    const jU = TAREAS.findIndex((x) => x.tipo === 'ubicar');
    resultado = [
      `Identificar: ${ident.length} de ${ident.length} · ${plural(errId, 'error', 'errores')}`,
      `Ubicar: ${TAREAS[jU].piezas.length} de ${TAREAS[jU].piezas.length} · ${plural(mecanico.errores[jU], 'error', 'errores')}`,
      `Inspeccionar: ${mecanico.vistas.size} de ${Object.keys(INSPECCION).length} piezas vistas`,
    ];
  }
  const enMano = ubicar.pieza ? INSPECCION[ubicar.pieza.userData.pieza] : null;
  panelMecanico.actualizar({tareas, pieza: enMano, resultado});
}
/** con el motor parado y nada más que mostrar, el cartel dice cómo ponerlo en marcha [AGREGADO] */
const AVISO_PARADO = {titulo: 'MOTOR PARADO', texto: 'Apretá ARRANCAR, el botón verde de la mesa, para ponerlo en marcha.'};
function avisoParado() {
  return !enCapo && !s.lit && !s.startOn && s.ng < 1 && !estacion && !preguntasAbiertas && inp.fault === 'none' ? AVISO_PARADO : null;
}
function tareaCartel() {
  if (!mecanico.activo) return null;
  if (reloj < mecanico.hasta && mecanico.mensaje) return mecanico.mensaje;
  const t = tareaActual();
  if (!t) return {titulo: 'MODO MECÁNICO · TERMINADO', texto: 'El resultado está en el panel de atrás del banco.'};
  const mismas = TAREAS.filter((x) => x.tipo === t.tipo);
  const k = TAREAS.slice(0, mecanico.i + 1).filter((x) => x.tipo === t.tipo).length;
  return {titulo: `${t.tipo.toUpperCase()} · ${k} DE ${mismas.length}`, texto: t.texto};
}
/** prueba del modo mecánico: identificar (una mal y todas bien), ubicar las seis e inspeccionarlas; deja todo como estaba */
function probarMecanico() {
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  const vozAntes = audio.vozOn;
  audio.vozOn = false;
  iniciarMecanico();
  const ojo = new THREE.Vector3(0, ALTURA_OJOS, INICIO.pos.z);
  const apuntarA = (clave) => {
    const lugar = lugarEnMundo(clave, new THREE.Vector3());
    rayoPieza.set(ojo, lugar.sub(ojo).normalize());
    rayoPieza.far = 5;
    return intentarIdentificar(rayoPieza);
  };
  apuntarA('inyector'); // la primera consigna es el ignitor: error
  ok('identificar: señalar otra pieza cuenta un error y no avanza', mecanico.i === 0 && mecanico.errores[0] === 1 && mecanico.mensaje.color === 'rojo', mecanico.mensaje);
  for (const t of TAREAS.filter((x) => x.tipo === 'identificar')) apuntarA(t.pieza);
  ok('identificar: las cuatro consignas bien avanzan a ubicar', tareaActual()?.tipo === 'ubicar', {i: mecanico.i});
  const [m0] = manos;
  for (const clave of TAREAS.find((x) => x.tipo === 'ubicar').piezas) {
    const p = piezasBanco[clave];
    ponerMano(m0, p.getWorldPosition(new THREE.Vector3()));
    apretarGrip(m0);
    cuadroVR();
    pasoMecanico();
    ponerMano(m0, lugarEnMundo(clave, new THREE.Vector3()));
    cuadroVR();
    soltarGrip(m0);
    cuadroVR();
    pasoMecanico();
  }
  ok('ubicar: las seis piezas puestas pasan la tarea (y al llevarlas ya se vieron)', mecanico.i >= TAREAS.findIndex((x) => x.tipo === 'ubicar') + 1, {i: mecanico.i, puestas: Object.keys(ubicar.puestas)});
  pasoMecanico();
  ok('inspeccionar: con las seis vistas termina', mecanico.i >= TAREAS.length, {vistas: [...mecanico.vistas]});
  mecanico.hasta = 0; // el «✓ CORRECTO» del último intento dura 2,5 s (acá el reloj no corre)
  ok('el cartel dice terminado', tareaCartel()?.titulo === 'MODO MECÁNICO · TERMINADO');
  for (const c of manos) ponerMano(c, new THREE.Vector3(0, -5, 0));
  cuadroVR();
  for (const [k, copia] of Object.entries(ubicar.puestas)) {
    eng.root.remove(copia);
    delete ubicar.puestas[k];
  }
  Object.assign(ubicar, {aciertos: 0, errores: 0, marcaHasta: 0});
  mecanico.activo = false;
  audio.vozOn = vozAntes;
  return {pruebas: res.length, fallaron: res.filter((r) => !r.ok).length, detalle: res};
}

// ------------------------------------------------------------ prueba del recorrido del avión (T11)
// Con el mismo cuadro del juego: el atril lleva al primer punto; SIGUIENTE pasa por todos (en cada uno se abre su tarjeta y el
// lugar está libre de choque); junto al avión el motor va dentro del capó, parado y con su cubo en la hélice del avión; la hélice
// se abre en holograma delante del alumno, se agarra con el grip simulado y se cierra; VER EL MOTOR deja al alumno frente al motor
// a escala real. Deja todo como estaba.
function probarRecorrido() {
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  if (!fam) return {pruebas: 0, fallaron: 0, detalle: [], nota: 'el avión no cargó'};
  const antes = {pos: jugador.position.clone(), yaw, pitch, vistos: [...fam.vistos], sAntes: {...s}, inpAntes: {...inp}, camino: guardarCamino(), avisado: cursoAvisado};
  cursoAvisado = true; // (que el resumen del curso no se abra solo en medio de la prueba)
  cerrarResumen();
  const vozAntes = audio.vozOn;
  audio.vozOn = false;
  const saltar = () => {
    avanzar(0.3);
    avanzar(0.4);
    avanzar(1 / 60);
  };
  // ¿El avión de verdad le tapa algo a la pieza abierta? Rayos del ojo a sus vértices (unos sesenta por malla). El holograma no
  // se dibuja detrás de lo sólido: a la cabina, con el alumno parado a 1,45 m del fuselaje, le faltaba más de la mitad del fondo
  // (T17: 133 de 251 vértices tapados; se lo corrió a 2,1 m)
  const mallasAvion = [];
  avionAT.traverse((o) => o.isMesh && mallasAvion.push(o));
  const tapadaPorElAvion = () => {
    const g = piezaAbierta.grupo;
    g.updateMatrixWorld(true);
    camara.updateMatrixWorld(true);
    const o = camara.getWorldPosition(new THREE.Vector3());
    const r = new THREE.Raycaster();
    const v = new THREE.Vector3();
    let vertices = 0;
    let tapados = 0;
    for (const m of piezaAbierta.interior.children) {
      if (!m.isMesh) continue;
      const P = m.geometry.attributes.position;
      for (let k = 0; k < P.count; k += Math.max(1, Math.floor(P.count / 60))) {
        v.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld);
        const d = v.distanceTo(o);
        r.set(o, v.sub(o).normalize());
        r.far = d - 0.01;
        vertices++;
        if (r.intersectObjects(mallasAvion, false).length) tapados++;
      }
    }
    return {vertices, tapados};
  };
  fam.reiniciar();
  cerrarPieza();
  camino.lecciones = {}; // (con el curso en cero, el botón del curso lleva a la lección 1; al final se devuelve lo del alumno)
  accionar({tipo: 'panel', id: 'recorrer'});
  saltar();
  for (let i = 0; i < PUNTOS_AVION.length; i++) {
    const libre = !bloqueado(jugador.position.x, jugador.position.z, 0.3);
    ok(`punto ${i + 1} (${PUNTOS_AVION[i].titulo}): se llega, el lugar está libre y se abre su tarjeta`, fam.activo === i && fam.tarjeta.malla.visible && libre, {activo: fam.activo, libre});
    {
      // la tarjeta y el disco se ven ENTEROS desde el lugar: rayos desde el ojo, con la cabeza corrida ±8 cm, a las cuatro esquinas,
      // al centro y a los botones de la tarjeta, y al disco (el 16/11 dos tarjetas quedaban metidas en el ala)
      const pt = fam.puntos[i];
      const ojoP = new THREE.Vector3(pt.pieM.x, ALTURA_OJOS, pt.pieM.z);
      const tj = fam.tarjeta.malla;
      tj.updateWorldMatrix(true, false);
      const blancos = [
        ['centro', tj.localToWorld(new THREE.Vector3(0, 0, 0))],
        ['arriba izq.', tj.localToWorld(new THREE.Vector3(-0.38, 0.23, 0))],
        ['arriba der.', tj.localToWorld(new THREE.Vector3(0.38, 0.23, 0))],
        ['abajo izq.', tj.localToWorld(new THREE.Vector3(-0.38, -0.23, 0))],
        ['abajo der.', tj.localToWorld(new THREE.Vector3(0.38, -0.23, 0))],
      ];
      for (const id of ['fam_holo', 'fam_motor', 'fam_sig']) {
        const c = fam.tarjeta.centro(id);
        if (c) blancos.push([id, c]);
      }
      const tapados = blancos.filter(([, w]) => rayosDesdeElOjo(w, tj, ojoP).some((r) => r !== 'libre')).map(([k]) => k);
      if (rayosDesdeElOjo(pt.marcaM.clone(), escena.getObjectByName('marcas-recorrido'), ojoP).some((r) => r !== 'libre')) tapados.push('disco');
      ok(`punto ${i + 1}: la tarjeta y el disco se ven enteros desde el lugar (rayos desde el ojo, cabeza ±8 cm)`, !tapados.length, tapados);
    }
    if (i === 0) {
      // en el avión, el motor va dentro del capó
      motorGrupo.updateMatrixWorld(true);
      const cuboMotor = eng.root.localToWorld(new THREE.Vector3(0, 0, eng.PARTS.propHub[2]));
      const cuboAvion = marcoAvion.localToWorld(new THREE.Vector3(...CAPO.cubo));
      ok('junto al avión el motor va dentro del capó: a tamaño real, parado y con su cubo en la hélice', enCapo && !s.lit && s.ng < 1 && Math.abs(motorGrupo.scale.x - 1) < 1e-6 && cuboMotor.distanceTo(cuboAvion) < 0.05, {enCapo, cm: +(cuboMotor.distanceTo(cuboAvion) * 100).toFixed(1)});
      // la hélice en holograma: se abre delante, se agarra y se cierra
      accionar({tipo: 'panel', id: 'fam_holo'});
      const g = piezaAbierta && piezaAbierta.grupo;
      const ojo = camara.getWorldPosition(new THREE.Vector3());
      const distAbre = leccion ? DIST_LECCION_PC : 0.95; // con lección, en la PC, un poco más lejos: entra con su panel
      const distHelice = g ? Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z) : 0;
      // (la pieza con lección se aleja de a 5 cm, hasta 35, si lo de abajo le queda detrás de la leyenda fija)
      ok('hélice en holograma: se abre delante del alumno, entre las manos', !!g && distHelice > distAbre - 0.05 && distHelice < distAbre + (leccion ? 0.36 : 0.05) && piezaAbierta.radio < 0.6, g && {distancia: +Math.hypot(g.position.x - ojo.x, g.position.z - ojo.z).toFixed(2), radio: +piezaAbierta.radio.toFixed(2), triangulos: piezaAbierta.triangulos});
      const tapaHelice = g ? tapadaPorElAvion() : null;
      ok('hélice en holograma: el avión de verdad no le tapa nada', !!tapaHelice && tapaHelice.tapados === 0, tapaHelice);
      if (g) {
        const [m0] = manos;
        const p0 = g.position.clone();
        ponerMano(m0, p0);
        apretarGrip(m0);
        cuadroVR();
        ponerMano(m0, p0.clone().add(new THREE.Vector3(0.2, 0.1, 0)));
        cuadroVR();
        const movida = g.position.distanceTo(p0.clone().add(new THREE.Vector3(0.2, 0.1, 0)));
        soltarGrip(m0);
        cuadroVR();
        ponerMano(m0, new THREE.Vector3(0, -5, 0));
        ok('hélice en holograma: el grip la agarra y la lleva con la mano', movida < 0.002 && !agarrePieza.length, {errorMm: +(movida * 1000).toFixed(1)});
      }
      // con la pieza abierta su tarjeta se esconde y la pieza lleva su rótulo, arriba, con CERRAR (con lección, el panel de la lección)
      avanzar(1 / 60);
      const rotP = leccion ? rotuloLeccion : rotuloPieza;
      const rot = rotP.malla;
      const sobreLaPieza = !!g && rot.visible && rot.position.y > g.position.y && Math.hypot(rot.position.x - g.position.x, rot.position.z - g.position.z) < 0.01;
      ok('hélice en holograma: su tarjeta se esconde y la pieza lleva su rótulo con CERRAR', !fam.tarjeta.malla.visible && sobreLaPieza && !!rotP.centro('pieza_cerrar'), {tarjeta: fam.tarjeta.malla.visible, rotulo: rot.visible, alto: +rot.position.y.toFixed(2)});
      // la LECCIÓN de la hélice (T13): los estados con el gatillo, el ángulo de las palas, los nombres de las partes y el repaso
      if (leccion) probarLeccion(ok);
      // CERRAR con el rayo del mando y el gatillo, como en el casco
      const cerrar = rotP.centro('pieza_cerrar');
      if (cerrar) gatilloEn(manos[1], cerrar, new THREE.Vector3(0, 0, 1).applyQuaternion(rot.getWorldQuaternion(new THREE.Quaternion())));
      ponerMano(manos[1], new THREE.Vector3(0, -5, 0));
      avanzar(1 / 60);
      ok('hélice en holograma: el gatillo en CERRAR la cierra y vuelve la tarjeta', !piezaAbierta && fam.tarjeta.malla.visible && !rot.visible && !telonPieza.visible);
    }
    const pz = PUNTOS_AVION[i].holo;
    if (i > 0 && pz && pz !== 'motor') {
      // las otras piezas que ya salen del modelo: se abren desde su tarjeta, con su recorte, y se cierran
      accionar({tipo: 'panel', id: 'fam_holo'});
      const abierta = piezaAbierta && piezaAbierta.clave === pz;
      const dato = piezaAbierta && {triangulos: piezaAbierta.triangulos, ...tapadaPorElAvion()};
      if (pz === 'compuerta' && piezaAbierta && !leccion) {
        // las HOJAS (T12): el botón de la pieza las abre girando sobre su bisagra y las vuelve a cerrar. Se aprieta con el rayo
        // y el gatillo simulados; abierta, el centro de cada hoja queda más abajo que cerrada
        avanzar(1 / 60);
        const hoja = piezaAbierta.grupo.getObjectByName('pieza-holo-compuerta-movil-0');
        const cHojas = accionPieza.centro('pieza_hojas');
        if (cHojas) gatilloEn(manos[1], cHojas, new THREE.Vector3(0, 0, 1).applyQuaternion(accionPieza.malla.getWorldQuaternion(new THREE.Quaternion())));
        ponerMano(manos[1], new THREE.Vector3(0, -5, 0));
        avanzar(0.7);
        avanzar(0.7);
        let baja = 0;
        if (hoja) {
          hoja.geometry.computeBoundingBox();
          const c0 = hoja.geometry.boundingBox.getCenter(new THREE.Vector3());
          baja = c0.y - c0.clone().applyMatrix4(hoja.matrix).y;
        }
        const abiertas = piezaAbierta.tieneMoviles && piezaAbierta.abierta && piezaAbierta.abertura === 1 && baja > 0.05;
        accionar({tipo: 'panel', id: 'pieza_hojas'});
        avanzar(0.7);
        avanzar(0.7);
        ok('compuerta en holograma: el modelo propio, con dos hojas que su botón abre y vuelve a cerrar', !!hoja && abiertas && !piezaAbierta.abierta && piezaAbierta.abertura === 0, {moviles: piezaAbierta.tieneMoviles, bajaCm: +(baja * 100).toFixed(1), abertura: piezaAbierta.abertura});
      }
      if (abierta && leccion) probarLeccion(ok); // las piezas con lección (T14: la cola y el ala): la deja abierta
      accionar({tipo: 'panel', id: 'fam_holo'});
      ok(PUNTOS_AVION[i].titulo + ' en holograma: se abre desde su tarjeta, entera (el avión de verdad no le tapa nada), y se cierra', abierta && dato.triangulos > 500 && dato.tapados === 0 && !piezaAbierta, dato);
    }
    if (i < PUNTOS_AVION.length - 1) {
      accionar({tipo: 'panel', id: 'fam_sig'});
      saltar();
    }
  }
  ok('todos los puntos del recorrido quedan vistos', fam.vistos.size === PUNTOS_AVION.length, [...fam.vistos]);
  {
    // un salto cierra la pieza abierta: del punto 1 con la hélice abierta al punto 2, que queda a menos de 4 m
    saltarAPunto(0);
    saltar();
    accionar({tipo: 'panel', id: 'fam_holo'});
    avanzar(1 / 60);
    const abierta = !!piezaAbierta;
    saltarAPunto(1);
    saltar();
    ok('un salto a otro punto cierra la pieza abierta y deja a la vista la tarjeta del punto nuevo', abierta && !piezaAbierta && !leccion && fam.activo === 1 && fam.tarjeta.malla.visible && !rotuloLeccion.malla.visible, {abierta, sigue: !!piezaAbierta, activo: fam.activo});
  }
  {
    // Las MARCAS (30/11, Iván: «los puntos con números alrededor del avión no funcionan»): el rayo de la mano llegaba a 6 m y casi
    // todos los discos quedaban más lejos. Con el rayo y el gatillo simulados, desde el punto 1: el disco más LEJANO lleva a su
    // punto; apuntándole un grado al costado, también; cuatro grados por encima, no; con la tarjeta en el medio, no; y con una
    // pieza abierta, pasarle cerca a una marca del piso no saca al alumno de la lección
    const irAlUno = () => {
      cerrarPieza();
      saltarAPunto(0);
      saltar();
      camara.updateMatrixWorld(true);
      return camara.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.2, -0.35, 0)); // la mano, junto al cuerpo
    };
    const disparar = (desde, hacia) => {
      ponerMano(manos[1], desde, hacia);
      cuadroVR();
      const apuntada = marcaVR;
      const largoRayo = manos[1].userData.linea.scale.z;
      manos[1].dispatchEvent({type: 'selectstart'});
      cuadroVR();
      manos[1].dispatchEvent({type: 'selectend'});
      ponerMano(manos[1], new THREE.Vector3(0, -5, 0));
      saltar();
      return {apuntada, largoRayo: +largoRayo.toFixed(2), activo: fam.activo};
    };
    let mano = irAlUno();
    const lejos = fam.puntos.map((p, i) => ({i, d: p.marcaM.distanceTo(mano)})).sort((a, b) => b.d - a.d)[0];
    const disco = fam.puntos[lejos.i].marcaM;
    const directo = disparar(mano, disco);
    ok('marcas: desde el punto 1, el gatillo sobre el disco más lejano (a más de 6 m) lleva a su punto; antes de apretar, ese disco queda señalado y el rayo se estira hasta él', lejos.d > 6 && directo.apuntada === lejos.i && Math.abs(directo.largoRayo - lejos.d) < 0.3 && directo.activo === lejos.i, {punto: lejos.i + 1, metros: +lejos.d.toFixed(1), ...directo});
    mano = irAlUno();
    const alCostado = disparar(mano, mano.clone().add(disco.clone().sub(mano).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(1))));
    mano = irAlUno();
    const porEncima = disparar(mano, disco.clone().add(new THREE.Vector3(0, lejos.d * Math.tan(THREE.MathUtils.degToRad(4)), 0)));
    ok('marcas: apuntando un grado al costado del disco, igual lleva; cuatro grados por encima, no', alCostado.activo === lejos.i && porEncima.activo === 0 && porEncima.apuntada === -1, {alCostado, porEncima});
    // con la tarjeta en el medio: la mano delante de la tarjeta, en línea con una marca del piso que queda detrás de ella
    mano = irAlUno();
    avanzar(1 / 60);
    const tj = fam.tarjeta.malla;
    tj.updateWorldMatrix(true, false);
    const centroT = tj.getWorldPosition(new THREE.Vector3());
    const frenteT = new THREE.Vector3(0, 0, 1).applyQuaternion(tj.getWorldQuaternion(new THREE.Quaternion()));
    const detras = fam.puntos.map((p, i) => ({i, m: p.pieM})).filter((q) => q.i !== 0 && q.m.clone().sub(centroT).dot(frenteT) < -1)[0];
    const conTarjeta = detras ? disparar(centroT.clone().add(centroT.clone().sub(detras.m).normalize().multiplyScalar(0.5)), detras.m) : null;
    ok('marcas: con la tarjeta en el medio, el gatillo no lleva a la marca que queda detrás de ella', !!detras && conTarjeta.activo === 0 && conTarjeta.apuntada === -1, {detras: detras && detras.i + 1, ...conTarjeta});
    // con una pieza abierta: un rayo que le pasa a 26 cm a una marca del piso lejana (sin nada abierto, la tolerancia la toma: a
    // más de 9 m da 27 cm o más; con algo abierto hay que tocarla, y la marca mide 24 cm de radio)
    mano = irAlUno();
    accionar({tipo: 'panel', id: 'fam_holo'});
    avanzar(1 / 60);
    const libreDePieza = (m) => {
      ponerMano(manos[1], mano, m);
      return !rayoTocaPieza(rayoDesdeControl(manos[1]));
    };
    const piso = fam.puntos.map((p, i) => ({i, m: p.pieM, d: p.pieM.distanceTo(mano)})).filter((q) => q.d > 9.2 && libreDePieza(q.m)).sort((a, b) => a.d - b.d)[0];
    const cerca = piso ? piso.m.clone().add(new THREE.Vector3(0, 0.26, 0)) : null;
    const conPieza = piso ? disparar(mano, cerca) : null;
    const seguiaAbierta = !!piezaAbierta;
    mano = irAlUno();
    const sinPieza = piso ? disparar(mano, cerca) : null;
    ok('marcas: con una pieza abierta, pasarle cerca a una marca del piso no saca al alumno de la lección (sin nada abierto, sí lleva)', !!piso && conPieza.activo === 0 && conPieza.apuntada === -1 && seguiaAbierta && sinPieza.activo === piso.i, {marca: piso && piso.i + 1, metros: piso && +piso.d.toFixed(1), conPieza, seguiaAbierta, sinPieza});
    cerrarPieza();
  }
  accionar({tipo: 'panel', id: 'fam_motor'});
  saltar();
  motorGrupo.updateMatrixWorld(true);
  const enSuLugar = Math.hypot(jugador.position.x - DESTINOS.mesa.x, jugador.position.z - DESTINOS.mesa.z) < 0.01;
  ok('VER EL MOTOR: el alumno queda frente al motor a escala real, fuera del capó', enSuLugar && !enCapo && presentacion === 'real' && Math.abs(motorGrupo.scale.x - 1) < 0.01 && motorGrupo.position.distanceTo(PRESENTACIONES.real.centro) < 1.2, {enCapo, escala: +motorGrupo.scale.x.toFixed(3)});
  // dejar todo como estaba
  cerrarPieza();
  fam.reiniciar();
  for (const i of antes.vistos) fam.vistos.add(i);
  jugador.position.copy(antes.pos);
  yaw = antes.yaw;
  pitch = antes.pitch;
  s = antes.sAntes;
  Object.assign(inp, antes.inpAntes);
  restaurarCamino(antes.camino);
  cursoAvisado = antes.avisado;
  avanzar(1 / 60);
  audio.vozOn = vozAntes;
  return {pruebas: res.length, fallaron: res.filter((r) => !r.ok).length, detalle: res};
}
// ------------------------------------------------------------ las pruebas del CURSO (T17)
// La tarjeta dice cómo va su lección (sin empezar, en curso, hecha); MI AVANCE abre el resumen con el gatillo simulado, delante del
// alumno, a la vista y dentro de la pantalla; sus renglones dicen lo anotado y llevan a su lección; el botón del curso sigue por
// la primera lección que falta; el avance se guarda y se vuelve a leer igual; EMPEZAR DE NUEVO pide confirmación y lo borra; y al
// quedar completo el curso, el resumen sale solo, una vez. Usa otra clave de guardado: no toca lo del alumno. Deja todo como estaba.
function probarCurso() {
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  if (!fam) return {pruebas: 0, fallaron: 0, detalle: [], nota: 'el avión no cargó'};
  const antes = {pos: jugador.position.clone(), yaw, pitch, vistos: [...fam.vistos], camino: guardarCamino(), avisado: cursoAvisado, clave: claveCurso, guardado: cursoGuardado, voz: audio.vozOn};
  audio.vozOn = false;
  claveCurso = 'aurav_taller_curso_prueba';
  cerrarPieza();
  cerrarResumen();
  pararRecorrido();
  cerrarPreguntas();
  reiniciarCurso();
  const saltar = () => {
    avanzar(0.3);
    avanzar(0.4);
    avanzar(1 / 60);
  };
  const lejos = new THREE.Vector3(0, -5, 0);
  const gatillo = (panel, id) => {
    const c = panel.centro(id);
    if (!c) return false;
    gatilloEn(manos[1], c, new THREE.Vector3(0, 0, 1).applyQuaternion(panel.malla.getWorldQuaternion(new THREE.Quaternion())));
    ponerMano(manos[1], lejos);
    avanzar(1 / 60);
    return true;
  };
  const deLaTarjeta = (i) => textoAvance(avanceDePunto(i));
  // 1) la tarjeta dice cómo va su lección
  saltarAPunto(0);
  saltar();
  const sinEmpezar = deLaTarjeta(0);
  avanceLeccion('helice').estados.add('fino');
  const enCurso = deLaTarjeta(0);
  for (const e of LECCIONES.helice.estados) if (e.boton) avanceLeccion('helice').estados.add(e.id);
  avanceLeccion('helice').repaso = LECCIONES.helice.preguntas.length;
  const hecha = deLaTarjeta(0);
  avanzar(1 / 60);
  ok('la tarjeta dice cómo va su lección: sin empezar, en curso y hecha', !sinEmpezar.empezada && /SIN EMPEZAR/.test(sinEmpezar.texto) && enCurso.empezada && !enCurso.hecha && /viste 1 de 5/.test(enCurso.texto) && /falta el repaso/.test(enCurso.texto) && hecha.hecha && /HECHA/.test(hecha.texto) && /3 de 3/.test(hecha.texto), [sinEmpezar.texto, enCurso.texto, hecha.texto]);
  // 2) MI AVANCE: el gatillo en el botón de la tarjeta abre el resumen
  const abrio = gatillo(fam.tarjeta, 'fam_avance');
  avanzar(1 / 60);
  camara.updateMatrixWorld(true);
  const ojo = camara.getWorldPosition(new THREE.Vector3());
  const m = panelResumen.malla;
  m.updateWorldMatrix(true, false);
  const a = panelResumen.ancho / 2 - 0.01;
  const h = panelResumen.alto / 2 - 0.01;
  const blancos = [
    ['centro', m.localToWorld(new THREE.Vector3(0, 0, 0))],
    ['arriba izq.', m.localToWorld(new THREE.Vector3(-a, h, 0))],
    ['arriba der.', m.localToWorld(new THREE.Vector3(a, h, 0))],
    ['abajo izq.', m.localToWorld(new THREE.Vector3(-a, -h, 0))],
    ['abajo der.', m.localToWorld(new THREE.Vector3(a, -h, 0))],
  ];
  for (const b of panelResumen.botones) blancos.push([b.id, panelResumen.centro(b.id)]);
  const tapados = blancos.filter(([, w]) => rayosDesdeElOjo(w, m, ojo).some((r) => r !== 'libre')).map(([k]) => k);
  const afuera = blancos.slice(1, 5).filter(([, w]) => {
    const p = w.clone().project(camara);
    return Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
  }).map(([k]) => k);
  const dist = m.position.distanceTo(ojo);
  ok('MI AVANCE: el gatillo en el botón de la tarjeta abre el resumen delante del alumno, a la vista (rayos desde el ojo, cabeza ±8 cm) y dentro de la pantalla; la tarjeta se esconde', abrio && resumenAbierto && m.visible && !fam.tarjeta.malla.visible && dist > 1.1 && dist < 1.3 && !tapados.length && !afuera.length && panelResumen.botones.length === PUNTOS_AVION.length + 2, {dist: +dist.toFixed(2), tapados, afuera, botones: panelResumen.botones.length});
  // 3) un renglón por lección, con lo anotado
  const filas = filasCurso();
  ok('el resumen trae un renglón por lección, con lo anotado (la hélice, hecha; las demás, sin empezar)', filas.length === PUNTOS_AVION.length && filas[0].hecha && filas[0].repaso === 3 && filas[0].visitada && filas.slice(1).every((f) => !f.hecha && !f.empezada), filas.map((f) => [f.titulo, f.hecha, f.empezada]));
  // 4) un renglón lleva a su lección
  gatillo(panelResumen, 'res_ir_4');
  saltar();
  ok('el gatillo en un renglón cierra el resumen y lleva a esa lección', !resumenAbierto && !m.visible && fam.activo === 4 && fam.tarjeta.malla.visible, {activo: fam.activo});
  // 5) el botón del curso sigue por la primera lección que falta
  accionar({tipo: 'panel', id: 'recorrer'});
  saltar();
  avanzar(0.2);
  const delAtril = panelAtril ? panelAtril.botones.find((b) => b.id === 'recorrer') : null;
  ok('el curso sigue por la primera lección que falta (la hélice ya está: va a la 2), y el atril lo dice', fam.activo === 1 && primerPendiente() === 1 && (!delAtril || (delAtril.t === 'SEGUIR EL CURSO' && delAtril.sub.includes(PUNTOS_AVION[1].titulo))), {activo: fam.activo, atril: delAtril && [delAtril.t, delAtril.sub]});
  // 6) el avance se guarda y se vuelve a leer igual
  const guardo = guardarCurso(estadoCurso(), claveCurso);
  const filasAntes = JSON.stringify(filasCurso());
  const vistosAntes = JSON.stringify([...fam.vistos].sort());
  camino.estaciones.clear();
  camino.fallas.clear();
  Object.assign(camino, {arranco: false, preguntas: null, lecciones: {}});
  fam.reiniciar();
  const vacio = filasCurso().every((f) => !f.empezada && !f.visitada);
  restaurarCurso(leerCurso(claveCurso));
  ok('el avance se guarda en el aparato y se vuelve a leer igual (las lecciones y los puntos vistos)', guardo && vacio && JSON.stringify(filasCurso()) === filasAntes && JSON.stringify([...fam.vistos].sort()) === vistosAntes, {guardo, vacio, vistos: vistosAntes});
  // 7) EMPEZAR DE NUEVO pide confirmación
  accionar({tipo: 'panel', id: 'fam_avance'});
  avanzar(1 / 60);
  gatillo(panelResumen, 'res_borrar');
  const pide = resumenConfirmar && !!panelResumen.centro('res_borrar_si') && filasCurso()[0].hecha;
  gatillo(panelResumen, 'res_borrar_no');
  const conNo = !resumenConfirmar && filasCurso()[0].hecha;
  gatillo(panelResumen, 'res_borrar');
  gatillo(panelResumen, 'res_borrar_si');
  ok('EMPEZAR DE NUEVO pide confirmación: con NO no borra nada; con SÍ borra lo anotado y lo guardado', pide && conNo && filasCurso().every((f) => !f.empezada) && fam.vistos.size <= 1 && leerCurso(claveCurso) === null, {pide, conNo, guardado: leerCurso(claveCurso)});
  // 8) con el curso completo, el resumen sale solo al cerrar la pieza, una sola vez
  cerrarResumen();
  for (const [k, l] of Object.entries(LECCIONES)) camino.lecciones[k] = {estados: new Set(l.estados.filter((e) => e.boton).map((e) => e.id)), repaso: l.preguntas.length};
  for (const st of STATIONS) camino.estaciones.add(st.n);
  camino.preguntas = QUIZ.length;
  const completo = cursoCompleto() && filasCurso().every((f) => f.hecha);
  saltarAPunto(0);
  saltar();
  accionar({tipo: 'panel', id: 'fam_holo'});
  avanzar(1 / 60);
  accionar({tipo: 'panel', id: 'pieza_cerrar'});
  avanzar(0.2);
  const salioSolo = resumenAbierto && cursoAvisado && !piezaAbierta;
  cerrarResumen();
  accionar({tipo: 'panel', id: 'fam_holo'});
  avanzar(1 / 60);
  accionar({tipo: 'panel', id: 'pieza_cerrar'});
  avanzar(0.2);
  ok('con el curso completo, al cerrar la pieza el resumen sale solo, una sola vez; y el atril dice CURSO COMPLETO', completo && salioSolo && !resumenAbierto && (!delAtril || delAtril.t === 'CURSO COMPLETO'), {completo, salioSolo, otraVez: resumenAbierto, atril: delAtril && delAtril.t});
  // 9) pedido desde el atril (quedaba DETRÁS del atril: lo encontró el clic de verdad) y desde cada punto del recorrido, el resumen
  // queda a la vista: rayos desde el ojo, con la cabeza corrida ±8 cm, al centro, a las esquinas y a sus dos botones de los bordes
  cerrarPieza();
  cerrarResumen();
  const aLaVista = (nombre) => {
    abrirResumen();
    avanzar(1 / 60);
    camara.updateMatrixWorld(true);
    const o = camara.getWorldPosition(new THREE.Vector3());
    const medir = () => {
      m.updateWorldMatrix(true, false);
      const lugares = [[0, 0], [-a, h], [a, h], [-a, -h], [a, -h]].map(([x, y]) => m.localToWorld(new THREE.Vector3(x, y, 0)));
      lugares.push(panelResumen.centro('res_cerrar'), panelResumen.centro('res_borrar'));
      return {lugares, tapados: lugares.filter((w) => rayosDesdeElOjo(w, m, o).some((r) => r !== 'libre')).length};
    };
    const pc = medir();
    const fuera = pc.lugares.slice(1, 5).filter((w) => {
      const p = w.clone().project(camara);
      return Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    }).length;
    const dato = {desde: nombre, tapados: pc.tapados, fuera, escala: +m.scale.x.toFixed(2), dist: +m.position.distanceTo(o).toFixed(2)};
    /* y como va en el casco: vertical, delante del alumno, a la altura de los ojos (la misma función, con el ojo de la PC) */
    colocarResumen(o, camara.getWorldDirection(new THREE.Vector3()), true);
    dato.casco = {tapados: medir().tapados, escala: +m.scale.x.toFixed(2), dist: +m.position.distanceTo(o).toFixed(2), centro: +m.position.y.toFixed(2)};
    cerrarResumen();
    return dato;
  };
  saltarA('partida');
  saltar();
  const desdeAtril = aLaVista('el atril');
  const desdePuntos = PUNTOS_AVION.map((p, i) => {
    saltarAPunto(i);
    saltar();
    return aLaVista(p.clave);
  });
  ok('MI AVANCE queda a la vista pedido desde el atril (se acerca: delante del atril, no detrás) y desde cada punto del recorrido, en la PC y como va en el casco', desdeAtril.tapados === 0 && desdeAtril.fuera === 0 && desdeAtril.escala < 1 && desdeAtril.casco.tapados === 0 && desdePuntos.every((d) => d.tapados === 0 && d.fuera === 0 && d.casco.tapados === 0), [desdeAtril, ...desdePuntos]);
  // dejar todo como estaba
  cerrarPieza();
  cerrarResumen();
  borrarCurso(claveCurso);
  claveCurso = antes.clave;
  fam.reiniciar();
  fam.marcar(antes.vistos);
  restaurarCamino(antes.camino);
  cursoAvisado = antes.avisado;
  cursoGuardado = antes.guardado;
  jugador.position.copy(antes.pos);
  yaw = antes.yaw;
  pitch = antes.pitch;
  avanzar(1 / 60);
  audio.vozOn = antes.voz;
  return {pruebas: res.length, fallaron: res.filter((r) => !r.ok).length, detalle: res};
}
/**
 * Las pruebas de la LECCIÓN de la pieza abierta (T13), con el rayo y el gatillo simulados sobre su panel. Se llaman desde
 * probarRecorrido, parado en el punto de la pieza y con ella abierta; la vuelven a abrir (limpia) y la dejan abierta.
 */
function probarLeccion(ok) {
  const clave = leccion.clave;
  const titulo = `lección de ${PUNTOS_AVION.find((p) => p.clave === clave).titulo.toLowerCase()}`;
  // se abre de nuevo, limpia (en la hélice, la prueba del grip la dejó corrida)
  cerrarPieza();
  accionar({tipo: 'panel', id: 'fam_holo'});
  avanzar(1 / 60);
  const pz = piezaAbierta;
  const datos = leccion.datos;
  camara.updateMatrixWorld(true);
  const ojo = camara.getWorldPosition(new THREE.Vector3());
  const lejos = new THREE.Vector3(0, -5, 0);
  const normalPanel = () => new THREE.Vector3(0, 0, 1).applyQuaternion(rotuloLeccion.malla.getWorldQuaternion(new THREE.Quaternion()));
  /** el gatillo sobre un botón del panel (fx: en qué lugar del botón, de 0 a 1 desde su izquierda) */
  const apretar = (id, fx = 0.5) => {
    const c = rotuloLeccion.centro(id, new THREE.Vector3(), fx, 0.5);
    if (!c) return false;
    gatilloEn(manos[1], c, normalPanel());
    ponerMano(manos[1], lejos);
    avanzar(1 / 60);
    return true;
  };
  const esperar = (t) => {
    for (let k = 0; k < Math.ceil(t / 0.5); k++) avanzar(0.5);
  };
  const est = (id) => datos.estados.find((e) => e.id === id);
  const conBoton = datos.estados.filter((e) => e.boton);
  const pls = (datos.palancas || []).slice(0, 2);
  const grados = THREE.MathUtils.radToDeg;
  // lo que la pieza muestra de un campo, en las unidades del contenido
  const leer = (c) => (c === 'giro' ? pz.giro : c === 'flujo' ? pz.flujo : c === 'alabeo' ? grados(pz.actitud.x) : c === 'guinada' ? -grados(pz.actitud.y) : c === 'cabeceo' ? grados(pz.actitud.z) : pz.valorDe(c) / unidadCanal(c));
  // en qué difiere la pieza de lo que piden unos campos (los de un estado, o los de una palanca). El «nivel» no cuenta: es con
  // cuánto líquido arranca el estado, y después cambia solo
  const difiere = (valores, tol = 0.05) =>
    Object.entries(valores)
      .filter(([c, v]) => typeof v === 'number' && c !== 'nivel' && esCampo(c) && Math.abs(leer(c) - v) > tol)
      .map(([c, v]) => `${c} ${leer(c).toFixed(2)} (pide ${+v.toFixed(2)})`);
  // cuántas partes móviles NO están donde piden sus canales: la matriz de cada una contra la de sus movimientos (un giro sobre
  // su eje o un corrimiento, y el que lleve encima; de lo que anda solo, lo que lleva acumulado)
  const mEsp = new THREE.Matrix4();
  const mMov = new THREE.Matrix4();
  const mAux = new THREE.Matrix4();
  const partesMal = () =>
    pz.partes.filter((p) => {
      mEsp.identity();
      for (const mv of p.movs) {
        const v = mv.continuo ? pz.faseDe(mv.canal) : pz.valorDe(mv.canal);
        if (mv.mueve) mMov.makeTranslation(mv.mueve.x * v, mv.mueve.y * v, mv.mueve.z * v);
        else mMov.makeTranslation(mv.p.x, mv.p.y, mv.p.z).multiply(mAux.makeRotationAxis(mv.eje, mv.angulo * v)).multiply(mAux.makeTranslation(-mv.p.x, -mv.p.y, -mv.p.z));
        mEsp.premultiply(mMov);
      }
      return p.malla.matrix.elements.some((x, i) => Math.abs(x - mEsp.elements[i]) > 1e-4);
    }).length;
  // lo que nombran los estados de la lección y la pieza no tiene (ni un canal de sus partes, ni el giro, el flujo o la actitud)
  const NO_SON_CAMPOS = ['id', 'boton', 'texto', 'partes', 'palancas'];
  const sinCanal = [...new Set(datos.estados.flatMap((e) => Object.keys(e).filter((c) => !NO_SON_CAMPOS.includes(c) && !esCampo(c))))];
  // 1) abre funcionando, en su estado inicial
  const e0 = est(datos.inicial);
  ok(`${titulo}: se abre funcionando, en su estado inicial; la pieza tiene todo lo que nombra la lección, y no lleva el botón de las hojas`, leccion.estado === datos.inicial && !sinCanal.length && !difiere(e0).length && !partesMal() && rotuloLeccion.malla.visible && !rotuloPieza.malla.visible && !accionPieza.malla.visible, {estado: leccion.estado, moviles: pz.partes.length, canales: pz.canales, sinCanal, difiere: difiere(e0)});
  // 2) el panel se ve entero desde el lugar: rayos desde el ojo (cabeza ±8 cm) a las esquinas, al centro y a cada botón
  {
    const m = rotuloLeccion.malla;
    m.updateWorldMatrix(true, false);
    const a = rotuloLeccion.ancho / 2 - 0.01;
    const h = rotuloLeccion.alto / 2 - 0.01;
    const blancos = [
      ['centro', m.localToWorld(new THREE.Vector3(0, 0, 0))],
      ['arriba izq.', m.localToWorld(new THREE.Vector3(-a, h, 0))],
      ['arriba der.', m.localToWorld(new THREE.Vector3(a, h, 0))],
      ['abajo izq.', m.localToWorld(new THREE.Vector3(-a, -h, 0))],
      ['abajo der.', m.localToWorld(new THREE.Vector3(a, -h, 0))],
    ];
    for (const b of rotuloLeccion.botones) blancos.push([b.id, rotuloLeccion.centro(b.id)]);
    const tapados = blancos.filter(([, w]) => rayosDesdeElOjo(w, m, ojo).some((r) => r !== 'libre')).map(([k]) => k);
    // y entra en la pantalla de la PC: las cuatro esquinas, proyectadas
    const afuera = blancos.slice(1, 5).filter(([, w]) => {
      const p = w.clone().project(camara);
      return Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    }).map(([k]) => k);
    ok(`${titulo}: el panel se ve entero desde el lugar (rayos desde el ojo, cabeza ±8 cm) y entra en la pantalla`, !tapados.length && !afuera.length && rotuloLeccion.botones.length === conBoton.length + 2 + pls.length, {tapados, afuera, botones: rotuloLeccion.botones.length});
  }
  // 3) cada estado, con el gatillo en su botón: las partes van a su posición (el giro de cada una, medido en su matriz), y el
  // giro, el flujo y la actitud son los del estado
  const malos = [];
  for (const e of conBoton) {
    if (!apretar(`lec_e_${e.id}`)) {
      malos.push(`${e.id}: sin botón`);
      continue;
    }
    esperar(3);
    const d = difiere(e);
    const pm = partesMal();
    if (leccion.estado !== e.id || d.length || pm) malos.push(`${e.id}: ${d.join(', ')}${pm ? ` · ${pm} partes fuera de su ángulo` : ''}`);
  }
  ok(`${titulo}: el gatillo en cada botón pone su estado (las ${pz.partes.length} partes en su ángulo, el giro, el flujo y la actitud)`, !malos.length && conBoton.every((e) => camino.lecciones[clave].estados.has(e.id)), malos.length ? malos : [...camino.lecciones[clave].estados]);
  // 4) las PALANCAS: el gatillo en tres lugares de su recorrido. A mitad de camino entre sus dos últimos estados, la pieza queda a
  // mitad de camino (en los campos de esa palanca); en los extremos (o dentro de la traba), en sus estados
  for (const pl of pls) {
    const boton = `lec_p_${pl.id}`;
    const n = pl.puntos.length;
    const A = est(pl.puntos[n - 2][1]);
    const B = est(pl.puntos[n - 1][1]);
    const P0 = est(pl.puntos[0][1]);
    const solo = (e, k = 0, f = null) => Object.fromEntries(pl.campos.filter((c) => typeof e[c] === 'number').map((c) => [c, f ? e[c] + (f[c] - e[c]) * k : e[c]]));
    // (la tolerancia: 0,3 en las unidades del contenido, o 3 milésimas de lo que recorre el campo que más recorre)
    const recorre = Math.max(...pl.campos.map((c) => Math.max(...pl.puntos.map(([, id]) => est(id)[c] ?? 0)) - Math.min(...pl.puntos.map(([, id]) => est(id)[c] ?? 0))));
    const tolPl = Math.max(0.3, 0.003 * recorre);
    const enPalanca = (u, pide) => {
      if (!apretar(boton, u)) return null;
      esperar(2);
      return {estado: leccion.estado, u: +leccion.palancas[pl.id].u.toFixed(3), activa: leccion.palancas[pl.id].activa, difiere: difiere(pide, tolPl)};
    };
    const medio = enPalanca((pl.puntos[n - 2][0] + pl.puntos[n - 1][0]) / 2, solo(A, 0.5, B));
    const fin = enPalanca(0.999, solo(B));
    const atras = enPalanca(pl.traba ? pl.traba / 2 : 0.001, solo(P0));
    const bien = (r) => !!r && !r.difiere.length && r.activa;
    ok(`${titulo}: la palanca ${pl.rotulo} lleva la pieza a cualquier punto de su recorrido (a mitad de camino entre dos estados, la mitad; en los extremos, sus estados)`, bien(medio) && bien(fin) && fin.estado === B.id && bien(atras) && atras.estado === P0.id, {medio, fin, atras});
    // con el gatillo apretado la palanca sigue al rayo (se la arrastra); al soltarlo, se queda donde estaba
    const apuntarA = (u) => {
      const c = rotuloLeccion.centro(boton, new THREE.Vector3(), u, 0.5);
      ponerMano(manos[1], c.clone().addScaledVector(normalPanel(), 0.4), c);
    };
    apuntarA(0.4);
    manos[1].dispatchEvent({type: 'selectstart'});
    cuadroVR();
    const u1 = leccion.palancas[pl.id].u;
    apuntarA(0.8);
    cuadroVR();
    const u2 = leccion.palancas[pl.id].u;
    manos[1].dispatchEvent({type: 'selectend'});
    apuntarA(0.4);
    cuadroVR();
    const u3 = leccion.palancas[pl.id].u;
    ponerMano(manos[1], lejos);
    ok(`${titulo}: con el gatillo apretado la palanca ${pl.rotulo} sigue al rayo, y al soltarlo se queda`, Math.abs(u1 - 0.4) < 0.01 && Math.abs(u2 - 0.8) < 0.01 && Math.abs(u3 - 0.8) < 0.01, {u1: +u1.toFixed(3), u2: +u2.toFixed(3), u3: +u3.toFixed(3)});
  }
  if (pls.length > 1) {
    // dos palancas: cada una mueve lo suyo y deja lo de la otra como estaba
    apretar(`lec_p_${pls[0].id}`, 0.999);
    esperar(2);
    apretar(`lec_p_${pls[1].id}`, 0.999);
    esperar(2);
    const juntas = {...valoresPalanca(datos, pls[0], 0.999).valores, ...valoresPalanca(datos, pls[1], 0.999).valores};
    ok(`${titulo}: las dos palancas se suman (cada una mueve lo suyo y deja lo de la otra como estaba)`, !difiere(juntas, 0.3).length && !partesMal(), {difiere: difiere(juntas, 0.3)});
  }
  // 5) lo propio de cada pieza: que lo que se mueve vaya para el lado que dice la lección
  /** cuánto se corrió el borde de fuga de una parte móvil (su vértice más atrasado), en el marco de la pieza y en metros */
  const fuga = (p) => {
    const P = p.malla.geometry.attributes.position;
    const v = new THREE.Vector3();
    let atras = null;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      if (!atras || v.x < atras.x) atras = v.clone();
    }
    return atras.clone().applyMatrix4(p.malla.matrix).sub(atras);
  };
  const ladoDe = (p) => (p.malla.geometry.boundingSphere.center.z + pz.centro.z > 0 ? 1 : -1);
  const cm = (a) => a.map((x) => +(x * 100).toFixed(1));
  if (clave === 'helice') {
    // la hélice: las cinco palas, cada una sobre su eje radial; en BANDERA la cuerda queda a lo largo del eje de la hélice (de
    // canto al viento) y en PASO FINO casi de plano: se mide la cuerda de una pala a tres cuartos de su largo, ya girada
    const cuerda = () => {
      const p = pz.partes[0];
      const P = p.malla.geometry.attributes.position;
      const v = new THREE.Vector3();
      const lat = new THREE.Vector3(1, 0, 0).cross(p.eje).normalize(); // a lo ancho del disco
      let x0 = 1e9, x1 = -1e9, l0 = 1e9, l1 = -1e9;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        const s = v.clone().sub(p.p).dot(p.eje); // a qué distancia del eje de la hélice, a lo largo de la pala
        if (s < 1.1 || s > 1.2) continue;
        v.applyMatrix4(p.malla.matrix).sub(p.p);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        l0 = Math.min(l0, v.dot(lat));
        l1 = Math.max(l1, v.dot(lat));
      }
      return {eje: x1 - x0, disco: l1 - l0};
    };
    ponerEstadoLeccion('fino', true, false);
    const fino = cuerda();
    ponerEstadoLeccion('bandera', true, false);
    const bandera = cuerda();
    const radiales = pz.partes.every((p) => Math.abs(p.eje.x) < 1e-6);
    ok('lección de hélice: cinco palas sobre su eje radial; en bandera la cuerda queda a lo largo del eje y en paso fino, de plano', pz.partes.length === 5 && radiales && bandera.eje > 2.5 * fino.eje && fino.disco > 2.5 * bandera.disco, {finoCm: [+(fino.eje * 100).toFixed(1), +(fino.disco * 100).toFixed(1)], banderaCm: [+(bandera.eje * 100).toFixed(1), +(bandera.disco * 100).toFixed(1)]});
  }
  if (clave === 'ala') {
    // el ala: con FLAPS ABAJO bajan los dos flaps; con el bastón a la derecha sube el alerón derecho, baja el izquierdo y la
    // pieza se inclina a la derecha (el ala derecha, abajo). Se mide cuánto sube o baja el borde de fuga de cada superficie
    const subio = (canal, lado) => pz.partes.filter((p) => p.canal === canal && ladoDe(p) === lado && p.malla.geometry.attributes.position.count > 200).map((p) => fuga(p).y);
    ponerEstadoLeccion('flaps', true, false);
    const flapD = subio('flap', 1);
    const flapI = subio('flap', -1);
    ponerEstadoLeccion('der', true, false);
    const alD = subio('aleron', 1);
    const alI = subio('aleron', -1);
    const alabeo = pz.actitud.x;
    ok('lección de ala y flaps: con FLAPS ABAJO bajan los dos flaps; con el bastón a la derecha sube el alerón derecho, baja el izquierdo y la pieza se inclina a la derecha', flapD.length === 1 && flapI.length === 1 && flapD[0] < -0.1 && flapI[0] < -0.1 && alD.length === 1 && alI.length === 1 && alD[0] > 0.05 && alI[0] < -0.05 && alabeo > 0.1, {flapsCm: cm([...flapD, ...flapI]), aleronesCm: cm([...alD, ...alI]), alabeoGrados: +grados(alabeo).toFixed(1), moviles: pz.partes.length});
  }
  if (clave === 'cola') {
    // la cola: con el bastón atrás suben los dos timones de profundidad y la pieza levanta la nariz; con el pedal derecho el timón
    // de dirección va a la derecha (+z) y la nariz gira a la derecha
    ponerEstadoLeccion('atras', true, false);
    const prof = pz.partes.filter((p) => p.canal === 'profundidad').map((p) => fuga(p).y);
    const cabeceo = pz.actitud.z;
    ponerEstadoLeccion('pedalDer', true, false);
    const dir = pz.partes.filter((p) => p.canal === 'direccion').map((p) => fuga(p).z);
    const guinada = -pz.actitud.y;
    ok('lección de cola: con el bastón atrás suben los dos timones de profundidad y la pieza levanta la nariz; con el pedal derecho el timón de dirección va a la derecha y la nariz gira a la derecha', prof.length === 2 && prof.every((y) => y > 0.08) && cabeceo > 0.1 && dir.length === 1 && dir[0] > 0.15 && guinada > 0.1, {profundidadCm: cm(prof), direccionCm: cm(dir), cabeceoGrados: +grados(cabeceo).toFixed(1), guinadaGrados: +grados(guinada).toFixed(1)});
  }
  if (clave === 'tren') {
    // el tren: con el golpe la pata cede (la rueda sube y se abre) y el piso la acompaña; en vuelo, la rueda queda despegada;
    // rodando, la rueda gira hacia adelante y el piso pasa hacia atrás a la velocidad de su borde; frenando, se detienen los dos
    const rueda = pz.partes.find((p) => p.movs[0].canal === 'rueda');
    const piso = pz.partes.find((p) => p.movs[0].canal === 'piso');
    /** la caja de una parte como está ahora, en el marco de la pieza */
    const cajaDe = (p) => {
      const b = new THREE.Box3();
      const P = p.malla.geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) b.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(p.malla.matrix));
      return b;
    };
    const medir = (id) => {
      ponerEstadoLeccion(id, true, false);
      avanzar(1 / 60);
      return {rueda: cajaDe(rueda), piso: cajaDe(piso)};
    };
    const apoyado = medir('rodando');
    const golpe = medir('golpe');
    const vuelo = medir('vuelo');
    const sube = golpe.rueda.min.y - apoyado.rueda.min.y;
    const abre = golpe.rueda.max.z - apoyado.rueda.max.z;
    const sobreElPiso = [apoyado, golpe].map((m) => m.rueda.min.y - m.piso.max.y); // cuánto queda la rueda por encima del piso
    const despegada = vuelo.rueda.min.y - vuelo.piso.max.y;
    ponerEstadoLeccion('rodando', true, false);
    avanzar(1 / 60);
    const f0 = pz.faseDe('rueda');
    avanzar(0.5);
    const vuelta = pz.faseDe('rueda') - f0; // lo que giró en medio segundo (rad)
    const estela = pz.chorros[0];
    const borde = THREE.MathUtils.degToRad(est('rodando').rueda) * 0.46; // la velocidad del borde de la rueda (m/s)
    ponerEstadoLeccion('frenando', true, false);
    avanzar(0.5);
    const f1 = pz.faseDe('rueda');
    avanzar(0.5);
    const frenada = pz.valorDe('rueda') === 0 && pz.faseDe('rueda') === f1 && pz.chorros[0].velocidad === 0;
    ok(
      'lección de tren: con el golpe la pata cede (la rueda sube y se abre) con el piso debajo; en vuelo queda despegada; rodando, la rueda gira hacia adelante y el piso pasa hacia atrás al paso de su borde; frenando, se detiene',
      !!rueda && !!piso && sube > 0.08 && abre > 0.06 && sobreElPiso.every((d) => Math.abs(d) < 0.005) && despegada > 0.2 && vuelta > 2 && rueda.movs[0].angulo < 0 && rueda.movs[0].eje.z > 0.99 && Math.abs(estela.velocidad - borde) < 0.01 && estela.desde.x > estela.hasta.x && frenada,
      {subeCm: cm([sube])[0], abreCm: cm([abre])[0], sobreElPisoMm: sobreElPiso.map((d) => +(d * 1000).toFixed(1)), despegadaCm: cm([despegada])[0], vueltaRad: +vuelta.toFixed(2), estelaMs: +estela.velocidad.toFixed(2), bordeMs: +borde.toFixed(2), frenada, moviles: pz.partes.length},
    );
  }
  if (clave === 'escapes') {
    // la nariz: tres chorros. El del aire empieza delante del capó y por debajo del eje de la hélice, da la vuelta en el fondo
    // (su camino mide más del doble de lo que hay entre sus puntas) y termina yendo hacia adelante, detrás de la hélice; los de
    // los gases salen uno a cada lado, hacia afuera y hacia atrás. Con más potencia van más rápido; parado, se apagan
    const cubo = avionAT.worldToLocal(avionAT.getObjectByName('helice').getWorldPosition(new THREE.Vector3()));
    const estelas = pz.grupo.getObjectByName('pieza-holo-escapes-flujo');
    ponerEstadoLeccion('marcha', true, false);
    esperar(2);
    const [aire, ...gases] = pz.chorros;
    const encendido = estelas.visible && pz.chorros.every((ch) => ch.luz > 0.9);
    ponerEstadoLeccion('potencia', true, false);
    avanzar(0.5);
    const masRapido = pz.chorros[0].velocidad > aire.velocidad * 1.5;
    ponerEstadoLeccion('parado', true, false);
    esperar(3);
    const apagado = !estelas.visible;
    const entra = aire.desde.x > cubo.x + 0.3 && aire.desde.y < cubo.y - 0.2 && Math.abs(aire.desde.z) < 0.05;
    const daLaVuelta = aire.largo > 2 * aire.desde.distanceTo(aire.hasta) && aire.hasta.x < cubo.x && aire.hasta.x > 1.2;
    const salen = gases.length === 2 && gases[0].hasta.z * gases[1].hasta.z < 0 && gases.every((ch) => Math.abs(ch.hasta.z) > 1 && ch.hasta.x < ch.desde.x && ch.velocidad > 0);
    ok(
      'lección de escapes y toma: el aire entra por delante y por debajo de la hélice, da la vuelta en el fondo del capó y cruza el motor hacia adelante; los gases salen por los dos costados, hacia atrás; con más potencia va más rápido y, parado, se apaga',
      !pz.tieneMoviles && pz.chorros.length === 3 && entra && daLaVuelta && salen && encendido && masRapido && apagado,
      {entra, daLaVuelta, salen, encendido, masRapido, apagado, largoAire: +aire.largo.toFixed(2), triangulos: pz.triangulos},
    );
  }
  /** cuánto bajó el centro de una parte móvil (m), con ella como está ahora */
  const bajoElCentro = (p) => {
    p.malla.geometry.computeBoundingBox();
    const c0 = p.malla.geometry.boundingBox.getCenter(new THREE.Vector3());
    return c0.y - c0.clone().applyMatrix4(p.malla.matrix).y;
  };
  if (clave === 'tolva') {
    // la tolva: cargando, el nivel sube, y llena deja de entrar agua (el chorro de la carga se para), con la superficie en la
    // marca de 800 de la escala; con todo cerrado, el nivel se queda; descargando, las hojas abren, el nivel baja, y vacía deja de
    // caer (el chorro de la descarga se para)
    const aMarco = new THREE.Matrix4().copy(avionAT.matrixWorld).invert();
    const escala = modelosPiezas.tolva && modelosPiezas.tolva.getObjectByName('tolva_escala');
    const topeEscala = escala ? new THREE.Box3().setFromObject(escala).applyMatrix4(aMarco).max.y : NaN;
    const hojas = pz.partes.filter((p) => p.canal === 'hojas');
    ponerEstadoLeccion('cargando', true, false);
    const n0 = pz.nivel;
    avanzar(0.5);
    avanzar(0.5);
    const subePorSegundo = pz.nivel - n0;
    const cargando = pz.caudales.entra > 0 && pz.chorros[0].velocidad > 0 && pz.chorros[1].velocidad === 0;
    esperar(9);
    avanzar(0.5);
    const llena = pz.nivel === 1 && pz.caudales.entra === 0 && pz.chorros[0].velocidad === 0;
    const alturaLlena = pz.alturaNivel;
    ponerEstadoLeccion('cerrada', true, false);
    esperar(2);
    const seQueda = pz.nivel === 1 && pz.chorros.every((ch) => ch.velocidad === 0);
    ponerEstadoLeccion('descargando', true, false);
    avanzar(0.5);
    avanzar(0.5);
    const bajaPorSegundo = 1 - pz.nivel;
    const cae = pz.chorros[1];
    const descargando = pz.caudales.sale > 0 && cae.velocidad > 0 && cae.hasta.y < cae.desde.y - 0.5 && pz.chorros[0].velocidad === 0;
    const hojasBajan = hojas.map(bajoElCentro);
    esperar(5);
    avanzar(0.5);
    const vacia = pz.nivel === 0 && pz.caudales.sale === 0 && pz.chorros[1].velocidad === 0;
    const boca = pz.chorros[0];
    ok(
      'lección de tolva: cargando, el nivel sube y llena deja de entrar (la superficie, en la marca de 800 de la escala); cerrada, se queda; descargando, las hojas abren y el nivel baja, y vacía deja de caer; el agua entra por la boca de carga, atrás y abajo',
      pz.tieneLiquido && hojas.length === 2 && Math.abs(subePorSegundo - est('cargando').carga / 100) < 0.01 && cargando && llena && Math.abs(alturaLlena - topeEscala) < 0.02 && seQueda && Math.abs(bajaPorSegundo - est('descargando').descarga / 100) < 0.01 && descargando && hojasBajan.every((d) => d > 0.03) && vacia && boca.desde.x < -3 && boca.desde.y < 1 && boca.hasta.x > -2 && boca.hasta.y > boca.desde.y,
      {subePorSegundo: +subePorSegundo.toFixed(3), cargando, llena, alturaLlena: +alturaLlena.toFixed(3), topeEscala: +topeEscala.toFixed(3), seQueda, bajaPorSegundo: +bajaPorSegundo.toFixed(3), descargando, hojasBajanCm: cm(hojasBajan), vacia, triangulos: pz.triangulos},
    );
  }
  if (clave === 'cabina') {
    // la cabina: con el bastón a la derecha su punta va a la derecha (+z) y hacia atrás, hacia atrás (−x); con el pedal derecho
    // adelante, el derecho va hacia la nariz (+x) y el izquierdo hacia atrás
    const baston = pz.partes.find((p) => p.canal === 'bastonLado');
    const pedales = pz.partes.filter((p) => p.canal === 'pedales');
    /** cuánto se corrió la punta de arriba de una parte (su vértice más alto), en el marco de la pieza */
    const punta = (p) => {
      const P = p.malla.geometry.attributes.position;
      const v = new THREE.Vector3();
      let alta = null;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i);
        if (!alta || v.y > alta.y) alta = v.clone();
      }
      return alta.clone().applyMatrix4(p.malla.matrix).sub(alta);
    };
    ponerEstadoLeccion('bDer', true, false);
    const aLaDerecha = baston ? punta(baston).z : 0;
    ponerEstadoLeccion('baston', true, false);
    const haciaAtras = baston ? -punta(baston).x : 0;
    ponerEstadoLeccion('pDer', true, false);
    const corridos = pedales.map((p) => [ladoDe(p), punta(p).x]);
    const pedalDer = corridos.find(([lado]) => lado > 0);
    const pedalIzq = corridos.find(([lado]) => lado < 0);
    ok(
      'lección de cabina: con el bastón a la derecha su punta va a la derecha y, hacia atrás, hacia atrás; con el pedal derecho, el derecho va hacia adelante y el izquierdo hacia atrás',
      !!baston && pedales.length === 2 && aLaDerecha > 0.1 && haciaAtras > 0.05 && !!pedalDer && !!pedalIzq && pedalDer[1] > 0.04 && pedalIzq[1] < -0.04,
      {bastonCm: cm([aLaDerecha, haciaAtras]), pedalesCm: pedalDer && pedalIzq ? cm([pedalDer[1], pedalIzq[1]]) : null, moviles: pz.partes.length},
    );
  }
  if (clave === 'compuerta') {
    // la compuerta: con más cobertura las hojas abren más (el centro de cada una baja más) y cae más agua (más cortinas, y más
    // rápido); cerrada, no cae nada; el agua cae hacia abajo
    const hojas = pz.partes.filter((p) => p.canal === 'hojas');
    const medir = (id) => {
      ponerEstadoLeccion(id, true, false);
      esperar(2);
      return {baja: Math.min(...hojas.map(bajoElCentro)), cortinas: pz.chorros.filter((ch) => ch.velocidad > 0).length, velocidad: pz.chorros[0].velocidad};
    };
    const cerrada = medir('cerrada');
    const baja = medir('baja');
    const alta = medir('alta');
    const todo = medir('salvo');
    const haciaAbajo = pz.chorros.every((ch) => ch.hasta.y < ch.desde.y - 0.5);
    ok(
      'lección de compuerta: con más cobertura las hojas abren más y cae más agua (una, dos y tres cortinas, cada vez más rápido); cerrada, no cae nada; el agua cae hacia abajo',
      hojas.length === 2 && Math.abs(cerrada.baja) < 1e-4 && cerrada.cortinas === 0 && baja.baja > 0.003 && alta.baja > baja.baja * 2 && todo.baja > alta.baja && todo.baja > 0.05 && baja.cortinas === 1 && alta.cortinas === 2 && todo.cortinas === 3 && alta.velocidad > baja.velocidad && todo.velocidad > alta.velocidad && haciaAbajo,
      {bajaCm: cm([cerrada.baja, baja.baja, alta.baja, todo.baja]), cortinas: [cerrada.cortinas, baja.cortinas, alta.cortinas, todo.cortinas], velocidad: [baja.velocidad, alta.velocidad, todo.velocidad], haciaAbajo},
    );
  }
  // 6) los nombres de las partes: en el estado que los muestra, con la pieza quieta; cada rótulo a la vista desde el ojo, sin tapar
  // la pieza (a su derecha, o debajo de ella si es ancha), y su punto dentro de la pieza
  const conPartes = datos.estados.find((e) => e.partes === true);
  if (conPartes) {
    apretar(`lec_e_${conPartes.id}`);
    esperar(3);
    const g = pz.grupo;
    const radio = (pz.radio * g.scale.x) / pz.escala0;
    const der = new THREE.Vector3(-(g.position.z - ojo.z), 0, g.position.x - ojo.x).normalize();
    const ext = extensionPieza(ojo);
    const lista = rotulosPartes.estado;
    const mal = [];
    // (el tamaño de los rótulos como están: en la PC van más grandes cuando la pieza abre más lejos)
    const escRot = rotulosPartes.grupo.getObjectByName('rotulo-parte-0').scale.x;
    const anchoRot = rotulosPartes.ancho * escRot;
    const altoRot = rotulosPartes.alto * escRot;
    lista.forEach((it, i) => {
      if (it.punto.distanceTo(g.position) > radio + 0.01) mal.push(`${it.nombre}: su punto está fuera de la pieza`);
      const alLado = it.rotulo.clone().sub(g.position).dot(der); // (+ a la derecha de la pieza; − a su izquierda)
      const alCostado = Math.abs(alLado) - anchoRot / 2 > Math.min(radio, ext.der) - 0.01;
      const debajo = it.rotulo.y + altoRot / 2 < g.position.y - ext.abajo;
      if (Math.abs(alLado) < 0.2 || !(alCostado || debajo)) mal.push(`${it.nombre}: el rótulo tapa la pieza`);
      const malla = rotulosPartes.grupo.getObjectByName(`rotulo-parte-${i}`);
      if (rayosDesdeElOjo(it.rotulo.clone(), malla, ojo).some((r) => r !== 'libre')) mal.push(`${it.nombre}: el rótulo está tapado`);
      for (const esquina of [it.rotulo.clone().addScaledVector(der, (Math.sign(alLado) * anchoRot) / 2), it.rotulo.clone().add(new THREE.Vector3(0, -altoRot / 2, 0))]) {
        const p = esquina.project(camara);
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) mal.push(`${it.nombre}: el rótulo se sale de la pantalla`);
      }
    });
    const quieta = Math.abs(pz.giro) < 0.05;
    ok(`${titulo}: en «${conPartes.boton}» la pieza se queda quieta y salen los nombres de sus partes, a la vista y sin taparla`, rotulosPartes.grupo.visible && lista.length === Math.min(datos.partes.length, 5) && quieta && !mal.length, {nombres: lista.map((it) => it.nombre), mal});
    // (en la cabina todos los botones señalan algo: ahí se mira que al cambiar de botón cambien los nombres)
    const otro = conBoton.find((e) => !e.partes);
    if (otro) {
      apretar(`lec_e_${otro.id}`);
      esperar(1);
      ok(`${titulo}: al volver a un estado que funciona, los nombres se van`, !rotulosPartes.grupo.visible && leccion.estado === otro.id);
    } else {
      const algunos = conBoton.find((e) => Array.isArray(e.partes));
      apretar(`lec_e_${algunos.id}`);
      esperar(3);
      const nombres = rotulosPartes.estado.map((it) => it.nombre);
      ok(`${titulo}: cada botón señala sólo lo suyo («${algunos.boton}»: ${algunos.partes.join(', ')})`, rotulosPartes.grupo.visible && nombres.length === algunos.partes.length && algunos.partes.every((n) => nombres.includes(n)) && leccion.estado === algunos.id, nombres);
    }
  }
  // 7) el repaso: se responde cada pregunta con el gatillo (la correcta), la pieza muestra la respuesta, y queda el puntaje
  apretar('lec_repaso');
  const muestra = [];
  let botonesFuera = true;
  while (leccion.repaso && !leccion.repaso.estado.fin) {
    const rp = leccion.repaso;
    botonesFuera &&= !rotuloLeccion.centro(`lec_e_${conBoton[0].id}`); // en el repaso no están los botones de los estados
    const j = rp.opciones().findIndex((o) => o.correcta);
    const pide = rp.actual().muestra;
    if (!apretar(`lec_r_${j}`)) break;
    esperar(3);
    muestra.push(!pide || leccion.estado === pide);
    if (!apretar('lec_sig')) break;
  }
  const rp = leccion.repaso;
  const total = datos.preguntas.length;
  ok(`${titulo}: el repaso se responde con el gatillo, la pieza muestra cada respuesta y el puntaje queda en el camino`, !!rp && rp.estado.fin && rp.estado.puntaje === total && muestra.length === total && muestra.every(Boolean) && botonesFuera && camino.lecciones[clave].repaso === total, {puntaje: rp && rp.estado.puntaje, muestra, enElCamino: camino.lecciones[clave].repaso});
  apretar('lec_volver');
  ok(`${titulo}: VOLVER A LA PIEZA deja otra vez los botones de los estados, y la lección cuenta como hecha`, !leccion.repaso && !!rotuloLeccion.centro(`lec_e_${conBoton[0].id}`) && leccionesHechas() >= 1, {hechas: leccionesHechas()});
}

// ------------------------------------------------------------ piloto de prueba del modo piloto (T7, tramo 3 adelantado)
// Corre el motor con el mismo cuadro del juego (avanzar) y mira lo que el alumno tendría que ver: el arranque normal (la condición
// pasa sola a ralentí bajo y llega a ralentí sin pasar 750 °C), los dos arranques con falla, las tres fallas en marcha con su
// síntoma, el recorrido de 82 s (las 8 estaciones y la alerta del arranque caliente) y las 6 preguntas (todas bien y todas mal).
function probarPiloto() {
  const caminoAntes = guardarCamino();
  const sAntes = {...s};
  const inpAntes = {...inp};
  const vozAntes = audio.vozOn;
  audio.vozOn = false;
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  const correrMirando = (seg, fn) => {
    for (let t = 0; t < seg; t += 1 / 60) {
      avanzar(1 / 60);
      fn && fn();
    }
  };
  pararRecorrido();
  cerrarPreguntas();
  // 1) arranque normal (desde el motor parado: ARRANCAR no hace nada con Ng > 25 %, como en el escritorio)
  inp.fault = 'none';
  apagar();
  arrancar();
  let ittMax = 0;
  let clSola = false;
  correrMirando(30, () => {
    ittMax = Math.max(ittMax, s.itt);
    if (inp.cl === 1) clSola = true;
  });
  ok('arranque normal: la condición pasa sola a ralentí bajo', clSola);
  ok('arranque normal: llega a ralentí (Ng 60 %) y prende', s.lit && Math.abs(s.ng - 60) < 1.5, {ng: +s.ng.toFixed(1)});
  ok('arranque normal: la ITT no pasa de 750 °C', ittMax < 750, {ittMax: Math.round(ittMax)});
  ok('arranque normal: cuenta en el camino', camino.arranco);
  // 2) arranque caliente
  ponerFalla('hot');
  ittMax = 0;
  let alerta = false;
  correrMirando(20, () => {
    ittMax = Math.max(ittMax, s.itt);
    alerta ||= alertaVisible();
  });
  ok('arranque caliente: la ITT pasa de 750 °C y sale la alerta', ittMax > 750 && alerta, {ittMax: Math.round(ittMax)});
  // 3) arranque colgado
  ponerFalla('hung');
  alerta = false;
  correrMirando(30, () => (alerta ||= alertaVisible()));
  ok('arranque colgado: prende pero el Ng se queda abajo de 30 %, con alerta', s.lit && s.ng < 30 && alerta, {ng: +s.ng.toFixed(1)});
  // 4) en marcha: pérdida de compresor, ingestión y sobretemperatura, a plena potencia
  const enMarcha = (k, seg) => {
    aRalenti();
    ponerFalla(k);
    inp.pla = 1;
    const r = {surge: 0, ittMax: 0, tq: 0};
    correrMirando(seg, () => {
      r.surge = Math.max(r.surge, s.surge);
      r.ittMax = Math.max(r.ittMax, s.itt);
    });
    r.tq = s.tq;
    r.alerta = alertaVisible();
    return r;
  };
  const sinFalla = enMarcha('none', 15);
  const stall = enMarcha('stall', 15);
  ok('pérdida de compresor: estampidos (surge) y alerta', stall.surge > 0.9 && stall.alerta, {surge: +stall.surge.toFixed(2)});
  const fod = enMarcha('fod', 15);
  ok('ingestión: más ITT y menos torque que sin falla', fod.ittMax > sinFalla.ittMax && fod.tq < sinFalla.tq && fod.alerta, {itt: [Math.round(sinFalla.ittMax), Math.round(fod.ittMax)], tq: [Math.round(sinFalla.tq), Math.round(fod.tq)]});
  const sobre = enMarcha('overtemp', 20);
  ok('sobretemperatura: la ITT pasa la zona roja (850 °C)', sobre.ittMax > 850 && sobre.alerta, {ittMax: Math.round(sobre.ittMax)});
  ok('las 5 fallas cuentan en el camino', camino.fallas.size === 5, [...camino.fallas]);
  // 5) el recorrido entero
  aRalenti();
  camino.estaciones.clear();
  iniciarRecorrido();
  alerta = false;
  let palancasSolas = 0;
  correrMirando(DURATION - 0.5, () => {
    alerta ||= alertaVisible() && inp.fault === 'hot';
    palancasSolas = Math.max(palancasSolas, inp.pla);
  });
  ok('recorrido: pasa por las 8 estaciones', camino.estaciones.size === 8, [...camino.estaciones]);
  ok('recorrido: mueve la potencia solo y muestra el arranque caliente', palancasSolas > 0.5 && alerta, {potenciaMax: +palancasSolas.toFixed(2)});
  pararRecorrido();
  // 6) las preguntas: todas bien, después todas mal
  abrirPreguntas();
  const responder = (bien) => {
    for (let q = 0; q < QUIZ.length; q++) {
      const j = ORDER[q].findIndex((a) => (bien ? a === 0 : a !== 0));
      accionar({tipo: 'panel', id: `q_a${j}`});
      accionar({tipo: 'panel', id: 'q_siguiente'});
    }
    return preguntas.estado;
  };
  const todasBien = responder(true);
  ok('preguntas: todas bien → 6 de 6', todasBien.puntaje === QUIZ.length && todasBien.pregunta === QUIZ.length, todasBien);
  accionar({tipo: 'panel', id: 'q_otra'});
  const todasMal = responder(false);
  ok('preguntas: todas mal → 0 de 6 (y el camino guarda la mejor)', todasMal.puntaje === 0 && camino.preguntas === QUIZ.length, {mal: todasMal.puntaje, mejor: camino.preguntas});
  accionar({tipo: 'panel', id: 'q_cerrar'});
  ok('preguntas: CERRAR las esconde', !preguntasAbiertas);
  // dejar el motor a ralentí, sin estación
  s = sAntes; // el motor, como estaba
  Object.assign(inp, inpAntes);
  estacion = 0;
  const resumen = resumenCamino();
  restaurarCamino(caminoAntes);
  audio.vozOn = vozAntes;
  return {pruebas: res.length, fallaron: res.filter((r) => !r.ok).length, detalle: res, camino: resumen};
}

// ------------------------------------------------------------ prueba de los DESAFÍOS (30/11)
/** los desafíos de punta a punta, con el gatillo simulado en la placa y en el botón verde. EL ARRANQUE: la lista y los niveles
 * cerrados, la cuenta, un arranque a mano, los errores, la batería que no alcanza, las sorpresas con su tiempo de respuesta, lo que
 * queda bloqueado durante la corrida, abandonar, las marcas guardadas. LA REPARACIÓN: las seis piezas con las manos del casco
 * simuladas, la pieza y el lugar equivocados, los niveles sin ayuda, y en la PC con el clic. Usa otra clave: no toca las marcas
 * del alumno */
function probarDesafios() {
  const res = [];
  const ok = (prueba, cond, dato) => res.push({prueba, ok: !!cond, dato});
  const antes = {
    pos: jugador.position.clone(),
    yaw,
    pitch,
    camino: guardarCamino(),
    s: {...s},
    inp: {...inp},
    autoCL,
    estacion,
    voz: audio.vozOn,
    marcas: marcasDesafios,
    clave: claveDesafios,
    azar: azarDesafio,
    forzar: forzarDesafio,
    desafio: {...desafio},
    presentacion,
    poseManual,
    corte,
    ubicar: {aciertos: ubicar.aciertos, errores: ubicar.errores, puestas: {...ubicar.puestas}},
    mouse: ultimoMouse,
  };
  audio.vozOn = false; // ni voz ni pitidos
  claveDesafios = 'aurav_taller_desafios_prueba';
  marcasDesafios = {};
  azarDesafio = azarDe(20261130);
  forzarDesafio = null;
  cerrarPieza();
  cerrarResumen();
  pararRecorrido();
  cerrarPreguntas();
  if (panelVR.visible) panelVR.ocultar();
  desafio.pantalla = 'cerrado';
  mostrarPlacaDesafios();
  const lejos = new THREE.Vector3(0, -5, 0);
  const saltar = () => {
    avanzar(0.3);
    avanzar(0.4);
    avanzar(1 / 60);
  };
  const gatillo = (panel, id) => {
    const c = panel.centro(id);
    if (!c) return false;
    gatilloEn(manos[1], c, new THREE.Vector3(0, 0, 1).applyQuaternion(panel.malla.getWorldQuaternion(new THREE.Quaternion())));
    ponerMano(manos[1], lejos);
    avanzar(1 / 60);
    return true;
  };
  /** el gatillo en un botón de la mesa */
  const boton = (id) => {
    const b = botones3D[id];
    if (!b) return accionar({tipo: 'boton', id});
    b.malla.geometry.computeBoundingSphere();
    gatilloEn(manos[1], b.malla.localToWorld(b.malla.geometry.boundingSphere.center.clone()), new THREE.Vector3(0, 0.7, 0.7).normalize());
    ponerMano(manos[1], lejos);
    return true;
  };
  const tecla = (key) => {
    dispatchEvent(new KeyboardEvent('keydown', {key}));
    dispatchEvent(new KeyboardEvent('keyup', {key}));
  };
  /** adelanta el juego t segundos, de a un cuadro; corta cuando se cumple `hasta` */
  const correr = (t, hasta = null) => {
    for (let i = 0; i < Math.round(t * 60); i++) {
      avanzar(1 / 60);
      if (hasta && hasta()) return true;
    }
    return !hasta;
  };
  const enPosicion = () => {
    inp.pla = 0;
    inp.cl = 0;
  };
  const corriendo = () => desafio.pantalla === 'corriendo';
  const conResultado = () => desafio.pantalla === 'resultado';
  const botonesPlaca = () => panelDesafios.botones.map((b) => b.id);
  /** una corrida entera de un nivel del arranque, con las condiciones puestas a mano; `alumno(e)` se llama en cada cuadro */
  const jugar = (nivel, forzar, alumno, max = 60) => {
    forzarDesafio = forzar;
    desafio.des = DESAFIOS[0];
    desafio.nivel = nivel;
    desafio.corrida = nuevaCorrida();
    desafio.pantalla = 'instrucciones';
    empezarDesafio();
    correr(3.2, corriendo);
    enPosicion();
    accionar({tipo: 'boton', id: 'btnARRANCAR'});
    correr(max, () => {
      if (corriendo()) alumno(desafio.corrida.estado);
      return !corriendo();
    });
    forzarDesafio = null;
    avanzar(1 / 60);
    return desafio.resultado;
  };
  const resumir = (r) => r && {tipo: r.tipo, estrellas: r.estrellas, tiempo: +r.tiempo.toFixed(2), reaccion: r.reaccion === null ? null : +r.reaccion.toFixed(2), titulo: r.titulo};

  // 1) el botón del atril lleva frente a la mesa y abre la lista
  saltarA('partida');
  saltar();
  const delAtril = panelAtril ? gatillo(panelAtril, 'desafios') : (accionar({tipo: 'panel', id: 'desafios'}), true);
  saltar();
  correr(0.25);
  const enMesa = Math.hypot(jugador.position.x - INICIO.pos.x, jugador.position.z - INICIO.pos.z) < 0.01;
  ok('el botón DESAFÍOS del atril lleva frente a la mesa y abre la lista, en el lugar de las estaciones', delAtril && enMesa && desafio.pantalla === 'lista' && panelDesafios.malla.visible && !panelEstaciones.malla.visible, {pantalla: desafio.pantalla, jugador: jugador.position.toArray().map((x) => +x.toFixed(2))});

  // 2) la placa se ve entera desde el lugar del alumno
  {
    const ojo = new THREE.Vector3(INICIO.pos.x, ALTURA_OJOS, INICIO.pos.z);
    const m = panelDesafios.malla;
    m.updateWorldMatrix(true, false);
    const a = panelDesafios.ancho / 2 - 0.01;
    const h = panelDesafios.alto / 2 - 0.01;
    const blancos = [
      ['centro', m.localToWorld(new THREE.Vector3(0, 0, 0))],
      ['arriba izq.', m.localToWorld(new THREE.Vector3(-a, h, 0))],
      ['arriba der.', m.localToWorld(new THREE.Vector3(a, h, 0))],
      ['abajo izq.', m.localToWorld(new THREE.Vector3(-a, -h, 0))],
      ['abajo der.', m.localToWorld(new THREE.Vector3(a, -h, 0))],
    ];
    for (const b of panelDesafios.botones) blancos.push([b.id, panelDesafios.centro(b.id)]);
    const tapados = blancos.filter(([, w]) => rayosDesdeElOjo(w, m, ojo).some((r) => r !== 'libre')).map(([k]) => k);
    ok('la placa se ve entera desde el lugar del alumno (rayos desde el ojo, con la cabeza corrida, a las esquinas, al centro y a cada botón)', tapados.length === 0, tapados);
  }

  // 3) la lista: los tres desafíos que hay (el cuarto, próximamente); en el arranque, de entrada sólo el nivel 1
  const deLista = botonesPlaca();
  gatillo(panelDesafios, 'des_d_0');
  correr(0.25);
  const deNiveles = botonesPlaca();
  ok('la lista ofrece EL ARRANQUE, LA REPARACIÓN y ARMAR EL MOTOR (el cuarto, próximamente); al abrir el arranque, de entrada sólo está el nivel 1', deLista.includes('des_d_0') && deLista.includes('des_d_1') && deLista.includes('des_d_2') && !deLista.includes('des_d_3') && deLista.includes('des_salir') && desafio.pantalla === 'niveles' && deNiveles.includes('des_n_0') && !deNiveles.includes('des_n_1') && !deNiveles.includes('des_n_2') && deNiveles.includes('des_lista'), {lista: deLista, niveles: deNiveles});

  // 4) nivel 1: las instrucciones, EMPEZAR y la cuenta
  gatillo(panelDesafios, 'des_n_0');
  correr(0.25);
  const enInstrucciones = desafio.pantalla === 'instrucciones';
  gatillo(panelDesafios, 'des_empezar');
  const pal = {...desafio.corrida.palancas};
  correr(0.25);
  const enCuenta = desafio.pantalla === 'cuenta';
  enPosicion(); // el alumno las acomoda antes de tiempo…
  boton('btnARRANCAR'); // …y aprieta el botón verde
  correr(0.5);
  const quieto = !s.startOn && s.ng < 0.01 && inp.pla === pal.pla && inp.cl === pal.cl;
  correr(3.2, corriendo);
  ok('nivel 1: instrucciones, EMPEZAR y la cuenta de 3 s, con el motor parado y las palancas desordenadas; hasta el «YA» ni las palancas ni el botón verde cuentan', enInstrucciones && enCuenta && quieto && corriendo() && !s.lit && s.ng < 0.01 && (pal.pla > 0.05 || pal.cl > 0), {palancas: pal});

  // 5) el botón verde con las palancas fuera de lugar
  boton('btnARRANCAR');
  avanzar(1 / 60);
  const marcador = cartelDesafio();
  ok('el botón verde con las palancas fuera de lugar no engancha el arrancador: es un error y el marcador avisa en rojo', !s.startOn && desafio.corrida.estado.errores === 1 && marcador.color === 'rojo' && /POTENCIA ATRÁS/.test(marcador.texto), {marcador: marcador.texto});

  // 6) el arranque a mano: palancas en su lugar, botón verde, y el combustible lo mete el alumno
  correr(0.7);
  enPosicion();
  boton('btnARRANCAR');
  avanzar(1 / 60);
  const giro = s.startOn;
  const solo = correr(8, () => s.ng >= 15) && inp.cl === 0 && !s.lit; // nadie mete el combustible por él
  inp.cl = 1;
  correr(25, conResultado);
  const r1 = desafio.resultado;
  correr(0.25);
  const marcadorFin = cartelDesafio();
  ok('un arranque a mano termina con el motor en ralentí, con estrellas (una menos por el error) y el resultado en el marcador', giro && solo && r1 && r1.tipo === 'ralenti' && r1.estrellas === 2 && s.lit && s.ng > 57 && marcadorFin.estrellas === 2 && marcadorFin.color === 'verde' && camino.arranco, resumir(r1));

  // 7) queda anotado y guardado, se abre el nivel 2, y el botón verde larga otra (no en seguida)
  const guardado = leerDesafios(claveDesafios)['arranque.limpio'];
  boton('btnARRANCAR');
  const pronto = desafio.pantalla;
  correr(1.3);
  boton('btnARRANCAR');
  avanzar(1 / 60);
  ok('queda anotado y guardado en el aparato, se abre el nivel 2 (el 3 no), y el botón verde larga otra corrida, recién pasado un segundo', guardado && guardado.estrellas === 2 && guardado.intentos === 1 && nivelAbierto(marcasDesafios, desafio.des, 1) && !nivelAbierto(marcasDesafios, desafio.des, 2) && pronto === 'resultado' && desafio.pantalla === 'cuenta' && !s.lit && s.ng < 0.01, {guardado, pronto, ahora: desafio.pantalla});

  // 8) la segunda, limpia y más rápida: tres estrellas y mejor marca
  correr(3.2, corriendo);
  enPosicion();
  boton('btnARRANCAR');
  correr(8, () => s.ng >= 13);
  inp.cl = 1;
  correr(25, conResultado);
  const r2 = desafio.resultado;
  correr(0.25);
  const botonesFin = botonesPlaca();
  ok('la segunda, sin errores y más rápida: tres estrellas, nueva mejor marca, y la placa ofrece el nivel siguiente', r2 && r2.tipo === 'ralenti' && r2.estrellas === 3 && desafio.record && marcasDesafios['arranque.limpio'].estrellas === 3 && marcasDesafios['arranque.limpio'].intentos === 2 && botonesFin.includes('des_sig') && botonesFin.includes('des_otra'), {...resumir(r2), record: desafio.record, botones: botonesFin});

  // 9) el combustible antes de tiempo
  let alerto = false;
  const r3 = jugar(0, null, (e) => {
    if (alertaVisible()) alerto = true;
    if (e.tLuz === null && s.ng >= 6) inp.cl = 1;
  });
  ok('el combustible antes de 12 % de Ng: arranque caliente, ITT en rojo y cero estrellas; la falla no se anuncia (hay que leerla en los instrumentos) y al terminar el motor queda parado y sin falla', r3 && r3.tipo === 'turbina' && r3.estrellas === 0 && !alerto && inp.fault === 'none' && inp.cl === 0 && !s.lit && inp.calor === undefined, resumir(r3));

  // 10) la batería que no alcanza: hay que cortar el arrancador
  const r4 = jugar(1, {bateria: 'agotada', crank: 0.5, ngCrank: 10}, (e) => {
    if (e.tTope !== null && e.t - e.tTope >= 2 && s.startOn) accionar({tipo: 'boton', id: 'btnARRANCAR'});
  });
  ok('nivel 2, batería agotada: el Ng no llega a 12 % y lo que vale es cortar el arrancador; se mide cuánto tardó', r4 && r4.tipo === 'aborto_bateria' && r4.estrellas === 3 && Math.abs(r4.reaccion - 2) < 0.15, resumir(r4));

  // 11) las sorpresas, con su tiempo de respuesta
  const conCorte = (seg) => (e) => {
    if (e.tLuz === null) {
      if (s.ng >= 13) inp.cl = 1;
    } else if (e.t - e.tLuz >= seg) inp.cl = 0;
  };
  const r5 = jugar(2, {sorpresa: 'hot'}, conCorte(1.2));
  const r6 = jugar(2, {sorpresa: 'hung'}, conCorte(3));
  const r7 = jugar(2, {sorpresa: 'ninguna'}, conCorte(2));
  ok('nivel 3: arranque caliente y arranque colgado bien cortados dan estrellas por tiempo de respuesta; cortar uno bueno, ninguna', r5 && r5.tipo === 'aborto_hot' && r5.estrellas === 3 && Math.abs(r5.reaccion - 0.7) < 0.15 && r6 && r6.tipo === 'aborto_hung' && r6.estrellas === 3 && Math.abs(r6.reaccion - 1.5) < 0.15 && r7 && r7.tipo === 'aborto_sin_motivo' && r7.estrellas === 0, [resumir(r5), resumir(r6), resumir(r7)]);

  // 12) lo que no anda durante la corrida, y las teclas de la PC
  desafio.des = DESAFIOS[0];
  desafio.nivel = 0;
  desafio.corrida = nuevaCorrida();
  desafio.pantalla = 'instrucciones';
  correr(0.25);
  gatillo(panelDesafios, 'des_empezar');
  correr(3.2, corriendo);
  boton('btnRALENTI');
  const sinRalenti = !s.lit && s.ng < 1;
  gatillo(panelMotor, 'f_hot');
  const sinFalla = inp.fault === 'none';
  for (const k of ['r', 'g', 't', 'p']) tecla(k);
  const sinTeclas = !s.lit && inp.fault === 'none' && !recorrido.activo && !preguntasAbiertas;
  enPosicion();
  tecla('c');
  const c1 = inp.cl;
  tecla('c');
  const c0 = inp.cl;
  correr(0.7);
  tecla('Enter');
  avanzar(1 / 60);
  ok('durante la corrida no andan A RALENTÍ, las fallas del panel ni las teclas R, G, T y P; la C va de corte a ralentí bajo y vuelve; Enter es el botón verde', sinRalenti && sinFalla && sinTeclas && c1 === 1 && c0 === 0 && s.startOn, {sinRalenti, sinFalla, sinTeclas, c1, c0, arrancador: s.startOn});

  // 13) ABANDONAR
  const intentos = marcasDesafios['arranque.limpio'].intentos;
  correr(0.25);
  const abandono = gatillo(panelDesafios, 'des_abandonar');
  correr(0.25);
  ok('ABANDONAR vuelve a las instrucciones con el motor parado, y no cuenta como intento', abandono && desafio.pantalla === 'instrucciones' && !s.startOn && inp.cl === 0 && marcasDesafios['arranque.limpio'].intentos === intentos, {pantalla: desafio.pantalla});

  // 14) si el alumno se va de la mesa, la corrida se abandona sola
  empezarDesafio();
  correr(3.2, corriendo);
  jugador.position.set(INICIO.pos.x + 6, 0, INICIO.pos.z + 3);
  avanzar(1 / 60);
  avanzar(1 / 60);
  const seFue = desafio.pantalla;
  ponerEn(DESTINOS.mesa);
  avanzar(1 / 60);
  ok('si el alumno se va de la mesa en plena corrida, se abandona sola', seFue === 'instrucciones', {pantalla: seFue});

  // 15) los niveles abiertos, y salir y volver a entrar
  desafio.pantalla = 'niveles';
  correr(0.25);
  const deNiveles2 = botonesPlaca();
  gatillo(panelDesafios, 'des_lista');
  correr(0.25);
  const enLista = desafio.pantalla === 'lista';
  gatillo(panelDesafios, 'des_salir');
  correr(0.25);
  const cerrada = desafio.pantalla === 'cerrado' && panelEstaciones.malla.visible && !panelDesafios.malla.visible;
  gatillo(panelEstaciones, 'v_desafios');
  correr(0.25);
  ok('con estrellas en el 1 y en el 2 están abiertos los tres niveles; TODOS LOS DESAFÍOS vuelve a la lista, VOLVER A LAS ESTACIONES devuelve su placa, y el botón DESAFÍOS de esa placa la abre de nuevo', deNiveles2.includes('des_n_1') && deNiveles2.includes('des_n_2') && enLista && cerrada && desafio.pantalla === 'lista' && panelDesafios.malla.visible, {niveles: deNiveles2, enLista, cerrada, ahora: desafio.pantalla});

  // 16) el atril dice cuántas estrellas lleva
  const delAtrilB = panelAtril ? panelAtril.botones.find((b) => b.id === 'desafios') : null;
  ok('el botón del atril dice cuántas estrellas lleva', !delAtrilB || new RegExp(`Llevás ${estrellasTotales(marcasDesafios)} de ${estrellasPosibles()} estrellas`).test(delAtrilB.sub), delAtrilB && delAtrilB.sub);

  // ---------------------------------------------------------------- LA REPARACIÓN
  if (piezasBanco.ignitor) {
    const m0 = manos[0];
    const lugar = (k) => lugarEnMundo(k, new THREE.Vector3());
    /** con la mano del casco: grip sobre la pieza, la mano va al destino, y suelta */
    const llevar = (clave, destino) => {
      const p = piezasBanco[clave];
      ponerMano(m0, p.getWorldPosition(new THREE.Vector3()));
      apretarGrip(m0);
      cuadroVR();
      const tomada = ubicar.pieza === p;
      ponerMano(m0, destino);
      cuadroVR();
      const marca = marcaLugar.visible;
      soltarGrip(m0);
      cuadroVR();
      ponerMano(m0, lejos);
      avanzar(1 / 60);
      return {tomada, marca};
    };
    /** el lugar de otra pieza que quede bien lejos del de ésta (un «lugar equivocado» sin dudas) */
    const lugarLejano = (clave) => {
      const mio = lugar(clave);
      return Object.keys(PIEZAS_BANCO)
        .filter((k) => k !== clave)
        .map((k) => lugar(k))
        .sort((a, b) => b.distanceTo(mio) - a.distanceTo(mio))[0];
    };
    const empezarReparacion = (nivel) => {
      desafio.des = DESAFIOS[1];
      desafio.nivel = nivel;
      desafio.corrida = nuevaCorrida();
      desafio.pantalla = 'instrucciones';
      empezarDesafio();
      correr(0.3);
      const k0 = desafio.corrida.orden[0];
      const enLaCuenta = llevar(k0, lugar(k0)).tomada; // en la cuenta todavía no se puede tomar nada
      correr(3.2, corriendo);
      correr(1.2); // el motor termina de volar a su lugar a tamaño real
      return enLaCuenta;
    };

    // 17) la placa abre LA REPARACIÓN con el gatillo, y sus instrucciones
    desafio.pantalla = 'lista';
    correr(0.25);
    gatillo(panelDesafios, 'des_d_1');
    correr(0.25);
    const nivelesRep = botonesPlaca();
    gatillo(panelDesafios, 'des_n_0');
    correr(0.25);
    ok('LA REPARACIÓN se abre desde la lista: sus niveles (de entrada, sólo el 1) y sus instrucciones', desafio.des.id === 'reparacion' && nivelesRep.includes('des_n_0') && !nivelesRep.includes('des_n_1') && desafio.pantalla === 'instrucciones' && tipoCorrida() === 'reparacion' && botonesPlaca().includes('des_empezar'), {niveles: nivelesRep, pantalla: desafio.pantalla});

    // 18) nivel 1, con las manos: cada pieza que pide el marcador, del banco a su lugar
    const enLaCuenta = empezarReparacion(0);
    const cr1 = desafio.corrida;
    const marcador1 = cartelDesafio();
    const delBanco = cartelBanco && cartelBanco.malla.visible;
    const pasos1 = [...cr1.orden].map((k) => llevar(k, lugar(k)));
    avanzar(1 / 60);
    const rr1 = desafio.resultado;
    ok('LA REPARACIÓN, nivel 1: en la cuenta no se toma nada; después, cada pieza que pide el marcador (que está también detrás del banco) se toma con el grip, su lugar titila y soltada ahí queda montada; con las seis, tres estrellas', !enLaCuenta && marcador1.texto.includes(PIEZAS_BANCO[cr1.orden[0]].nombre) && delBanco && pasos1.every((x) => x.tomada && x.marca) && conResultado() && rr1.tipo === 'reparado' && rr1.estrellas === 3 && Object.keys(ubicar.puestas).length === 6 && presentacion === 'real', {...resumir(rr1), orden: cr1.orden, pasos: pasos1});

    // 19) nivel 2 (de memoria): la pieza equivocada no se toma; el lugar no titila hasta que te equivocás; los errores cuestan
    empezarReparacion(1);
    const cr2 = desafio.corrida;
    const [va, sigue] = cr2.orden;
    const otra = llevar(sigue, lugar(sigue)); // no es la que pide
    const marcadorOtra = cartelDesafio();
    const bien = llevar(va, lugar(va)); // la que pide, a su lugar: sin que titile
    const malLugar = llevar(sigue, lugarLejano(sigue)); // la segunda, en el lugar de otra
    const marcaTrasError = marcaLugar.visible && ubicar.marca === sigue;
    for (const k of cr2.orden.slice(1)) llevar(k, lugar(k));
    avanzar(1 / 60);
    const rr2 = desafio.resultado;
    ok('nivel 2 (de memoria): la pieza que no pide el marcador no se toma y es un error; el lugar no se enciende al acercar la pieza, y sí 3 s después de dejarla en un lugar equivocado; con dos errores, una estrella menos', !otra.tomada && marcadorOtra.color === 'rojo' && /ESA ES/.test(marcadorOtra.texto) && bien.tomada && !bien.marca && malLugar.tomada && marcaTrasError && rr2 && rr2.tipo === 'reparado' && cr2.estado.errores === 2 && rr2.estrellas === 2, {...resumir(rr2), errores: cr2.estado.errores, otra, bien, malLugar, marcaTrasError});

    // 20) nivel 3 (por lo que hace): el marcador no dice el nombre; y ABANDONAR devuelve la pieza y la ayuda
    empezarReparacion(2);
    const cr3 = desafio.corrida;
    const marcador3 = cartelDesafio();
    const p3 = piezasBanco[cr3.orden[0]];
    ponerMano(m0, p3.getWorldPosition(new THREE.Vector3()));
    apretarGrip(m0);
    cuadroVR();
    const enMano = ubicar.pieza === p3;
    accionar({tipo: 'panel', id: 'des_abandonar'});
    soltarGrip(m0);
    cuadroVR();
    ponerMano(m0, lejos);
    avanzar(1 / 60);
    ok('nivel 3 (por lo que hace): el marcador dice lo que hace la pieza, no su nombre; ABANDONAR devuelve la pieza a su bandeja y vuelve a las instrucciones', marcador3.texto.includes(PIEZAS_BANCO[cr3.orden[0]].hace) && !marcador3.texto.includes(PIEZAS_BANCO[cr3.orden[0]].nombre) && enMano && !ubicar.pieza && p3.position.distanceTo(p3.userData.casa) < 1e-6 && desafio.pantalla === 'instrucciones' && !ubicar.sinAyuda, {marcador: marcador3.texto, pantalla: desafio.pantalla});

    // 21) en la PC: clic en la pieza y clic en su lugar (se deja SEÑALANDO; no hay que caminar hasta el motor)
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      empezarReparacion(0);
      const cr4 = desafio.corrida;
      const k = cr4.orden[0];
      /** la cámara mira al punto y el mouse hace clic en el centro de la pantalla */
      const clicEn = (punto) => {
        const v = vistaA(punto, 2);
        yaw = v.yaw;
        pitch = v.pitch;
        mirarPC(null);
        camara.zoom = 1;
        camara.updateProjectionMatrix();
        camPC();
        jugador.updateMatrixWorld(true);
        ultimoMouse = {clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2};
        const hizo = clicPieza(ultimoMouse);
        avanzar(1 / 60);
        return hizo;
      };
      clicEn(piezasBanco[k].getWorldPosition(new THREE.Vector3()));
      const tomadaPC = ubicar.pieza === piezasBanco[k];
      const miraMotor = !!miraPC || zoomPC > 1; // la vista sale sola hacia el motor
      clicEn(lugarLejano(k)); // señalando otro lugar del motor
      const errorPC = cr4.estado.errores === 1 && cr4.estado.i === 0 && !ubicar.pieza;
      clicEn(piezasBanco[k].getWorldPosition(new THREE.Vector3()));
      clicEn(lugar(k)); // señalando su lugar, desde la mesa (a más de 3 m)
      const distancia = camara.getWorldPosition(new THREE.Vector3()).distanceTo(lugar(k));
      ok('en la PC: un clic toma la pieza (y la vista va sola al motor), y otro clic SEÑALANDO su lugar la monta desde la mesa, a más de 3 m; señalando otro lugar del motor es un error', tomadaPC && miraMotor && errorPC && cr4.estado.i === 1 && !!ubicar.puestas[k] && distancia > 2.5, {pieza: k, distancia: +distancia.toFixed(2), errores: cr4.estado.errores, puestas: Object.keys(ubicar.puestas)});
      abandonarDesafio();
    }
  }

  // ---------------------------------------------------------------- ARMAR EL MOTOR
  if (holo) {
    const rayoA = (punto) => {
      const o = camara.getWorldPosition(new THREE.Vector3());
      const r = new THREE.Raycaster(o, punto.clone().sub(o).normalize());
      r.far = 20;
      return r;
    };
    /** un punto de la sección n (uno de los que llevan sus rótulos) que, señalado desde el ojo, da esa sección y no la que va primero */
    const blancoDe = (n, sinEsta = 0) => {
      for (const [clave] of STATIONS.find((x) => x.n === n).calls) {
        const p = eng.PARTS[clave] || PARTS_AGREGADAS[clave];
        if (!p) continue;
        const w = eng.root.localToWorld(new THREE.Vector3(...p));
        const vistas = estacionesApuntadas(rayoA(w));
        if (vistas.includes(n) && !vistas.includes(sinEsta)) return w;
      }
      return null;
    };
    const empezarArmado = (nivel) => {
      desafio.des = DESAFIOS[2];
      desafio.nivel = nivel;
      desafio.corrida = nuevaCorrida();
      desafio.pantalla = 'instrucciones';
      empezarDesafio();
      correr(3.2, corriendo);
      correr(2.5); // el motor termina de volar a su lugar a tamaño real
      camPC();
      jugador.updateMatrixWorld(true);
    };

    // 22) nivel 1: el motor en penumbra; señalar la sección que nombra el marcador la enciende; una que no va es un error
    empezarArmado(0);
    const ca1 = desafio.corrida;
    const enPenumbra = holo.ajustes.uMascara.value === 0 && presentacion === 'real' && corte === true && !s.lit;
    const marcadorA = cartelDesafio();
    const blancos = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, blancoDe(n)]));
    const sinBlanco = Object.keys(blancos).filter((n) => !blancos[n]);
    const fuera = senalarDesafio(rayoA(new THREE.Vector3(0, 9, 0))); // al techo: no cuenta
    const otraSeccion = blancoDe(3, 1) || blancos[3];
    const mal = otraSeccion ? senalarDesafio(rayoA(otraSeccion)) : false; // pide la admisión y se señala la cámara
    const marcadorMal = cartelDesafio();
    const pasosA = [];
    if (!sinBlanco.length)
      for (const n of [...ca1.orden]) {
        pasosA.push(senalarDesafio(rayoA(blancos[n])) && ca1.encendidas.includes(n));
        avanzar(1 / 60);
      }
    const mascaraFinal = holo.ajustes.uMascara.value;
    avanzar(1 / 60);
    const ra1 = desafio.resultado;
    ok('ARMAR EL MOTOR, nivel 1: el motor queda a tamaño real, cortado y en penumbra; señalar la sección que nombra el marcador la enciende, señalar otra es un error (y dice cuál era), señalar afuera no cuenta; con las seis del camino del aire el motor arranca', enPenumbra && /ADMISIÓN/.test(marcadorA.texto) && !sinBlanco.length && !fuera && mal && ca1.estado.errores === 1 && marcadorMal.color === 'rojo' && /ESO ES/.test(marcadorMal.texto) && pasosA.length === 6 && pasosA.every(Boolean) && conResultado() && ra1.tipo === 'armado' && ra1.estrellas === 2 && (s.startOn || s.lit) && mascaraFinal === -1, {...resumir(ra1), orden: ca1.orden, sinBlanco, marcadorMal: marcadorMal.texto, pasos: pasosA});

    // 23) nivel 2 (¿qué sigue?): el marcador no nombra la sección; el orden es el del aire
    empezarArmado(1);
    const ca2 = desafio.corrida;
    const marcador2 = cartelDesafio();
    const sinNombre = !Object.values(SECCIONES_MOTOR).some((x) => marcador2.texto.includes(x.nombre)) && /ENTRA EL AIRE/.test(marcador2.texto);
    const salteada = blancoDe(2, 1) ? senalarDesafio(rayoA(blancoDe(2, 1))) && ca2.estado.i === 0 : false; // el compresor antes que la admisión: no
    for (const n of [...ca2.orden]) {
      senalarDesafio(rayoA(blancos[n]));
      avanzar(1 / 60);
    }
    avanzar(1 / 60);
    const ra2 = desafio.resultado;
    ok('nivel 2 (¿qué sigue?): el marcador no nombra la sección; saltearse una es un error; en orden (admisión, compresor, cámara, las dos turbinas, escape) se completa', sinNombre && salteada && JSON.stringify(ca2.orden) === '[1,2,3,4,5,7]' && ra2 && ra2.tipo === 'armado' && ca2.estado.errores === 1, {...resumir(ra2), marcador: marcador2.texto});

    // 24) nivel 3 (por lo que hace): las siete, en cualquier orden, por su función; ABANDONAR deja el motor entero a la vista
    empezarArmado(2);
    const ca3 = desafio.corrida;
    const marcador3b = cartelDesafio();
    const porFuncion = ca3.orden.length === 7 && marcador3b.texto.includes(SECCIONES_MOTOR[ca3.orden[0]].hace) && !marcador3b.texto.includes(SECCIONES_MOTOR[ca3.orden[0]].nombre);
    senalarDesafio(rayoA(blancos[ca3.orden[0]]));
    avanzar(1 / 60);
    const unaEncendida = holo.ajustes.uMascara.value === 2 ** ca3.orden[0];
    accionar({tipo: 'panel', id: 'des_abandonar'});
    avanzar(1 / 60);
    ok('nivel 3 (por lo que hace): son las siete secciones, por su función; la acertada queda encendida y las demás en penumbra; ABANDONAR devuelve el motor entero', porFuncion && unaEncendida && desafio.pantalla === 'instrucciones' && holo.ajustes.uMascara.value === -1, {orden: ca3.orden, marcador: marcador3b.texto});
  }

  // dejar todo como estaba
  borrarDesafios(claveDesafios);
  claveDesafios = antes.clave;
  marcasDesafios = antes.marcas;
  azarDesafio = antes.azar;
  forzarDesafio = antes.forzar;
  if (enDesafio()) abandonarDesafio();
  soltarMotorDesafio(false);
  soltarBanco();
  for (const [k, copia] of Object.entries(ubicar.puestas)) {
    eng.root.remove(copia);
    delete ubicar.puestas[k];
  }
  for (const [k, copia] of Object.entries(antes.ubicar.puestas)) {
    eng.root.add(copia);
    ubicar.puestas[k] = copia;
  }
  Object.assign(ubicar, {aciertos: antes.ubicar.aciertos, errores: antes.ubicar.errores, marcaHasta: 0});
  ultimoMouse = antes.mouse;
  presentacion = antes.presentacion;
  poseManual = antes.poseManual;
  corte = antes.corte;
  Object.assign(desafio, antes.desafio);
  mostrarPlacaDesafios();
  s = {...antes.s};
  for (const k of Object.keys(inp)) delete inp[k];
  Object.assign(inp, antes.inp);
  autoCL = antes.autoCL;
  estacion = antes.estacion;
  restaurarCamino(antes.camino);
  jugador.position.copy(antes.pos);
  yaw = antes.yaw;
  pitch = antes.pitch;
  mirarPC(null);
  camara.zoom = 1;
  camara.updateProjectionMatrix();
  for (const c of manos) {
    soltarGrip(c);
    ponerMano(c, lejos);
  }
  audio.vozOn = antes.voz;
  avanzar(1 / 60);
  return {pruebas: res.length, fallaron: res.filter((r) => !r.ok).length, detalle: res};
}

// ------------------------------------------------------------ HUD (PC) y leyenda
document.getElementById('leyenda-texto').textContent = LEGEND;
const hud = document.getElementById('hud');
let hudT = 0;
function pintarHUD() {
  // con una pieza abierta en holograma el HUD se esconde: su rótulo (o el panel de su lección) va arriba, justo donde está el
  // HUD, y lo que el HUD dice es del motor (encontrado el 21/11 con clics de verdad: el panel de la hélice quedaba tapado)
  hud.style.visibility = piezaAbierta || resumenAbierto ? 'hidden' : ''; // (y con el resumen del curso abierto: lo taparía)
  if (piezaAbierta || resumenAbierto) return;
  hud.style.background = desafio.pantalla !== 'cerrado' ? 'rgba(8, 36, 64, .96)' : ''; // opaco: detrás puede quedar el marcador
  // Con los desafíos abiertos el HUD se corre de lo que hay que mirar. Leyendo la placa: chico y abajo a la izquierda (arriba
  // tapaba su título). En la corrida del arranque: arriba (abajo quedan las palancas), angosto (a su derecha van los instrumentos).
  // En la de la reparación: abajo (arriba van el marcador del banco y el motor)
  const arrancando = enDesafio() && tipoCorrida() === 'arranque';
  const conPlaca = desafio.pantalla !== 'cerrado' && !arrancando;
  hud.style.maxWidth = enDesafio() ? '400px' : desafio.pantalla !== 'cerrado' ? '150px' : '';
  hud.style.top = conPlaca ? 'auto' : '';
  hud.style.bottom = conPlaca ? '44px' : '';
  if (desafio.pantalla !== 'cerrado') {
    hud.innerHTML = hudDesafio();
    return;
  }
  const r = readout(s);
  const st = STATIONS.find((x) => x.n === estacion);
  const f = FAULTS[inp.fault];
  const helice = inp.prop < FEATHER ? 'BANDERA' : `${Math.round(inp.prop * 100)} %`;
  hud.innerHTML =
    `<b>TALLER DE MOTORES · AURAV</b> <span style="opacity:.7">v${VERSION}${hangar ? '' : ' · sala de prueba'}${HOLO ? '' : ' · materiales originales'}</span><br>` +
    `Ng <b>${r.ng.toFixed(1)}</b> % · ITT <b>${r.itt.toFixed(0)}</b> °C · TORQUE <b>${r.tq.toFixed(0)}</b> % · Np <b>${r.np.toFixed(0)}</b> · FLUJO <b>${r.ff.toFixed(0)}</b> PPH<br>` +
    `POTENCIA ${Math.round(inp.pla * 100)} % · CONDICIÓN ${CL_NAMES[inp.cl]} · HÉLICE ${helice}${s.startOn ? ' · <b>ARRANQUE</b>' : ''}${s.ign ? ' · IGNITORES' : ''}<br>` +
    `FALLA ${f.name} · ${st ? `ESTACIÓN ${st.n} · ${st.name.toUpperCase()}` : 'MOTOR ENTERO'} · ${corte ? 'CORTE' : 'COMPLETO'}${flujo ? ' · FLUJO' : ''}${recorrido.activo ? ` · <b>RECORRIDO ${((reloj - recorrido.t0) % DURATION).toFixed(0)} s</b>` : ''}` +
    (verAyuda ? `<div id="ayuda">${AYUDA}</div>` : '');
}

// lo chico del puesto de trabajo, para no dibujarlo de lejos (ver avanzar)
const detallesLejos = ['placa-cuadrante', 'riel-banco', 'leyenda-mesa', 'proyector', 'ranura', 'btnARRANCAR', 'btnRALENTI', 'lampARRANQUE', 'lampIGNITORES', 'lampCOMBUSTIBLE', 'piv_levPLA', 'piv_levPROP', 'piv_levCL']
  .map((n) => escena.getObjectByName(n))
  .filter(Boolean)
  .concat(Object.values(piezasBanco));

// ------------------------------------------------------------ el cuadro
let ultimo = performance.now();
let acum = 0;
let panelT = 0;
let estampido = false;
const camPC = () => {
  camara.rotation.set(pitch, yaw, 0);
};
function avanzar(dt) {
  reloj += dt;
  pasoSalto(dt);
  if (!renderer.xr.isPresenting) {
    const v = 0.6 * dt;
    if (teclas.arrowup) inp.pla = clamp(inp.pla + v, 0, 1);
    if (teclas.arrowdown) inp.pla = clamp(inp.pla - v, 0, 1);
    if (teclas.arrowright) inp.prop = clamp(inp.prop + v, 0, 1);
    if (teclas.arrowleft) inp.prop = clamp(inp.prop - v, 0, 1);
    caminar(dt, (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0), (teclas.s ? 1 : 0) - (teclas.w ? 1 : 0));
    pasoMiraPC(dt);
    camPC();
  } else {
    leerJoysticks(dt);
    manosVR();
  }
  pasoUbicar(); // la pieza que se lleva y la marca de su lugar (T8)
  pasoMecanico(); // las tareas del modo mecánico (T9)
  // el recorrido pone las palancas, la estación y las fallas del guion; la pose del holograma sigue a la vista de cada estación
  const metaTour = recorrido.activo ? pasoRecorrido() : null;
  pasoCapo((renderer.xr.isPresenting ? renderer.xr.getCamera() : camara).getWorldPosition(tmp));
  // lo chico del puesto de trabajo (palancas, botones, lámparas, rótulos, las piezas del banco) no se dibuja a más de 14 m: de
  // lejos no se ve y son 22 llamadas en la peor vista (T11)
  const lejosDelPuesto = Math.hypot(tmp.x, tmp.z) > 14;
  if (enDesafio() && Math.hypot(tmp.x - INICIO.pos.x, tmp.z - INICIO.pos.z) > 3.5) abandonarDesafio(); // se fue de la mesa en plena corrida
  for (const o of detallesLejos) if (o !== (ubicar.pieza || null)) o.visible = !lejosDelPuesto;
  if (piezaAbierta) {
    piezaAbierta.actualizar(dt, reloj);
    if (!agarrePieza.length && tmp.distanceTo(piezaAbierta.grupo.position) > 4) cerrarPieza(); // el alumno se fue: se cierra sola
    else if (agarrePieza.length || (arrastre && arrastre.girarHolo)) {
      piezaTocada = reloj;
      posePieza = 0; // el alumno la tiene: no se la posa
    } else if (posePieza > 0) {
      // vuelve a su presentación (la lección va a señalar sus partes)
      posePieza -= dt;
      piezaTocada = reloj;
      piezaAbierta.grupo.quaternion.slerp(orientacionPieza(tmp, qPosePieza), 1 - Math.exp(-dt * 5));
    } else if (rotulosPartes.grupo.visible) piezaTocada = reloj; // con los nombres de las partes a la vista no gira sola
    else if (reloj - piezaTocada > 6 && !piezaAbierta.sinGiroSolo) piezaAbierta.grupo.rotateOnWorldAxis(EJE_Y, GIRO_SOLA * dt);
  }
  if (enCapo) ponerEnCapo();
  else if (!poseManual && !agarreHolo.length) seguirPose(metaTour ? {...metaTour, escala: clamp(metaTour.escala, ...PRES().escalaTour)} : POSE_BASE, dt);
  sincronizarPalancas(dt);
  pasoDesafio(dt);
  acum = Math.min(acum + dt, 0.25);
  while (acum >= PASO) {
    if (autoCL && s.startOn && s.ng >= 12 && inp.cl === 0) {
      inp.cl = 1;
      autoCL = false;
    }
    const corrida = desafio.pantalla === 'corriendo' && desafio.corrida.tipo === 'arranque' ? desafio.corrida : null; // en el desafío del arranque, el arrancador y el día son los suyos
    if (corrida) corrida.entradas(inp);
    step(s, inp, PASO);
    inp.start = false;
    if (corrida) {
      const fin = corrida.paso(PASO, s, inp);
      if (fin) terminarDesafio(fin);
    }
    acum -= PASO;
  }
  const alertaAhora = alertaVisible();
  if (alertaAhora && !alertaAntes) {
    vozDelMotor = true;
    audio.decir(FAULTS[inp.fault].alert);
  }
  alertaAntes = alertaAhora;
  if (camino.enCurso && s.lit && s.ng >= 58) {
    camino.arranco = true;
    camino.enCurso = false;
  }
  if (inp.fault !== ultimaFalla) {
    tFalla = reloj;
    ultimaFalla = inp.fault;
  }
  const since = reloj - desdeEstacion;
  const ops = {station: estacion, fade: estacion ? ss(0.4, 1.0, since) : 0, flow: flujo, fault: inp.fault, inp};
  const eje = estacion === 7 ? 'y' : 'x'; // el escape se corta por arriba para que se vean las dos salidas (tour.js)
  eng.setCut(corte ? 'section' : 'solid', eje);
  if (holo) {
    holo.corte(corte, eje);
    holo.mascara(mascaraDesafio()); // armando el motor: sólo las secciones ya acertadas van encendidas
    holo.update(s, ops, reloj);
  } else eng.update(s, ops);
  // el plano de corte de engine.js es del mundo: se lleva del marco del motor al mundo (el motor está girado y a escala de mesa)
  motorGrupo.updateMatrixWorld(true);
  planoLocal.normal.set(eje === 'y' ? 0 : -1, eje === 'y' ? -1 : 0, 0);
  planoLocal.constant = 0;
  eng.CLIP.copy(planoLocal).applyMatrix4(eng.root.matrixWorld);
  proyector.actualizar(reloj);
  proyectorPiso.actualizar(reloj);
  proyector.cono.visible = presentacion === 'mesa' && !enCapo;
  proyectorPiso.cono.visible = presentacion === 'real' && !enCapo;
  cartel.malla.position.set(...PRES().cartel.pos);
  cartel.malla.scale.setScalar(PRES().cartel.k);
  // el sonido: la turbina sigue a Ng y a Np (más bajo que en la cabina: es un holograma); un golpe en cada estampido de la pérdida
  audio.actualizar(dt, {ng: s.ng, rpm: s.np, dentro: true});
  // el ruido del motor es del HOLOGRAMA: en el hangar no hay motores en marcha (pedido de Iván, 16/11). Entero a menos de 4 m del
  // holograma, nada a más de 9 m; la voz del tutor, igual
  if (audio.ctx) {
    (renderer.xr.isPresenting ? renderer.xr.getCamera() : camara).getWorldPosition(tmp);
    motorGrupo.getWorldPosition(tmp2);
    const cerca = 1 - ss(4, 9, tmp.distanceTo(tmp2));
    audio.master.gain.setTargetAtTime(0.6 * cerca, audio.ctx.currentTime, 0.25);
    if (audio.gVoz) audio.gVoz.gain.setTargetAtTime(1.6 * (vozDelMotor ? cerca : 1), audio.ctx.currentTime, 0.25); // la voz del curso se oye en todo el hangar; la del motor, cerca de él
    audioCerca = cerca;
  }
  if (s.surge > 0.9 && !estampido) audio.golpe();
  estampido = s.surge > 0.9;
  // lámparas (como console.js: arranque, ignitores, combustible) y botones que se hunden al tocarlos
  const prender = {lampARRANQUE: s.startOn, lampIGNITORES: s.ign, lampCOMBUSTIBLE: inp.cl > 0 && s.ff > 5};
  for (const [nombre, m] of Object.entries(lamparas)) m.material.color.set(prender[nombre] ? LAMP_COLOR[nombre] : 0x3a3d42);
  for (const b of Object.values(botones3D)) b.malla.position.y = b.y0 - (reloj < b.hasta ? 0.006 : 0);
  // paneles: el de instrumentos y fallas a 10 Hz; el cartel cuando cambia
  panelT -= dt;
  const hover = renderer.xr.isPresenting ? hoverVR : hoverPC;
  if (fam) fam.actualizar(renderer.xr.isPresenting ? renderer.xr.getCamera() : camara, reloj, {hover, abierto: piezaAbierta ? piezaAbierta.clave : resumenAbierto ? '(resumen)' : null, avance: (i) => textoAvance(avanceDePunto(i)), apuntada: renderer.xr.isPresenting ? marcaVR : marcaPC});
  seguirRotuloPieza((renderer.xr.isPresenting ? renderer.xr.getCamera() : camara).getWorldPosition(tmp), hover);
  pintarResumen(hover);
  if (fam && fam.activo !== puntoDicho) {
    puntoDicho = fam.activo;
    if (puntoDicho >= 0 && !piezaAbierta) decirCurso(PUNTOS_AVION[puntoDicho].texto); // la frase de la tarjeta, al llegar
  }
  let pintoInstrumentos = false;
  if (panelT <= 0) {
    panelT = 0.1;
    pintoInstrumentos = true;
    panelMotor.actualizar({r: readout(s), fault: enDesafio() ? 'none' : inp.fault, hover}); // en un desafío la falla no se muestra
    panelEstaciones.actualizar({estacion, corte, flujo: !!flujo, recorrido: recorrido.activo, hover, presentacion});
    if (panelAtril) {
      const filas = filasCurso();
      const hechas = filas.filter((f) => f.hecha).length;
      panelAtril.actualizar({hover, curso: {hechas, total: filas.length, sigue: PUNTOS_AVION[primerPendiente()].titulo, empezado: filas.some((f) => f.empezada)}, desafios: {estrellas: estrellasTotales(marcasDesafios), posibles: estrellasPosibles()}});
    }
    if (preguntasAbiertas) preguntas.pasarPor(hover && hover.startsWith('q_') ? hover : null);
  }
  // la placa de los desafíos, en otro cuadro que los instrumentos (dos texturas grandes en el mismo cuadro se sienten en el casco);
  // si los cuadros vienen tan lentos que siempre coinciden, se pinta igual
  if (desafio.pantalla !== 'cerrado' && reloj - desafio.tPintado >= (pintoInstrumentos ? 0.3 : 0.1)) {
    desafio.tPintado = reloj;
    panelDesafios.pintar(estadoPlacaDesafio(hover));
  }
  const st = STATIONS.find((x) => x.n === estacion);
  cartel.actualizar({estacion: preguntasAbiertas || mecanico.activo ? null : st || null, alerta: !preguntasAbiertas && alertaVisible() ? FAULTS[inp.fault] : null, tarea: tareaCartel() || avisoParado(), desafio: (marcadorAhora = cartelDesafio())});
  // en LA REPARACIÓN el alumno mira el banco: lo que pide el marcador va también detrás de las bandejas (sin el reloj: una textura menos por cuadro)
  if (cartelBanco) cartelBanco.actualizar({estacion: null, alerta: null, desafio: enDesafio() && tipoCorrida() === 'reparacion' && !mecanico.activo ? {...marcadorAhora, reloj: null} : null});
  // las llamadas de la estación (aparecen de a poco, como en el escritorio) y el holograma atenuado mientras están las preguntas o
  // con la cabeza adentro
  llamadas.actualizar(preguntasAbiertas ? null : st || null, estacion ? ss(0.8, 1.3, since) : 0, eng.root, renderer.xr.isPresenting ? renderer.xr.getCamera() : camara, PRES().centro, PRES().llamadas);
  aparicion = Math.min(1, aparicion + dt / 2.2);
  if (holo) holo.ajustes.uBrillo.value += (Math.min(preguntasAbiertas ? 0.3 : 1, brilloPorCabeza()) * suave(aparicion) - holo.ajustes.uBrillo.value) * Math.min(1, dt * 6);
  hudT -= dt;
  if (hudT <= 0 && !renderer.xr.isPresenting) {
    hudT = 0.1;
    pintarHUD();
  }
}
let cursoMirado = 0;
/** guarda el avance del curso si cambió (lo llama el bucle de dibujo, una vez por segundo) */
function guardarCursoSiCambio() {
  if (!fam) return false;
  const f = JSON.stringify(estadoCurso());
  if (f === cursoGuardado) return false;
  cursoGuardado = f;
  return guardarCurso(JSON.parse(f), claveCurso);
}
renderer.setAnimationLoop(() => {
  const ahora = performance.now();
  const dt = Math.min(0.1, Math.max(0, (ahora - ultimo) / 1000));
  ultimo = ahora;
  avanzar(dt);
  renderer.render(escena, camara);
  if (ahora - cursoMirado > 1000) {
    cursoMirado = ahora;
    guardarCursoSiCambio();
  }
});

// ------------------------------------------------------------ ganchos de prueba: __taller, __ronda(n), __vista(...)
const RONDA = [
  null,
  {nombre: 'frente (el alumno en la mesa)', pos: [0, ALTURA_OJOS, 0.95], mira: [0, 1.2, 0]},
  {nombre: '3/4 desde la izquierda', pos: [-0.85, 1.55, 0.8], mira: [0, 1.22, 0]},
  {nombre: '3/4 desde la derecha', pos: [0.85, 1.55, 0.8], mira: [0, 1.22, 0]},
  {nombre: 'de cerca', pos: [0, 1.38, 0.5], mira: [0, 1.25, 0]},
  {nombre: 'desde arriba', pos: [0, 2.15, 0.62], mira: [0, 1.15, -0.02]},
  {nombre: 'la sala', pos: [2.6, 1.8, 2.9], mira: [0, 1.0, 0]},
  {nombre: 'puesto de trabajo (el alumno, campo ancho)', pos: [0, ALTURA_OJOS, 0.95], mira: [0.35, 1.18, 0], hfov: 100},
  {nombre: 'el cuadrante de cerca', pos: [0.3, 1.45, 0.72], mira: [0.38, 1.0, 0.24], hfov: 60},
  {nombre: 'el panel de instrumentos y fallas', pos: [0.15, ALTURA_OJOS, 0.85], mira: [0.92, 1.4, 0.18], hfov: 70},
  {nombre: 'el panel de estaciones y vista', pos: [-0.15, ALTURA_OJOS, 0.85], mira: [-0.92, 1.4, 0.18], hfov: 70},
  {nombre: 'el puesto entero (los dos paneles)', pos: [0, 1.75, 1.6], mira: [0, 1.25, 0], hfov: 95},
  {nombre: 'la nave desde la mesa, mirando al portón', pos: [0, 1.6, 2.2], mira: [0, 3.5, 45], hfov: 100},
  {nombre: 'desde el portón hacia el taller', pos: [0, 1.7, 42], mira: [0, 2.2, 0], hfov: 90},
  {nombre: 'el techo: arcos, correas y luminarias', pos: [0, 1.7, 18], mira: [0, 11, 10], hfov: 100},
  {nombre: 'la nave desde un rincón alto', pos: [17, 5.6, 37.5], mira: [-8, 1.5, 0], hfov: 90}, // entre dos filas de luminarias (en 43 una quedaba encima)
  {nombre: 'afuera: el portón desde la plataforma', pos: [6, 1.7, 70], mira: [0, 4, 45], hfov: 80},
  // 17 a 21 (T5): los muebles y la utilería (marco del mundo: z del hangar + 45)
  {nombre: 'los bancos con sus tableros y las cajoneras', pos: [10.5, 1.65, -10.3], mira: [11.5, 1.35, -15], hfov: 75},
  {nombre: 'las estanterías y el compresor (pared derecha)', pos: [13.5, 1.7, 7.5], mira: [19, 1.2, -3], hfov: 80},
  {nombre: 'la oficina vidriada', pos: [-8.5, 1.65, -3], mira: [-15.5, 1.3, -12.5], hfov: 75},
  {nombre: 'el pizarrón de los créditos', pos: [-17, 1.6, -11.4], mira: [-17, 1.55, -15], hfov: 70},
  {nombre: 'los puestos: conos, escalera, carro y cartel', pos: [0.5, 1.75, 42], mira: [0, 0.6, 26], hfov: 85},
  {nombre: 'la partida: el atril', pos: [0, 1.6, 41.6], mira: [0, 1.0, 39], hfov: 70},
  // 23 y 24 (T6, tramo 1 adelantado): el AT-802 en su puesto
  {nombre: 'el AT-802 de 3/4 delantero', pos: [-1.5, 1.75, 39.5], mira: [-10, 1.6, 29], hfov: 80},
  {nombre: 'el AT-802: calzas, escalera y hélice', pos: [-6.2, 1.65, 35.4], mira: [-9.3, 1.0, 31.4], hfov: 75},
  // 25 y 26 (T8, tramo 1 adelantado): el banco de componentes
  {nombre: 'el banco de componentes', pos: [1.05, 1.6, 1.75], mira: [2.05, 0.9, 1.75], hfov: 75},
  {nombre: 'el banco desde la mesa', pos: [0, 1.6, 0.95], mira: [2.0, 1.0, 1.75], hfov: 75},
  // 27 a 30 (T11): el motor a escala real sobre su aro de piso
  {nombre: 'el motor a escala real, desde el lugar del alumno', pos: [0, ALTURA_OJOS, 0.95], mira: [0, 1.42, -2.3], hfov: 90},
  {nombre: 'el motor a escala real, de 3/4', pos: [-2.3, 1.6, 0.3], mira: [0, 1.4, -2.3], hfov: 80},
  {nombre: 'el motor a escala real con la mesa y los paneles (desde atrás del alumno)', pos: [0, 1.75, 3.2], mira: [0, 1.35, -2.3], hfov: 80},
  {nombre: 'el motor a escala real, de cerca (a 1 m)', pos: [0.4, 1.6, -1.1], mira: [0, 1.45, -2.3], hfov: 90},
];
function ponerCamara(pos, mira, hfov = 75) {
  jugador.position.set(pos[0], 0, pos[2]);
  jugador.rotation.set(0, 0, 0);
  camara.position.set(0, pos[1], 0);
  const d = new THREE.Vector3(mira[0] - pos[0], mira[1] - pos[1], mira[2] - pos[2]);
  yaw = Math.atan2(-d.x, -d.z);
  pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  camPC();
  const aspecto = renderer.domElement.width / Math.max(1, renderer.domElement.height) || 16 / 9;
  camara.aspect = aspecto;
  camara.fov = (2 * Math.atan(Math.tan((hfov * Math.PI) / 360) / aspecto) * 180) / Math.PI;
  camara.updateProjectionMatrix();
}
function dibujarAhora() {
  avanzar(0);
  if (!renderer.xr.isPresenting) pintarHUD();
  escena.updateMatrixWorld(true);
  renderer.render(escena, camara);
}
/** rayos desde el ojo (y con la cabeza corrida ±8 cm) a un punto: ¿llegan sin que nada los tape? (la lección de la tablilla) */
function rayosDesdeElOjo(blanco, objeto, ojo = new THREE.Vector3(0, ALTURA_OJOS, INICIO.pos.z)) {
  const r = new THREE.Raycaster();
  const res = [];
  escena.updateMatrixWorld(true);
  const tapan = [];
  // sólo mallas: las líneas no tapan y three.js las toma con un margen de 1 m (daba falsos «tapa LineSegments»)
  // lo que se ve de verdad: una malla con un antecesor escondido no tapa (el nivel lejano del LOD del avión quedaba contando)
  const seVe = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  escena.traverse((o) => {
    // (el telón de la pieza en holograma es un fondo oscuro que va detrás de ella: no tapa)
    if (o.isMesh && seVe(o) && o.layers.test(camara.layers) && o !== objeto && o !== telonPieza && !o.name.startsWith('holo') && !(o.material && o.material.blending === THREE.AdditiveBlending)) tapan.push(o);
  });
  for (const dx of [-0.08, 0, 0.08])
    for (const dy of [-0.08, 0, 0.08]) {
      const o = ojo.clone().add(new THREE.Vector3(dx, dy, 0));
      const dir = blanco.clone().sub(o);
      const dist = dir.length();
      r.set(o, dir.normalize());
      r.far = dist - 0.01;
      const h = r.intersectObjects(tapan, false)[0];
      res.push(h ? `tapa ${h.object.name || h.object.type} a ${h.distance.toFixed(2)} m` : 'libre');
    }
  return res;
}
window.__renderer = renderer;
// la RONDA FIJA del plan (§10), con su numeración, sobre las vistas de __ronda: 1 partida mirando hacia adentro · 2 mesa de frente ·
// 3 mesa de 3/4 desde la izquierda · 4 holograma de cerca con una estación aislada · 5 banco de componentes · 6 AT-802 de 3/4
// delantero · 7 Cessna con su crédito (falta el avión: T6) · 8 bancos y herramientas · 9 portón desde adentro · 10 la nave entera
// desde el portón · 11 techo
// (desde la T11 la mesa «de frente», «de 3/4» y «de cerca» son las vistas del motor a escala real: 27, 28 y 30)
const RONDA_FIJA = [null, 21, 27, 28, 30, 25, 23, null, 17, 12, 13, 14];
window.__rondaFija = async (n) => {
  if (!n) return RONDA_FIJA.map((k, i) => (i ? `${i}: ${k ? RONDA[k].nombre : 'falta (el Cessna, T6)'}` : null)).filter(Boolean);
  const k = RONDA_FIJA[n];
  if (!k) return 'falta: el Cessna llega en la T6';
  if (n === 4) {
    estacion = 3; // una estación aislada: la cámara de combustión
    desdeEstacion = reloj - 5;
  }
  return window.__ronda(k);
};
window.__ronda = async (n) => {
  if (!n) return RONDA.map((r, i) => (r ? `${i}: ${r.nombre}` : null)).filter(Boolean);
  const r = RONDA[n];
  ponerCamara(r.pos, r.mira, r.hfov ?? 75);
  dibujarAhora();
  await new Promise((ok) => setTimeout(ok, 250));
  dibujarAhora();
  return r.nombre;
};
window.__vista = (x, y, z, yawG = 0, pitchG = 0, hfov = 75) => {
  if (x === undefined) return __ronda(1);
  const yr = (yawG * Math.PI) / 180;
  const pr = (pitchG * Math.PI) / 180;
  ponerCamara([x, y, z], [x - Math.sin(yr) * Math.cos(pr), y + Math.sin(pr), z - Math.cos(yr) * Math.cos(pr)], hfov);
  dibujarAhora();
};
window.__taller = {
  get s() {
    return s;
  },
  inp,
  eng,
  holo,
  proyector,
  leyenda,
  escena,
  camara,
  jugador,
  renderer,
  get controles() {
    return controles;
  },
  datosCuadrante,
  panelMotor,
  cartel,
  estacion: (n) => {
    estacion = 0;
    if (n) ponerEstacion(n);
    desdeEstacion = reloj - 5;
  },
  falla: ponerFalla,
  arrancar,
  ralenti: aRalenti,
  corte: (v) => (corte = v ?? !corte),
  flujo: (v) => (flujo = v ?? (flujo ? 0 : 1)),
  hud: (v) => (hud.style.display = v === false ? 'none' : ''),
  /** abre (o cierra) la pausa de VR delante de la cámara (en PC, para mirarla) */
  pausa: () => (panelVR.visible ? panelVR.ocultar() : abrirPausa()),
  audio,
  panelEstaciones,
  preguntas,
  llamadas,
  /** el recorrido automático: true lo arranca, false lo para; devuelve si está andando y en qué segundo */
  recorrido: (v) => {
    if (v === true) iniciarRecorrido();
    else if (v === false) pararRecorrido();
    return {activo: recorrido.activo, t: +((reloj - recorrido.t0) % DURATION).toFixed(2)};
  },
  /** las preguntas: true las abre, false las cierra */
  abrirPreguntas: (v = true) => (v ? abrirPreguntas() : cerrarPreguntas()),
  /** la pose del holograma (y si está a mano) */
  get pose() {
    return {...pose, manual: poseManual, escalaMundo: +motorGrupo.scale.x.toFixed(3)};
  },
  aLaMesa: () => ponerPresentacion('mesa'),
  tamanoReal: () => ponerPresentacion('real'),
  get presentacion() {
    return presentacion;
  },
  /** acciona un botón del panel ('f_hot'…) o de la mesa ('btnARRANCAR', 'btnRALENTI') como si se lo tocara */
  tocar: (id) => accionar(id.startsWith('btn') ? {tipo: 'boton', id} : id.startsWith('lev') ? {tipo: 'palanca', id} : {tipo: 'panel', id}),
  /** mueve una palanca 3D como si la agarrara una mano: nombre ('levPLA', 'levPROP', 'levCL') y ángulo (−0,9 adelante … 0,15 atrás) */
  palanca(nombre, ang) {
    const p = controles && controles.palancas.find((x) => x.nombre === nombre);
    if (!p) return null;
    palancaMouse = p;
    p.ang = clamp(ang, A_MIN, A_MAX);
    controles._aplicarPalanca(p);
    sincronizarPalancas(0);
    palancaMouse = null;
    return {...inp};
  },
  rayosDesdeElOjo,
  /** los mandos de VR simulados: grip en las palancas, gatillo en paneles, mesa y pausa, el holograma con una y dos manos */
  probarMandos,
  /** los DESAFÍOS (30/11): desafios(true|false) abre o cierra la placa; `desafio` dice cómo va; jugarDesafio(nivel, forzar, cual)
   * larga una corrida del nivel 0, 1 o 2 del desafío `cual` (0 el arranque, 1 la reparación, 2 armar el motor); en el arranque, con las condiciones a
   * mano si se quiere: {sorpresa: 'hot'|'hung'|'ninguna'}, {bateria: 'agotada', crank: 0.5, ngCrank: 10}, {dia: 'caluroso',
   * calor: 60}; probarDesafios() = la prueba de punta a punta */
  desafios: (v = true) => (v ? abrirDesafios() : cerrarDesafios()),
  get desafio() {
    const c = desafio.corrida;
    return {pantalla: desafio.pantalla, cual: desafio.des.id, nivel: desafio.nivel, cuenta: desafio.cuenta, tipo: c && c.tipo, condiciones: c && c.condiciones ? {...c.condiciones} : null, palancas: c && c.palancas ? {...c.palancas} : null, orden: c && c.orden ? [...c.orden] : null, estado: c && {...c.estado}, resultado: desafio.resultado, record: desafio.record, marcas: JSON.parse(JSON.stringify(marcasDesafios)), marcador: cartelDesafio()};
  },
  jugarDesafio(nivel = 0, forzar = null, cual = 0) {
    if (desafio.pantalla === 'cerrado') abrirDesafios();
    abandonarDesafio();
    forzarDesafio = forzar;
    desafio.des = DESAFIOS[cual];
    desafio.nivel = nivel;
    desafio.corrida = nuevaCorrida();
    forzarDesafio = null;
    empezarDesafio();
    return {...desafio.corrida.condiciones};
  },
  panelDesafios,
  probarDesafios,
  /** salto con fundido: 'partida', 'mesa', 'at802', 'cessna', 'bancos', 'oficina' */
  saltar: saltarA,
  /** la pieza del avión abierta en holograma (o null); alternarPieza('helice') la abre o la cierra */
  get pieza() {
    return piezaAbierta;
  },
  alternarPieza,
  /** abre (true) o cierra (false) las hojas de la pieza abierta, si las tiene */
  hojas: (si) => !!piezaAbierta && piezaAbierta.tieneMoviles && (piezaAbierta.abrir(si), true),
  /** la lección de la pieza abierta (o null): su estado, sus estados y el repaso; estadoLeccion('bandera') pone uno de sus estados */
  get leccion() {
    return leccion && {clave: leccion.clave, estado: leccion.estado, estados: leccion.datos.estados.map((e) => e.id), palancas: JSON.parse(JSON.stringify(leccion.palancas)), valores: {...leccion.valores}, repaso: leccion.repaso ? {...leccion.repaso.estado} : null};
  },
  estadoLeccion: (id) => ponerEstadoLeccion(id),
  /** pone una palanca de la lección en u (0 = atrás del todo, 1 = adelante del todo); id: cuál (sin él, la primera) */
  palancaLeccion: (u, id) => ponerPalancaLeccion(u, id),
  /** los nombres de las partes que se están mostrando (estado PARTES de una lección): [{nombre, rotulo, punto}] en el mundo */
  get partes() {
    return rotulosPartes.grupo.visible ? rotulosPartes.estado : [];
  },
  /** el panel de la lección (para apuntarle en las pruebas: rotuloLeccion.centro('lec_e_bandera')) */
  rotuloLeccion,
  /** ¿el holograma está dentro del capó del avión? (el alumno está junto al AT-802) */
  get enCapo() {
    return enCapo;
  },
  /** la prueba del recorrido del avión: todos los puntos, el motor en el capó, la hélice en holograma y VER EL MOTOR */
  probarRecorrido,
  /** las pruebas del curso (T17): el avance en la tarjeta, MI AVANCE, el guardado, EMPEZAR DE NUEVO, el curso completo */
  probarCurso,
  /** el curso: un renglón por lección (lo que muestra el resumen) */
  get curso() {
    return filasCurso();
  },
  /** abre (o cierra) el resumen del curso, MI AVANCE */
  resumen: () => (resumenAbierto ? cerrarResumen() : abrirResumen()),
  /** guarda ya el avance del curso en el aparato, si cambió (el juego lo hace solo, una vez por segundo) */
  guardarCurso: () => guardarCursoSiCambio(),
  /** la familiarización con el avión: sus puntos, el activo y los vistos */
  get fam() {
    return fam;
  },
  saltarAPunto,
  /** ¿el avión ocupa ese lugar del piso? (x, z del mundo; r = radio del cuerpo) */
  bloqueado,
  get avion() {
    return avionAT;
  },
  /** cuánto se oye el motor (0..1) según la distancia al holograma, y el volumen general que quedó puesto */
  get sonido() {
    return {cerca: +audioCerca.toFixed(2), volumen: audio.master ? +audio.master.gain.value.toFixed(2) : null};
  },
  /** identificar (T9): la pieza que dice el rayo desde el ojo hacia el lugar de cada pieza */
  probarIdentificar,
  /** el modo mecánico (T9, borrador; sólo con ?mecanico=1 desde el atril): la prueba entera y el arranque a mano */
  probarMecanico,
  iniciarMecanico,
  get mecanico() {
    return {activo: mecanico.activo, tarea: mecanico.i, errores: [...mecanico.errores], vistas: [...mecanico.vistas]};
  },
  /** ubicar (T8): aciertos, errores y las piezas puestas; tomar/soltar para las pruebas */
  get ubicar() {
    return {aciertos: ubicar.aciertos, errores: ubicar.errores, puestas: Object.keys(ubicar.puestas), llevando: ubicar.pieza && ubicar.pieza.userData.pieza};
  },
  piezasBanco,
  lugarEnMundo,
  tomarPieza: (clave) => tomarPieza(piezasBanco[clave], null),
  soltarPieza,
  /** el piloto de prueba del modo piloto: arranques, fallas, recorrido y preguntas por consola */
  probarPiloto,
  get camino() {
    const lecciones = Object.fromEntries(Object.entries(camino.lecciones).map(([k, v]) => [k, {estados: [...v.estados], repaso: v.repaso}]));
    return {estaciones: [...camino.estaciones], fallas: [...camino.fallas], arranco: camino.arranco, preguntas: camino.preguntas, lecciones, resumen: resumenCamino()};
  },
  panelAtril,
  /** el panel del resumen del curso, MI AVANCE (para apuntarle en las pruebas: panelResumen.centro('res_ir_3')) */
  panelResumen,
  choquesMuebles,
  /** avanza la simulación t segundos de golpe (para las capturas) */
  correr(t, cada = 1 / 60) {
    for (let x = 0; x < t; x += cada) avanzar(cada);
  },
  /** dibuja un cuadro y devuelve lo que costó (llamadas, triángulos, puntos, líneas) y lo que tiene el holograma */
  medir() {
    dibujarAhora();
    const r = renderer.info.render;
    return {llamadas: r.calls, triangulos: r.triangles, puntos: r.points, lineas: r.lines, geometrias: renderer.info.memory.geometries, texturas: renderer.info.memory.textures, holograma: holo ? holo.info() : null, letraLeyendaCm: +(leyenda.leyenda.userData.letra * 100).toFixed(2)};
  },
};
