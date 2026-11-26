// Cabina nueva de cero (PLAN_CABINA_NUEVA.md), la única desde el 11/11 (etapa 7: la FSX se sacó del juego). Carga el exterior
// recortado, las piezas por zona (blender/cab_*.glb + pedales.glb y butaca.glb) y, si faltara el cascarón, el «plano» del casco medido por dentro
// (blender/casco_medido.json, etapa 0): el contorno interior cada 10 cm, 1,5 cm hacia adentro de la chapa,
// gris donde hay chapa y celeste donde hay vidrio, más el piso de referencia (y 0,26) y el ojo del piloto.
// Etapa 1b.1 (5/11): el exterior es el FSN SIN la cúpula (exterior_cupula.glb, de herramientas/cab_cortar_fsn.py) y
// la cúpula nueva va en blender/cab_cupula.glb (herramientas/cab_cupula.py); del plano del casco queda lo de abajo
// del antepecho.
import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { Pantallas, Rotulos } from './pantallas.js?v=20261112d';
import { crearRadiosEn } from './radios.js?v=20261111d';

export const PIEZAS = ['cab_cupula', 'cab_cascaron', 'cab_tablero', 'cab_llaves', 'cab_consola', 'cab_radios', 'cab_asiento', 'pedales', 'butaca'];   /* GLB por zona, en orden de carga (etapas 1b a 6). pedales.glb y butaca.glb son los de Lichi (22/10 y 1/11) */
const HOLGURA = 0.015, PISO = 0.26;
const CUPULA = PIEZAS.includes('cab_cupula'), CINTURON = 0.93;   /* con la cúpula nueva, el FSN va cortado en el antepecho (y 0,93) */
const vidrios = raiz => raiz.traverse(o => { if (o.isMesh) { o.frustumCulled = true; if (o.material?.transparent) { o.renderOrder = 2; o.material.depthWrite = false; } } });

/* LA HÉLICE (25/11). En el exterior del FSN viene horneada y quieta. Acá giran las palas y sus bandas rojas (las mallas de los materiales
   «pala» y «banda_pala») y las raíces de las palas, que vienen pegadas a la chapa (mat02): los triángulos enteros por delante de z −3,30
   y a menos de 0,60 m del eje (la regla de herramientas/avion_juegos.py; son 684, cinco islas). El cono y su plato no se tocan: son de
   revolución (el cromado del cono es un degradé centrado en el eje) y girarlos no se vería.
   EJE: paralelo al z de la cabina (inclinación medida en el cono: 0,04°), por el centro del círculo que pasa por las cinco puntas de
   las palas, (0; 0,2324), radio 1,54 (el cono del FSN está 9 mm a la izquierda de ese centro: no se nota). Visto desde el asiento gira
   en sentido horario: el borde de ataque de las palas está de ese lado (paso de 20° a media pala); o sea, rotation.z decreciente.
   CÓMO SE VE (lo eligió Iván el 25/11: «disco tenue»): a pocas vueltas, las palas girando de verdad; al acelerar se funden en un disco
   translúcido y en marcha queda sólo el disco (a 1700 rpm, con 72 a 144 cuadros por segundo, las palas se verían a saltos, quietas o
   girando para atrás). El disco es un plano con una textura radial: a cada radio, la fracción de la vuelta que tapan las raíces, las
   palas y las bandas (COBERTURA: medida en el modelo cada 5 cm, de 0,20 a 1,55 m del eje), con el color de lo que pasa por ahí. */
const HELICE = { eje: [0, 0.2324, -3.377], radio: 1.56, rpmPalas: [120, 480], rpmDisco: [120, 520], pasoMax: 0.42, velo: 1.3 };   /* z: el plano medio de las palas. rpmPalas: de dónde a dónde se apagan las palas; rpmDisco: ídem, se prende el disco. pasoMax: lo más que giran las palas en un cuadro (24°; con cinco palas, más de 36° se vería girar al revés). velo: cuánto tapa el disco respecto de lo medido (1 = la cobertura real, que desde el asiento casi no se nota; más = más marcado) */
const COBERTURA = {
  raiz: [.459, .380, .291, .174, .102, .045, .016, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pala: [0, 0, 0, .041, .085, .107, .128, .140, .143, .150, .157, .159, .157, .153, .147, .140, .135, .129, .110, .067, .028, .044, .055, .083, .085, .071, .053, .012],
  banda: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .015, .053, .088, .068, .060, .025, 0, 0, 0, 0],
};
function armarHelice(exterior) {
  const deMaterial = n => { let r = null; exterior.traverse(o => { if (!r && o.isMesh && o.material?.name === n) r = o; }); return r; };
  const palas = deMaterial('pala'), bandas = deMaterial('banda_pala'), piel = deMaterial('mat02');
  if (!palas || !bandas) { console.warn('hélice: faltan las mallas de las palas; queda quieta'); return null; }
  const [cx, cy, cz] = HELICE.eje, mallas = [palas, bandas];
  /* las raíces: se separan de la chapa por triángulos enteros (comparten los vértices con ella; sólo cambia el índice de cada una) */
  if (piel?.geometry.index) {
    const ix = piel.geometry.index.array, p = piel.geometry.attributes.position, gira = [], queda = [];
    for (let i = 0; i < ix.length; i += 3) {
      let dentro = true;
      for (let k = 0; k < 3 && dentro; k++) { const j = ix[i + k]; dentro = p.getZ(j) < -3.30 && Math.hypot(p.getX(j), p.getY(j) - 0.23) < 0.60; }
      (dentro ? gira : queda).push(ix[i], ix[i + 1], ix[i + 2]);
    }
    if (gira.length !== 684 * 3) console.warn('hélice: las raíces de las palas no son los 684 triángulos medidos', gira.length / 3);
    if (gira.length) {
      const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(piel.geometry.attributes)) g.setAttribute(n, a);
      g.setIndex(gira); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), 0.6); piel.geometry.setIndex(queda);
      const raices = new THREE.Mesh(g, piel.material.clone()); raices.name = 'helice_raices'; raices.material.name = 'raiz_pala'; mallas.push(raices);
    }
  }
  { const p = palas.geometry.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i) - cx, p.getY(i) - cy));
    if (Math.abs(r - 1.54) > 0.005) console.warn('hélice: el radio de las palas no es el medido (¿cambió el exterior?)', r); }
  /* el grupo que gira: cada malla sigue con su geometría en el marco de la cabina y se corre para que el eje pase por el origen del grupo.
     Los tres materiales son sólo de la hélice: quedan transparentes desde el arranque (opacidad 1) para fundirse sin cambiar de programa;
     con renderOrder −1 se dibujan antes que todo lo demás transparente, como cuando eran opacas (si no, tapaban el humo del capó, que está más cerca del piloto) */
  const helice = new THREE.Group(); helice.name = 'helice'; helice.position.set(cx, cy, cz);
  const giro = new THREE.Group(); giro.name = 'helice_giro'; helice.add(giro);
  for (const m of mallas) { giro.add(m); m.position.set(-cx, -cy, -cz); m.renderOrder = -1; m.material.transparent = true; m.material.forceSinglePass = true; }
  /* el disco: los colores salen de los materiales (mezcla en lineal, como la vería el ojo) */
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), grad = c.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  const col = { raiz: (mallas[2] || palas).material.color, pala: palas.material.color, banda: bandas.material.color }, mezcla = new THREE.Color(), paradas = [];
  COBERTURA.pala.forEach((_, i) => {
    const w = { raiz: COBERTURA.raiz[i], pala: COBERTURA.pala[i], banda: COBERTURA.banda[i] }, a = w.raiz + w.pala + w.banda, k1 = 1 / (a || 1);
    mezcla.setRGB(0, 0, 0); for (const k in w) { mezcla.r += col[k].r * w[k] * k1; mezcla.g += col[k].g * w[k] * k1; mezcla.b += col[k].b * w[k] * k1; }
    const h = mezcla.getHex(); paradas.push([0.20 + 0.05 * i, `${h >> 16 & 255},${h >> 8 & 255},${h & 255}`, a]);
  });
  paradas.unshift([0.16, paradas[0][1], 0]); paradas.push([1.555, paradas.at(-1)[1], 0]);   /* por dentro del cono y más allá de las puntas, nada */
  for (const [r, rgb, a] of paradas) grad.addColorStop(Math.min(1, r / HELICE.radio), `rgba(${rgb},${Math.min(1, a * HELICE.velo).toFixed(3)})`);
  c.fillStyle = grad; c.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const disco = new THREE.Mesh(new THREE.CircleGeometry(HELICE.radio, 48), new THREE.MeshLambertMaterial({ name: 'disco_helice', map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  disco.name = 'helice_disco'; disco.visible = false; helice.add(disco); exterior.add(helice);
  let angulo = 0;
  const suave = THREE.MathUtils.smoothstep;
  /* dt: el tiempo de la simulación que pasó en este cuadro (en pausa, 0: la hélice queda como estaba) */
  const actualizar = (rpm, dt = 0) => {
    const a = 1 - suave(rpm, ...HELICE.rpmPalas), d = suave(rpm, ...HELICE.rpmDisco);
    if (a > 0 && rpm > 0.5) { angulo = (angulo - Math.min(rpm * Math.PI / 30 * dt, HELICE.pasoMax)) % (2 * Math.PI); giro.rotation.z = angulo; }
    for (const m of mallas) { m.visible = a > 0.004; m.material.opacity = a; }
    disco.visible = d > 0.004; disco.material.opacity = d;
  };
  return { grupo: helice, giro, disco, mallas, actualizar };
}

export async function cargarCabinaNueva({ cabina, controles, V, V_EXT, OJO, Instrumentos }) {
  const cargador = new GLTFLoader();
  const e = await cargador.loadAsync(CUPULA ? `./exterior_cupula.glb?v=${V}` : `./exterior.glb?v=${V_EXT}`);
  vidrios(e.scene);
  e.scene.name = 'exterior'; cabina.add(e.scene);
  const helice = armarHelice(e.scene); window.__helice = helice;   /* gancho de prueba: el grupo, lo que gira, el disco */
  const pedales = { mixer: null, accion: null, dur: 1 }, palanca = [];
  for (const nombre of PIEZAS) {
    const g = await cargador.loadAsync(`./blender/${nombre}.glb?v=${V}`);
    vidrios(g.scene);
    g.scene.name = nombre; cabina.add(g.scene);
    controles.armar(g.scene);   /* los controles viajan con sus datos (userData.piv, eje, ang, pos, perilla…) */
    if (nombre === 'pedales') {   /* etapa 6: los pedales de Lichi, todo gris metal (31/10) y el clip pedales_timon que main.js mueve con el pedal */
      const matPed = new THREE.MeshStandardMaterial({ color: 0x3b3c40, metalness: 0.35, roughness: 0.55 }); g.scene.traverse(o => { if (o.isMesh) o.material = matPed; });
      pedales.mixer = new THREE.AnimationMixer(g.scene); const clip = THREE.AnimationClip.findByName(g.animations, 'pedales_timon');
      if (clip) { pedales.accion = pedales.mixer.clipAction(clip); pedales.accion.play(); pedales.accion.paused = true; pedales.dur = clip.duration; }
    }
    if (nombre === 'butaca') g.scene.traverse(o => {   /* etapa 6: la butaca de Lichi recoloreada al 802 real (malla roja, arnés negro); el asiento de malla de verdad queda para más adelante */
      if (!o.isMesh) return; const n = (o.material?.name || '').toLowerCase(); o.material = o.material.clone();
      if (n.includes('correa')) o.material.color.set(0x141414); else if (n.includes('metal')) o.material.color.set(0x9a9c9f); else { o.material.color.set(0xa3221d); o.material.roughness = 0.9; }
    });
    if (nombre === 'cab_asiento') g.scene.traverse(o => { if (o.isMesh && o.name.startsWith('palanca_')) palanca.push(o); });   /* el bastón: main.js lo cuelga del grupo palanca */
  }
  if (!PIEZAS.includes('cab_cascaron')) cabina.add(await planoCasco(V, OJO));
  /* la mirilla de la tolva (etapa 1, 7/11): la placa «agua_tolva» (del cascarón) se escala en y según la carga; su userData.nivel
     trae y0 (vacía) e y1 (llena), con la geometría horneada en el sitio: escalar alrededor de y0 */
  const agua = cabina.getObjectByName('agua_tolva'); const nivel = agua?.userData?.nivel;
  const actualizar = vuelo => { if (!agua || !nivel) return; const f = Math.max(0.02, Math.min(1, vuelo.agua / 2400)); agua.scale.y = f; agua.position.y = nivel.y0 * (1 - f); };
  /* el tablero (etapa 2, 8/11): la chapa trae en userData.tablero los centros de los relojes (hueco de 8 cm, 7 mm detrás de la cara:
     instrumentos.js dibuja la carátula 3 mm adentro y el bisel 1 mm afuera), de las pantallas y de los anunciadores. Los relojes
     son los mismos Instrumentos de la cabina vieja (carátula en canvas + agujas), mirando a +z (hacia el piloto). */
  const tab = cabina.getObjectByName('tablero_chapa_u')?.userData?.tablero; let instrumentos = null, pantallas = null;
  if (tab && Instrumentos) {
    const datos = Object.entries(tab.relojes).map(([tipo, c]) => ({ tipo, c: [...c], r: tab.radio_reloj, n: [0, 0, 1], ex: [1, 0, 0], ey: [0, 1, 0] }));
    instrumentos = new Instrumentos(cabina, datos);
  }
  /* etapa 3 (8/11): el display del FRDS es otra pantalla en vivo; su lugar sale del userData.panel de la placa del FRDS (pieza tipo display) */
  const placaFRDS = cabina.getObjectByName('frds_placa'); let datosFRDS = null;
  try { datosFRDS = placaFRDS && JSON.parse(placaFRDS.userData.panel); } catch (e) { console.warn('frds_placa sin panel', e); }
  const disp = datosFRDS?.items.find(i => i.tipo === 'display');
  if (tab && disp) { const d = datosFRDS; tab.pantallas.frds = [d.c[0] - d.w / 2 + disp.s, d.c[1] + d.h / 2 - (disp.t + 0.001), d.c[2] + 0.0056 + 0.0005, 0.034, 0.022]; }
  if (tab) pantallas = new Pantallas(cabina, tab);   /* 2b (8/11): G5, Garmin de rumbo, MVP-50 y los cuatro anunciadores */
  const rotulos = new Rotulos(cabina);   /* etapa 3: los textos de los paneles de llaves, el FRDS y el SALVO, dibujados en canvas */
  /* etapa 5 (11/11): los equipos de radio sobre la cara del bloque de la consola derecha (userData.radios del GLB) y la llave MASTER AVIONICS */
  let radios = null; const bloqueR = cabina.getObjectByName('radios_bloque');
  try { if (bloqueR?.userData?.radios) { radios = crearRadiosEn(JSON.parse(bloqueR.userData.radios), cabina); controles.armar(radios.grupoControles); } } catch (e) { console.warn('radios_bloque sin datos', e); }
  /* FRDS GEN III y SALVO (etapa 3): llaves momentáneas que vuelven solas, galones a largar y nivel de cobertura, compuerta que larga (en AUTO
     el caudal sigue al nivel de cobertura: de 11 s el 1 a 4 s el 8) y corta al llegar a los galones pedidos; el SALVO vacía la tolva de una */
  const frds = { galones: 800, cobertura: 3, gate: false, objetivo: null, t: {}, trabada: false, avisoTrabada: false };
  const MOMENTANEOS = { swSALVO: 0.4, swFRDS_GATE: 0.6, swFRDS_FOAM: 0.6, swFRDS_GAL: 0.35, swFRDS_COV: 0.35, swTRIMALERON: 0.35 };
  /* trims (etapa 4): el volante de profundidad y el dial de timón son posiciones (índice → desplazamiento); el de alerón es una llave
     momentánea que suma un paso por toque. Van a vuelo.mando.trimProf / trimAler / trimTimon y aplicarControles (main.js) los suma al mando */
  const trims = { aler: 0 };
  const accionFRDS = (nombre, estado, vuelo) => {
    if ((nombre === 'swSALVO' || nombre === 'swFRDS_GATE') && frds.trabada) { if (!frds.avisoTrabada) { frds.avisoTrabada = true; vuelo.evento('compuerta-trabada'); } return; }   /* nivel 3: la compuerta no abre; queda la manija E-DUMP */
    if (nombre === 'swTRIMALERON') trims.aler = Math.max(-0.3, Math.min(0.3, trims.aler + (estado > 0 ? -0.05 : 0.05)));   /* arriba = ala izquierda abajo = alabeo negativo */
    if (nombre === 'swSALVO' && vuelo.agua > 0) { vuelo.largarCarga(true); frds.objetivo = null; vuelo.evento('largado'); }
    if (nombre === 'swFRDS_GAL') frds.galones = Math.max(50, Math.min(800, frds.galones + 50 * (estado > 0 ? 1 : -1)));
    if (nombre === 'swFRDS_COV') frds.cobertura = Math.max(1, Math.min(8, frds.cobertura + (estado > 0 ? 1 : -1)));
    if (nombre === 'swFRDS_GATE' && vuelo.agua > 0 && vuelo.largando == null) { vuelo.largarCarga(false); vuelo.largando = 12 - frds.cobertura; frds.objetivo = Math.max(0, vuelo.agua - frds.galones * 3.785); vuelo.evento('largado'); }
  };
  /* el bucle llama actualizar(vuelo, dt, { controles, SW, dtSim }) cada cuadro: mirilla, hélice (con dtSim, el tiempo de la simulación), pantallas y anunciadores.
     Rumbo: el avión arranca en la pista 36 con euler.rumbo = π/2 (mirando a −z); girar a la derecha lo achica → rumbo = 90° − euler (signo a validar en vuelo, como la brújula) */
  const actualizarTodo = (vuelo, dt = 0, { controles, SW, dtSim = dt } = {}) => {
    actualizar(vuelo); helice?.actualizar(vuelo.motor.rpmHel || 0, dtSim);
    if (controles) for (const [n, dur] of Object.entries(MOMENTANEOS)) {   /* llaves que vuelven solas: la acción al tocarlas, el retorno a los dur segundos */
      const s = controles.switches.find(x => x.nombre === n); if (!s) continue;
      if (s.estado) { if (!frds.t[n]) accionFRDS(n, s.estado, vuelo); frds.t[n] = (frds.t[n] || 0) + dt; if (frds.t[n] > dur) { s.estado = s.tres ? 0 : false; if (s.tres) s.paso = -(s.paso || 1); controles._aplicarSwitch(s); frds.t[n] = 0; } }
      else frds.t[n] = 0;
    }
    frds.gate = vuelo.largando != null && vuelo.agua > 0;
    if (controles) { const ip = controles.estado('swK_TRIMPROF'), it = controles.estado('swK_TRIMTIMON');
      vuelo.mando.trimProf = ip == null ? 0 : (ip - 5) * 0.04; vuelo.mando.trimTimon = it == null ? 0 : (it - 3) * 0.05; vuelo.mando.trimAler = trims.aler; }
    if (frds.objetivo != null && (vuelo.agua <= frds.objetivo || vuelo.largando == null)) { if (vuelo.agua <= frds.objetivo) vuelo.largando = null; frds.objetivo = null; }
    if (!pantallas) return;
    const m = vuelo.motor, sw = n => (controles && SW && SW[n]) ? controles.estado(SW[n]) : undefined;
    const rumbo = ((90 - vuelo.euler.rumbo * 180 / Math.PI) % 360 + 360) % 360;
    const armado = !!sw('FRDS');
    pantallas.actualizar(dt, { L: vuelo.lecturas(), rumbo, curso: vuelo.cursoHSI ?? 360, gs: vuelo.vel.length() * 2.237, bateria: !!m.bateria && m.volt !== 0, avionica: sw('AVNC') ?? true, fuego: !!m.fuego, falla: !!m.falla,
      generador: !!m.generador, encendido: !!m.encendido, enTierra: !!vuelo.enTierra, armado, test: !!(controles && controles.estado('swTEST')), estrellado: !!vuelo.estrellado,
      frds: { power: !!(controles && controles.estado('swFRDS')), galones: frds.galones, cobertura: frds.cobertura, gate: frds.gate, armado, hopperGal: vuelo.agua / 3.785 } });
  };
  return { exterior: e.scene, actualizar: actualizarTodo, instrumentos, pantallas, rotulos, radios, frds, pedales, palanca, helice, tablero: tab || null };
}

/* el casco por dentro, como líneas: la referencia común de todas las zonas mientras no está el cascarón */
async function planoCasco(V, OJO) {
  const g = new THREE.Group(); g.name = 'plano_casco';
  let m = null;
  try { m = await fetch(`./blender/casco_medido.json?v=${V}`).then(r => r.json()); } catch (err) { console.warn('casco_medido.json no cargó', err); return g; }
  const chapa = [], vidrio = [];
  const seg = (lista, a, b) => { if (a && b) lista.push(...a, ...b); };
  m.z.forEach((z, k) => {
    if (Math.round(z * 100) % 10) return;   /* cada 10 cm */
    for (const [lado, clave] of [[-1, 'izq'], [1, 'der']]) {
      let prev = null, prevV = 0;
      m.y.forEach((y, j) => {
        const x = m[clave][k][j]; const v = m['vidrio_' + clave][k][j];
        const p = x == null || (CUPULA && y > CINTURON) ? null : [x - lado * HOLGURA, y, z];   /* sobre el antepecho ya está la cúpula nueva */
        if (p && prev && Math.abs(p[0] - prev[0]) < 0.08) seg(v || prevV ? vidrio : chapa, prev, p);
        prev = p; prevV = v;
      });
    }
    const t = m.techo[k]; if (t != null && !CUPULA) seg(chapa, [-0.05, t - HOLGURA, z], [0.05, t - HOLGURA, z]);
  });
  /* líneas longitudinales en el antepecho (donde empieza el vidrio) y el piso de referencia */
  for (const [lado, clave] of [[-1, 'izq'], [1, 'der']]) {
    let prev = null;
    m.z.forEach((z, k) => {
      const y = m['antepecho_' + clave][k]; if (y == null || CUPULA) { prev = null; return; }
      const j = m.y.findIndex(v => Math.abs(v - y) < 1e-4); const x = j >= 0 ? m[clave][k][j] : null;
      const p = x == null ? null : [x - lado * HOLGURA, y, z];
      if (p && prev) seg(vidrio, prev, p); prev = p;
    });
  }
  for (let x = -0.6; x <= 0.601; x += 0.1) seg(chapa, [x, PISO, 0.6], [x, PISO, 2.4]);
  for (let z = 0.6; z <= 2.401; z += 0.1) seg(chapa, [-0.6, PISO, z], [0.6, PISO, z]);
  const linea = (pts, color) => new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color }));
  g.add(linea(chapa, 0x9a9a96)); g.add(linea(vidrio, 0x4ad2ff));
  /* el ojo del piloto: cruz amarilla */
  const o = OJO; g.add(linea([o.x - 0.05, o.y, o.z, o.x + 0.05, o.y, o.z, o.x, o.y - 0.05, o.z, o.x, o.y + 0.05, o.z, o.x, o.y, o.z - 0.05, o.x, o.y, o.z + 0.05], 0xffd400));
  return g;
}
