// APACHE · A-10 — Menús: principal, pausa, opciones, fichas y fin de misión
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MENÚS: PRINCIPAL, PAUSA, FIN DE MISIÓN
// → requirements.md §16 Menús y opciones · §9.6 Valoración y progreso
const AIRCRAFT_INFO = {
  apache: {
    name: 'AH-64 APACHE',
    short: 'APACHE',
    desc: 'Helicóptero de ataque. Vuelo estacionario, cañón de 30 mm, Hydra, Hellfire y racimo. Escolta al Black Hawk en los rescates.',
  },
  f14: {
    name: 'F-14 TOMCAT',
    short: 'F-14',
    desc: 'Caza embarcado de ala variable. Combate aéreo: cañón M61, Sidewinder, Sparrow y Phoenix contra cazas Sukhoi.',
  },
  a10: {
    name: 'A-10 THUNDERBOLT II',
    short: 'A-10',
    desc: 'Avión de apoyo cercano. Rápido y blindado, cañón GAU-8, Maverick y bombas. Solo aterriza en la pista.',
  },
  m1a1: {
    name: 'M1A1 ABRAMS',
    short: 'M1A1',
    desc: 'Carro de combate. Muy blindado de frente, cañón de 120 mm (perforante y de carga hueca), ametralladoras y humo. Sale del parque de blindados.',
  },
  m2: {
    name: 'M2 BRADLEY',
    short: 'M2',
    desc: 'Vehículo de combate de infantería. Más ágil y menos blindado: cañón Bushmaster de 25 mm (también contra helicópteros), TOW parado y humo.',
  },
};
// aeronaves de una misión: todas, en cualquiera (en la propia misión se cambia con T en cualquier momento).
// Primero las de sus fases en orden o la que recomienda (aircraft), que es la que sale elegida en la ficha
const aircraftOf = m => [
  ...new Set([
    ...(m.phases ?? []).map(p => p.aircraft).filter(Boolean),
    ...(m.aircraft ?? []),
    'apache',
    'a10',
    'f14',
    ...GROUND_TYPES,
  ]),
];
// cada despegue trae un despliegue nuevo, salvo que la ficha ya haya fijado uno (seed)
// pref: sitio del objetivo preferente elegido en la ficha (opcional)
const startMission = (id, a = AIRCRAFT, seed = (Math.random() * 2 ** 31) | 0, pref = null) => {
  location.hash = `m=${id}&a=${a}&s=${seed}${pref !== null ? `&p=${pref}` : ''}`;
  location.reload();
};
const toTitle = () => {
  history.replaceState(null, '', location.pathname + location.search);
  location.reload();
};
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// teclas que no se reasignan (debajo de las columnas de la página TECLADO)
const keysFixed = () =>
  `<table class="keys fixed">${[
    ['Esc', 'Pausa y menú'],
    [tr('Flechas · AvPág / RePág'), 'Alternativas a avanzar/girar y subir/bajar'],
    [tr('+ − · rueda'), 'Zoom de la cámara'],
    [tr('Clic en el mapa ({k})', { k: keyLabel('obj') }), 'Objetivo preferente'],
    [tr('Mando'), 'Sticks vuelo · RT fuego · LB RB arma · A bengalas · B cambio · Y cámara · Start pausa'],
  ]
    .map(([k, v]) => `<tr><td>${k}</td><td>${tr(v)}</td></tr>`)
    .join('')}</table>`;
// → requirements.md §16 Menús y opciones
// Ayuda por secciones: el índice (página «help») agrupa los temas en columnas y cada tema abre su propia
// página («helpSec»). Cada tema: [título ES, título EN, texto ES, texto EN, solo con teclado].
const HELP = () =>
  [
    [
      'MISIONES',
      'MISSIONS',
      [
        [
          'Misión',
          'Mission',
          `Cumple los objetivos <b>principales</b> para completarla; los <b>secundarios</b> suman. Pulsa <b>${keyLabel('obj')}</b> para verlos en el mapa (el juego se pausa; Esc u ${keyLabel('obj')} para volver). Con tu fuerza (misiones y entrenamientos) el mapa es la <b>vista de mando</b>, en pausa y con el panel <b>MISIÓN</b> (objetivos y ajustes de vuelo) abierto; desde ella mandas el apoyo. En el vuelo libre es el campo de batalla en 3D: <b>WASD</b> o arrastrar lo recorren, la rueda (pellizcar) acerca, <b>Q</b> y <b>E</b> lo giran y un clic en un enemigo lo marca como <b>objetivo preferente</b>.`,
          `Complete the <b>primary</b> objectives to finish it; <b>secondary</b> ones add to your rating. Press <b>${keyLabel('obj')}</b> to see them on the map (the game pauses; Esc or ${keyLabel('obj')} to go back). With your force (missions and training) the map is the <b>command view</b>, paused and with the <b>MISSION</b> panel (objectives and flight settings) open; from there you send support. In free flight it is the battlefield in 3D: <b>WASD</b> or dragging move around, the wheel (pinch) zooms, <b>Q</b> and <b>E</b> rotate it and clicking an enemy marks it as the <b>priority target</b>.`,
          false,
        ],
        [
          'Misiones',
          'Missions',
          `Todas en tres fases, cada una con una aeronave recomendada: el F-14 derriba los cazas; el A-10 limpia el terreno (SAM, radar, antiaéreos y blindados); el Apache apoya a las tropas propias (aro verde) hasta la base enemiga, que toman, o hasta los rehenes, que saca el Black Hawk. Puedes hacerlo todo con una sola o cambiar de aeronave en cualquier momento (${keyLabel('swap')}): la que dejas vuelve sola a la base, donde se repara y rearma.`,
          `All in three phases, each with a recommended aircraft: the F-14 shoots down the fighters; the A-10 clears the ground (SAMs, radar, AA guns and armor); the Apache supports your own troops (green ring) up to the enemy base, which they take, or up to the hostages, whom the Black Hawk picks up. You can do it all with one aircraft or switch at any time (${keyLabel('swap')}): the one you leave flies back to base by itself, where it is repaired and rearmed.`,
          false,
        ],
        [
          'Relevo de aeronave',
          'Switching aircraft',
          `En cualquier misión, <b>${keyLabel('swap')}</b> abre un menú para elegir aeronave (F-14, A-10 o Apache) y seguir la misión: suena el aviso por radio, la pantalla funde a negro y apareces con la elegida. La que dejas vuelve sola a la base, salvo que ya esté posada en ella.`,
          `In any mission, <b>${keyLabel('swap')}</b> opens a menu to choose an aircraft (F-14, A-10 or Apache) and carry on: the radio call plays, the screen fades to black and you continue with the chosen one. The one you leave flies back to base by itself, unless it is already parked there.`,
          false,
        ],
        [
          'Base',
          'Base',
          `Al sur, amurallada y fuera del alcance enemigo. Posa el Apache en el helipuerto, o aterriza el A-10 en la pista y detente, para <b>rearmar y reparar</b>. El A-10 despega y aterriza siempre en la pista. Para aterrizar baja el <b>tren</b> (G; en táctil baja solo): sin él no se toma tierra y, en la aproximación, suena la bocina de «¡TREN ARRIBA!». Tras despegar, súbelo: abajo frena el avión. Tras rearmarse, los aviones se colocan en la cabecera para volver a despegar. La defienden dos lanzadores SAM y cuatro antiaéreos propios que derriban cazas y helicópteros enemigos; los cazas no se atreven a entrar en su paraguas (unos 850 m), así que es tu refugio en apuros.`,
          `To the south, walled and out of enemy range. Set the Apache down on the helipad, or land the A-10 on the runway and stop, to <b>rearm and repair</b>. The A-10 always takes off and lands on the runway. To land, lower the <b>gear</b> (G; on touch it lowers by itself): without it you can't touch down and, on approach, the «GEAR UP!» horn sounds. After takeoff, raise it: down, it slows the plane. Once rearmed, planes are placed at the runway threshold to take off again. Two friendly SAM launchers and four AA guns defend it and shoot down enemy fighters and helicopters; fighters won't enter their umbrella (about 850 m), so it's your refuge when in trouble.`,
          false,
        ],
        [
          'Pacífico',
          'Pacific',
          `En el Pacífico la base es un <b>portaaviones</b>: los aviones despegan y aterrizan en la cubierta, a 9 m sobre el mar (si te quedas corto, chocas con el casco), y el Apache se posa en el helipuerto de popa. Tres <b>lanchas de desembarco</b> llevan tanques e infantería propios (aro verde) a la playa; el enemigo les dispara y ellos responden. Cúbrelas y apóyalas luego hasta que tomen el <b>puesto de mando</b>. Si hunden una lancha o caen todas las tropas, salen más del portaaviones.`,
          `In the Pacific the base is an <b>aircraft carrier</b>: planes take off and land on the deck, 9 m above the sea (come in short and you hit the hull), and the Apache sets down on the aft helipad. Three <b>landing craft</b> carry friendly tanks and infantry (green ring) to the beach; the enemy fires at them and they fire back. Cover them, then support them until they take the <b>command post</b>. If a landing craft is sunk or all the troops fall, more leave the carrier.`,
          false,
        ],
        [
          'Rehenes',
          'Hostages',
          `Los recoge un <b>Black Hawk</b> aliado. Elimina a los enemigos armados cerca de un grupo de rehenes: el UH-60 despegará, aterrizará junto a ellos y volverá a la base. Escóltalo: si la zona se calienta espera, y si lo derriban se pierden los rehenes a bordo. Cuidado con el fuego amigo.`,
          `An allied <b>Black Hawk</b> picks them up. Take out the armed enemies near a group of hostages: the UH-60 will take off, land next to them and fly back to base. Escort it: if the zone gets hot it holds, and if it is shot down the hostages aboard are lost. Watch out for friendly fire.`,
          false,
        ],
        [
          'Apoyo conjunto',
          'Joint support',
          `Todas las misiones son conjuntas: si pilotas el <b>Apache</b> te apoya un <b>A-10</b> y, si pilotas el <b>A-10</b>, un <b>Apache</b>. Además, si aparecen cazas <b>Sukhoi</b> o <b>helicópteros</b> enemigos, sale un <b>F-14</b> a por ellos, y se vuelve cuando el cielo queda despejado. Pilotando el F-14 no hay apoyo. En <b>difícil</b>, las otras dos están siempre en el aire, pilotes la que pilotes (también el F-14): el F-14 da protección aérea, el A-10 limpia el terreno y el Apache apoya a las tropas; cuando una vuelve a rearmarse, sale otra a relevarla. El apoyo despega de la base cuando estás en el aire y no te sigue: el A-10 y el Apache eligen sus propios objetivos por todo el frente, sin ir los dos a por el mismo, y dan preferencia a lo que amenaza a las tropas; el A-10 empieza por tanques, SAM y antiaéreos; el Apache, por helicópteros e infantería. El F-14 cubre la zona en que estás. Si marcas un <b>objetivo preferente</b> (mapa de la tecla <b>${keyLabel('obj')}</b>), va antes a por él, si puede atacarlo. Cada aeronave lleva 4 misiles: al gastarlos, o pasado un rato, vuelve a la base a rearmarse y sale otra vez. Con <b>${keyLabel('swap')}</b> puedes tomar los mandos de cualquiera de ellas donde esté. Es aparte de la pareja. El apoyo, la pareja y tus unidades se <b>reparten los blancos</b> y responden a las <b>peticiones de apoyo</b>: si te dan o disparan a las tropas, la más cercana va a por quien dispara. Bajo fuego, las tropas avanzan por turnos, unas cubriendo a otras. Rombo azul «APOYO» en pantalla, punto azul en el minimapa.`,
          `Every mission is a joint one: fly the <b>Apache</b> and an <b>A-10</b> supports you; fly the <b>A-10</b> and an <b>Apache</b> does. Also, if enemy <b>Sukhoi</b> fighters or <b>helicopters</b> show up, an <b>F-14</b> takes off to go after them, and heads back once the sky is clear. When you fly the F-14 there is no support. On <b>hard</b>, the other two are always in the air whichever you fly (the F-14 included): the F-14 provides air cover, the A-10 clears the ground and the Apache supports the troops; when one goes back to rearm, another comes out to relieve it. Support takes off from base once you are airborne and does not follow you: the A-10 and the Apache pick their own targets all along the front, never both the same one, favoring whatever threatens the troops; the A-10 starts with tanks, SAMs and AA guns; the Apache, with helicopters and infantry. The F-14 covers the area you are in. If you mark a <b>priority target</b> (map on the <b>${keyLabel('obj')}</b> key), it goes for that first, if it can attack it. Each aircraft carries 4 missiles: once they are gone, or after a while, it flies back to base to rearm and comes out again. With <b>${keyLabel('swap')}</b> you can take the controls of any of them wherever it is. Support is separate from the wingman. Support, wingman and your units <b>share out targets</b> and answer <b>calls for support</b>: if you are hit or the troops come under fire, the nearest one goes after the shooter. Under fire, the troops advance in turns, some covering the others. Blue “SUPPORT” diamond on screen, blue dot on the minimap.`,
          false,
        ],
        [
          'Modo Mando',
          'Command mode',
          `En todas las misiones y entrenamientos tienes a tu mando una fuerza: 3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14 (una de ellas es la tuya). Esperan en la base hasta que les das una orden en la <b>vista de mando</b>: <b>${keyLabel('cmd')}</b> o <b>${keyLabel('obj')}</b> (en pausa, con la misión). Todo el cuadro de mando va también con el teclado (cada botón lleva su tecla). <b>AYUDA</b> (H) explica cada acción con ejemplos y lanza el <b>tutorial guiado</b>. Es el campo de batalla en 3D, en vivo y desde arriba, como en un juego de estrategia: <b>WASD</b> o el botón derecho mueven la vista (en táctil, un dedo), la rueda o RePág/AvPág acercan (pellizcar), <b>Q</b> y <b>E</b> la giran, <b>R</b> y <b>V</b> la inclinan (al alejarte se pone más cenital), <b>F</b> la centra y el minimapa la lleva a otro sitio; <b>Tab</b> pliega la consola para ver el campo a pantalla completa; Espacio pausa. Cada orden lleva su tecla en la esquina del botón (ATACAR T, IR I, ZONA Z, MANTENER M, BASE B…). Elige unidades con clic en su ficha o su marca (Mayús: añadir), arrastrando un recuadro o con el nombre del tipo (1–5: todas las de ese tipo). Luego, clic derecho (en táctil, toca): en un enemigo, <b>ATACAR</b> su complejo; en una unidad propia, <b>ESCOLTAR</b> (los aviones, <b>CUBRIR</b>); en el terreno, <b>IR AHÍ</b> y quedarse (varias, en formación, sin amontonarse; con <b>ZONA</b>, defender la zona; arrastrando desde el centro, con el radio que marques). Al revés también: <b>clic en un enemigo</b> lo elige como <b>objetivo</b> y propone quién va (una de cada tipo que sirve para él); ajusta cuántas de cada tipo con <b>+</b> y <b>−</b> (o con sus fichas) y pulsa <b>ENVIAR</b> (Intro). Las <b>tareas</b> (SAM, RADAR, BLINDADOS, CAZAS…) les encargan todos los blancos de esos tipos: por ejemplo, el F-14 con CAZAS y HELICÓPTEROS cubre todo el espacio aéreo. Así puedes mandar 2 M1A1 y 3 M2 con un Apache a un objetivo, un A-10 y un Apache juntos al rescate, o el F-14 a cubrir a una unidad. Un <b>doble clic</b> en una marca (o TOMAR EL MANDO) te pone a sus mandos y la que dejas sigue con su orden. Cada unidad tiene blindaje, misiles y, las aeronaves, combustible: si le faltan o la dañan mucho, vuelve sola a rearmarse y luego sigue con su orden. Derribadas o destruidas, están de nuevo en la base al cabo de 60 s. En el menú principal, <b>MODO MANDO</b> empieza cualquier misión ya en la vista de mando y tiene un <b>entrenamiento de mando</b>: un tutorial guiado paso a paso que comprueba cada acción (con SALTAR) y luego oleadas sin fin.`,
          `In every mission and training you command a force: 3 M1A1, 3 M2, 2 Apache, 2 A-10 and 2 F-14 (one of them is yours). They wait at base until you give them an order in the <b>command view</b>: <b>${keyLabel('cmd')}</b> or <b>${keyLabel('obj')}</b> (paused, with the mission). The whole command console also works from the keyboard (each button shows its key). <b>HELP</b> (H) explains every action with examples and starts the <b>guided tutorial</b>. It is the live 3D battlefield seen from above, like a strategy game: <b>WASD</b> or the right button move the view (touch: one finger), the wheel or PgUp/PgDn zoom (pinch), <b>Q</b> and <b>E</b> rotate it, <b>R</b> and <b>V</b> tilt it (zoomed out it turns more top-down), <b>F</b> centers it and the minimap jumps elsewhere; <b>Tab</b> folds the console to see the field full screen; Space pauses. Each order shows its key in the corner of its button (ATTACK T, GO I, ZONE Z, HOLD M, BASE B…). Pick units by clicking their card or marker (Shift: add), dragging a box or with the type name (1–5: every unit of that type). Then right-click (touch: tap): an enemy, <b>ATTACK</b> its site; a friendly unit, <b>ESCORT</b> (jets: <b>COVER</b>); the ground, <b>GO THERE</b> and hold (several spread out in formation instead of piling up; with <b>ZONE</b>, defend the area; dragging from the center, with the radius you mark). It works the other way round too: <b>click an enemy</b> to pick it as the <b>target</b> and get a suggested group (one of each type suited to it); set how many of each type go with <b>+</b> and <b>−</b> (or with their cards) and press <b>SEND</b> (Enter). <b>Tasks</b> (SAM, RADAR, ARMOR, FIGHTERS…) give them every target of those types: e.g. the F-14 with FIGHTERS and HELICOPTERS covers the whole airspace. So you can send 2 M1A1 and 3 M2 with an Apache to an objective, an A-10 and an Apache together to a rescue, or the F-14 to cover a unit. <b>Double-click</b> a marker (or TAKE CONTROL) to take its controls; the one you leave keeps its order. Each unit has armor, missiles and, aircraft, fuel: when short or badly damaged it goes back to rearm and then resumes its order. Shot down or destroyed, they are back at base after 60 s. On the main menu, <b>COMMAND MODE</b> starts any mission already in the command view and has a <b>command training</b>: a step-by-step guided tutorial that checks each action (with SKIP), then endless waves.`,
          false,
        ],
        [
          'Pareja',
          'Wingman',
          `En la ficha de la misión, PAREJA: que te acompañe otra aeronave de tu tipo (vuela en formación y ataca lo que tengas cerca) o ser el punto de un líder que va a por los objetivos de la fase. Rombo azul en pantalla, punto azul en el minimapa.`,
          `In the mission briefing, WINGMAN: have another aircraft of your type fly with you (it holds formation and attacks what is near you) or be the wingman of a lead who goes after the phase's objectives. Blue diamond on screen, blue dot on the minimap.`,
          false,
        ],
        [
          'Civiles',
          'Civilians',
          `Los pueblos están evacuados y no son objetivo: hacer estallar munición dentro de uno te quita la estrella de misión limpia.`,
          `Towns are evacuated and are not targets: setting off ordnance inside one costs you the clean-mission star.`,
          false,
        ],
        [
          'Dificultad',
          'Difficulty',
          `La <b>dificultad</b> se elige en Opciones. Cuanto más alta, más daño, puntería y alcance enemigos, menos eficaces las bengalas y más refuerzos y eventos; en normal y difícil las unidades atacadas reciben apoyo de las cercanas. En <b>difícil</b> te apoyan siempre las otras dos aeronaves y tienes 3 vidas: al perderlas, la misión fracasa. Las misiones cumplidas guardan el mejor tiempo. En la ficha de la misión, un clic en el mapa elige el objetivo preferente antes de despegar.`,
          `Set the <b>difficulty</b> in Options. The higher it is, the harder enemies hit, the better they aim and the farther they see, the less flares work and the more reinforcements and events there are; on normal and hard, units under attack get support from nearby ones. On <b>hard</b> the other two aircraft always support you and you have 3 lives: lose them all and the mission fails. Completed missions keep your best time. In the mission briefing, click on the map to pick a priority target before taking off.`,
          false,
        ],
        [
          'Entrenamiento',
          'Training',
          `Menú › ENTRENAMIENTO: aparece un blanco y, al destruirlo, otro; no se acaba (se sale desde la pausa). En vuelo, <b>I</b> abre sus opciones, que se aplican al momento: <b>dificultad</b>, <b>bandidos</b> a la vez con el F-14 (uno o dos), <b>actitud</b> del enemigo (agresiva, o pasiva: no dispara), <b>defensa de la base</b> (sí o no) y <b>pareja</b> (no; en defensa: solo ataca lo que se te acerca; activa: va a por el objetivo preferente), tipo de <b>caza</b> (con el F-14, también el <b>inicio</b>: de frente, a su cola o a tu cola, y el <b>aviso de maniobras</b> del caza) o de <b>blancos</b>, <b>tamaño</b> del grupo, <b>distancia</b> de aparición y <b>munición</b> o <b>blindaje</b> infinitos. El <b>marcador</b> (blancos, precisión y tiempo medio por blanco) se ve en ese menú y se pone a cero allí.`,
          `Menu › TRAINING: a target appears and, once destroyed, another; it never ends (leave from the pause menu). In flight, <b>I</b> opens its options, applied at once: <b>difficulty</b>, <b>bandits</b> at a time with the F-14 (one or two), enemy <b>attitude</b> (aggressive, or passive: it does not fire), <b>base defense</b> (on or off) and <b>wingman</b> (off; defensive: only attacks what comes near you; active: goes after the priority target), <b>fighter</b> type (with the F-14, also the <b>start</b>: head-on, on its tail or on your tail, and the fighter <b>maneuver callouts</b>) or <b>target</b> type, group <b>size</b>, spawn <b>distance</b> and infinite <b>ammo</b> or <b>armor</b>. The <b>scoreboard</b> (targets, accuracy and average time per target) is shown in that menu and reset there.`,
          false,
        ],
        [
          'Mech (beta)',
          'Mech (beta)',
          `En pruebas. Menú › OPCIONES › <b>MECH (BETA)</b>: SÍ, y en el ENTRENAMIENTO (al empezarlo) <b>T</b> (en táctil, el botón MECH) transforma tu unidad en 2,4 s (entretanto no se dispara). En los blindados, las cadenas giran y son las piernas, la torreta sube y es el torso (Q/E lo giran) con la cabina encima, el cañón pasa al brazo derecho y la ametralladora al izquierdo; el M1A1 abre lanzamisiles en los hombros (el HEAT pasa a ser una salva LRM ×6) y el M2 lleva el TOW al hombro (se lanza andando). Más lentos, giran parados, pasan por encima de obstáculos bajos y vadean el río, pero se les ve y se les da antes. En las aeronaves, las piezas del aparato se recolocan: el fuselaje se pone de pie y es el torso, con la cabina en el pecho; alas, derivas o estabilizadores son los brazos y los lanzadores, los antebrazos; motores o cajones, las piernas; rotor, cola y alas van a la espalda. El cañón dispara desde la mano derecha y los cohetes y misiles, desde el antebrazo izquierdo; paran en el aire como el Apache, se posan y caminan, y no se estrellan: pasan entre los árboles y se paran ante los edificios. En mech, <b>W/S</b> andan, <b>A/D</b> giran las piernas, <b>Q/E</b> dan pasos de lado y <b>R/F</b> suben y bajan; las <b>flechas</b> apuntan: ←/→ giran el torso (hasta 86° a cada lado, sin mover las piernas; la cámara lo sigue) y ↑/↓ suben o bajan los brazos, y <b>L</b> pone el torso al frente. La mira (cuatro esquinas, roja con un blanco) mide la distancia: el cañón dispara allí con la caída compensada, los cohetes van al mismo punto, Hellfire, Maverick y misiles fijan el blanco más cercano a la mira, y el racimo y las MK-82 se lanzan en parábola y caen sobre ella (hasta 350 m). Para volver a avión, gana altura (12 m).`,
          `Experimental. Menu › OPTIONS › <b>MECH (BETA)</b>: YES, and in TRAINING (from its start) <b>T</b> (on touch, the MECH button) transforms your unit in 2.4 s (no firing meanwhile). On armor, the tracks swing round into legs, the turret rises as the torso (Q/E twist it) with the cockpit on top, the gun moves to the right arm and the machine gun to the left; the M1A1 opens shoulder launchers (HEAT becomes an LRM ×6 salvo) and the M2 carries the TOW on its shoulder (it fires on the move). Slower, they turn on the spot, step over low obstacles and wade the river, but are seen and hit sooner. On aircraft, the airframe's own parts rearrange: the fuselage stands up as the torso, cockpit in the chest; wings, fins or stabilizers become the arms and the launchers the forearms; engines or side bays, the legs; rotor, tail and wings go on the back. The gun fires from the right hand and rockets and missiles from the left forearm; they hover like the Apache, land and walk, and never crash: they pass through trees and stop at buildings. As a mech, <b>W/S</b> walk, <b>A/D</b> turn the legs, <b>Q/E</b> sidestep and <b>R/F</b> climb and descend; the <b>arrow keys</b> aim: ←/→ twist the torso (up to 86° each way, legs stay put; the camera follows it) and ↑/↓ raise or lower the arms, and <b>L</b> brings the torso back to the front. The sight (four corners, red with a target in it) measures range: the gun fires there with drop compensated, rockets go to the same point, Hellfire, Maverick and missiles lock the target nearest the sight, and cluster bombs and MK-82s are lobbed and land on it (up to 350 m). To turn back into a plane, gain height (12 m).`,
          false,
        ],
      ],
    ],
    [
      'VUELO',
      'FLIGHT',
      [
        [
          'Control manual',
          'Manual control',
          `Por defecto las tres aeronaves se estabilizan solas al soltar las teclas. Con «Control manual» en Opciones, o mientras mantengas Mayús o tengas Bloq Mayús activo, lo que marcas se mantiene al soltar: en el A-10 y el F-14, el alabeo y la subida o bajada; en el Apache, el avance, el giro y la subida o bajada. Se corrige pulsando hacia el otro lado (pasa por el centro de seguido) y ${keyLabel('level')} lo nivela o estabiliza. Teclado numérico: mirar alrededor (8 delante, 2 atrás, 4 / 6 lados, 7 / 9 / 1 / 3 diagonales, 5 al suelo), con Bloq Num activo la vista se queda hasta volver al frente con 8; sin él, solo mientras mantienes la tecla.`,
          `By default all three aircraft settle by themselves when you let go of the keys. With “Manual control” on in Options, or while you hold Shift or have Caps Lock on, what you set is held when you let go: on the A-10 and F-14, bank and climb or descent; on the Apache, forward speed, turn and climb or descent. Correct by pressing the other way (it goes straight through center) and ${keyLabel('level')} levels or steadies it. Numeric keypad: look around (8 ahead, 2 behind, 4 / 6 sides, 7 / 9 / 1 / 3 diagonals, 5 down) with Num Lock on the view stays until you go back to the front with 8; with it off, only while you hold the key.`,
          true,
        ],
        [
          'Tonel',
          'Barrel roll',
          `Con el A-10 y el F-14, <b>${keyLabel('strafeL')}</b> y <b>${keyLabel('strafeR')}</b> hacen un tonel a la izquierda o a la derecha: una vuelta completa sobre su eje con un desplazamiento lateral. Mientras dura, las balas enemigas fallan más y, con bengalas en el aire, los misiles se van tras ellas. El A-10 lo hace algo más despacio. Con el Apache, esas teclas lo desplazan de lado.`,
          `With the A-10 and F-14, <b>${keyLabel('strafeL')}</b> and <b>${keyLabel('strafeR')}</b> roll left or right: a full turn around the long axis with a sideways slide. While it lasts enemy bullets miss more and, with flares in the air, missiles go after them. The A-10 rolls a bit slower. With the Apache, those keys sidestep.`,
          false,
        ],
        [
          'Cámara',
          'Camera',
          `${keyLabel('cam')} cambia de cámara: cenital con el norte arriba, cenital orientada al rumbo y persecución (detrás de la aeronave). ${keyLabel('zoom')}, + − o la rueda: zoom. En persecución, el <b>teclado numérico</b> mira alrededor (8 delante, 2 atrás, 4 / 6 lados, 7 / 9 / 1 / 3 diagonales, 5 al suelo): con <b>Bloq Num</b> activo la vista se queda hasta volver al frente con 8; sin él, solo mientras mantienes la tecla.`,
          `${keyLabel('cam')} switches camera: top-down with north up, top-down aligned with your heading, and chase (behind the aircraft). ${keyLabel('zoom')}, + − or the wheel: zoom. In chase view the <b>numeric keypad</b> looks around (8 ahead, 2 behind, 4 / 6 sides, 7 / 9 / 1 / 3 diagonals, 5 down): with <b>Num Lock</b> on the view stays until you go back to the front with 8; with it off, only while you hold the key.`,
          false,
        ],
        [
          'Colisiones',
          'Collisions',
          `Cualquier choque con un árbol, un edificio u otro obstáculo destruye la aeronave. El Apache puede posarse encima de un tejado, pero no sobre un árbol.`,
          `Any crash into a tree, a building or another obstacle destroys the aircraft. The Apache can set down on a roof, but not on a tree.`,
          false,
        ],
        [
          'Averías',
          'Damage',
          `El esquema de la aeronave del panel (el mismo del armamento) colorea sus zonas (cabina, fuselaje, alas, motores, cola y, en el Apache, el rotor), de verde a rojo, y su integridad. Con poca integridad el motor pierde potencia. Si el Apache se queda sin blindaje en el aire, entra en autorrotación: pósalo despacio en llano y la tripulación se salva. El <b>A-10</b> va blindado: balas y misiles le hacen un 40 % menos de daño. En la base se repara todo.`,
          `The aircraft diagram on the panel (the same as the weapons one) colors its zones (cockpit, fuselage, wings, engines, tail and, on the Apache, the rotor), from green to red, and its integrity. With little integrity left the engine loses power. If the Apache runs out of armor in the air, it autorotates: set it down gently on flat ground and the crew survives. The <b>A-10</b> is armored: bullets and missiles do 40 % less damage to it. Everything is repaired at base.`,
          false,
        ],
        [
          'Combustible',
          'Fuel',
          `El indicador COMB del panel muestra lo que queda: dura unos 9 minutos en el Apache, 8 en el A-10 y 6 en el F-14 a toda potencia (menos al ralentí; el postquemador gasta más). Por debajo del 25 % suena un aviso; por debajo del 10 % parpadea en rojo. Sin combustible el Apache entra en autorrotación y los aviones planean: llega a la pista con el tren abajo. En la base se reposta con el rearme.`,
          `The FUEL gauge on the panel shows what is left: about 9 minutes on the Apache, 8 on the A-10 and 6 on the F-14 at full power (less at idle; the afterburner burns more). Below 25 % a warning sounds; below 10 % it blinks red. Out of fuel, the Apache autorotates and the jets glide: reach the runway with the gear down. You refuel at base along with rearming.`,
          false,
        ],
        [
          'Energía y techo',
          'Energy and ceiling',
          'En los aviones, R/F mueven la palanca de gases (POT en el panel), que se queda donde la dejas; la velocidad es aparte: subir cuesta velocidad y picar la da con la misma palanca, y en un picado puedes pasar de la velocidad máxima. Virar cerrado (y el tonel) también frena: mete gas o pica para recuperar. El postquemador se enciende manteniendo R con la palanca a fondo. Despacio, el avión sube peor. Techo de vuelo: 120 m el Apache, 200 m el A-10 y 520 m el F-14.',
          'On the jets, R/F move the throttle (THR on the panel), which stays where you leave it; speed is separate: climbing costs speed and diving gives it at the same throttle, and in a dive you can exceed top speed. Hard turns (and barrel rolls) also bleed speed: add throttle or dive to get it back. The afterburner lights while you hold R at full throttle. When slow, the jet climbs less. Service ceiling: 120 m for the Apache, 200 m for the A-10 and 520 m for the F-14.',
          false,
        ],
        [
          'Blindados',
          'Armor',
          `El <b>M1A1 Abrams</b> y el <b>M2 Bradley</b> salen y se rearman (parados en el recuadro amarillo) en el parque de blindados, junto a la base (en el Pacífico, en la playa). ${keyLabel('fwd')}/${keyLabel('back')} avanzan, frenan y dan marcha atrás; ${keyLabel('left')}/${keyLabel('right')} giran el casco, también parados. ${keyLabel('strafeL')}/${keyLabel('strafeR')} giran la torreta, que no se mueve al girar el casco, y ${keyLabel('level')} la pone al frente. ${keyLabel('up')}/${keyLabel('down')} suben o bajan la mira (ver «Puntería de los blindados»). La persecución sigue a la torreta. No cruzan el río salvo por el puente ni el mar; los árboles los derriban al pasar, frenando. Las <b>rocas</b> son coberturas: detrás de una, ni tanques ni lanzacohetes te pueden disparar (y paran sus proyectiles), aunque tampoco tus disparos pasan por encima. Los <b>árboles</b> solo ocultan: uno suelto no te tapa, un bosque sí (los hay agrupados por el frente, junto a pistas de tierra que llevan a los complejos enemigos, protegidos con sacos terreros y búnkeres); las balas los atraviesan, y los blindados y las explosiones los tumban. Con el mando, el stick derecho mueve la torreta y el cañón; en táctil, la torreta sigue sola al blanco de la cámara.`,
          `The <b>M1A1 Abrams</b> and <b>M2 Bradley</b> start and rearm (stopped inside the yellow box) at the armor park, next to the base (on the beach in the Pacific). ${keyLabel('fwd')}/${keyLabel('back')} drive, brake and reverse; ${keyLabel('left')}/${keyLabel('right')} turn the hull, even when stopped. ${keyLabel('strafeL')}/${keyLabel('strafeR')} traverse the turret, which holds its heading when the hull turns, and ${keyLabel('level')} brings it to the front. ${keyLabel('up')}/${keyLabel('down')} raise or lower the sight (see “Armor gunnery”). The chase camera follows the turret. They cannot cross the river except over the bridge, nor the sea; trees are knocked down as they pass, slowing them. <b>Rocks</b> are cover: behind one, tanks and rocket launchers cannot fire at you (and it stops their rounds), though your shots won't pass over it either. <b>Trees</b> only conceal: a lone tree won't hide you, a wood will (there are woods along the front, next to dirt tracks leading to the enemy sites, which are protected with sandbags and bunkers); bullets go through them, and armor and explosions knock them down. With a gamepad, the right stick moves turret and gun; on touch, the turret follows the camera's target by itself.`,
          false,
        ],
      ],
    ],
    [
      'COMBATE',
      'COMBAT',
      [
        [
          'Mira del Apache (TADS)',
          'Apache sight (TADS)',
          `En el Apache, <b>${keyLabel('sight')}</b> abre la mira del tirador: la cámara del morro con aumento ×3, ×6 o ×12 (${keyLabel('zoom')}, + − o la rueda). El helicóptero se queda en estacionario: ${keyLabel('fwd')}/${keyLabel('back')} suben o bajan la mira y ${keyLabel('left')}/${keyLabel('right')} la giran (Mayús, más fino); ${keyLabel('strafeL')}/${keyLabel('strafeR')} y ${keyLabel('up')}/${keyLabel('down')} siguen moviéndolo. El láser mide solo la distancia y el cañón apunta al centro con la caída compensada y la ráfaga más agrupada; el Hellfire fija el blanco del centro. ${keyLabel('sight')} otra vez para salir.`,
          `On the Apache, <b>${keyLabel('sight')}</b> opens the gunner's sight: the nose camera with ×3, ×6 or ×12 magnification (${keyLabel('zoom')}, + − or the wheel). The helicopter holds a hover: ${keyLabel('fwd')}/${keyLabel('back')} raise or lower the sight and ${keyLabel('left')}/${keyLabel('right')} turn it (Shift, finer); ${keyLabel('strafeL')}/${keyLabel('strafeR')} and ${keyLabel('up')}/${keyLabel('down')} still move it. The laser ranges by itself and the gun aims at the center with drop compensated and a tighter burst; the Hellfire locks the target in the center. ${keyLabel('sight')} again to leave.`,
          false,
        ],
        [
          'Puntería de los blindados',
          'Armor gunnery',
          `Apuntas con la <b>mira</b> (${keyLabel('strafeL')}/${keyLabel('strafeR')} la torreta, ${keyLabel('up')}/${keyLabel('down')} la elevación) y el cañón se eleva solo sobre ella según la distancia: mídela con el <b>láser</b> (${keyLabel('gear')}) apuntando al blanco; sin medir, se ajusta a 500 m. Un toque corto mueve muy poco y, mantenida, la tecla acelera; con <b>Mayús</b> todo va a un 20 %. ${keyLabel('sight')} abre la <b>vista del tirador</b>: la mira ampliada (×3, ×6 o ×12 con ${keyLabel('zoom')}, + − o la rueda), con la escala en milésimas, la distancia, la elevación y el estado del cañón; más aumento, giro más lento. Con el mando, el stick derecho apunta, pulsarlo mide y la cruceta derecha abre la mira. En táctil la mira sigue y mide sola el blanco de la cámara; la mira ampliada, en el botón MIRA del mapa.`,
          `You aim with the <b>sight</b> (${keyLabel('strafeL')}/${keyLabel('strafeR')} turret, ${keyLabel('up')}/${keyLabel('down')} elevation) and the gun elevates over it by itself for the range: measure it with the <b>laser</b> (${keyLabel('gear')}) on the target; unmeasured, it is set for 500 m. A short tap moves very little and holding the key speeds up; with <b>Shift</b> everything goes at 20 %. ${keyLabel('sight')} opens the <b>gunner's sight</b>: the magnified sight (×3, ×6 or ×12 with ${keyLabel('zoom')}, + − or the wheel), with the mil scale, range, elevation and gun status; more magnification, slower traverse. On a gamepad, the right stick aims, clicking it lases and the D-pad right opens the sight. On touch, the sight tracks and ranges the camera's target by itself; the magnified sight is the SIGHT button on the map.`,
          false,
        ],
        [
          'Armas de los blindados',
          'Armor weapons',
          `M1A1: ametralladora coaxial (0), cañón de 120 mm con perforante <b>APFSDS</b> (1, contra carros) y de carga hueca <b>HEAT</b> (2, explosiva, contra todo), que comparten la recarga de unos 4 s, y la <b>M2</b> de 12,7 mm del jefe (3). M2 Bradley: cañón <b>Bushmaster</b> de 25 mm con explosiva (0) o perforante (1), que también derriba helicópteros, el <b>TOW</b> (2, guiado; solo parado, con el lanzador arriba: dos listos y luego recarga) y la coaxial (3). ${keyLabel('flares')} lanza <b>humo</b>: tras la cortina el enemigo no te ve ni te dispara y los misiles pueden perderte. Contra ellos disparan los tanques (desde lejos), los soldados con lanzacohetes y los helicópteros con misiles; las balas apenas les hacen daño. El blindaje es mayor de frente que de lado, y menor por detrás.`,
          `M1A1: coaxial machine gun (0), 120 mm gun with <b>APFSDS</b> sabot (1, against tanks) and <b>HEAT</b> (2, explosive, against anything), sharing a ~4 s reload, and the commander's <b>M2</b> .50 cal (3). M2 Bradley: 25 mm <b>Bushmaster</b> with high explosive (0) or armor-piercing (1), which also brings down helicopters, the <b>TOW</b> (2, guided; only when stopped, with the launcher raised: two ready, then a reload) and the coaxial (3). ${keyLabel('flares')} fires <b>smoke</b>: behind the screen the enemy cannot see or shoot you and missiles may lose you. Tanks (from long range), soldiers with rocket launchers and helicopters with missiles fire at them; bullets barely hurt them. Armor is thickest at the front, thinner at the sides and thinnest at the rear.`,
          false,
        ],
        [
          'Qué ataca cada aeronave',
          'What each aircraft attacks',
          `<b>A-10</b> · lo mejor: <b>tanques y columnas blindadas, lanzaderas SAM, antiaéreos, radar y cuarteles</b>. Su cañón GAU-8 deshace un tanque en una ráfaga corta, el Maverick fija a 280 m y las MK-82 arrasan grupos y edificios. Peor contra helicópteros e infantería dispersa: pasa deprisa y no puede quedarse.<br><br><b>Apache</b> · lo mejor: <b>helicópteros, infantería, camiones y los enemigos pegados a rehenes o tropas propias</b>. Se queda quieto, apunta con calma y se esconde tras árboles y edificios. También destruye tanques con sus 8 Hellfire, pero los fija a 150 m, más cerca, y su cañón necesita más tiempo.<br><br><b>F-14</b> · solo <b>cazas y helicópteros</b>: sus misiles no sirven contra tierra.<br><br><b>Blancos comunes del Apache y el A-10:</b> tanques, camiones, antiaéreos, lanzaderas SAM, radar, cuarteles e infantería. Los dos pueden destruirlos todos; cambia lo fácil que les resulta.`,
          `<b>A-10</b> · best at: <b>tanks and armored columns, SAM launchers, AA guns, radar and barracks</b>. Its GAU-8 gun shreds a tank in one short burst, the Maverick locks on at 280 m and the MK-82s flatten groups and buildings. Worse against helicopters and scattered infantry: it flies past quickly and cannot linger.<br><br><b>Apache</b> · best at: <b>helicopters, infantry, trucks and enemies close to hostages or your own troops</b>. It hovers, takes its time to aim and hides behind trees and buildings. It also destroys tanks with its 8 Hellfires, but locks them at 150 m, closer in, and its gun needs longer.<br><br><b>F-14</b> · only <b>fighters and helicopters</b>: its missiles are useless against the ground.<br><br><b>Targets shared by the Apache and the A-10:</b> tanks, trucks, AA guns, SAM launchers, radar, barracks and infantry. Both can destroy all of them; what changes is how easy it is.`,
          false,
        ],
        [
          'Armas',
          'Weapons',
          `Las miras rojas del HUD marcan dónde impacta cada arma: el retículo del cañón, el rombo de los cohetes y el círculo de la bomba (con una línea desde la aeronave). Si van a dar en un blanco parpadean y suena un pitido. El Hellfire y el Maverick fijan solos el blanco que tengas delante: cuadrado con rombo y LOCK. Contra helicópteros o cazas, el cañón muestra el punto de adelanto. El objetivo preferente va en un cuadrado rojo (fuera de la vista, un triángulo en el borde). En el panel, el esquema del armamento muestra dónde va cada arma en la aeronave (con su tecla y lo que queda) y la cámara del blanco enfoca el blanco del radar o el fijado, con su distancia, velocidad, rumbo, altura y coordenadas, y una barra que dice si el arma elegida le alcanza (o cuánto te falta). El detector de amenazas (RWR) señala en un círculo de dónde vienen: S SAM, A antiaéreo, F caza, H helicóptero y M misil (rojo); con rombo, las que te tienen a tiro. Antes de lanzarte un misil, la lanzadera SAM y el caza <b>te siguen con el radar y te fijan</b>: mientras te siguen oyes un doble pitido grave cada vez más seguido, el detector las enmarca en ámbar con TRK y un arco ámbar alrededor del centro de la pantalla señala de dónde vienen (arriba, delante; abajo, detrás); al fijarte, un gorjeo continuo, el marco y el arco en rojo parpadeando con LOCK y el aviso «¡CAZA TE FIJA!» o «¡SAM TE FIJA!». Es el momento de romper: un viraje fuerte para sacarte de su morro o un tonel deshacen el fijado del caza; contra el SAM, vuela bajo o ponte tras un obstáculo. El F-14 lleva además un radar con los cazas, su rumbo y su altura y el alcance del misil. En los aviones, la barra de gases enciende AB con el postquemador; el viento se ve junto a la brújula y en el minimapa (la flecha apunta hacia donde empuja).`,
          `The red HUD sights mark where each weapon hits: the gun reticle, the rocket diamond and the bomb circle (with a line from the aircraft). When they're on a target they blink and beep. The Hellfire and the Maverick lock on by themselves to the target ahead of you: box with a diamond and LOCK. Against helicopters or fighters, the gun shows the lead point. The priority target is boxed in red (off screen, a triangle at the edge). On the panel, the weapons diagram shows where each weapon hangs on the aircraft (with its key and what's left) and the targeting camera zooms in on the radar or locked target, with its range, speed, heading, altitude and coordinates, and a bar telling whether the selected weapon can reach it (or how far off you are). The threat detector (RWR) shows on a circle where threats come from: S SAM, A AA gun, F fighter, H helicopter and M missile (red); with a diamond, those that have you in range. Before firing a missile at you, SAM launchers and fighters <b>track you with radar and lock on</b>: while tracking you hear a low double beep that speeds up, the detector boxes them in amber with TRK and an amber arc around the screen center shows where they are (top, ahead; bottom, behind); once locked, a continuous warble, the box and arc turn red and blink with LOCK, and the warning “FIGHTER LOCK!” or “SAM LOCK!”. That's the time to break: a hard turn to get out of its nose or a barrel roll breaks a fighter's lock; against a SAM, fly low or get behind cover. The F-14 also carries a radar with the fighters, their heading and altitude and the missile's range. On the jets, the throttle bar lights AB with the afterburner; the wind is shown next to the compass and on the minimap (the arrow points where it pushes).`,
          false,
        ],
        [
          'Maniobras de los Sukhoi',
          'Sukhoi maneuvers',
          `Además de romper en viraje, los cazas enemigos maniobran: <b>tonel</b> (se desplaza de lado y tus balas fallan), <b>picado en S</b> (medio tonel y tirón hacia abajo: sale en sentido contrario, más bajo y deprisa; también contra tus misiles), <b>tijeras</b> (virajes alternos y despacio para que te pases), <b>cobra</b> (encabrita el morro y frena en seco: si te le echas encima te pasas y te queda a la cola) y, atacando, <b>yo-yo alto</b> (sube para no pasarse en tu viraje y cae por dentro sobre ti). El Su-27 sabe el tonel, el picado en S y el yo-yo; el Su-30, también las tijeras y la cobra; el Su-35, todas y más a menudo. Contra la cobra, no te acerques deprisa a su cola; contra las tijeras, reduce gases.`,
          `Besides breaking into a turn, enemy fighters maneuver: <b>barrel roll</b> (it slides sideways and your rounds miss), <b>split-S</b> (half roll and pull down: it comes out the other way, lower and faster; also against your missiles), <b>scissors</b> (alternating slow turns so you overshoot), <b>cobra</b> (it pitches the nose up and stops dead: rush in on its tail and you overshoot and it ends up behind you) and, when attacking, the <b>high yo-yo</b> (it climbs so as not to overshoot your turn and drops inside it onto you). The Su-27 knows the roll, the split-S and the yo-yo; the Su-30 also the scissors and the cobra; the Su-35 all of them, and more often. Against the cobra, do not close fast on its tail; against the scissors, throttle back.`,
          false,
        ],
        [
          'F-14',
          'F-14',
          `Combate aéreo: sus misiles (${keyLabel('w1')} Sidewinder, ${keyLabel('w2')} Sparrow, ${keyLabel('w3')} Phoenix) son solo aire-aire y fijan solos al caza que tienes delante, dentro de su alcance. En su HUD cada caza va en un cuadrado rojo (fuera de la vista, un triángulo rojo en el borde señala hacia él). Con el cañón, el retículo rojo marca el punto de adelanto y parpadea con un pitido cuando la ráfaga va a acertar; con los misiles, el círculo del buscador y LOCK sobre el caza fijado. ${keyLabel('strafeL')} / ${keyLabel('strafeR')}: tonel a la izquierda / derecha para esquivar, mejor con bengalas (${keyLabel('flares')}) en el aire (el A-10 también, algo más lento).  Las alas se abren despacio y se pliegan a alta velocidad. Techo: 520 m.`,
          `Air combat: its missiles (${keyLabel('w1')} Sidewinder, ${keyLabel('w2')} Sparrow, ${keyLabel('w3')} Phoenix) are air-to-air only and lock on to the fighter ahead of you, within range. Its HUD boxes each fighter in red (off screen, a red triangle at the edge points to it). With the gun, the red reticle marks the lead point and blinks with a beep when the burst will hit; with missiles, the seeker circle and LOCK on the locked fighter. ${keyLabel('strafeL')} / ${keyLabel('strafeR')}: barrel roll left / right to dodge, best with flares (${keyLabel('flares')}) in the air (the A-10 too, a bit slower).  The wings spread out when slow and sweep back at high speed. Ceiling: 520 m.`,
          false,
        ],
        [
          'Amenazas',
          'Threats',
          `Los <b>antiaéreos</b> alcanzan a cualquier altura y esperan en silencio, con el radar apagado, hasta tenerte cerca. Destruye el <b>radar</b>: los antiaéreos pierden precisión y los SAM alcance, y deja de avisarles. El enemigo <b>se avisa por radio</b>: la unidad que te ve (o que ve caer a otra) alerta a las de alrededor, que se giran hacia ti, se ponen a cubierto o vienen a buscarte; si caen muchas juntas, <b>pide helicópteros</b>. Las lanzaderas SAM cambian de sitio tras disparar, los convoyes llevan escolta y se dispersan, los tanques sueltan humo contra los misiles guiados y los helicópteros atacan en pareja, uno de frente y otro por detrás. Los tanques y la infantería <b>avanzan por turnos</b>, unos cubriendo a los otros, y el enemigo prepara <b>emboscadas</b> en los bosques junto al camino de tus tropas: esperan callados hasta tenerlas cerca. Un <b>mando enemigo</b> mira todo el frente: manda reservas a la zona más presionada, contraataca con blindados el avance de tus tropas, repliega lo que está perdido y, si una zona se queda sin antiaéreos, la cubre con helicópteros. Los <b>tanques</b> solo te alcanzan si vuelas bajo; la <b>infantería</b>, de cerca.`,
          `<b>AA guns</b> reach any altitude and wait in silence, radar off, until you are close. Destroy the <b>radar</b>: AA guns lose accuracy and SAMs range, and it stops warning them. The enemy <b>radios each other</b>: the unit that sees you (or sees another fall) alerts those around it, which turn towards you, take cover or come looking for you; if many fall together, it <b>calls in helicopters</b>. SAM launchers relocate after firing, convoys have an escort and scatter, tanks pop smoke against guided missiles and helicopters attack in pairs, one from the front and one from behind. Tanks and infantry <b>advance in turns</b>, some covering the others, and the enemy sets <b>ambushes</b> in the woods along your troops' path: they wait silently until the troops are close. An <b>enemy commander</b> watches the whole front: it sends reserves to the zone under most pressure, counterattacks your troops' advance with armor, pulls back what is lost and, if a zone loses its AA, covers it with helicopters. <b>Tanks</b> only hit you if you fly low; <b>infantry</b>, up close.`,
          false,
        ],
        [
          'Misiles SAM',
          'SAM missiles',
          `Las lanzaderas disparan misiles que te persiguen: suelta <b>bengalas (${keyLabel('flares')})</b> o esquiva con un giro brusco. <b>Volar bajo</b> ayuda: por debajo de 20 m el radar te ve más tarde y de más cerca, los edificios y árboles te esconden y los misiles que te persiguen pueden perderte; a 5 m o menos del suelo no te ve. Los <b>helicópteros</b> enemigos patrullan y te rodean al verte. Los <b>convoyes</b> recorren su ruta.`,
          `Launchers fire missiles that chase you: drop <b>flares (${keyLabel('flares')})</b> or break hard. <b>Flying low</b> helps: below 20 m the radar sees you later and closer, buildings and trees hide you and missiles chasing you may lose you; at 5 m or less above the ground it can't see you. Enemy <b>helicopters</b> patrol and circle you once they spot you. <b>Convoys</b> follow their route.`,
          false,
        ],
      ],
    ],
    [
      'ENTORNO',
      'ENVIRONMENT',
      [
        [
          'De noche',
          'At night',
          `El foco y las luces de navegación te delatan: salen apagadas y se encienden con ${keyLabel('lights')}. A oscuras el enemigo te ve más tarde y apunta peor. ${keyLabel('nvg')}: visión nocturna (verde), que aclara la escena; ${keyLabel('flir')}: cámara térmica.`,
          `The searchlight and navigation lights give you away: they start off and ${keyLabel('lights')} turns them on. Flying dark, the enemy spots you later and aims worse. ${keyLabel('nvg')}: night vision (green), which brightens the scene; ${keyLabel('flir')}: thermal camera.`,
          false,
        ],
        [
          'Meteorología',
          'Weather',
          `Con viento, los cohetes y las bombas derivan (las retículas lo corrigen). En las tormentas se ve poco: acércate más o usa la cámara térmica.`,
          `Wind makes rockets and bombs drift (the reticles account for it). Visibility is poor in storms: get closer or use the thermal camera.`,
          false,
        ],
        [
          'Radio',
          'Radio',
          `Los avisos importantes se oyen por radio (síntesis de voz del navegador); se desactiva en Opciones › VOZ DE RADIO.`,
          `Important alerts are spoken over the radio (the browser's speech synthesis); turn it off in Options › RADIO VOICE.`,
          false,
        ],
        [
          'Calidad automática',
          'Auto quality',
          `Si los fps bajan de 50, el juego rebaja la resolución y la vegetación, y las recupera cuando va sobrado. Se desactiva en Opciones.`,
          `If the frame rate drops below 50 fps, the game lowers the resolution and the vegetation, and restores them when there is headroom. Turn it off in Options.`,
          false,
        ],
      ],
    ],
  ].map(([es, en, items]) => [isEN() ? en : es, items.filter(it => !it[4] || !isTouch())]);
let helpSec = [0, 0]; // [columna, fila] del tema abierto
const helpTopic = () => HELP()[helpSec[0]][1][helpSec[1]];
// posición del tema abierto en el índice (para volver a él) y fila del menú desde la que se abrió
const helpIndex = () =>
  HELP()
    .slice(0, helpSec[0])
    .reduce((n, [, items]) => n + items.length, 0) + helpSec[1];
let helpBack = 0;

const menuEl = $('menu'),
  menuBody = $('menuBody');
let menuMode = null,
  menuPage = 'main',
  menuFocus = 0,
  menuItems = [],
  menuAircraft = 'apache';
let missionTime = 0,
  missionDone = false,
  endTimer = -1;

// → requirements.md §9.6 Valoración y progreso
function statsHtml() {
  const hs = targets.filter(t => t.kind === 'rehén');
  const sec = objectivesOf(MISSION).filter(o => !o.primary && objectiveStatus(o).total);
  const r = rating ?? missionRating();
  const head = missionFailed
    ? `<div class="crit"><span>${tr('Sin aeronaves: {n} derribadas', { n: losses })}</span></div>`
    : `<div class="stars">${starsTxt(r.stars)}</div>
  <div class="crit"><span class="ok">★ ${tr('Misión cumplida')}</span>
  <span class="${r.clean ? 'ok' : ''}">★ ${tr('Limpia: sin derribos, rehenes perdidos ni daños civiles, menos de {n} de daño ({d})', { n: CLEAN_DMG, d: Math.round(dmgTaken) })}</span>
  <span class="${r.complete ? 'ok' : ''}">★ ${tr('Completa: todos los objetivos secundarios')}</span></div>`;
  return `${head}
  <table class="keys stats">
  <tr><td>${tr('Tiempo')}</td><td>${fmtTime(missionTime)}${newRecord ? ` · <b>${tr('¡RÉCORD!')}</b>` : ''}</td></tr>
  <tr><td>${tr('Dificultad')}</td><td>${tr(D().name)}</td></tr>
  <tr><td>${tr('Destruidos')}</td><td>${kills}</td></tr>
  <tr><td>${tr('Secundarios')}</td><td>${sec.filter(o => objectiveStatus(o).done).length} / ${sec.length}</td></tr>
  ${hs.length ? `<tr><td>${tr('Rehenes a salvo')}</td><td>${rescued} / ${hs.length}</td></tr>` : ''}
  <tr><td>${tr('Derribos')}</td><td>${losses}</td></tr>
  <tr><td>${tr('Daños civiles')}</td><td>${tr('{c} ataques en pueblos', { c: collateral })}</td></tr></table>`;
}
// marca de misión cumplida en la lista: ✓, mejor tiempo y dificultad superada
function recordTag(id) {
  // el mejor resultado, despegara con la aeronave que despegara: más estrellas, mayor dificultad, menos tiempo
  const r = Object.values(progress[id] ?? {}).sort(
    (a, b) => (b.stars ?? 1) - (a.stars ?? 1) || b.diff - a.diff || a.time - b.time,
  )[0];
  return r ? `<span class="rec">${starsTxt(r.stars ?? 1)} ${fmtTime(r.time)} · ${tr(DIFFS[r.diff].name)}</span>` : '';
}
// las misiones de la lista, sin las de vuelo libre y entrenamiento
const groundMissions = () => MISSIONS.filter(m => !m.free);
// de la ficha de una misión, vuelta a la lista, con ella resaltada
const backFromBrief = () => go('missions', groundMissions().indexOf(briefMission));
// entrenamiento: la aeronave elegida en su menú (luego, el escenario)
let trainAircraft = 'f14',
  trainIndex = 0;
// vuelo libre: el escenario elegido en su menú (luego, el vehículo)
let freeScenario = SCENARIO_IDS[0];
const TRAINING_MENU = {
  f14: 'AIRE-AIRE',
  a10: 'ATAQUE AL SUELO',
  apache: 'APOYO A LAS TROPAS',
  m1a1: 'COMBATE TERRESTRE',
  m2: 'COMBATE TERRESTRE',
};
// abre la ficha de una misión
function openBrief(m) {
  briefMission = m;
  menuAircraft = aircraftOf(m)[0];
  briefSeed = (Math.random() * 2 ** 31) | 0;
  briefPref = null;
  go('brief');
}
// en el menú de aeronaves, el foco empieza en la recomendada por la fase o en la siguiente a la que vuelas
function swapFocus() {
  const rec = MISSION?.phases && phaseAircraft();
  const a = rec && rec !== AIRCRAFT ? rec : SWAP_ORDER[(SWAP_ORDER.indexOf(AIRCRAFT) + 1) % SWAP_ORDER.length];
  return SWAP_ORDER.indexOf(a);
}
function pages() {
  const pause = menuMode === 'pause';
  return {
    main: pause
      ? {
          title: tr('PAUSA'),
          items: [
            [tr('CONTINUAR'), closeMenu],
            [
              tr('OBJETIVOS'),
              () => {
                closeMenu();
                openMap(); // la ventana del mapa, con la ficha (mapwin.js)
              },
            ],
            ...(MISSION?.training ? [[tr('OPCIONES DEL ENTRENAMIENTO'), () => go('train')]] : []),
            ...(swapAllowed() ? [[tr('CAMBIAR DE AERONAVE'), () => go('swap', swapFocus())]] : []),
            [tr('OPCIONES'), () => go('options')],
            [tr('AYUDA'), () => ((helpBack = menuFocus), go('help'))],
            ...(isTouch() ? [] : [[tr('TECLADO'), () => go('keys')]]),
            [tr('REINICIAR MISIÓN'), () => startMission(MISSION.id)],
            [tr('MENÚ PRINCIPAL'), toTitle],
          ],
        }
      : {
          items: [
            [tr('MISIONES'), () => go('missions')],
            [tr('MODO MANDO'), () => go('cmd')],
            [tr('ENTRENAMIENTO'), () => go('training')],
            [tr('VUELO LIBRE'), () => go('free')],
            [tr('OPCIONES'), () => go('options')],
            [tr('AYUDA'), () => ((helpBack = menuFocus), go('help'))],
            ...(isTouch() ? [] : [[tr('TECLADO'), () => go('keys')]]),
          ],
        },
    missions: {
      title: tr('MISIONES'),
      items: groundMissions()
        .map((m, i) => [
          `<b>${i + 1}. ${tr(m.name)}${recordTag(m.id)}</b><span class="scn">${tr(m.rescue ? 'RESCATE · ' : 'ASALTO · ')}${tr(SCENARIOS[m.scenario].name)} · ${aircraftOf(
            m,
          )
            .map(a => AIRCRAFT_INFO[a].short)
            .join(' / ')}</span>`,
          () => openBrief(m),
        ])
        .concat([[tr('VOLVER'), () => go('main', 0)]]),
    },
    // entrenamiento: uno por aeronave (aire-aire, ataque, apoyo), en cualquiera de los escenarios
    training: {
      title: tr('ENTRENAMIENTO'),
      html: `<p class="bdesc">${tr('Sin fin: aparece un blanco y, al destruirlo, otro. Se sale desde la pausa.')} ${tr('Los enemigos disparan según la dificultad ({d}).', { d: tr(D().name) })}</p>`,
      items: TRAINING_AIRCRAFT.map((a, i) => [
        `${tr(TRAINING_MENU[a])} <span class="val">${AIRCRAFT_INFO[a].short}</span>`,
        () => {
          trainAircraft = a;
          trainIndex = i;
          go('trainsc');
        },
      ]).concat([[tr('VOLVER'), () => go('main', 2)]]),
    },
    // → requirements.md §16 Menús y opciones
    // modo Mando: su entrenamiento o una misión, empezando en la vista de mando (command.js)
    cmd: {
      title: tr('MODO MANDO'),
      html: `<p class="bdesc">${tr('Manda tu fuerza (3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14) desde la vista de mando, sobre el campo de batalla, como en un juego de estrategia; cuando quieras, toma los mandos de cualquiera. La misión empieza en la vista de mando (en el juego, tecla {k}).', { k: keyLabel('cmd') })}</p>`,
      items: [
        [
          `<b>${tr('ENTRENAMIENTO DE MANDO')}</b><span class="scn">${tr('TUTORIAL GUIADO Y OLEADAS SIN FIN')}</span>`,
          () => go('cmdtrain'),
        ],
        ...groundMissions().map(m => [
          `<b>${tr(m.name)}${recordTag(m.id)}</b><span class="scn">${tr(m.rescue ? 'RESCATE · ' : 'ASALTO · ')}${tr(SCENARIOS[m.scenario].name)}</span>`,
          () => {
            cmdStartNext();
            startMission(m.id, aircraftOf(m)[0]);
          },
        ]),
        [tr('VOLVER'), () => go('main', 1)],
      ],
    },
    cmdtrain: {
      title: tr('ENTRENAMIENTO DE MANDO'),
      html: `<p class="bdesc">${tr('Un tutorial guiado paso a paso: la vista, elegir unidades, mandarlas a un sitio, atacar, el objetivo primero, fuerzas mixtas, escoltar y cubrir, las tareas, tomar el mando y el mapa; cada paso espera a que lo hagas. Después, oleadas sin fin.')} ${tr('Los enemigos disparan según la dificultad ({d}).', { d: tr(D().name) })}</p>`,
      items: SCENARIO_IDS.map(sc => [tr(SCENARIOS[sc].name), () => startMission(`mando-${sc}`, 'apache')]).concat([
        [tr('VOLVER'), () => go('cmd', 0)],
      ]),
    },
    trainsc: {
      title: `${tr('ENTRENAMIENTO')} · ${AIRCRAFT_INFO[trainAircraft].short}`,
      html: `<p class="bdesc">${tr(TRAINING_INFO[trainAircraft].desc)}</p>`,
      items: SCENARIO_IDS.map(sc => [
        tr(SCENARIOS[sc].name),
        () => startMission(`entreno-${trainAircraft}-${sc}`, trainAircraft),
      ]).concat([[tr('VOLVER'), () => go('training', trainIndex)]]),
    },
    brief: briefMission && {
      html: briefHtml(briefMission, menuAircraft, false),
      after: () => {
        const cv = menuBody.querySelector('canvas');
        // el lienzo a su tamaño en pantalla: nítido y con los rótulos del mapa sin encoger
        const r = cv.getBoundingClientRect(),
          s = Math.round(Math.min(r.width, r.height) * Math.min(devicePixelRatio, 1.5));
        if (s > 0) cv.width = cv.height = s;
        drawMissionMap(cv, briefMission, menuAircraft, false);
      },
      items: [
        ...aircraftOf(briefMission).map(a => [
          `${tr(GROUND_TYPES.includes(a) ? 'EN MARCHA' : 'DESPEGAR')} · ${AIRCRAFT_INFO[a].short}`,
          () => startMission(briefMission.id, a, briefSeed, briefPref),
        ]),
        // pareja (wingman.js): sin ella, te acompaña una o eres el punto y lidera la IA
        [
          `${tr('PAREJA')} <span class="val">${tr(WING_MODES[settings.wing])}</span>`,
          () => {
            settings.wing = (settings.wing + 1) % WING_MODES.length;
            saveSettings();
            go('brief', aircraftOf(briefMission).length);
          },
        ],
        [tr('VOLVER'), backFromBrief],
      ],
    },
    // vuelo libre: escenario y aeronave, y a volar (sin objetivos ni enemigos)
    // → requirements.md §16 Menús y opciones
    // en dos niveles: escenario y, luego, vehículo
    free: {
      title: tr('VUELO LIBRE'),
      html: `<p class="bdesc">${tr('Sin objetivos ni enemigos: vuela por el escenario a tu aire.')}</p>`,
      items: SCENARIO_IDS.map(sc => [
        tr(SCENARIOS[sc].name),
        () => {
          freeScenario = sc;
          go('freeac');
        },
      ]).concat([[tr('VOLVER'), () => go('main', 3)]]),
    },
    freeac: {
      title: `${tr('VUELO LIBRE')} · ${tr(SCENARIOS[freeScenario].name)}`,
      items: ['apache', 'a10', 'f14', ...GROUND_TYPES]
        .map(a => [
          `${AIRCRAFT_INFO[a].name} <span class="val">${tr(GROUND_TYPES.includes(a) ? 'EN MARCHA' : 'DESPEGAR')}</span>`,
          () => startMission('libre-' + freeScenario, a),
        ])
        .concat([[tr('VOLVER'), () => go('free', SCENARIO_IDS.indexOf(freeScenario))]]),
    },
    options: {
      title: tr('OPCIONES'),
      items: [
        [
          `${tr('MODO CRT')} <span class="val">${settings.crt ? bar(settings.crt, 5) + ' ' + settings.crt : tr('NO')}</span>`,
          () => setCrt((settings.crt + 1) % 6),
          'crt-opt',
        ],
        [`${tr('HORA')} <span class="val">${tr(TIMES[settings.time].name)}</span>`, () => setTime(settings.time + 1)],
        [
          `${tr('CALIDAD GRÁFICA')} <span class="val">${bar(settings.quality + 1, 3)} ${tr(QUALITY[settings.quality].name)}</span>`,
          () => setQuality((settings.quality + 1) % 3),
        ],
        [
          `${tr('RESOLUCIÓN')} <span class="val">${bar(RES.length - settings.res, RES.length)} ${RES[settings.res].name}</span>`,
          () => setRes((settings.res + 1) % RES.length),
        ],
        [
          `${tr('CALIDAD AUTOMÁTICA')} <span class="val">${settings.autoQ ? (autoQ.level ? `${tr('SÍ')} · ${tr('REBAJADA {n}', { n: autoQ.level })}` : tr('SÍ')) : tr('NO')}</span>`,
          () => {
            settings.autoQ = !settings.autoQ;
            if (!settings.autoQ) setAutoLevel(0);
            saveSettings();
            go('options', 4);
          },
        ],
        [
          `${tr('SONIDO')} <span class="val">${settings.volume ? bar(settings.volume, 5) + ' ' + settings.volume : tr('NO')}</span>`,
          () => setVolume((settings.volume + 1) % 6),
        ],
        [`${tr('DIFICULTAD')} <span class="val">${tr(D().name)}</span>`, () => setDiff((settings.diff + 1) % 3)],
        [
          `${tr('METEOROLOGÍA')} <span class="val">${tr(WEATHERS[settings.weather])}${MISSION && WX.kind ? ` · ${tr('AHORA: {w}', { w: tr(WX.name || 'VIENTO') })}` : ''}</span>`,
          () => {
            settings.weather = (settings.weather + 1) % 3;
            applySettings();
            go('options', 7);
          },
        ],
        [
          `${tr('VOZ DE RADIO')} <span class="val">${tr(!radioOk ? 'NO DISPONIBLE' : settings.voice ? 'SÍ' : 'NO')}</span>`,
          () => {
            settings.voice = !settings.voice;
            saveSettings();
            if (!settings.voice) radioStop();
            go('options', 8);
          },
        ],
        [
          `IDIOMA · LANGUAGE <span class="val">${isEN() ? 'ENGLISH' : 'ESPAÑOL'}</span>`,
          () => {
            settings.lang = isEN() ? 'es' : 'en';
            applySettings();
            go('options', 9);
          },
        ],
        // solo con teclado: en táctil el stick ya vuelve solo al centro
        ...(isTouch()
          ? []
          : [
              [
                `${tr('CONTROL MANUAL')} <span class="val">${tr(settings.attHold ? 'SÍ' : 'NO')}</span>`,
                () => {
                  // sí: lo marcado se conserva al soltar y L nivela (las tres aeronaves); no: se estabilizan solas
                  settings.attHold = !settings.attHold;
                  holdRoll = holdVy = HH.thr = HH.turn = HH.lift = 0;
                  leveling = false;
                  saveSettings();
                  go('options', 10);
                },
              ],
            ]),
        // → requirements.md §5.7 Transformación en mech (beta)
        // beta: T transforma en mech en el entrenamiento (mech.js); se aplica al empezar la misión
        [
          `${tr('MECH (BETA)')} <span class="val">${tr(settings.mech ? 'SÍ' : 'NO')}</span>`,
          () => {
            settings.mech = !settings.mech;
            saveSettings();
            go('options', isTouch() ? 10 : 11);
          },
        ],
        [tr('VOLVER'), () => go('main', 4)],
      ],
    },
    // opciones del entrenamiento (tecla I en vuelo; también desde la pausa). ← → cambian el valor
    train: (() => {
      const T = settings.train,
        f14 = MISSION?.training === 'f14',
        yn = v => tr(v ? 'SÍ' : 'NO'),
        cyc = (key, n) => d => setTrain(key, (T[key] + d + n) % n),
        kinds = MISSION?.training ? trainKinds() : [];
      return {
        title: tr('OPCIONES DEL ENTRENAMIENTO'),
        items: [
          trainItem('DIFICULTAD', tr(D().name), d => setDiffTrain(settings.diff + d)),
          ...(f14
            ? [
                trainItem('BANDIDOS', tr(T.bandits === 2 ? 'DOS' : 'UNO'), () => setTrain('bandits', 3 - T.bandits)),
                trainItem('CAZA', tr(TRAIN_FIGHTER[T.fighter]), cyc('fighter', TRAIN_FIGHTER.length)),
                trainItem('INICIO', tr(TRAIN_START[T.start]), cyc('start', TRAIN_START.length)),
                trainItem('AVISO DE MANIOBRAS', yn(T.calls), () => setTrain('calls', !T.calls)),
              ]
            : [
                trainItem('BLANCOS', tr(kinds[T.kind % kinds.length]?.[0] ?? 'AL AZAR'), d =>
                  setTrain('kind', ((T.kind % kinds.length) + d + kinds.length) % kinds.length),
                ),
                trainItem('TAMAÑO DEL GRUPO', tr(TRAIN_SIZE[T.size]), cyc('size', 3)),
              ]),
          trainItem('DISTANCIA', tr(TRAIN_DIST[T.dist]), cyc('dist', 3)),
          trainItem('ACTITUD', tr(T.passive ? 'PASIVA' : 'AGRESIVA'), () => setTrain('passive', !T.passive)),
          trainItem('DEFENSA DE LA BASE', yn(T.baseDef), () => setTrain('baseDef', !T.baseDef)),
          trainItem('PAREJA', tr(TRAIN_WING[T.wing]), cyc('wing', 3)),
          trainItem('MUNICIÓN INFINITA', yn(T.infAmmo), () => setTrain('infAmmo', !T.infAmmo)),
          trainItem('BLINDAJE INFINITO', yn(T.infArmor), () => setTrain('infArmor', !T.infArmor)),
          [
            tr('MARCADOR A CERO'),
            () => {
              settings.trainStats[MISSION.training] = { n: 0, time: 0, shots: 0, hits: 0 };
              saveSettings();
              go('train', menuFocus);
            },
          ],
          [tr('CONTINUAR'), closeMenu],
        ],
        html: `${MISSION?.training ? `<p class="bdesc"><b>${trainStatsHtml()}</b></p>` : ''}<p class="bdesc">${tr('Se aplica al momento y se guarda. Bandidos: los que aparecen a la vez. Pasiva: el enemigo no dispara. Pareja en defensa: solo ataca lo que se te acerca; activa: va a por el objetivo preferente.')}</p>`,
      };
    })(),
    // → requirements.md §8.3 Flota y relevo de aeronave (tecla T)
    // T (o PAUSA › CAMBIAR DE AERONAVE): las tres aeronaves; la que vuelas, marcada, sigue el vuelo
    swap: {
      title: tr('CAMBIAR DE AERONAVE'),
      items: [
        ...SWAP_ORDER.map(a => {
          const rec = MISSION?.phases && phaseAircraft() === a,
            tag =
              a === AIRCRAFT
                ? GROUND
                  ? 'EN MARCHA'
                  : 'EN VUELO'
                : CMD && cmdTag(a)
                  ? cmdTag(a) // modo Mando: cuántas hay en el campo, en la base y en reparación (command.js)
                  : supportsUp().some(u => u.type === a)
                    ? 'EN APOYO'
                    : fleet[a]?.where === 'rtb' || ferries.some(f => f.type === a)
                      ? 'VOLVIENDO A LA BASE'
                      : rec
                        ? 'RECOMENDADO'
                        : 'EN LA BASE';
          return [
            `${AIRCRAFT_INFO[a].name} <span class="val">${tr(tag)}${a !== AIRCRAFT && rec && tag !== 'RECOMENDADO' ? ` · ${tr('RECOMENDADO')}` : ''}</span>`,
            a === AIRCRAFT
              ? closeMenu
              : () => {
                  closeMenu();
                  swapAircraft(a);
                },
          ];
        }),
        [tr('CONTINUAR'), closeMenu],
      ],
      html: `<p class="bdesc">${tr(CMD ? 'Modo Mando: tomas una de las que están en el campo (o sales de la base) y la que dejas sigue con su orden; sin orden, vuelve a la base.' : 'La que dejas vuelve sola a la base, donde se repara, se rearma y reposta. Si la retomas antes, sigue donde esté.')}</p>`,
    },
    // ayuda: índice por columnas (MISIONES, VUELO, COMBATE, ENTORNO); cada tema, su página
    help: {
      title: tr('AYUDA'),
      cols: HELP().map(([name, items], c) => ({
        name,
        items: items.map((it, r) => [
          isEN() ? it[1] : it[0],
          () => {
            helpSec = [c, r];
            go('helpSec');
          },
        ]),
      })),
      items: [[tr('VOLVER'), () => go('main', helpBack)]],
    },
    helpSec: {
      title: `${tr('AYUDA')} · ${(isEN() ? helpTopic()[1] : helpTopic()[0]).toUpperCase()}`,
      html: `<div class="help"><p>${isEN() ? helpTopic()[3] : helpTopic()[2]}</p></div>`,
      items: [[tr('VOLVER'), () => go('help', helpIndex())]],
    },
    // reasignar teclas: una columna por grupo; Intro (o clic) en una acción y luego la tecla nueva
    keys: {
      title: tr('TECLADO'),
      cols: Object.entries(KEY_GROUPS).map(([g, name]) => ({
        name: tr(name),
        items: ACTIONS.filter(a => a.group === g).map(a => [
          `<span>${tr(a.label)}</span><kbd>${rebinding === a.id ? tr('PULSA UNA TECLA') : keyLabel(a.id)}</kbd>`,
          () => startRebind(a.id),
          'bind' + (rebinding === a.id ? ' wait' : ''),
        ]),
      })),
      html: keysFixed(),
      items: [
        [
          tr('RESTABLECER TECLAS'),
          () => {
            resetKeys();
            go('keys', ACTIONS.length);
          },
        ],
        [tr('VOLVER'), () => go('main', 6)],
      ],
    },
    end: {
      title: tr(missionFailed ? 'MISIÓN FALLIDA' : 'MISIÓN CUMPLIDA'),
      html: MISSION ? statsHtml() : '',
      items: [
        ...(missionFailed ? [] : [[tr('SEGUIR VOLANDO'), closeMenu]]),
        [tr('REPETIR MISIÓN'), () => startMission(MISSION.id)],
        [tr('MENÚ PRINCIPAL'), toTitle],
      ],
    },
  };
}
function setQuality(v) {
  settings.quality = THREE.MathUtils.clamp(v, 0, 2);
  applySettings();
  go('options', 2);
}
// → requirements.md §16 Menús y opciones · §18 Rendimiento
function setRes(v) {
  settings.res = THREE.MathUtils.clamp(v, 0, RES.length - 1);
  applySettings();
  go('options', 3);
}
function setDiff(v) {
  settings.diff = v;
  saveSettings();
  go('options', 6);
}
function setTime(v) {
  settings.time = (v + 4) % 4;
  applySettings();
  go('options', 1);
}
// → requirements.md §16 Menús y opciones
// barra de nivel para Opciones (como el modo CRT): ▮▮▮▯▯
const bar = (n, max) => '▮'.repeat(n) + '▯'.repeat(max - n);
function setVolume(v) {
  settings.volume = THREE.MathUtils.clamp(v, 0, 5);
  applySettings();
  go('options', 5);
}
// fila de las opciones del entrenamiento: Intro o clic avanzan (+1); ← → cambian (−1 / +1)
function trainItem(label, val, change) {
  const run = d => {
    change(d);
    go('train', menuFocus);
  };
  return [`${tr(label)} <span class="val">${val}</span>`, () => run(1), '', run];
}
function setDiffTrain(v) {
  settings.diff = (v + 3) % 3;
  saveSettings();
}
function setCrt(v) {
  settings.crt = THREE.MathUtils.clamp(v, 0, 5);
  applySettings();
  go('options', 0);
}
// opciones de barra por fila de la página de opciones: [función, ajuste] (← → las bajan o suben)
// (RESOLUCIÓN: → llena la barra, más resolución; su índice va al revés)
const OPT_SLIDERS = {
  0: [setCrt, 'crt'],
  1: [setTime, 'time'],
  2: [setQuality, 'quality'],
  3: [v => setRes(2 * settings.res - v), 'res'],
  5: [setVolume, 'volume'],
};
const isTouch = () => document.body.classList.contains('touch');
// columnas de la página (p.cols): menuCols guarda dónde empieza y acaba cada una, para ← →
let menuCols = [];
function go(page, focus = 0) {
  menuPage = page;
  const p = pages()[page];
  const cols = p.cols ?? [];
  menuItems = cols.flatMap(c => c.items).concat(p.items);
  menuCols = [];
  let n = 0;
  for (const c of cols) menuCols.push([n, (n += c.items.length)]);
  menuFocus = Math.min(focus, menuItems.length - 1);
  const btn = (it, i) => `<button class="item ${it[2] ?? ''}" data-i="${i}">${it[0]}</button>`;
  menuBody.innerHTML =
    (p.title ? `<h2>${p.title}</h2>` : '') +
    (cols.length
      ? `<div class="cols">${cols
          .map(
            (c, k) =>
              `<div class="col"><h3>${c.name}</h3>${c.items.map((it, i) => btn(it, menuCols[k][0] + i)).join('')}</div>`,
          )
          .join('')}</div>`
      : '') +
    (p.html ?? '') +
    `<div class="items">${p.items.map((it, i) => btn(it, n + i)).join('')}</div>`;
  menuEl.dataset.page = page;
  p.after?.();
  paintFocus();
}
function paintFocus() {
  menuBody.querySelectorAll('.item').forEach((b, i) => b.classList.toggle('focus', i === menuFocus));
}
function activate() {
  beep(880, 0.05, 'square', 0.04);
  menuItems[menuFocus]?.[1]();
}
menuBody.addEventListener('click', e => {
  const b = e.target.closest('.item');
  if (b) {
    menuFocus = +b.dataset.i;
    activate();
  }
});
menuBody.addEventListener('mousemove', e => {
  const b = e.target.closest('.item');
  if (b && +b.dataset.i !== menuFocus) {
    menuFocus = +b.dataset.i;
    paintFocus();
  }
});
function menuKey(e) {
  if (['ArrowUp', 'KeyW'].includes(e.code)) {
    menuFocus = (menuFocus + menuItems.length - 1) % menuItems.length;
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (['ArrowDown', 'KeyS', 'Tab'].includes(e.code)) {
    menuFocus = (menuFocus + 1) % menuItems.length;
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (
    menuCols.length &&
    menuFocus < menuCols.at(-1)[1] &&
    ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
  ) {
    // ← →: a la misma fila de la columna de al lado
    const k = menuCols.findIndex(([a, b]) => menuFocus >= a && menuFocus < b),
      row = menuFocus - menuCols[k][0],
      to = menuCols[(k + (['ArrowRight', 'KeyD'].includes(e.code) ? 1 : menuCols.length - 1)) % menuCols.length];
    menuFocus = Math.min(to[0] + row, to[1] - 1);
    paintFocus();
    beep(520, 0.03, 'square', 0.03);
  } else if (
    menuPage === 'options' &&
    OPT_SLIDERS[menuFocus] &&
    ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
  ) {
    // ← →: bajar o subir las opciones de barra (CRT, hora, calidad, sonido)
    const d = ['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1,
      [set, key] = OPT_SLIDERS[menuFocus];
    set(settings[key] + d);
    beep(660, 0.04, 'square', 0.03);
  } else if (menuItems[menuFocus]?.[3] && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
    menuItems[menuFocus][3](['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1); // filas con ← → propias
    beep(660, 0.04, 'square', 0.03);
  } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) activate();
  else if (e.code === 'Escape') {
    if (menuPage === 'brief') backFromBrief();
    else if (menuPage === 'train' || menuPage === 'swap') closeMenu();
    else if (menuPage === 'helpSec') go('help', helpIndex());
    else if (menuPage === 'freeac') go('free', SCENARIO_IDS.indexOf(freeScenario));
    else if (menuPage === 'trainsc') go('training', trainIndex);
    else if (menuPage === 'cmdtrain') go('cmd', 0);
    else if (!['main', 'end'].includes(menuPage)) go('main');
    else if (menuMode === 'pause') closeMenu();
  }
  menuBody.querySelector('.item.focus')?.scrollIntoView({ block: 'nearest' });
}
// reasignación: la acción espera la siguiente tecla (input.js la intercepta y llama a finishRebind)
function startRebind(id) {
  rebinding = id;
  go('keys', menuFocus);
}
function finishRebind(code) {
  const id = rebinding;
  rebinding = null;
  if (code !== 'Escape') {
    bindKey(id, code);
    beep(1100, 0.05, 'triangle', 0.04);
  }
  go('keys', menuFocus);
}
function openMenu(mode, page = 'main') {
  menuMode = mode;
  paused = true;
  keys.clear();
  radioStop();
  menuEl.classList.add('show');
  document.body.classList.add('in-menu');
  vkeys.clear();
  menuEl.classList.toggle('title', mode === 'title');
  document.body.classList.toggle('at-title', mode === 'title');
  go(page);
  needsRender = true;
  if (audio && mode !== 'title') audio.suspend();
}
function closeMenu() {
  if (menuMode === 'title') return;
  menuMode = null;
  paused = false;
  menuEl.classList.remove('show');
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
  document.body.classList.remove('in-menu');
  if (audio && settings.sound) audio.resume();
}
