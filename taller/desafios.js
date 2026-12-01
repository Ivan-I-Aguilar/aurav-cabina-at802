// Los DESAFÍOS del taller de motores (30/11/2026; PLAN_TALLER.md §18). Iván, al usar el taller publicado: «le falta un motivo para
// seguir jugando; no es una exposición, es una inmersión y se aprende haciendo, con desafíos, con resolución de tareas y tiempos
// de respuesta. No hay más desafíos que mover unas palancas».
// Un desafío = una TAREA que se resuelve con las manos + un RELOJ (o un tiempo de respuesta) + de una a tres ESTRELLAS + algo AL
// AZAR (repetirlo no es igual) + un RÉCORD; el nivel siguiente se abre al pasar el anterior. El recorrido del avión y las
// lecciones quedan como el manual de consulta.
// Acá va: el CONTENIDO (qué desafíos hay, sus niveles y sus textos, aparte del código para que lo valide quien corresponda), la
// LÓGICA de una corrida (sin three.js: usa sólo el estado del motor de motor.js), el guardado de las marcas, y la PLACA.
// [AGREGADO] Las reglas y las cifras son de juego, con el sentido de las reales: VERIFICAR. No son un procedimiento ni los
// límites de ningún motor.
import {crearPanel, pieLeyenda} from './paneles.js?v=20261130b';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const coma = (x, d = 1) => x.toFixed(d).replace('.', ',');

// ------------------------------------------------------------------ el contenido
export const DESAFIOS = [
  {
    id: 'arranque',
    titulo: 'EL ARRANQUE',
    bajada: 'Arrancá la turbina a mano, sin pasarte de temperatura.',
    niveles: [
      {
        id: 'limpio',
        titulo: 'ARRANQUE LIMPIO',
        objetivo: 'Llevá el motor a ralentí. El reloj corre desde el «YA».',
        sabe: ['Antes de arrancar: POTENCIA atrás y CONDICIÓN en CORTE.', 'El combustible entra recién con 12 % de Ng o más.', 'ITT en rojo (850 °C): turbina dañada.'],
      },
      {
        id: 'condiciones',
        titulo: 'BATERÍA Y CALOR',
        objetivo: 'Cada arranque viene distinto. Mirá cómo sube el Ng y decidí.',
        sabe: ['Con la batería floja el Ng sube despacio y llega a menos.', 'Si no llega a 12 %, no hay arranque: cortá el arrancador.', 'Con calor, esperá más Ng antes del combustible: el pico de ITT baja.'],
      },
      {
        id: 'sorpresa',
        titulo: 'CON SORPRESA',
        objetivo: 'Puede salir bien o puede fallar. Si falla, cortá el combustible: se mide tu tiempo de respuesta.',
        sabe: ['ITT que sigue subiendo después de encender: arranque caliente.', 'Ng que se queda en veintipico: arranque colgado.', 'Cortar un arranque bueno también es un error.'],
      },
    ],
  },
  {id: 'reparacion', titulo: 'LA REPARACIÓN', bajada: 'El motor llega con un síntoma: encontrá la pieza y cambiala.', proximamente: true},
  {id: 'armado', titulo: 'ARMAR EL MOTOR', bajada: 'Montalo en el orden en que lo recorre el aire.', proximamente: true},
  {id: 'alistar', titulo: 'ALISTAR EL AVIÓN', bajada: 'Encontrá lo que está mal antes de que salga.', proximamente: true},
];

// ------------------------------------------------------------------ el arranque a mano: la lógica de una corrida
export const LIMITES = {ngMin: 12, ittAmbar: 800, ittRojo: 850, arrancador: 30}; // [AGREGADO · VERIFICAR] de juego
/** un generador de números al azar que se puede repetir (mulberry32, como escenario_azar.js de la cabina) */
export function azarDe(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Una corrida del desafío del arranque. nivelId: 'limpio' | 'condiciones' | 'sorpresa'; azar: () => 0..1; forzar: condiciones
 * puestas a mano (para las pruebas). El anfitrión (main.js):
 *   - al empezar, apaga el motor y deja las palancas como dice `palancas` (llegan desordenadas);
 *   - antes de cada paso del motor llama entradas(inp); después, paso(dt, s, inp), que devuelve null o el resultado;
 *   - el botón ARRANCAR llama arrancador(s, inp): engancha el arrancador, o lo corta si ya estaba girando.
 * El combustible lo mete el alumno con la palanca de CONDICIÓN. Lo que pasa después lo decide el motor (motor.js).
 */
export function crearArranque(nivelId, azar = Math.random, forzar = null) {
  const entre = (a, b) => a + (b - a) * azar();
  const c = {bateria: 'normal', crank: 1, ngCrank: 25, dia: 'templado', calor: 0, sorpresa: 'ninguna'};
  if (nivelId === 'condiciones') {
    const b = azar();
    if (b < 0.2) Object.assign(c, {bateria: 'agotada', crank: 0.5, ngCrank: +entre(8.5, 11.2).toFixed(1)});
    else if (b < 0.6) Object.assign(c, {bateria: 'floja', crank: +entre(0.55, 0.75).toFixed(2), ngCrank: +entre(14, 19).toFixed(1)});
    if (azar() < 0.5) Object.assign(c, {dia: 'caluroso', calor: Math.round(entre(40, 70))});
  }
  if (nivelId === 'sorpresa') {
    const q = azar();
    c.sorpresa = q < 0.35 ? 'hot' : q < 0.7 ? 'hung' : 'ninguna';
    if (azar() < 0.3) Object.assign(c, {dia: 'caluroso', calor: Math.round(entre(30, 50))});
  }
  if (forzar) Object.assign(c, forzar);
  // las palancas llegan desordenadas: lo primero es dejarlas en posición de arranque
  const d = azar();
  const palancas = {pla: d < 0.7 ? +entre(0.25, 0.8).toFixed(2) : 0, cl: d > 0.4 ? 1 : 0, prop: azar() < 0.5 ? 1 : 0.5}; // la potencia, la condición o las dos
  const e = {t: 0, errores: 0, aviso: null, tArr: null, girando: 0, tTope: null, tCortoArr: null, temprano: false, tLuz: null, ngLuz: null, pico: 0, falla: null, ittMax: 0, fin: null};
  const puedeArrancar = c.ngCrank >= LIMITES.ngMin + 0.5;
  // el tiempo de un arranque bien hecho con estas condiciones: dejar las palancas y apretar el botón (unos 2 s), llegar al Ng
  // que conviene, y lo que tarda en subir a ralentí
  const ngConviene = Math.min(c.ngCrank - 0.3, c.calor >= 40 ? 18 : 13);
  const ideal = 2 + ngConviene / (3 * c.crank) + 5.6;

  function terminar(tipo, reaccion = null) {
    const r = {tipo, tiempo: e.t, reaccion, estrellas: 0, titulo: '', detalle: [], marca: null, unidad: 's'};
    const sinErrores = (n) => Math.max(1, n - e.errores);
    const cond = [];
    if (c.bateria !== 'normal') cond.push(`batería ${c.bateria}`);
    if (c.dia === 'caluroso') cond.push('día caluroso');
    if (tipo === 'ralenti') {
      r.estrellas = sinErrores(e.t <= ideal + 4 && e.ittMax < LIMITES.ittAmbar ? 3 : e.t <= ideal + 12 ? 2 : 1);
      r.titulo = r.estrellas === 3 ? 'ARRANQUE LIMPIO' : 'MOTOR EN RALENTÍ';
      r.marca = e.t;
      r.detalle.push(`Tiempo: ${coma(e.t)} s (uno bien hecho, con estas condiciones: unos ${coma(ideal, 0)} s)`);
      r.detalle.push(`Combustible con ${coma(e.ngLuz, 0)} % de Ng`);
      r.detalle.push(`Pico de ITT: ${Math.round(e.ittMax)} °C${e.ittMax >= LIMITES.ittAmbar ? ' · EN ÁMBAR: con más Ng antes del combustible, baja' : ''}`);
      if (r.estrellas < 3) r.detalle.push(`Para las tres estrellas: ${coma(ideal + 4, 0)} s o menos, sin errores y sin llegar al ámbar`);
    } else if (tipo === 'aborto_hot' || tipo === 'aborto_hung') {
      const [bien, pasa] = tipo === 'aborto_hot' ? [1.5, 2.8] : [2, 5];
      r.estrellas = sinErrores(reaccion <= bien ? 3 : reaccion <= pasa ? 2 : 1);
      r.titulo = tipo === 'aborto_hot' ? 'ARRANQUE CALIENTE · BIEN CORTADO' : 'ARRANQUE COLGADO · BIEN CORTADO';
      r.marca = reaccion;
      r.detalle.push(`Tu tiempo de respuesta: ${coma(reaccion)} s`);
      r.detalle.push(tipo === 'aborto_hot' ? `La ITT llegó a ${Math.round(e.ittMax)} °C y seguía subiendo` : 'El Ng se quedó en 24 % y no subía');
      if (r.estrellas < 3) r.detalle.push(`Para las tres estrellas: cortar en ${coma(bien)} s o menos, sin errores`);
    } else if (tipo === 'aborto_bateria') {
      r.estrellas = sinErrores(reaccion <= 3 ? 3 : reaccion <= 7 ? 2 : 1);
      r.titulo = 'SIN BATERÍA NO HAY ARRANQUE · BIEN CORTADO';
      r.marca = reaccion;
      r.detalle.push(`El Ng no pasaba de ${coma(c.ngCrank, 0)} %: no alcanzaba para meter combustible`);
      r.detalle.push(`Cortaste el arrancador a los ${coma(reaccion)} s de que se estancó`);
      if (r.estrellas < 3) r.detalle.push('Para las tres estrellas: cortarlo en 3 s o menos, sin errores');
    } else if (tipo === 'aborto_prudente') {
      r.estrellas = 1;
      r.titulo = 'CORTASTE CON LA ITT EN ÁMBAR';
      r.detalle.push(`Pico de ITT: ${Math.round(e.ittMax)} °C. Prudente; el motor igual venía bien`);
      r.detalle.push(`Metiste el combustible con ${coma(e.ngLuz, 0)} % de Ng: con más Ng, el pico es más bajo`);
    } else if (tipo === 'aborto_propio') {
      r.titulo = 'LO SALVASTE, PERO ERA EVITABLE';
      r.detalle.push('El combustible entró antes de 12 % de Ng: arranque caliente');
      r.detalle.push(`Cortaste a tiempo: la ITT llegó a ${Math.round(e.ittMax)} °C`);
    } else if (tipo === 'aborto_sin_motivo') {
      r.titulo = 'NO HABÍA MOTIVO PARA CORTAR';
      r.detalle.push(e.tLuz === null ? `El arrancador podía llevarlo a ${coma(c.ngCrank, 0)} % de Ng: alcanzaba` : 'El motor venía bien: Ng subiendo e ITT bajando');
    } else if (tipo === 'turbina') {
      r.titulo = 'ITT EN ROJO · TURBINA DAÑADA';
      r.detalle.push(e.temprano ? 'El combustible entró antes de 12 % de Ng: arranque caliente' : e.falla === 'hot' ? 'Era un arranque caliente: había que cortar el combustible' : e.falla === 'hung' ? 'Era un arranque colgado: había que cortar el combustible' : 'Poco Ng y mucho calor: había que esperar más o cortar');
      r.detalle.push(`La ITT pasó de ${LIMITES.ittRojo} °C`);
    } else if (tipo === 'arrancador') {
      r.titulo = 'EL ARRANCADOR NO AGUANTA TANTO';
      r.detalle.push(`${LIMITES.arrancador} s girando sin encender`);
      r.detalle.push(puedeArrancar ? 'Había Ng de sobra para meter el combustible' : 'Con esa batería no iba a arrancar: había que cortarlo');
    } else if (tipo === 'abandono') r.titulo = 'ABANDONADO';
    if (e.errores) r.detalle.push(`Apretaste ARRANCAR con las palancas fuera de lugar: ${e.errores} ${e.errores === 1 ? 'vez' : 'veces'}`);
    if (cond.length) r.detalle.push(`Condiciones: ${cond.join(' · ')}`);
    r.unidad = r.marca === null ? '' : tipo === 'ralenti' ? 's' : 's de respuesta';
    e.fin = r;
    return r;
  }

  return {
    nivel: nivelId,
    condiciones: c,
    palancas,
    ideal,
    get estado() {
      return e;
    },
    /** las entradas del motor que pone el desafío (antes de cada paso del motor) */
    entradas(inp) {
      inp.crank = c.crank;
      inp.ngCrank = c.ngCrank;
      inp.calor = c.calor;
      inp.pico = e.pico;
    },
    /** el botón ARRANCAR: 'arranca', 'corta' (ya estaba girando: lo apaga) o 'no' */
    arrancador(s, inp) {
      if (e.fin) return 'no';
      if (s.startOn && !s.lit) {
        s.startOn = false;
        e.tCortoArr = e.t;
        return 'corta';
      }
      if (s.lit || s.ng > 24) return 'no';
      if (inp.pla > 0.05 || inp.cl > 0) {
        e.errores++;
        e.aviso = {t: e.t, texto: 'PRIMERO: POTENCIA ATRÁS Y CONDICIÓN EN CORTE'};
        return 'no';
      }
      inp.start = true;
      if (e.tArr === null) e.tArr = e.t;
      return 'arranca';
    },
    /** después de cada paso del motor: null, o el resultado si la corrida terminó */
    paso(dt, s, inp) {
      if (e.fin) return e.fin;
      e.t += dt;
      const girando = s.startOn && !s.lit;
      if (girando) {
        e.girando += dt;
        if (e.tTope === null && s.ng >= c.ngCrank - 0.05) e.tTope = e.t;
        if (inp.cl > 0 && s.ng <= LIMITES.ngMin) e.temprano = true; // combustible antes de tiempo: va a ser un arranque caliente
        if (e.girando > LIMITES.arrancador) return terminar('arrancador');
      }
      if (e.temprano && e.tLuz === null) inp.fault = 'hot';
      if (s.lit && e.tLuz === null) {
        e.tLuz = e.t;
        e.ngLuz = s.ng;
        e.falla = e.temprano ? 'hot' : c.sorpresa !== 'ninguna' ? c.sorpresa : null;
        if (e.falla) inp.fault = e.falla;
        else e.pico = Math.round(clamp((18 - s.ng) * 10, 0, 60)); // con poco Ng, el pico del arranque es más alto
      }
      if (e.tLuz !== null) {
        e.ittMax = Math.max(e.ittMax, s.itt);
        if (s.itt >= LIMITES.ittRojo) return terminar('turbina');
        if (!s.lit) {
          // cortó el combustible
          const dt2 = e.t - e.tLuz;
          if (e.temprano) return terminar('aborto_propio');
          if (e.falla === 'hot') return terminar('aborto_hot', Math.max(0, dt2 - 0.5)); // se nota a medio segundo de encender
          if (e.falla === 'hung') return terminar('aborto_hung', Math.max(0, dt2 - 1.5)); // se nota al segundo y medio
          return terminar(e.ittMax >= LIMITES.ittAmbar ? 'aborto_prudente' : 'aborto_sin_motivo');
        }
        if (!e.falla && s.ng >= 58 && s.itt < 600 && e.t - e.tLuz > 3) return terminar('ralenti');
      } else if (e.tCortoArr !== null && !s.startOn) {
        // cortó el arrancador antes de encender
        return puedeArrancar ? terminar('aborto_sin_motivo') : terminar('aborto_bateria', Math.max(0, e.tCortoArr - (e.tTope ?? e.tCortoArr)));
      }
      return null;
    },
    abandonar() {
      return e.fin || terminar('abandono');
    },
    /** los pasos de la tarea, para la placa: [{texto, hecho}] */
    pasos(s, inp) {
      const enPosicion = inp.pla <= 0.05 && (inp.cl === 0 || e.tArr !== null);
      return [
        {texto: 'POTENCIA atrás y CONDICIÓN en CORTE', hecho: e.tArr !== null || enPosicion},
        {texto: 'ARRANCADOR', hecho: e.tArr !== null},
        {texto: `COMBUSTIBLE con ${LIMITES.ngMin} % de Ng o más`, hecho: e.tLuz !== null && !e.temprano},
        {texto: 'Vigilar la ITT (y el Ng)', hecho: e.tLuz !== null && e.t - e.tLuz > 3},
        {texto: 'RALENTÍ estable', hecho: !!e.fin && e.fin.tipo === 'ralenti'},
      ];
    },
  };
}

// ------------------------------------------------------------------ las marcas (en el aparato)
const CLAVE = 'aurav_taller_desafios';
export function leerDesafios(clave = CLAVE) {
  try {
    const d = JSON.parse(localStorage.getItem(clave));
    return d && d.v === 1 ? d.marcas || {} : {};
  } catch {
    return {};
  }
}
export function guardarDesafios(marcas, clave = CLAVE) {
  try {
    localStorage.setItem(clave, JSON.stringify({v: 1, marcas}));
    return true;
  } catch {
    return false;
  }
}
export function borrarDesafios(clave = CLAVE) {
  try {
    localStorage.removeItem(clave);
  } catch {
    /* nada */
  }
}
/** anota el resultado r de un nivel en las marcas; devuelve {record: ¿es su mejor marca?} */
export function anotarResultado(marcas, desId, nivelId, r) {
  const k = `${desId}.${nivelId}`;
  const m = (marcas[k] ??= {estrellas: 0, tiempo: null, respuesta: null, intentos: 0});
  m.intentos++;
  let record = false;
  if (r.estrellas > 0) {
    if (r.estrellas > m.estrellas) m.estrellas = r.estrellas;
    /* dos marcas por nivel, cada una contra las de su clase: el tiempo de un arranque completo y el tiempo de respuesta de un corte */
    const campo = r.unidad === 's' ? 'tiempo' : 'respuesta';
    if (r.marca !== null && (m[campo] === null || r.marca < m[campo])) {
      record = m[campo] !== null;
      m[campo] = +r.marca.toFixed(2);
    }
  }
  return {record};
}
/** las marcas de un nivel, en una línea */
export function textoMarcas(m) {
  if (!m || !m.intentos) return 'Sin jugar';
  const partes = [];
  if (m.tiempo !== null && m.tiempo !== undefined) partes.push(`arranque ${coma(m.tiempo)} s`);
  if (m.respuesta !== null && m.respuesta !== undefined) partes.push(`respuesta ${coma(m.respuesta)} s`);
  if (!partes.length) partes.push('todavía sin estrellas');
  return `${partes.join(' · ')} · ${m.intentos} ${m.intentos === 1 ? 'intento' : 'intentos'}`;
}
/** ¿está abierto el nivel i de ese desafío? El primero, siempre; los demás, con una estrella o más en el anterior */
export const nivelAbierto = (marcas, des, i) => i === 0 || ((marcas[`${des.id}.${des.niveles[i - 1].id}`] || {}).estrellas || 0) >= 1;
export const estrellasTotales = (marcas) => Object.values(marcas).reduce((s, m) => s + (m.estrellas || 0), 0);
export const estrellasPosibles = () => DESAFIOS.reduce((s, d) => s + (d.niveles ? d.niveles.length * 3 : 0), 0);

// ------------------------------------------------------------------ la placa
const AZUL = '#082440';
const LIMA = '#c8e63a';
const ROJO = '#d6182b';
const TINTA = '#16181b';
const GRIS = '#7c8894';
const LINEA = '#c9d0d6';
const VERDE = '#2f9e5b';
// los mandos del arranque, con el color con que se ven en la mesa
const MANDOS = [
  [VERDE, 'BOTÓN VERDE: el arrancador (otra vez: lo corta)'],
  ['#5b6570', 'POTENCIA, la palanca gris: atrás = ralentí'],
  [ROJO, 'CONDICIÓN, la palanca roja: el combustible; atrás = CORTE'],
];

/**
 * La placa de los desafíos. pintar(e): e.pantalla = 'lista' | 'instrucciones' | 'cuenta' | 'corriendo' | 'resultado', más lo de
 * cada cara (marcas; des, nivel, condiciones; cuenta; pasos; resultado, record, haySiguiente) y hover. El reloj de la corrida
 * no va acá sino en el marcador (el cartel de arriba del motor, paneles.js): mientras corre, esta placa se pinta sólo al cumplirse un paso.
 * Botones: 'des_n_<i>' (jugar el nivel i), 'des_salir', 'des_empezar', 'des_volver', 'des_abandonar', 'des_otra', 'des_sig',
 * 'des_lista'.
 */
export function crearPanelDesafios({leyenda, ancho = 0.68, alto = 0.97} = {}) {
  const p = crearPanel({ancho, alto, px: 1024, nombre: 'panel-desafios'});
  const {g, W, H} = p;
  const M = 36;
  const PIE = 120;
  let firma = '';
  const txt = (t, x, y, tam, color = TINTA, {negrita = false, alinear = 'left', max} = {}) => {
    g.font = `${negrita ? 'bold ' : ''}${tam}px Arial, Helvetica, sans-serif`;
    g.fillStyle = color;
    g.textAlign = alinear;
    g.textBaseline = 'middle';
    g.fillText(t, x, y, max);
  };
  const renglones = (t, tam, anchoMax) => {
    g.font = `${tam}px Arial, Helvetica, sans-serif`;
    const out = [];
    let l = '';
    for (const pal of t.split(' ')) {
      const prueba = l ? `${l} ${pal}` : pal;
      if (g.measureText(prueba).width > anchoMax && l) {
        out.push(l);
        l = pal;
      } else l = prueba;
    }
    if (l) out.push(l);
    return out;
  };
  const cajon = (x, y, w, h, r, relleno, borde, grosor = 3) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    if (relleno) {
      g.fillStyle = relleno;
      g.fill();
    }
    if (borde) {
      g.lineWidth = grosor;
      g.strokeStyle = borde;
      g.stroke();
    }
  };
  const boton = (id, x, y, w, h, t, {estilo = 'claro', hover, tam = 36} = {}) => {
    p.botones.push({id, x, y, w, h});
    const sobre = hover === id;
    if (estilo === 'rojo') cajon(x, y, w, h, 14, sobre ? '#b81426' : ROJO, null);
    else if (estilo === 'azul') cajon(x, y, w, h, 14, sobre ? '#17467a' : AZUL, null);
    else cajon(x, y, w, h, 14, sobre ? '#eef0f2' : '#ffffff', sobre ? TINTA : LINEA);
    txt(t, x + w / 2, y + h / 2 + 2, tam, estilo === 'claro' ? TINTA : '#ffffff', {negrita: true, alinear: 'center', max: w - 24});
  };
  const estrella = (cx, cy, r, llena) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      g[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
    }
    g.closePath();
    g.fillStyle = llena ? '#f4b400' : '#d8dde2';
    g.fill();
  };
  const estrellas = (x, cy, r, n, alinear = 'left') => {
    const paso = r * 2.3;
    const x0 = alinear === 'center' ? x - paso : alinear === 'right' ? x - 2 * paso - r : x + r;
    for (let i = 0; i < 3; i++) estrella(x0 + i * paso, cy, r, i < n);
  };
  const cabecera = (titulo, sub) => {
    g.clearRect(0, 0, W, H);
    cajon(0, 0, W, H, 26, '#ffffff', LINEA);
    g.save();
    g.beginPath();
    g.roundRect(0, 0, W, H, 26);
    g.clip();
    g.fillStyle = AZUL;
    g.fillRect(0, 0, W, 132);
    pieLeyenda(g, W, H - PIE, PIE, leyenda, 30);
    g.restore();
    txt(titulo, M, 56, 50, LIMA, {negrita: true, max: W - 2 * M});
    txt(sub, M, 104, 28, '#ffffff', {negrita: true, max: W - 2 * M});
  };

  function lista(e) {
    cabecera('DESAFÍOS', `TAREAS CONTRA RELOJ · ${estrellasTotales(e.marcas)} DE ${estrellasPosibles()} ESTRELLAS`);
    let y = 166;
    for (const d of DESAFIOS) {
      txt(d.titulo, M, y + 22, 40, d.proximamente ? GRIS : TINTA, {negrita: true});
      if (d.proximamente) {
        txt('PRÓXIMAMENTE', W - M, y + 22, 26, GRIS, {negrita: true, alinear: 'right'});
        txt(d.bajada, M, y + 64, 27, GRIS, {max: W - 2 * M});
        y += 108;
        continue;
      }
      txt(d.bajada, M, y + 64, 28, GRIS, {max: W - 2 * M});
      y += 96;
      d.niveles.forEach((n, i) => {
        const abierto = nivelAbierto(e.marcas, d, i);
        const m = e.marcas[`${d.id}.${n.id}`] || {estrellas: 0, intentos: 0};
        const id = `des_n_${i}`;
        const h = 112;
        if (abierto) p.botones.push({id, x: M, y, w: W - 2 * M, h});
        cajon(M, y, W - 2 * M, h, 14, !abierto ? '#f1f3f5' : e.hover === id ? '#eef0f2' : '#ffffff', abierto ? (e.hover === id ? TINTA : LINEA) : LINEA);
        g.beginPath();
        g.arc(M + 56, y + h / 2, 32, 0, Math.PI * 2);
        g.fillStyle = abierto ? ROJO : '#c3cad1';
        g.fill();
        txt(String(i + 1), M + 56, y + h / 2 + 2, 38, '#ffffff', {negrita: true, alinear: 'center'});
        txt(n.titulo, M + 108, y + 38, 36, abierto ? TINTA : GRIS, {negrita: true, max: 470});
        txt(abierto ? textoMarcas(m) : 'Se abre con una estrella en el anterior', M + 108, y + 80, 27, GRIS, {max: 620});
        estrellas(W - M - 24, y + h / 2, 26, abierto ? m.estrellas : 0, 'right');
        y += h + 14;
      });
      y += 18;
    }
    boton('des_salir', M, H - PIE - 104, W - 2 * M, 80, 'VOLVER A LAS ESTACIONES', {hover: e.hover, tam: 32});
  }

  function instrucciones(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    let y = 176;
    for (const l of renglones(n.objetivo, 36, W - 2 * M)) {
      txt(l, M, y, 36, TINTA, {negrita: true});
      y += 46;
    }
    y += 22;
    g.fillStyle = ROJO;
    g.fillRect(M, y - 6, 70, 7);
    txt('LO QUE HAY QUE SABER', M, y + 32, 30, TINTA, {negrita: true});
    y += 78;
    for (const s of n.sabe) {
      const ls = renglones(s, 30, W - 2 * M - 44);
      g.beginPath();
      g.arc(M + 12, y, 7, 0, Math.PI * 2);
      g.fillStyle = TINTA;
      g.fill();
      for (const l of ls) {
        txt(l, M + 40, y, 30, TINTA);
        y += 40;
      }
      y += 12;
    }
    y += 10;
    const c = e.condiciones;
    cajon(M, y, W - 2 * M, 128, 14, '#f1f3f5', null);
    txt('ESTE ARRANQUE', M + 24, y + 34, 26, GRIS, {negrita: true});
    txt(c.dia === 'caluroso' ? 'DÍA CALUROSO' : 'DÍA TEMPLADO', M + 24, y + 84, 36, c.dia === 'caluroso' ? ROJO : TINTA, {negrita: true});
    txt(n.id === 'limpio' ? 'Batería a pleno' : 'Batería: se ve al girar', W - M - 24, y + 86, 28, TINTA, {alinear: 'right', max: 470});
    y += 156;
    g.fillStyle = ROJO;
    g.fillRect(M, y - 6, 70, 7);
    txt('LOS MANDOS', M, y + 32, 30, TINTA, {negrita: true});
    txt('LLEGAN DESORDENADOS', W - M, y + 32, 26, GRIS, {negrita: true, alinear: 'right'});
    y += 78;
    for (const [color, t] of MANDOS) {
      cajon(M + 2, y - 16, 32, 32, 7, color, null);
      txt(t, M + 50, y + 1, 28, TINTA, {max: W - 2 * M - 52});
      y += 46;
    }
    txt('TRES ESTRELLAS: rápido, sin errores y sin llegar al ámbar.', M, y + 12, 27, GRIS, {max: W - 2 * M});
    boton('des_empezar', M, H - PIE - 214, W - 2 * M, 104, 'EMPEZAR', {estilo: 'rojo', hover: e.hover, tam: 48});
    boton('des_volver', M, H - PIE - 96, W - 2 * M, 76, 'VOLVER A LA LISTA', {hover: e.hover, tam: 30});
  }

  function cuenta(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    txt(e.cuenta > 0 ? String(e.cuenta) : '¡YA!', W / 2, 520, 340, ROJO, {negrita: true, alinear: 'center'});
    txt('MANOS A LAS PALANCAS', W / 2, 800, 44, TINTA, {negrita: true, alinear: 'center'});
    txt('El motor está parado y las palancas, desordenadas.', W / 2, 860, 30, GRIS, {alinear: 'center', max: W - 2 * M});
    const caluroso = e.condiciones && e.condiciones.dia === 'caluroso';
    txt(caluroso ? 'DÍA CALUROSO' : 'DÍA TEMPLADO', W / 2, 960, 40, caluroso ? ROJO : TINTA, {negrita: true, alinear: 'center'});
  }

  function corriendo(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    g.fillStyle = ROJO;
    g.fillRect(M, 160, 70, 7);
    txt('LA TAREA', M, 200, 30, TINTA, {negrita: true});
    txt('EL RELOJ, ARRIBA DEL MOTOR', W - M, 200, 26, GRIS, {negrita: true, alinear: 'right'});
    let y = 236;
    e.pasos.forEach((ps, i) => {
      const sigue = !ps.hecho && e.pasos.slice(0, i).every((q) => q.hecho);
      cajon(M, y, W - 2 * M, 96, 14, ps.hecho ? '#e8f5ed' : sigue ? '#fff7d6' : '#f6f7f8', sigue ? '#e3b81f' : null);
      g.beginPath();
      g.arc(M + 50, y + 48, 28, 0, Math.PI * 2);
      g.fillStyle = ps.hecho ? VERDE : sigue ? '#e3b81f' : '#c3cad1';
      g.fill();
      txt(ps.hecho ? '✓' : String(i + 1), M + 50, y + 50, 34, '#ffffff', {negrita: true, alinear: 'center'});
      txt(ps.texto, M + 100, y + 50, 34, ps.hecho ? '#1f6b3e' : TINTA, {negrita: true, max: W - 2 * M - 120});
      y += 106;
    });
    y += 24;
    g.fillStyle = ROJO;
    g.fillRect(M, y - 6, 70, 7);
    txt('LO QUE HAY QUE SABER', M, y + 32, 30, TINTA, {negrita: true});
    y += 78;
    for (const s of n.sabe) {
      g.beginPath();
      g.arc(M + 12, y, 7, 0, Math.PI * 2);
      g.fillStyle = TINTA;
      g.fill();
      for (const l of renglones(s, 29, W - 2 * M - 44)) {
        txt(l, M + 40, y, 29, TINTA);
        y += 38;
      }
      y += 12;
    }
    boton('des_abandonar', M, H - PIE - 96, W - 2 * M, 76, 'ABANDONAR', {hover: e.hover, tam: 30});
  }

  function resultado(e) {
    const n = e.des.niveles[e.nivel];
    const r = e.resultado;
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    estrellas(W / 2, 250, 78, r.estrellas, 'center');
    let y = 392;
    for (const l of renglones(r.titulo, 46, W - 2 * M).map((x) => x)) {
      txt(l, W / 2, y, 46, r.estrellas ? '#1f6b3e' : ROJO, {negrita: true, alinear: 'center', max: W - 2 * M});
      y += 56;
    }
    y += 16;
    for (const dl of r.detalle) {
      for (const l of renglones(dl, 30, W - 2 * M - 40)) {
        txt(l, M + 20, y, 30, TINTA);
        y += 40;
      }
      y += 10;
    }
    if (e.record) {
      cajon(M, y + 4, W - 2 * M, 70, 14, '#fff7d6', '#e3b81f');
      txt('¡NUEVA MEJOR MARCA!', W / 2, y + 41, 34, '#8a6a00', {negrita: true, alinear: 'center'});
    }
    const yb = H - PIE - 300;
    txt(`TU MARCA: ${textoMarcas(e.marcas[`${e.des.id}.${n.id}`])}`, W / 2, yb - 34, 28, GRIS, {negrita: true, alinear: 'center', max: W - 2 * M});
    boton('des_otra', M, yb, W - 2 * M, 100, 'OTRA VEZ', {estilo: 'rojo', hover: e.hover, tam: 44});
    if (e.haySiguiente) boton('des_sig', M, yb + 112, W - 2 * M, 84, 'NIVEL SIGUIENTE', {estilo: 'azul', hover: e.hover, tam: 34});
    boton('des_lista', M, yb + (e.haySiguiente ? 208 : 112), W - 2 * M, 76, 'LISTA DE DESAFÍOS', {hover: e.hover, tam: 30});
  }

  return {
    ...p,
    ancho,
    alto,
    pintar(e) {
      const hv = e.hover && e.hover.startsWith('des_') ? e.hover : '';
      const f = JSON.stringify([e.pantalla, hv, e.nivel, e.cuenta, e.pantalla === 'corriendo' ? e.pasos.map((x) => x.hecho) : 0, e.pantalla === 'lista' ? e.marcas : 0, e.pantalla === 'instrucciones' || e.pantalla === 'cuenta' ? e.condiciones : 0, e.pantalla === 'resultado' ? [e.resultado.tipo, e.resultado.estrellas, e.record, Math.round(e.resultado.tiempo * 100)] : 0]);
      if (f === firma) return;
      firma = f;
      p.botones.length = 0;
      const ee = {...e, hover: hv};
      if (e.pantalla === 'lista') lista(ee);
      else if (e.pantalla === 'instrucciones') instrucciones(ee);
      else if (e.pantalla === 'cuenta') cuenta(ee);
      else if (e.pantalla === 'corriendo') corriendo(ee);
      else if (e.pantalla === 'resultado') resultado(ee);
      p.pintado();
    },
  };
}
