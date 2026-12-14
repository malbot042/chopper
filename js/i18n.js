// APACHE · A-10 — Idiomas: español (el del código) e inglés
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ IDIOMA
// El juego está escrito en español; tr(texto) lo devuelve en el idioma elegido (Opciones › IDIOMA,
// por defecto el del navegador). Las claves son los propios textos en español, así los datos (misiones,
// objetivos, armas…) no cambian y se traducen al mostrarlos. {n} en un texto se sustituye por vars.n.
// Los avisos de arriba (toast) y la radio se traducen enteros al mostrarlos: si no están tal cual en el
// diccionario, por tramos separados por « · » y, los que llevan números o teclas, con EN_PATTERNS.
settings.lang ??= /^es\b/i.test(navigator.language || 'es') ? 'es' : 'en';
const isEN = () => settings.lang === 'en';
const EN = {
  // ---- menús
  PAUSA: 'PAUSED',
  CONTINUAR: 'RESUME',
  OBJETIVOS: 'OBJECTIVES',
  OPCIONES: 'OPTIONS',
  AYUDA: 'HELP',
  TECLADO: 'KEYBOARD',
  'REINICIAR MISIÓN': 'RESTART MISSION',
  'MENÚ PRINCIPAL': 'MAIN MENU',
  MISIONES: 'MISSIONS',
  AERONAVE: 'AIRCRAFT',
  VOLVER: 'BACK',
  DESPEGAR: 'TAKE OFF',
  'MODO CRT': 'CRT MODE',
  HORA: 'TIME OF DAY',
  'CALIDAD GRÁFICA': 'GRAPHICS QUALITY',
  'CALIDAD AUTOMÁTICA': 'AUTO QUALITY',
  SÍ: 'ON',
  NO: 'OFF',
  'REBAJADA {n}': 'REDUCED {n}',
  SONIDO: 'SOUND',
  DIFICULTAD: 'DIFFICULTY',
  METEOROLOGÍA: 'WEATHER',
  'AHORA: {w}': 'NOW: {w}',
  VIENTO: 'WIND',
  'VOZ DE RADIO': 'RADIO VOICE',
  'NO DISPONIBLE': 'UNAVAILABLE',
  IDIOMA: 'LANGUAGE',
  'PULSA UNA TECLA': 'PRESS A KEY',
  'RESTABLECER TECLAS': 'RESET KEYS',
  'MISIÓN CUMPLIDA': 'MISSION COMPLETE',
  'SEGUIR VOLANDO': 'KEEP FLYING',
  'VUELO LIBRE': 'FREE FLIGHT',
  'Vuelo libre': 'Free flight',
  'Sin misión: aparece un blanco al azar y, al destruirlo, otro. Para probar las aeronaves y las armas.':
    'No mission: a random target appears and, once destroyed, another one. For trying out the aircraft and weapons.',
  'Los enemigos disparan según la dificultad ({d}).': 'Enemies fight back according to the difficulty ({d}).',
  'Blancos destruidos': 'Targets destroyed',
  'REPETIR MISIÓN': 'REPLAY MISSION',
  'COORDINADA · ': 'JOINT · ',
  'MISIONES · {a}': 'MISSIONS · {a}',
  'ATAQUE AÉREO ARCADE': 'ARCADE AIR STRIKE',
  '↑ ↓ elegir · ← → ajustar · Enter aceptar · Esc volver': '↑ ↓ select · ← → adjust · Enter accept · Esc back',
  FUEGO: 'FIRE',
  // ajustes
  BAJA: 'LOW',
  MEDIA: 'MEDIUM',
  ALTA: 'HIGH',
  FÁCIL: 'EASY',
  NORMAL: 'NORMAL',
  DIFÍCIL: 'HARD',
  AMANECER: 'DAWN',
  DÍA: 'DAY',
  ATARDECER: 'DUSK',
  NOCHE: 'NIGHT',
  DESPEJADO: 'CLEAR',
  VARIABLE: 'VARIABLE',
  TORMENTA: 'STORM',
  // aeronaves
  'Helicóptero de ataque. Vuelo estacionario, cañón de 30 mm, Hydra, Hellfire y racimo. Escolta al Black Hawk en los rescates.':
    'Attack helicopter. Hovers; 30 mm cannon, Hydra rockets, Hellfire and cluster rockets. Escorts the Black Hawk on rescues.',
  'Avión de apoyo cercano. Rápido y blindado, cañón GAU-8, Maverick y bombas. Solo aterriza en la pista.':
    'Close air support jet. Fast and armored; GAU-8 cannon, Mavericks and bombs. Only lands on the runway.',
  'Caza embarcado de ala variable. Combate aéreo: cañón M61, Sidewinder, Sparrow y Phoenix contra cazas Sukhoi.':
    'Variable-sweep carrier fighter. Air combat: M61 cannon, Sidewinder, Sparrow and Phoenix against Sukhoi fighters.',
  // fin de misión
  'Misión cumplida': 'Mission complete',
  'Limpia: sin derribos, rehenes perdidos ni daños civiles, menos de {n} de daño ({d})':
    'Clean: no losses, no hostages lost, no civilian damage, under {n} damage taken ({d})',
  'Completa: todos los objetivos secundarios': 'Thorough: every secondary objective',
  Tiempo: 'Time',
  '¡RÉCORD!': 'NEW RECORD!',
  Dificultad: 'Difficulty',
  Destruidos: 'Destroyed',
  Secundarios: 'Secondary',
  'Rehenes a salvo': 'Hostages rescued',
  Derribos: 'Times shot down',
  'Daños civiles': 'Civilian damage',
  '{v} vehículos · {c} ataques en pueblos': '{v} vehicles · {c} strikes on towns',
  // ficha de misión
  PRINCIPALES: 'PRIMARY',
  SECUNDARIOS: 'SECONDARY',
  '{a} RECOMENDADO': '{a} RECOMMENDED',
  'CUALQUIER AERONAVE': 'ANY AIRCRAFT',
  'FASE {n}': 'PHASE {n}',
  principal: 'primary',
  secundario: 'secondary',
  rehenes: 'hostages',
  base: 'base',
  BASE: 'BASE',
  '{n} rehenes': '{n} hostages',
  'clic en un objetivo: preferente': 'click a target: set priority',
  'clic de nuevo: quitar preferente': 'click again: clear priority',
  // escenarios, misiones y fases
  Desierto: 'Desert',
  Selva: 'Jungle',
  'Tundra helada': 'Frozen tundra',
  'Operación Escorpión': 'Operation Scorpion',
  'Ofensiva total sobre el valle: acaba con los blindados y las defensas antiaéreas.':
    'All-out offensive on the valley: wipe out the armor and the air defenses.',
  'Rescate en el desierto': 'Desert rescue',
  'Dos complejos enemigos retienen a civiles. Despeja cada complejo y escolta al Black Hawk que irá a por ellos.':
    'Two enemy compounds are holding civilians. Clear each compound and escort the Black Hawk sent to pick them up.',
  'Operación Tenaza': 'Operation Pincer',
  'Rehenes retenidos bajo un paraguas de misiles y blindados. El A-10 abre paso contra las defensas antiaéreas; después el Apache limpia la zona de recogida para el Black Hawk.':
    'Hostages held under an umbrella of missiles and armor. The A-10 breaks the air defenses; then the Apache clears the pickup zone for the Black Hawk.',
  'Defensas antiaéreas': 'Air defenses',
  'Blindados y zona de recogida': 'Armor and pickup zone',
  'Blindados, helicópteros y zona': 'Armor, helicopters and LZ',
  Rescate: 'Rescue',
  'DESTRUYE LAS SAM, EL RADAR Y LOS ANTIAÉREOS': 'DESTROY THE SAMS, THE RADAR AND THE AA GUNS',
  'DESTRUYE LOS TANQUES Y DESPEJA LA ZONA': 'DESTROY THE TANKS AND CLEAR THE LZ',
  'LIMPIA BLINDADOS, HELICÓPTEROS Y LA ZONA': 'CLEAR THE ARMOR, THE HELICOPTERS AND THE LZ',
  'ESCOLTA AL BLACK HAWK': 'ESCORT THE BLACK HAWK',
  'Fuego en la refinería': 'Refinery ablaze',
  'Corta el combustible del enemigo: destruye la refinería y ciega sus defensas eliminando el radar.':
    "Cut off the enemy's fuel: destroy the refinery and blind their defenses by taking out the radar.",
  'Caza del convoy': 'Convoy hunt',
  'Un convoy de suministros cruza el desierto escoltado por blindados. Que ningún camión llegue a su destino.':
    'A supply convoy is crossing the desert under armored escort. Not a single truck may reach its destination.',
  'Río Negro': 'Black River',
  'La guerrilla ha traído blindados y antiaéreos a la selva. Límpiala antes de que crucen el río.':
    'The guerrillas have brought armor and AA guns into the jungle. Clear it before they cross the river.',
  'La aldea': 'The village',
  'Cooperantes secuestrados en dos campamentos ocultos bajo los árboles. Ve a por ellos volando bajo.':
    'Aid workers kidnapped and held in two camps hidden under the trees. Fly low and go get them.',
  'Nido de víboras': "Vipers' nest",
  'Arrasa los campamentos de la guerrilla y su radar de alerta. Bombas a discreción.':
    'Raze the guerrilla camps and their early-warning radar. Bombs at will.',
  'Ojo polar': 'Polar eye',
  'Un radar y una refinería sostienen la base enemiga del norte. Destrúyelos entre la ventisca.':
    "A radar and a refinery keep the enemy's northern base running. Destroy them in the blizzard.",
  Aurora: 'Aurora',
  'Una expedición prisionera en la tundra, vigilada por lanzaderas SAM, helicópteros y blindados. Coordina el A-10 y el Apache para que el Black Hawk pueda llegar.':
    'An expedition held prisoner on the tundra, guarded by SAM launchers, helicopters and armor. Coordinate the A-10 and the Apache so the Black Hawk can get through.',
  'Martillo de hielo': 'Ice hammer',
  'Dos columnas acorazadas avanzan sobre la tundra. Frénalas con el cañón y las Maverick.':
    'Two armored columns are advancing across the tundra. Stop them with the cannon and the Mavericks.',
  Ventisca: 'Blizzard',
  'Una expedición científica ha caído prisionera. Rescátala y neutraliza la defensa antiaérea.':
    'A scientific expedition has been taken prisoner. Rescue it and neutralize the air defenses.',
  // objetivos
  'Destruir los tanques': 'Destroy the tanks',
  'Destruir los antiaéreos': 'Destroy the AA guns',
  'Destruir los camiones': 'Destroy the trucks',
  'Abatir a la infantería': 'Take out the infantry',
  'Destruir los cuarteles': 'Destroy the barracks',
  'Destruir la refinería': 'Destroy the refinery',
  'Destruir el radar': 'Destroy the radar',
  'Rescatar a los rehenes': 'Rescue the hostages',
  'Destruir las lanzaderas SAM': 'Destroy the SAM launchers',
  'Derribar los helicópteros': 'Shoot down the helicopters',
  'Despejar la zona de recogida': 'Clear the pickup zone',
  'Destruir el puesto de mando': 'Destroy the command post',
  // grupos y unidades (mapa)
  Refuerzos: 'Reinforcements',
  Blindados: 'Armor',
  Convoy: 'Convoy',
  Camiones: 'Trucks',
  Antiaéreo: 'AA gun',
  Infantería: 'Infantry',
  Complejo: 'Compound',
  'Puesto de mando': 'Command post',
  Refinería: 'Refinery',
  Radar: 'Radar',
  'Lanzaderas SAM': 'SAM launchers',
  Helicópteros: 'Helicopters',
  Cazas: 'Fighters',
  // combate aéreo (F-14)
  'COMBATE AÉREO': 'AIR COMBAT',
  ENTRENAMIENTO: 'TRAINING',
  Entrenamiento: 'Training',
  'F-14 Tomcat contra cazas Su-27, Su-30 y Su-35. Fija el blanco con el misil elegido y dispara; X suelta bengalas contra sus misiles.':
    'F-14 Tomcat against Su-27, Su-30 and Su-35 fighters. Lock on with the selected missile and fire; X drops flares against their missiles.',
  'Patrulla de combate': 'Combat air patrol',
  'Cazas Su-27 han cruzado la frontera. Despega, intercéptalos y derríbalos antes de que lleguen a la base.':
    'Su-27 fighters have crossed the border. Take off, intercept them and shoot them down before they reach the base.',
  'Superioridad aérea': 'Air superiority',
  'Limpia el cielo sobre la selva: llegan Su-27 y, tras ellos, los Su-30 biplaza, más ágiles y con más misiles.':
    'Clear the skies over the jungle: Su-27s first, then the two-seat Su-30s, more agile and carrying more missiles.',
  'Alas rojas': 'Red wings',
  'El escuadrón de élite enemigo vuela Su-35. Su-30 de escolta primero; después, los mejores pilotos.':
    'The enemy elite squadron flies Su-35s. Su-30 escorts first; then their best pilots.',
  'Combate aéreo sin fin: aparece un caza y, al derribarlo, otro mejor (Su-27, Su-30, Su-35).':
    'Endless air combat: a fighter appears and, when you shoot it down, a better one (Su-27, Su-30, Su-35).',
  'Derribar los cazas enemigos': 'Shoot down the enemy fighters',
  'BANDIDO EN COMBATE': 'BANDIT ENGAGED',
  CONTACTO: 'CONTACT',
  'NUEVOS CONTACTOS': 'NEW CONTACTS',
  'Con el F-14, solo cazas enemigos.': 'With the F-14, enemy fighters only.',
  'Cielo cerrado': 'Closed skies',
  'Cazas enemigos protegen sus defensas. El F-14 se hace con el cielo; luego el A-10 rompe las defensas antiaéreas y el Apache acaba con los blindados.':
    'Enemy fighters guard their defenses. The F-14 takes the sky; then the A-10 breaks the air defenses and the Apache finishes off the armor.',
  'Paso del norte': 'Northern pass',
  'Un convoy cruza el paso nevado bajo un paraguas de Su-30 y Su-35. Sin cazas en el aire, el A-10 y el Apache caen sobre el convoy y sus helicópteros.':
    'A convoy crosses the snowy pass under an umbrella of Su-30s and Su-35s. With the fighters gone, the A-10 and the Apache fall on the convoy and its helicopters.',
  'Escolta de cazas': 'Fighter escort',
  'DERRIBA LOS CAZAS ENEMIGOS': 'SHOOT DOWN THE ENEMY FIGHTERS',
  'DESTRUYE LOS TANQUES': 'DESTROY THE TANKS',
  'DESTRUYE LOS CAMIONES Y LOS TANQUES': 'DESTROY THE TRUCKS AND THE TANKS',
  'DERRIBA LOS HELICÓPTEROS Y LOS ANTIAÉREOS': 'SHOOT DOWN THE HELICOPTERS AND THE AA GUNS',
  'Lanzadera SAM': 'SAM launcher',
  Helicóptero: 'Helicopter',
  Tanque: 'Tank',
  Camión: 'Truck',
  Soldado: 'Soldier',
  // armas
  RACIMO: 'CLUSTER',
  'MUNICIÓN DE CAÑÓN': 'CANNON AMMO',
  // teclado
  VUELO: 'FLIGHT',
  ARMAS: 'WEAPONS',
  VISTA: 'VIEW',
  MISIÓN: 'MISSION',
  'Apache: avanzar · A-10: bajar el morro': 'Apache: forward · A-10: nose down',
  'Apache: frenar · A-10: subir el morro': 'Apache: back · A-10: nose up',
  'Girar a la izquierda': 'Turn left',
  NIVELANDO: 'LEVELING',
  'LISTO PARA DESPEGAR': 'READY FOR TAKEOFF',
  '¡COLISIÓN!': 'COLLISION!',
  MANUAL: 'MANUAL',
  'CONTROL MANUAL': 'MANUAL CONTROL',
  ESTABILIZANDO: 'STEADYING',
  ESTABILIZAR: 'STEADY',
  'Control manual: nivelar o estabilizar': 'Manual control: level or steady',
  NIVELAR: 'LEVEL',
  'Girar a la derecha': 'Turn right',
  'Apache: subir · A-10: acelerar': 'Apache: climb · A-10: throttle up',
  'Apache: bajar · A-10: frenar': 'Apache: descend · A-10: throttle down',
  'Apache: desplazarse a la izquierda · F-14: tonel a la izquierda': 'Apache: strafe left · F-14: barrel roll left',
  'Apache: desplazarse a la derecha · F-14: tonel a la derecha': 'Apache: strafe right · F-14: barrel roll right',
  Disparar: 'Fire',
  'Siguiente arma (Mayús: anterior)': 'Next weapon (Shift: previous)',
  Cañón: 'Cannon',
  'Arma 1 del soporte': 'Pylon weapon 1',
  'Arma 2 del soporte': 'Pylon weapon 2',
  'Arma 3 del soporte': 'Pylon weapon 3',
  Bengalas: 'Flares',
  'Cambiar de cámara': 'Switch camera',
  'Zoom de la cámara': 'Camera zoom',
  'Cámara térmica (FLIR)': 'Thermal camera (FLIR)',
  'Zoom del minimapa': 'Minimap zoom',
  'Objetivos y mapa': 'Objectives and map',
  'En la base: cambiar de aeronave': 'At base: switch aircraft',
  'Pausa y menú': 'Pause and menu',
  'Flechas · AvPág / RePág': 'Arrows · PgDn / PgUp',
  'Alternativas a avanzar/girar y subir/bajar': 'Alternatives for forward/turn and climb/descend',
  '+ − · rueda': '+ − · wheel',
  'Clic en el mapa ({k})': 'Click on the map ({k})',
  'Objetivo preferente': 'Priority target',
  Mando: 'Gamepad',
  'Sticks vuelo · RT fuego · LB RB arma · A bengalas · B cambio · Y cámara · Start pausa':
    'Sticks fly · RT fire · LB RB weapon · A flares · B switch aircraft · Y camera · Start pause',
  // ventana del mapa
  CÁMARA: 'CAMERA',
  CENITAL: 'TOP-DOWN',
  ORIENTADA: 'HEADING-UP',
  PERSECUCIÓN: 'CHASE',
  BLANCO: 'WHITE',
  NEGRO: 'BLACK',
  SEGUIR: 'CONTINUE',
  // ---- avisos (tramos entre « · »)
  'BLACK HAWK DERRIBADO': 'BLACK HAWK DOWN',
  'NUEVO BLACK HAWK EN LA BASE': 'NEW BLACK HAWK AT BASE',
  'ZONA DESPEJADA': 'LZ CLEAR',
  'EL BLACK HAWK DESPEGA': 'BLACK HAWK LAUNCHING',
  'ZONA CALIENTE': 'HOT LZ',
  'EL BLACK HAWK ESPERA': 'BLACK HAWK HOLDING',
  '¡ZONA CALIENTE! EL BLACK HAWK DESPEGA': 'HOT LZ! BLACK HAWK LIFTING OFF',
  'BLACK HAWK EN CAMINO': 'BLACK HAWK INBOUND',
  ESCÓLTALO: 'ESCORT IT',
  'BLACK HAWK EN ESPERA': 'BLACK HAWK HOLDING',
  'DESPEJA LA ZONA': 'CLEAR THE LZ',
  'BLACK HAWK ATERRIZANDO': 'BLACK HAWK LANDING',
  CÚBRELO: 'COVER IT',
  'EMBARCANDO REHENES': 'LOADING HOSTAGES',
  'CUBRE AL BLACK HAWK': 'COVER THE BLACK HAWK',
  'ESCÓLTALO A LA BASE': 'ESCORT IT TO BASE',
  'DESPEJA LOS COMPLEJOS': 'CLEAR THE COMPOUNDS',
  'UN BLACK HAWK IRÁ A POR LOS REHENES': 'A BLACK HAWK WILL PICK UP THE HOSTAGES',
  '¡DAÑOS EN UN PUEBLO!': 'DAMAGE TO A TOWN!',
  'NO ES UN OBJETIVO': 'NOT A TARGET',
  'CALIDAD REDUCIDA': 'QUALITY REDUCED',
  '¡MOTOR PARADO! AUTORROTACIÓN': 'ENGINE OUT! AUTOROTATION',
  'POSA EL APACHE DESPACIO': 'SET THE APACHE DOWN GENTLY',
  'ATERRIZAJE DE EMERGENCIA': 'EMERGENCY LANDING',
  'TRIPULACIÓN A SALVO': 'CREW SAFE',
  'LOS REFUERZOS HAN DESEMBARCADO': 'ENEMY REINFORCEMENTS HAVE DISMOUNTED',
  'REFUERZOS ENEMIGOS EN CAMINO': 'ENEMY REINFORCEMENTS INBOUND',
  'INTERCEPTA EL CAMIÓN': 'INTERCEPT THE TRUCK',
  '¡CONTRAATAQUE! BLINDADOS AVANZAN HACIA LA BASE': 'COUNTERATTACK! ARMOR ADVANCING ON THE BASE',
  'CÁMARA CENITAL': 'TOP-DOWN CAMERA',
  'CÁMARA CENITAL ORIENTADA': 'HEADING-UP CAMERA',
  'CÁMARA DE PERSECUCIÓN': 'CHASE CAMERA',
  'SALIDA DE PISTA': 'RAN OFF THE RUNWAY',
  'BLANCO CALIENTE': 'WHITE HOT',
  'NEGRO CALIENTE': 'BLACK HOT',
  DERRIBADO: 'SHOT DOWN',
  '¡MISIL!': 'MISSILE!',
  'SIN BENGALAS': 'NO FLARES',
  ESQUIVA: 'EVADE',
  '¡BLACK HAWK BAJO FUEGO!': 'BLACK HAWK UNDER FIRE!',
  'FUERA DE ZONA': 'OUT OF BOUNDS',
  VIRANDO: 'TURNING BACK',
  'EN PISTA': 'ON THE RUNWAY',
  RODANDO: 'ROLLING',
  'DEMASIADO RÁPIDO': 'TOO FAST',
  AUTORROTACIÓN: 'AUTOROTATION',
  'POSA EL APACHE DESPACIO EN LLANO': 'SET IT DOWN GENTLY ON FLAT GROUND',
  'BLINDAJE CRÍTICO': 'ARMOR CRITICAL',
  'MOTOR DAÑADO': 'ENGINE DAMAGED',
  'VUELVE A LA BASE': 'RETURN TO BASE',
  'MENOS POTENCIA': 'REDUCED POWER',
  'AMENAZA ANTIAÉREA': 'AA THREAT',
  'BASE BAJO ATAQUE': 'BASE UNDER ATTACK',
  'DEFENSA DE LA BASE: ¡MISIL FUERA!': 'BASE DEFENSE: MISSILE AWAY!',
  'NO SE PUEDE REARMAR': 'CANNOT REARM',
  REARMANDO: 'REARMING',
  'EN BASE': 'AT BASE',
  'SIN MUNICIÓN': 'OUT OF AMMO',
  'SIN OBJETIVO PREFERENTE': 'NO PRIORITY TARGET',
  'OBJETIVO PREFERENTE DESTRUIDO': 'PRIORITY TARGET DESTROYED',
  'REHÉN ABATIDO': 'HOSTAGE KILLED',
  '¡VEHÍCULO CIVIL DESTRUIDO!': 'CIVILIAN VEHICLE DESTROYED!',
  'RADAR DESTRUIDO': 'RADAR DESTROYED',
  'ANTIAÉREOS SIN GUÍA': 'AA GUNS LOST GUIDANCE',
  'MANDO CONECTADO': 'GAMEPAD CONNECTED',
  'TORMENTA DE ARENA': 'SANDSTORM',
  'TORMENTA TROPICAL': 'TROPICAL STORM',
  VENTISCA: 'BLIZZARD',
  '¡Misil, misil! Bengalas': 'Missile, missile! Flares',
};
// los mismos, en mayúsculas (los nombres de misión y de grupo salen así en los avisos)
const EN_UP = Object.fromEntries(Object.entries(EN).map(([k, v]) => [k.toUpperCase(), v.toUpperCase()]));
const DIR_EN = { N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SO: 'SW', O: 'W', NO: 'NW' };
const EN_PATTERNS = [
  [/^(\d+) REHENES PERDIDOS$/, '$1 HOSTAGES LOST'],
  [/^(\d+) REHENES A BORDO$/, '$1 HOSTAGES ABOARD'],
  [/^(\d+) REHENES A SALVO$/, '$1 HOSTAGES RESCUED'],
  [/^BLACK HAWK CON (\d+) REHENES$/, 'BLACK HAWK WITH $1 HOSTAGES'],
  [/^BLINDAJE (\d+)%$/, 'ARMOR $1%'],
  [/^(\S+) BENGALAS$/, '$1 FLARES'],
  [/^(\S+) ACELERA$/, '$1 THROTTLE UP'],
  [/^(\S+) DESPEGA$/, '$1 TAKE OFF'],
  [/^DESPEGUE A (\d+) km\/h$/, 'ROTATE AT $1 km/h'],
  [/^ATERRIZA A MENOS DE (\d+) km\/h \((\S+)\)$/, 'LAND BELOW $1 km/h ($2)'],
  [/^(\S+) CAMBIA A (.+)$/, '$1 SWITCHES TO $2'],
  [/^(\S+) CAMBIA$/, '$1 TO SWITCH'],
  [/^SIN (.+)$/, (_, w) => 'NO ' + trSeg(w)],
  [/^FASE (\d+)$/, 'PHASE $1'],
  [/^FASE (\d+) CUMPLIDA$/, 'PHASE $1 COMPLETE'],
  [/^RECOMENDADO EL (.+)$/, '$1 RECOMMENDED'],
  [/^RECOMENDADO: RELEVO DEL (.+) EN LA BASE \((\S+)\)$/, 'RECOMMENDED: SWITCH TO THE $1 AT BASE ($2)'],
  [/^RELEVO EN (.+)$/, 'NOW FLYING THE $1'],
  [/^PREFERENTE: (.+)$/, (_, g) => 'PRIORITY: ' + trSeg(g)],
  [/^RUMBO (\d+)°$/, 'HEADING $1°'],
  [/^VIENTO DEL (\S+) (\d+) m\/s$/, (_, d, v) => `WIND FROM THE ${DIR_EN[d] ?? d} ${v} m/s`],
];
function trSeg(s) {
  if (EN[s] !== undefined) return EN[s];
  if (EN_UP[s] !== undefined) return EN_UP[s];
  for (const [re, to] of EN_PATTERNS) if (re.test(s)) return s.replace(re, to);
  return s;
}
// texto de la interfaz (clave exacta), con {variables}
function tr(s, vars) {
  let o = isEN() ? (EN[s] ?? EN_UP[s] ?? s) : s;
  if (vars) o = o.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return o;
}
// aviso entero (toast, radio): si no está tal cual, por tramos « · »
function trMsg(s) {
  if (!isEN() || !s) return s;
  return EN[s] ?? EN_UP[s] ?? s.split(' · ').map(trSeg).join(' · ');
}
// textos fijos del HTML
function applyLang() {
  document.documentElement.lang = settings.lang;
  const set = (sel, es) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = tr(es);
  };
  set('.tag', 'ATAQUE AÉREO ARCADE');
  set('.menu-hint', '↑ ↓ elegir · ← → ajustar · Enter aceptar · Esc volver');
  set('#touch .fire', 'FUEGO');
}
