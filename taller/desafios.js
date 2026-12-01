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
    cuenta: ['MANOS A LAS PALANCAS', 'El motor está parado y las palancas, desordenadas.'],
    mandosTitulo: 'LLEGAN DESORDENADOS',
    // los mandos, con el color con que se ven en la mesa
    mandos: [
      ['#2f9e5b', 'BOTÓN VERDE: el arrancador (otra vez: lo corta)'],
      ['#5b6570', 'POTENCIA, la palanca gris: atrás = ralentí'],
      ['#d6182b', 'CONDICIÓN, la palanca roja: el combustible; atrás = CORTE'],
    ],
    tresEstrellas: 'TRES ESTRELLAS: rápido, sin errores y sin llegar al ámbar.',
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
  {
    id: 'reparacion',
    titulo: 'LA REPARACIÓN',
    bajada: 'Montá en el motor las seis piezas del banco, cada una en su lugar.',
    cuenta: ['AL BANCO DE PIEZAS', 'Está a tu derecha. El motor, a tamaño real, detrás de la mesa.'],
    mandosTitulo: 'CON LAS MANOS',
    mandos: {
      pc: [
        ['#5b6570', 'TOMAR: clic sobre la pieza, en el banco (a tu derecha)'],
        ['#ff8a1a', 'MONTAR: clic sobre su lugar, en el motor'],
        ['#082440', 'La vista va sola del banco al motor; también podés caminar'],
      ],
      vr: [
        ['#5b6570', 'TOMAR: la mano sobre la pieza y el grip apretado'],
        ['#ff8a1a', 'MONTAR: llevala a su lugar en el motor y soltá el grip'],
        ['#082440', 'El banco está a tu derecha; el motor, detrás de la mesa'],
      ],
    },
    tresEstrellas: 'TRES ESTRELLAS: rápido y sin equivocarte de pieza ni de lugar.',
    niveles: [
      {
        id: 'ayuda',
        titulo: 'CON AYUDA',
        objetivo: 'Montá las seis piezas, una por una, en el orden que pide el marcador.',
        sabe: ['El marcador dice qué pieza va: buscala en el banco.', 'Al acercarla al motor, su lugar se enciende y titila.', 'Pieza equivocada o lugar equivocado: es un error.'],
      },
      {
        id: 'memoria',
        titulo: 'DE MEMORIA',
        objetivo: 'Lo mismo, pero el lugar ya no se enciende: hay que saber dónde va cada pieza.',
        sabe: ['Si te equivocás de lugar, el correcto se enciende 3 segundos.', 'La pieza vuelve al banco: hay que ir a buscarla otra vez.', 'Cada error cuesta tiempo y estrellas.'],
      },
      {
        id: 'funcion',
        titulo: 'POR LO QUE HACE',
        objetivo: 'El marcador ya no dice el nombre: dice lo que hace la pieza. Elegila y montala.',
        sabe: ['Seis piezas, seis funciones.', 'Sin ayuda: ni el nombre ni el lugar.', 'Los nombres siguen en el riel del banco.'],
      },
    ],
  },
  {
    id: 'armado',
    titulo: 'ARMAR EL MOTOR',
    bajada: 'Encendelo sección por sección, en el orden en que lo recorre el aire.',
    cuenta: ['AL MOTOR', 'Está apagado y en penumbra: cada sección se enciende al señalarla.'],
    mandosTitulo: 'SEÑALANDO',
    mandos: {
      pc: [
        ['#35b6e8', 'SEÑALAR: clic sobre la sección, en el motor'],
        ['#5b6570', 'El motor está cortado al medio: se ve por dentro'],
        ['#d6182b', 'Señalar una sección que no va es un error'],
      ],
      vr: [
        ['#35b6e8', 'SEÑALAR: el rayo sobre la sección, y el gatillo'],
        ['#5b6570', 'El motor está cortado al medio: se ve por dentro'],
        ['#d6182b', 'Señalar una sección que no va es un error'],
      ],
    },
    tresEstrellas: 'TRES ESTRELLAS: rápido y sin señalar una sección que no va.',
    niveles: [
      {
        id: 'nombre',
        titulo: 'CON NOMBRE',
        objetivo: 'El marcador nombra cada sección, en el orden en que la recorre el aire. Señalala en el motor.',
        sabe: ['El aire entra por atrás y los gases salen por adelante.', 'Cada sección que acertás queda encendida.', 'Con las seis encendidas, el motor arranca.'],
      },
      {
        id: 'memoria',
        titulo: '¿QUÉ SIGUE?',
        objetivo: 'Ahora el marcador no nombra nada: señalá vos, en orden, por dónde va el aire.',
        sabe: ['Empieza por donde entra el aire.', 'Termina por donde salen los gases.', 'Son seis secciones.'],
      },
      {
        id: 'funcion',
        titulo: 'POR LO QUE HACE',
        objetivo: 'El marcador dice lo que hace una sección, en cualquier orden. Señalala.',
        sabe: ['Siete secciones: las seis del camino del aire y la caja reductora.', 'No hay orden: hay que saber qué hace cada una.', 'Hay dos turbinas: una mueve al compresor; la otra, a la hélice.'],
      },
    ],
  },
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
    tipo: 'arranque',
    nivel: nivelId,
    condiciones: c,
    /** lo que dicen las instrucciones de esta corrida */
    caja: {titulo: 'ESTE ARRANQUE', grande: c.dia === 'caluroso' ? 'DÍA CALUROSO' : 'DÍA TEMPLADO', chico: nivelId === 'limpio' ? 'Batería a pleno' : 'Batería: se ve al girar', rojo: c.dia === 'caluroso'},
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

// ------------------------------------------------------------------ la reparación: las piezas del banco, a su lugar
/** las seis piezas del banco (las claves de piezas.glb): su nombre y lo que hace cada una [AGREGADO · VERIFICAR] */
export const PIEZAS_BANCO = {
  ignitor: {nombre: 'IGNITOR', hace: 'DA LA CHISPA QUE ENCIENDE LA MEZCLA'},
  inyector: {nombre: 'INYECTOR DE COMBUSTIBLE', hace: 'PULVERIZA EL COMBUSTIBLE EN LA CÁMARA'},
  alabe: {nombre: 'ÁLABE DE TURBINA', hace: 'LOS GASES LO EMPUJAN Y HACE GIRAR AL COMPRESOR'},
  malla: {nombre: 'MALLA DE ADMISIÓN', hace: 'FRENA LO QUE EL AIRE ARRASTRA HACIA EL MOTOR'},
  detector: {nombre: 'DETECTOR DE VIRUTAS', hace: 'SU IMÁN JUNTA EL METAL QUE LLEVA EL ACEITE'},
  termocupla: {nombre: 'TERMOCUPLA DE ITT', hace: 'MIDE LA TEMPERATURA ENTRE LAS TURBINAS'},
};
const LIMITE_REPARACION = 300; // segundos: pasado eso, se acabó el tiempo
/**
 * Una corrida de LA REPARACIÓN. nivelId: 'ayuda' | 'memoria' | 'funcion'; azar: () => 0..1; ideal: los segundos de una corrida
 * bien hecha (depende de si se camina con las piezas, en el casco, o se señala con el mouse). El anfitrión (main.js) avisa:
 *   - tomar(clave) cuando el alumno quiere agarrar una pieza del banco: false si no es la que pide el marcador (no se la lleva);
 *   - soltar(clave, resultado) cuando la deja: 'acierto' (en su lugar), 'error' (en otro lugar del motor) o 'lejos';
 *   - paso(dt) en cada cuadro: devuelve null, o el resultado cuando terminó.
 * sinAyuda: en ese nivel el lugar de la pieza no se enciende al acercarla (sólo 3 s después de un error).
 */
export function crearReparacion(nivelId, azar = Math.random, {ideal = 60, piezas = Object.keys(PIEZAS_BANCO)} = {}) {
  const orden = [...piezas];
  for (let i = orden.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  const e = {t: 0, i: 0, errores: 0, otras: 0, lugares: 0, aviso: null, bien: null, tiempos: [], fin: null};
  const porFuncion = nivelId === 'funcion';
  function terminar(tipo) {
    const r = {tipo, tiempo: e.t, reaccion: null, estrellas: 0, titulo: '', detalle: [], marca: null, unidad: 's'};
    if (tipo === 'reparado') {
      const porTiempo = e.t <= ideal ? 3 : e.t <= ideal * 1.7 ? 2 : 1;
      r.estrellas = Math.max(1, porTiempo - (e.errores >= 3 ? 2 : e.errores >= 1 ? 1 : 0));
      r.titulo = r.estrellas === 3 ? 'MOTOR COMPLETO · IMPECABLE' : 'MOTOR COMPLETO';
      r.marca = e.t;
      r.detalle.push(`Tiempo: ${coma(e.t)} s (una bien hecha: unos ${coma(ideal, 0)} s)`);
      r.detalle.push(e.errores ? `Errores: ${e.errores} (pieza equivocada: ${e.otras} · lugar equivocado: ${e.lugares})` : 'Sin errores: ni de pieza ni de lugar');
      if (r.estrellas < 3) r.detalle.push(`Para las tres estrellas: ${coma(ideal, 0)} s o menos y sin errores`);
    } else if (tipo === 'tiempo') {
      r.titulo = 'SE ACABÓ EL TIEMPO';
      r.detalle.push(`Quedaron ${orden.length - e.i} de ${orden.length} piezas sin montar`);
    } else if (tipo === 'abandono') r.titulo = 'ABANDONADO';
    e.fin = r;
    return r;
  }
  return {
    tipo: 'reparacion',
    nivel: nivelId,
    orden,
    ideal,
    sinAyuda: nivelId !== 'ayuda',
    caja: {titulo: 'ESTA VEZ', grande: `${orden.length} PIEZAS`, chico: 'En otro orden cada vez', rojo: false},
    get estado() {
      return e;
    },
    /** la pieza que toca ahora (su clave), o null */
    get actual() {
      return e.fin ? null : orden[e.i] || null;
    },
    /** lo que pide el marcador: «2 DE 6 · IGNITOR», o lo que hace la pieza en el nivel 3 */
    consigna() {
      const k = orden[e.i];
      return k ? `${e.i + 1} DE ${orden.length} · ${porFuncion ? PIEZAS_BANCO[k].hace : PIEZAS_BANCO[k].nombre}` : '';
    },
    tomar(clave) {
      if (e.fin) return false;
      if (clave === orden[e.i]) {
        e.aviso = null; // (lo que importa ahora es dónde va)
        return true;
      }
      e.errores++;
      e.otras++;
      e.aviso = {t: e.t, texto: `ESA ES: ${PIEZAS_BANCO[clave] ? PIEZAS_BANCO[clave].nombre : clave}`};
      return false;
    },
    soltar(clave, resultado) {
      if (e.fin || clave !== orden[e.i]) return;
      if (resultado === 'acierto') {
        e.tiempos.push(e.t);
        e.aviso = null;
        e.bien = {t: e.t, texto: `✓ ${PIEZAS_BANCO[clave].nombre}`};
        e.i++;
        if (e.i >= orden.length) terminar('reparado');
      } else if (resultado === 'error') {
        e.errores++;
        e.lugares++;
        e.aviso = {t: e.t, texto: 'AHÍ NO VA: MIRÁ DÓNDE SE ENCIENDE'};
      }
    },
    paso(dt) {
      if (e.fin) return e.fin;
      e.t += dt;
      return e.t > LIMITE_REPARACION ? terminar('tiempo') : null;
    },
    abandonar() {
      return e.fin || terminar('abandono');
    },
    /** las seis piezas en el orden de esta corrida, para la placa (en el nivel 3, lo que hace cada una hasta que se la monta) */
    pasos() {
      return orden.map((k, j) => ({texto: j < e.i || !porFuncion ? PIEZAS_BANCO[k].nombre : PIEZAS_BANCO[k].hace, hecho: j < e.i}));
    },
  };
}

// ------------------------------------------------------------------ armar el motor: encenderlo sección por sección
/** las secciones del motor (las estaciones 1 a 7 de content.js): su nombre y lo que hace cada una [AGREGADO · VERIFICAR] */
export const SECCIONES_MOTOR = {
  1: {nombre: 'ADMISIÓN', hace: 'POR ACÁ ENTRA EL AIRE AL MOTOR'},
  2: {nombre: 'COMPRESOR', hace: 'APRIETA EL AIRE, ETAPA POR ETAPA'},
  3: {nombre: 'CÁMARA DE COMBUSTIÓN', hace: 'ACÁ SE QUEMA EL COMBUSTIBLE'},
  4: {nombre: 'TURBINA DEL COMPRESOR', hace: 'LOS GASES LA MUEVEN, Y ELLA AL COMPRESOR'},
  5: {nombre: 'TURBINA LIBRE', hace: 'MUEVE A LA HÉLICE; AL COMPRESOR LA UNE SÓLO EL GAS'},
  6: {nombre: 'CAJA REDUCTORA', hace: 'BAJA LAS VUELTAS PARA LA HÉLICE'},
  7: {nombre: 'ESCAPE', hace: 'POR ACÁ SALEN LOS GASES'},
};
/** el camino del aire y de los gases: de la admisión al escape (la caja reductora no está en ese camino) */
export const CAMINO_DEL_AIRE = [1, 2, 3, 4, 5, 7];
const LIMITE_ARMADO = 180; // segundos
/**
 * Una corrida de ARMAR EL MOTOR. nivelId: 'nombre' (el marcador nombra cada sección, en el orden del aire) | 'memoria' (no la
 * nombra: hay que saber qué sigue) | 'funcion' (las siete, en cualquier orden, por lo que hacen). El anfitrión avisa
 * senalar(secciones) cuando el alumno señala el motor: las secciones (1 a 7) que cruza su rayo, la primera adelante; devuelve
 * 'acierto' (si entre ellas está la que va), 'error' o 'nada'. encendidas = las que ya acertó (el anfitrión las ilumina).
 */
export function crearArmado(nivelId, azar = Math.random, {ideal = 20} = {}) {
  let orden = [...CAMINO_DEL_AIRE];
  if (nivelId === 'funcion') {
    orden = [1, 2, 3, 4, 5, 6, 7];
    for (let i = orden.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [orden[i], orden[j]] = [orden[j], orden[i]];
    }
  }
  const e = {t: 0, i: 0, errores: 0, aviso: null, bien: null, tiempos: [], fin: null};
  function terminar(tipo) {
    const r = {tipo, tiempo: e.t, reaccion: null, estrellas: 0, titulo: '', detalle: [], marca: null, unidad: 's'};
    if (tipo === 'armado') {
      const porTiempo = e.t <= ideal ? 3 : e.t <= ideal * 1.7 ? 2 : 1;
      r.estrellas = Math.max(1, porTiempo - (e.errores >= 3 ? 2 : e.errores >= 1 ? 1 : 0));
      r.titulo = r.estrellas === 3 ? 'MOTOR ENCENDIDO · IMPECABLE' : 'MOTOR ENCENDIDO';
      r.marca = e.t;
      r.detalle.push(`Tiempo: ${coma(e.t)} s (una bien hecha: unos ${coma(ideal, 0)} s)`);
      r.detalle.push(e.errores ? `Secciones mal señaladas: ${e.errores}` : 'Sin errores: todas a la primera');
      if (nivelId !== 'funcion') r.detalle.push('El camino: admisión, compresor, cámara, las dos turbinas y escape');
      if (r.estrellas < 3) r.detalle.push(`Para las tres estrellas: ${coma(ideal, 0)} s o menos y sin errores`);
    } else if (tipo === 'tiempo') {
      r.titulo = 'SE ACABÓ EL TIEMPO';
      r.detalle.push(`Quedaron ${orden.length - e.i} de ${orden.length} secciones sin encender`);
    } else if (tipo === 'abandono') r.titulo = 'ABANDONADO';
    e.fin = r;
    return r;
  }
  return {
    tipo: 'armado',
    nivel: nivelId,
    orden,
    ideal,
    caja: {titulo: 'ESTA VEZ', grande: `${orden.length} SECCIONES`, chico: nivelId === 'funcion' ? 'En otro orden cada vez' : 'En el orden del aire', rojo: false},
    get estado() {
      return e;
    },
    /** la sección que toca ahora (1 a 7), o null */
    get actual() {
      return e.fin ? null : orden[e.i] || null;
    },
    /** las secciones ya acertadas: van encendidas */
    get encendidas() {
      return orden.slice(0, e.i);
    },
    consigna() {
      const k = orden[e.i];
      if (!k) return '';
      const cuenta = `${e.i + 1} DE ${orden.length} · `;
      if (nivelId === 'nombre') return cuenta + SECCIONES_MOTOR[k].nombre;
      if (nivelId === 'funcion') return cuenta + SECCIONES_MOTOR[k].hace;
      return cuenta + (e.i === 0 ? '¿POR DÓNDE ENTRA EL AIRE?' : e.i === orden.length - 1 ? '¿Y POR DÓNDE SALE?' : '¿ADÓNDE VA DESPUÉS?');
    },
    senalar(secciones) {
      if (e.fin || !secciones || !secciones.length) return 'nada';
      const k = orden[e.i];
      if (secciones.includes(k)) {
        e.tiempos.push(e.t);
        e.aviso = null;
        e.bien = {t: e.t, texto: `✓ ${SECCIONES_MOTOR[k].nombre}`};
        e.i++;
        if (e.i >= orden.length) terminar('armado');
        return 'acierto';
      }
      e.errores++;
      e.aviso = {t: e.t, texto: `ESO ES: ${SECCIONES_MOTOR[secciones[0]] ? SECCIONES_MOTOR[secciones[0]].nombre : 'OTRA COSA'}`};
      return 'error';
    },
    paso(dt) {
      if (e.fin) return e.fin;
      e.t += dt;
      return e.t > LIMITE_ARMADO ? terminar('tiempo') : null;
    },
    abandonar() {
      return e.fin || terminar('abandono');
    },
    /** las secciones de esta corrida, para la placa: la que ya se encendió, con su nombre; las que faltan, según el nivel */
    pasos() {
      return orden.map((k, j) => ({texto: j < e.i || nivelId === 'nombre' ? SECCIONES_MOTOR[k].nombre : nivelId === 'funcion' ? SECCIONES_MOTOR[k].hace : '· · ·', hecho: j < e.i}));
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
  if (m.tiempo !== null && m.tiempo !== undefined) partes.push(`mejor tiempo ${coma(m.tiempo)} s`);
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

/**
 * La placa de los desafíos. pintar(e): e.pantalla = 'lista' (los desafíos) | 'niveles' (los de uno) | 'instrucciones' | 'cuenta' |
 * 'corriendo' | 'resultado', más lo de cada cara (marcas; des, nivel, caja; cuenta; pasos; resultado, record, haySiguiente), enVR
 * (los mandos se explican distinto en el casco) y hover. El reloj de la corrida no va acá sino en el marcador (el cartel de arriba
 * del motor, paneles.js): mientras corre, esta placa se pinta sólo al cumplirse un paso.
 * Botones: 'des_d_<i>' (abrir el desafío i), 'des_n_<i>' (jugar su nivel i), 'des_salir', 'des_lista', 'des_empezar', 'des_volver'
 * (a los niveles), 'des_abandonar', 'des_otra', 'des_sig'.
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
  const renglones = (t, tam, anchoMax, negrita = false) => {
    g.font = `${negrita ? 'bold ' : ''}${tam}px Arial, Helvetica, sans-serif`;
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
    let y = 160;
    DESAFIOS.forEach((d, di) => {
      const h = 222;
      const id = `des_d_${di}`;
      const abierto = !d.proximamente;
      if (abierto) p.botones.push({id, x: M, y, w: W - 2 * M, h});
      cajon(M, y, W - 2 * M, h, 16, !abierto ? '#f1f3f5' : e.hover === id ? '#eef0f2' : '#ffffff', abierto && e.hover === id ? TINTA : LINEA);
      g.fillStyle = abierto ? ROJO : '#c3cad1';
      g.fillRect(M + 18, y + 26, 9, h - 52);
      txt(d.titulo, M + 50, y + 54, 44, abierto ? TINTA : GRIS, {negrita: true, max: 540});
      renglones(d.bajada, 29, W - 2 * M - 90)
        .slice(0, 2)
        .forEach((l, i) => txt(l, M + 50, y + 108 + i * 38, 29, abierto ? TINTA : GRIS));
      if (abierto) {
        const n = d.niveles.reduce((suma, nv) => suma + ((e.marcas[`${d.id}.${nv.id}`] || {}).estrellas || 0), 0);
        estrella(W - M - 190, y + 52, 24, true);
        txt(`${n} DE ${d.niveles.length * 3}`, W - M - 30, y + 54, 34, TINTA, {negrita: true, alinear: 'right'});
        txt('JUGAR  ›', W - M - 30, y + h - 36, 30, ROJO, {negrita: true, alinear: 'right'});
      } else txt('PRÓXIMAMENTE', W - M - 30, y + 54, 26, GRIS, {negrita: true, alinear: 'right'});
      y += h + 16;
    });
    boton('des_salir', M, H - PIE - 104, W - 2 * M, 80, 'VOLVER A LAS ESTACIONES', {hover: e.hover, tam: 32});
  }

  function niveles(e) {
    const d = e.des;
    cabecera(d.titulo, d.bajada.toUpperCase());
    let y = 172;
    d.niveles.forEach((n, i) => {
      const abierto = nivelAbierto(e.marcas, d, i);
      const m = e.marcas[`${d.id}.${n.id}`] || {estrellas: 0, intentos: 0};
      const id = `des_n_${i}`;
      const h = 176;
      if (abierto) p.botones.push({id, x: M, y, w: W - 2 * M, h});
      cajon(M, y, W - 2 * M, h, 16, !abierto ? '#f1f3f5' : e.hover === id ? '#eef0f2' : '#ffffff', abierto && e.hover === id ? TINTA : LINEA);
      g.beginPath();
      g.arc(M + 66, y + h / 2, 40, 0, Math.PI * 2);
      g.fillStyle = abierto ? ROJO : '#c3cad1';
      g.fill();
      txt(String(i + 1), M + 66, y + h / 2 + 3, 46, '#ffffff', {negrita: true, alinear: 'center'});
      txt(n.titulo, M + 130, y + 56, 42, abierto ? TINTA : GRIS, {negrita: true, max: 520});
      estrellas(W - M - 28, y + 56, 28, abierto ? m.estrellas : 0, 'right');
      txt(abierto ? textoMarcas(m) : 'Se abre con una estrella en el anterior', M + 130, y + 122, 30, GRIS, {max: W - 2 * M - 160});
      y += h + 18;
    });
    txt(d.tresEstrellas || '', M, y + 26, 27, GRIS, {max: W - 2 * M});
    boton('des_lista', M, H - PIE - 104, W - 2 * M, 80, 'TODOS LOS DESAFÍOS', {hover: e.hover, tam: 32});
  }

  function instrucciones(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    let y = 176;
    for (const l of renglones(n.objetivo, 36, W - 2 * M, true)) {
      txt(l, M, y, 36, TINTA, {negrita: true});
      y += 46;
    }
    y += 22;
    g.fillStyle = ROJO;
    g.fillRect(M, y - 6, 70, 7);
    txt('LO QUE HAY QUE SABER', M, y + 32, 30, TINTA, {negrita: true});
    txt('[AGREGADO · VERIFICAR]', W - M, y + 32, 24, GRIS, {negrita: true, alinear: 'right'});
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
    const c = e.caja;
    if (c) {
      cajon(M, y, W - 2 * M, 128, 14, '#f1f3f5', null);
      txt(c.titulo, M + 24, y + 34, 26, GRIS, {negrita: true});
      txt(c.grande, M + 24, y + 84, 36, c.rojo ? ROJO : TINTA, {negrita: true});
      txt(c.chico, W - M - 24, y + 86, 28, TINTA, {alinear: 'right', max: 470});
      y += 156;
    }
    const mandos = Array.isArray(e.des.mandos) ? e.des.mandos : e.des.mandos[e.enVR ? 'vr' : 'pc'];
    g.fillStyle = ROJO;
    g.fillRect(M, y - 6, 70, 7);
    txt('LOS MANDOS', M, y + 32, 30, TINTA, {negrita: true});
    txt(e.des.mandosTitulo || '', W - M, y + 32, 26, GRIS, {negrita: true, alinear: 'right'});
    y += 78;
    for (const [color, t] of mandos) {
      cajon(M + 2, y - 16, 32, 32, 7, color, null);
      txt(t, M + 50, y + 1, 28, TINTA, {max: W - 2 * M - 52});
      y += 46;
    }
    txt(e.des.tresEstrellas || '', M, y + 12, 27, GRIS, {max: W - 2 * M});
    boton('des_empezar', M, H - PIE - 214, W - 2 * M, 104, 'EMPEZAR', {estilo: 'rojo', hover: e.hover, tam: 48});
    boton('des_volver', M, H - PIE - 96, W - 2 * M, 76, 'VOLVER A LOS NIVELES', {hover: e.hover, tam: 30});
  }

  function cuenta(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    txt(e.cuenta > 0 ? String(e.cuenta) : '¡YA!', W / 2, 520, 340, ROJO, {negrita: true, alinear: 'center'});
    txt(e.des.cuenta[0], W / 2, 800, 44, TINTA, {negrita: true, alinear: 'center'});
    txt(e.des.cuenta[1], W / 2, 860, 30, GRIS, {alinear: 'center', max: W - 2 * M});
    if (e.caja) txt(e.caja.grande, W / 2, 960, 40, e.caja.rojo ? ROJO : TINTA, {negrita: true, alinear: 'center'});
  }

  function corriendo(e) {
    const n = e.des.niveles[e.nivel];
    cabecera(`${e.des.titulo} · NIVEL ${e.nivel + 1}`, n.titulo);
    g.fillStyle = ROJO;
    g.fillRect(M, 160, 70, 7);
    txt('LA TAREA', M, 200, 30, TINTA, {negrita: true});
    txt('EL RELOJ, ARRIBA DEL MOTOR', W - M, 200, 26, GRIS, {negrita: true, alinear: 'right'});
    let y = 236;
    const paso = e.pasos.length > 5 ? 94 : 106; // seis renglones: un poco más apretados
    e.pasos.forEach((ps, i) => {
      const sigue = !ps.hecho && e.pasos.slice(0, i).every((q) => q.hecho);
      cajon(M, y, W - 2 * M, paso - 10, 14, ps.hecho ? '#e8f5ed' : sigue ? '#fff7d6' : '#f6f7f8', sigue ? '#e3b81f' : null);
      g.beginPath();
      g.arc(M + 50, y + (paso - 10) / 2, 28, 0, Math.PI * 2);
      g.fillStyle = ps.hecho ? VERDE : sigue ? '#e3b81f' : '#c3cad1';
      g.fill();
      txt(ps.hecho ? '✓' : String(i + 1), M + 50, y + (paso - 10) / 2 + 2, 34, '#ffffff', {negrita: true, alinear: 'center'});
      txt(ps.texto, M + 100, y + (paso - 10) / 2 + 2, 34, ps.hecho ? '#1f6b3e' : TINTA, {negrita: true, max: W - 2 * M - 120});
      y += paso;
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
    boton('des_volver', M, yb + (e.haySiguiente ? 208 : 112), W - 2 * M, 76, 'VOLVER A LOS NIVELES', {hover: e.hover, tam: 30});
  }

  return {
    ...p,
    ancho,
    alto,
    pintar(e) {
      const hv = e.hover && e.hover.startsWith('des_') ? e.hover : '';
      const f = JSON.stringify([
        e.pantalla,
        hv,
        e.des.id,
        e.nivel,
        e.cuenta,
        !!e.enVR,
        e.pantalla === 'corriendo' ? e.pasos.map((x) => [x.texto, x.hecho]) : 0,
        e.pantalla === 'lista' || e.pantalla === 'niveles' ? e.marcas : 0,
        e.pantalla === 'instrucciones' || e.pantalla === 'cuenta' ? e.caja : 0,
        e.pantalla === 'resultado' ? [e.resultado.tipo, e.resultado.estrellas, e.record, Math.round(e.resultado.tiempo * 100)] : 0,
      ]);
      if (f === firma) return;
      firma = f;
      p.botones.length = 0;
      const ee = {...e, hover: hv};
      if (e.pantalla === 'lista') lista(ee);
      else if (e.pantalla === 'niveles') niveles(ee);
      else if (e.pantalla === 'instrucciones') instrucciones(ee);
      else if (e.pantalla === 'cuenta') cuenta(ee);
      else if (e.pantalla === 'corriendo') corriendo(ee);
      else if (e.pantalla === 'resultado') resultado(ee);
      p.pintado();
    },
  };
}
