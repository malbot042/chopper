// APACHE · A-10 — Menús: principal, pausa, opciones, fichas y fin de misión
// (script clásico: comparte el ámbito global con los demás js/*.js; el orden de carga está en index.html)
'use strict';

// ================================================================ MENÚS: PRINCIPAL, PAUSA, FIN DE MISIÓN
// → spec.md §16 Menús y opciones · §9.6 Valoración y progreso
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
// Primero la que recomienda (aircraft), si la hay
const aircraftOf = m => [...new Set([...(m.aircraft ?? []), 'apache', 'a10', 'f14', ...GROUND_TYPES])];
// cada partida trae una semilla nueva: misión aleatoria, despliegue y mapa (salvo que se dé una, seed)
const startMission = (id, a = AIRCRAFT, seed = (Math.random() * 2 ** 31) | 0) => {
  location.hash = `m=${id}&a=${a}&s=${seed}`;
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
    [tr('Mando'), 'Sticks vuelo · RT fuego · LB RB arma · A bengalas · B cambio · Y cámara · Start pausa'],
  ]
    .map(([k, v]) => `<tr><td>${k}</td><td>${tr(v)}</td></tr>`)
    .join('')}</table>`;
// → spec.md §16 Menús y opciones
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
          `En las misiones el objetivo principal es siempre <b>destruir la base enemiga</b> (sus defensas y su cuartel); lo propio de cada tipo (derribar los cazas, rescatar a los rehenes…) y los demás <b>secundarios</b> suman. Arriba tienes una <b>brújula</b> con la base (⌂) y el punto de referencia (◎), y a la derecha los objetivos con su cuenta (<b>${keyLabel('hud')}</b> lo enciende y lo apaga), y sobre los enemigos su nombre, distancia y alcance (en rojo con ⚠ si estás a su alcance; en tu mapa, un círculo rojo alrededor de los que te alcanzan y del que señalas) (Mayús + ${keyLabel('hud')}: todos, solo los peligrosos o ninguno). Sin munición, con poco combustible o muy dañado, la base parpadea en la brújula y debajo tienes la distancia, el rumbo y el tiempo para volver; <b>${keyLabel('next')}</b> cambia de arma. Pulsa <b>${keyLabel('obj')}</b> para verlos en el mapa (no se pausa, salvo que lo actives en Opciones; Esc u ${keyLabel('obj')} para volver). Es <b>tu mapa</b>, pilotes lo que pilotes: el campo de batalla en 3D (<b>WASD</b> o arrastrar lo recorren, la rueda o pellizcar acerca, <b>Q</b> y <b>E</b> lo giran) (pasa el ratón por un enemigo para ver qué es y su alcance). <b>R</b> y <b>F</b> inclinan la vista; <b>M</b> pone un <b>punto de referencia</b> en el centro (o bajo el ratón; en táctil, ◎), las <b>flechas</b> lo mueven (Mayús, más rápido; la vista, con W A S D) y <b>M</b> otra vez lo quita: luego te guía con una marca turquesa en pantalla, en la brújula y en el minimapa, y se quita al llegar. Con un <b>objetivo designado</b> (<b>N</b> o <b>Tab</b>), una recta magenta te une a él con su distancia y su rumbo, y alrededor de ti el alcance del arma elegida: verde si lo tienes dentro; si no, ámbar, con lo que te falta. <b>N</b> o <b>Tab</b> (Mayús + N o Mayús + Tab, hacia atrás) recorren los <b>enemigos</b> a la vista uno a uno, del más cercano a ti al más lejano: lleva la vista a cada uno y lo señala con su alcance (con <b>M</b>, le pones el punto de referencia) y lo deja como tu <b>objetivo designado</b>. Pilotando, <b>${keyLabel('desig')}</b> (Mayús + ${keyLabel('desig')}, hacia atrás) elige el objetivo designado sin abrir el mapa, un enemigo cada vez, del más cercano a ti al más lejano: en pantalla lo rodean cuatro esquinas magenta con «◆ OBJETIVO», lo que es y la distancia; fuera de la vista, una flecha magenta en el borde te dice hacia dónde girar y cuántos grados faltan; en la brújula y el minimapa, ◆ magenta. El pod y los misiles guiados lo prefieren; los cohetes (y el cañón del Apache) se apuntan solos a él al disparar (los cohetes, con él casi delante del morro y a menos de 800 m); no son guiados: si se mueve, fallan. Al destruirlo, se quita. <b>O</b> o <b>Esc</b> (o el ✕) vuelven. Es solo tuyo: tus otras unidades siguen con sus órdenes. Si no marcas ninguno, se marca solo el principal más cercano. <b>MANDO</b> (Y) pasa a la vista de mando.`,
          `In missions the primary objective is always <b>destroying the enemy base</b> (its defenses and barracks); each type's own goal (shooting down the fighters, rescuing the hostages…) and the other <b>secondary</b> ones add to your rating. At the top there is a <b>compass</b> with the base (⌂) and the waypoint (◎), and on the right the objectives with their count (<b>${keyLabel('hud')}</b> turns it on and off), and over the enemies their name, distance and range (red with ⚠ when you're within it; on your map, a red circle around those that can reach you and the one you point at) (Shift + ${keyLabel('hud')}: all, only the dangerous ones or none). Out of ammo, low on fuel or badly damaged, the base blinks on the compass with the distance, heading and time to get back below it; <b>${keyLabel('next')}</b> switches weapon. Press <b>${keyLabel('obj')}</b> to see them on the map (it does not pause unless you turn that on in Options; Esc or ${keyLabel('obj')} to go back). It is <b>your map</b>, whatever you drive: the battlefield in 3D (<b>WASD</b> or dragging move around, the wheel or pinch zooms, <b>Q</b> and <b>E</b> rotate it) (hover over an enemy to see what it is and its range). <b>R</b> and <b>F</b> tilt the view; <b>M</b> drops a <b>waypoint</b> at the center (or under the mouse; on touch, ◎), the <b>arrow keys</b> move it (Shift, faster; the view, with W A S D) and <b>M</b> again removes it: it then guides you with a turquoise mark on screen, on the compass and on the minimap, and clears when you arrive. With a <b>designated target</b> (<b>N</b> or <b>Tab</b>), a magenta line joins you to it with its distance and heading, and around you the range of the selected weapon: green if it's inside; otherwise amber, with how much closer you need to be. <b>N</b> or <b>Tab</b> (Shift + N or Shift + Tab, backwards) cycle the <b>enemies</b> in sight one by one, nearest to you first: it takes the view to each one and highlights it with its range (<b>M</b> puts the waypoint on it) and leaves it as your <b>designated target</b>. While piloting, <b>${keyLabel('desig')}</b> (Shift + ${keyLabel('desig')}, backwards) picks the designated target without opening the map, one enemy at a time, nearest to you first: on screen four magenta corners surround it with «◆ TARGET», what it is and its distance; off screen, a magenta arrow at the edge tells you which way to turn and how many degrees are left; on the compass and the minimap, a magenta ◆. The targeting pod and guided missiles prefer it; rockets (and the Apache's gun) aim at it by themselves when fired (rockets, with it nearly dead ahead and within 800 m); they aren't guided: if it moves, they miss. Once it is destroyed, it clears. <b>O</b> or <b>Esc</b> (or the ✕) go back. It is yours alone: your other units keep their orders. If you mark none, the nearest primary one is marked for you. <b>COMMAND</b> (Y) switches to the command view.`,
          false,
        ],
        [
          'Misiones',
          'Missions',
          `Eliges el escenario (desierto, selva, Pacífico o Ártico) y el vehículo; la misión es sorpresa y nunca se repite: se sortean el tipo, las defensas y el mapa (dónde está la base, las curvas de la carretera, lomas y montículos, río, lagos, costa, pueblos, bosques). En todas, el objetivo que gana la partida es <b>destruir la base enemiga</b>, igual que la tuya, a unos 4 km al norte y a un lado, junto a su propia ciudad: de ella despegan sus cazas y helicópteros y salen sus refuerzos. El mundo <b>no tiene límites</b>: el terreno se genera según avanzas, con más ciudades unidas por carretera, y junto a algunas hay <b>objetivos opcionales</b> (un convoy, un puesto antiaéreo o un depósito): destruirlos te trae blindaje, combustible y munición. A mitad de camino hay dos <b>avanzadas</b> (banderín en el mapa): sin enemigos cerca, quédate 8 s junto a una, en Apache o en blindado, y podrás rearmar en ella. Las columnas enemigas van por carretera: <b>destruye un puente</b> con bombas o misiles y tendrán que dar un rodeo hasta que lo reparen. Los edificios de las ciudades se derrumban, pero cuenta como daño civil. Cada uno de los cuatro tipos añade su objetivo propio, secundario: <b>ASALTO</b> (las tropas propias, aro verde, avanzan hacia la base enemiga), <b>RESCATE</b> (despeja la zona y el Black Hawk saca a los rehenes), <b>ATAQUE</b> (una refinería, un puesto de mando o un convoy) y <b>SUPERIORIDAD AÉREA</b> (tres oleadas de cazas y sus helicópteros). Puedes cambiar de aeronave en cualquier momento (${keyLabel('swap')}): la que dejas vuelve sola a la base, donde se repara y rearma.`,
          `You pick the scenario (desert, jungle, Pacific or Arctic) and the vehicle; the mission is a surprise and never repeats: the type, the defenses and the map (where the base is, the bends of the road, hills and mounds, river, lakes, coast, towns, forests) are drawn at random. In all of them, what wins the game is <b>destroying the enemy base</b>, a twin of yours some 4 km to the north and off to one side, next to its own city: its fighters and helicopters take off from it and its reinforcements set out from it. The world <b>has no limits</b>: the terrain is generated as you go, with more cities linked by roads, and next to some of them there are <b>optional targets</b> (a convoy, an AA post or a supply dump): destroying them brings you armor, fuel and ammo. Halfway there are two <b>outposts</b> (a pennant on the map): with no enemies nearby, stay next to one for 8 s, in the Apache or a tank, and you can rearm there. Enemy columns travel by road: <b>destroy a bridge</b> with bombs or missiles and they will have to take a detour until it is repaired. City buildings collapse, but that counts as civilian damage. Each of the four types adds its own secondary objective: <b>ASSAULT</b> (your own troops, green ring, push towards the enemy base), <b>RESCUE</b> (clear the zone and the Black Hawk picks up the hostages), <b>STRIKE</b> (a refinery, a command post or a convoy) and <b>AIR SUPERIORITY</b> (three waves of fighters and their helicopters). You can switch aircraft at any time (${keyLabel('swap')}): the one you leave flies back to base by itself, where it is repaired and rearmed.`,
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
          `En el Pacífico la base es un <b>portaaviones</b>: los aviones despegan y aterrizan en la cubierta, a 9 m sobre el mar (si te quedas corto, chocas con el casco), y el Apache se posa en el helipuerto de popa. Tres <b>lanchas de desembarco</b> llevan tanques e infantería propios (aro verde) a la playa; el enemigo les dispara y ellos responden. Cúbrelas y apóyalas luego hasta la <b>base enemiga</b>: cuentan para tomarla. Si hunden una lancha o caen todas las tropas, salen más del portaaviones.`,
          `In the Pacific the base is an <b>aircraft carrier</b>: planes take off and land on the deck, 9 m above the sea (come in short and you hit the hull), and the Apache sets down on the aft helipad. Three <b>landing craft</b> carry friendly tanks and infantry (green ring) to the beach; the enemy fires at them and they fire back. Cover them, then support them up to the <b>enemy base</b>: they count towards taking it. If a landing craft is sunk or all the troops fall, more leave the carrier.`,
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
          `Ninguna aeronave ni vehículo sale por su cuenta: toda tu fuerza (3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14) espera en la base hasta que le das una orden en la <b>vista de mando</b> (<b>${keyLabel('cmd')}</b>).`,
          `No aircraft or vehicle leaves on its own: your whole force (3 M1A1, 3 M2, 2 Apache, 2 A-10 and 2 F-14) waits at base until you give it an order in the <b>command view</b> (<b>${keyLabel('cmd')}</b>).`,
          false,
        ],
        [
          'Modo Mando',
          'Command mode',
          MOBILE
            ? `En el móvil la fuerza va sola: 3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14 (una de ellas es la tuya). Los aviones y los Apache salen a lo suyo por todo el frente (el F-14, cazas y helicópteros; el A-10, SAM y radares; el Apache, blindados); los M1A1 y los M2, infantería y blindados. Tú pilotas y los apoyas. Las destruidas vuelven a la base al cabo de 60 s. La vista de mando, con sus órdenes, está en el ordenador.`
            : `En todas las misiones y entrenamientos tienes a tu mando una fuerza: 3 M1A1, 3 M2, 2 Apache, 2 A-10 y 2 F-14 (una de ellas es la tuya). Esperan en la base hasta que les das una orden en la <b>vista de mando</b>: <b>${keyLabel('cmd')}</b> o <b>${keyLabel('obj')}</b> (con la misión; en pausa, si así está en Opciones). Todo se maneja con el <b>teclado</b>, en una sola barra (a la derecha; en Opciones, a la izquierda), sin pestañas: arriba el tiempo; el mensaje con las teclas que sirven ahora; tu fuerza, una línea por tipo; lo elegido; las órdenes; y la lista de <b>ENEMIGOS</b>, del más cercano a tu base al más lejano. Los alcances enemigos se ven siempre. <b>AYUDA</b> (H) dibuja el teclado entero y explica cada acción con ejemplos. La vista: <b>W A S D</b> la mueven (también el botón derecho o un dedo), RePág/AvPág o la rueda acercan, <b>Q</b> y <b>E</b> la giran, <b>R</b> y <b>V</b> la inclinan y <b>F</b> la centra; Espacio pausa. <b>Elegir:</b> <b>1–5</b> (1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2) cambian lo elegido de ese tipo sin tocar los demás (todas, una a una, de dos en dos, ninguna; Mayús: hacia atrás), así que Esc 4 4 4 5 5 deja M1A1·2 y M2·1; <b>0</b> elige todas (otra vez, ninguna); <b>G</b> y un número (1–9) guarda lo elegido como grupo o, sin nada elegido, elige el grupo (otra vez, centra la vista en él); <b>Esc</b> vacía. Con el ratón, clic en una ficha o una marca, o un recuadro. <b>A por un enemigo:</b> <b>N</b> recorre la lista y lo elige como objetivo; van las elegidas (<b>1–5</b>, <b>0</b>, <b>G + 1–9</b>, antes o después) e <b>Intro</b> les da ATACAR. <b>Órdenes:</b> solo cinco. T ATACAR, I IR y Z ZONA: W A S D llevan la cruz del centro al sitio e Intro la da; L LIBRE y B BASE, al momento. Con el ratón, clic derecho en el sitio. <b>J</b> cambia su ACTITUD y <b>O</b> y un número sus OBJETIVOS, tipo a tipo (1 cazas, 2 helicópteros, 3 SAM, 4 radar, 5 antiaéreos, 6 tanques, 7 camiones, 8 infantería; O 0, TODO): por ejemplo, los F-14 con O 1 O 2 cubren todo el espacio aéreo. Así puedes mandar 2 M1A1 y 3 M2 con un Apache a un objetivo, un A-10 y un Apache juntos al rescate, o los F-14 en LIBRE a por los cazas. Un <b>doble clic</b> en una marca (o Y con una sola elegida) te pone a sus mandos y la que dejas sigue con su orden. Cada unidad tiene blindaje, misiles y, las aeronaves, combustible: si le faltan o la dañan mucho, vuelve sola a rearmarse y luego sigue con su orden. Derribadas o destruidas, están de nuevo en la base al cabo de 60 s. Destruye la base enemiga y ganas.`,
          MOBILE
            ? `On mobile your force acts on its own: 3 M1A1, 3 M2, 2 Apache, 2 A-10 and 2 F-14 (one of them is yours). The aircraft and Apaches head out to their jobs across the whole front (the F-14, fighters and helicopters; the A-10, SAMs and radars; the Apache, armor); the M1A1s and M2s, infantry and armor. You fly and support them. Destroyed units are back at base after 60 s. The command view, with its orders, is on the computer.`
            : `In every mission and training you command a force: 3 M1A1, 3 M2, 2 Apache, 2 A-10 and 2 F-14 (one of them is yours). They wait at base until you give them an order in the <b>command view</b>: <b>${keyLabel('cmd')}</b> or <b>${keyLabel('obj')}</b> (with the mission; paused, if set so in Options). Everything works from the <b>keyboard</b>, in a single bar (on the right; in Options, on the left), with no tabs: at the top the time; the message with the keys that work now; your force, one line per type; the selection; the orders; and the list of <b>ENEMIES</b>, nearest your base first. Enemy ranges are always shown. <b>HELP</b> (H) draws the whole keyboard and explains every action with examples. The view: <b>W A S D</b> move it (also the right button or one finger), PgUp/PgDn or the wheel zoom, <b>Q</b> and <b>E</b> rotate it, <b>R</b> and <b>V</b> tilt it and <b>F</b> centers it; Space pauses. <b>Picking:</b> <b>1–5</b> (1 F-14, 2 A-10, 3 Apache, 4 M1A1, 5 M2) change what is picked of that type leaving the others alone (all, one by one, in pairs, none; Shift: backwards), so Esc 4 4 4 5 5 leaves M1A1·2 and M2·1; <b>0</b> picks all (again, none); <b>G</b> and a number (1–9) saves the selection as a group or, with nothing picked, picks the group (again, centers the view on it); <b>Esc</b> clears. With the mouse, click a card or a marker, or drag a box. <b>After an enemy:</b> <b>N</b> goes through the list and picks it as the target; the picked units go (<b>1–5</b>, <b>0</b>, <b>G + 1–9</b>, before or after) and <b>Enter</b> gives them ATTACK. <b>Orders:</b> only five. T ATTACK, I GO and Z ZONE: W A S D bring the center cross to the spot and Enter gives it; L FREE and B BASE, at once. With the mouse, right-click the spot. <b>J</b> changes their STANCE and <b>O</b> and a number their TARGETS, type by type (1 fighters, 2 helicopters, 3 SAM, 4 radar, 5 AA guns, 6 tanks, 7 trucks, 8 infantry; O 0, ALL): e.g. the F-14s with O 1 O 2 cover the whole airspace. So you can send 2 M1A1 and 3 M2 with an Apache to an objective, an A-10 and an Apache together to a rescue, or the F-14s on FREE after the fighters. <b>Double-click</b> a marker (or Y with one picked) to take its controls; the one you leave keeps its order. Each unit has armor, missiles and, aircraft, fuel: when short or badly damaged it goes back to rearm and then resumes its order. Shot down or destroyed, they are back at base after 60 s. Destroy the enemy base and you win.`,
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
          `La <b>dificultad</b> se elige en Opciones. Cuanto más alta, más daño, puntería y alcance enemigos, menos eficaces las bengalas y más refuerzos y eventos; en normal y difícil las unidades atacadas reciben apoyo de las cercanas. En <b>difícil</b> te apoyan siempre las otras dos aeronaves y tienes 3 vidas: al perderlas, la misión fracasa. Las misiones cumplidas guardan el mejor tiempo.`,
          `Set the <b>difficulty</b> in Options. The higher it is, the harder enemies hit, the better they aim and the farther they see, the less flares work and the more reinforcements and events there are; on normal and hard, units under attack get support from nearby ones. On <b>hard</b> the other two aircraft always support you and you have 3 lives: lose them all and the mission fails. Completed missions keep your best time.`,
          false,
        ],
        [
          'Entrenamiento',
          'Training',
          `Menú › ENTRENAMIENTO: hay siempre blancos en el mapa y, al destruir uno, aparece otro enseguida; no se acaba (se sale desde la pausa). En vuelo, <b>I</b> abre sus opciones, que se aplican al momento: <b>dificultad</b>, <b>bandidos</b> a la vez con el F-14 (uno o dos), <b>actitud</b> del enemigo (agresiva, o pasiva: no dispara), <b>defensa de la base</b> (sí o no) y <b>pareja</b> (no; en defensa: solo ataca lo que se te acerca; activa: va a por lo más cercano a ti), tipo de <b>caza</b> (con el F-14, también el <b>inicio</b>: de frente, a su cola o a tu cola, y el <b>aviso de maniobras</b> del caza) o de <b>blancos</b>, <b>tamaño</b> del grupo, cuántos grupos hay <b>activos a la vez</b> (1–6), <b>distancia</b> de aparición y <b>munición</b> o <b>blindaje</b> infinitos. El <b>marcador</b> (blancos, precisión y tiempo medio por blanco) se ve en ese menú y se pone a cero allí.`,
          `Menu › TRAINING: there are always targets on the map and, when you destroy one, another appears right away; it never ends (leave from the pause menu). In flight, <b>I</b> opens its options, applied at once: <b>difficulty</b>, <b>bandits</b> at a time with the F-14 (one or two), enemy <b>attitude</b> (aggressive, or passive: it does not fire), <b>base defense</b> (on or off) and <b>wingman</b> (off; defensive: only attacks what comes near you; active: goes after whatever is nearest you), <b>fighter</b> type (with the F-14, also the <b>start</b>: head-on, on its tail or on your tail, and the fighter <b>maneuver callouts</b>) or <b>target</b> type, group <b>size</b>, how many groups are <b>active at once</b> (1–6), spawn <b>distance</b> and infinite <b>ammo</b> or <b>armor</b>. The <b>scoreboard</b> (targets, accuracy and average time per target) is shown in that menu and reset there.`,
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
          `Con el A-10 y el F-14, <b>${keyLabel('strafeL')}</b> y <b>${keyLabel('strafeR')}</b> hacen un tonel a la izquierda o a la derecha: una vuelta completa sobre su eje con un desplazamiento lateral, que empieza y acaba con el alabeo que llevas (en pleno viraje, sigue virando igual). Mientras dura, las balas enemigas fallan más y, con bengalas en el aire, los misiles se van tras ellas. El A-10 lo hace algo más despacio. Con el Apache, esas teclas lo desplazan de lado.`,
          `With the A-10 and F-14, <b>${keyLabel('strafeL')}</b> and <b>${keyLabel('strafeR')}</b> roll left or right: a full turn around the long axis with a sideways slide, starting and ending at your current bank (mid-turn, it keeps turning the same way). While it lasts enemy bullets miss more and, with flares in the air, missiles go after them. The A-10 rolls a bit slower. With the Apache, those keys sidestep.`,
          false,
        ],
        [
          'Cámara',
          'Camera',
          `${keyLabel('cam')} cambia de cámara (Mayús + ${keyLabel('cam')}, hacia atrás; al cambiar, un aviso dice cuál llevas): cenital con el norte arriba, cenital orientada al rumbo, persecución (detrás de la aeronave) y <b>cabina</b> (desde el puesto del piloto; en los blindados, dos: la del <b>conductor</b>, asomado por su escotilla, y la del <b>jefe</b>, en la cúpula). ${keyLabel('zoom')} acerca y Mayús + ${keyLabel('zoom')} aleja (también + − o la rueda); en las cenitales, de muy cerca a muy lejos. En persecución y en cabina, el <b>teclado numérico</b> mira alrededor (8 delante, 2 atrás, 4 / 6 lados, 7 / 9 / 1 / 3 diagonales, 5 al suelo): con <b>Bloq Num</b> activo la vista se queda hasta volver al frente con 8; sin él, solo mientras mantienes la tecla.`,
          `${keyLabel('cam')} switches camera (Shift + ${keyLabel('cam')} goes back; a notice names the one you switch to): top-down with north up, top-down aligned with your heading, chase (behind the aircraft) and <b>cockpit</b> (from the pilot's seat; armor has two: the <b>driver</b>, head out of the hatch, and the <b>commander</b>, in the cupola). ${keyLabel('zoom')} zooms in and Shift + ${keyLabel('zoom')} zooms out (also + − or the wheel); in the top-down views, from very close to very far. In chase and cockpit views the <b>numeric keypad</b> looks around (8 ahead, 2 behind, 4 / 6 sides, 7 / 9 / 1 / 3 diagonals, 5 down): with <b>Num Lock</b> on the view stays until you go back to the front with 8; with it off, only while you hold the key.`,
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
          `El <b>M1A1 Abrams</b> y el <b>M2 Bradley</b> salen y se rearman (parados en el recuadro amarillo) en el parque de blindados, junto a la base (en el Pacífico, en la playa). ${keyLabel('fwd')}/${keyLabel('back')} avanzan, frenan y dan marcha atrás; ${keyLabel('left')}/${keyLabel('right')} giran el casco, también parados. Las <b>flechas</b> apuntan: ← → (o ${keyLabel('strafeL')}/${keyLabel('strafeR')}) giran la torreta, que no se mueve al girar el casco, y ${keyLabel('level')} la pone al frente; ↑ ↓ (o ${keyLabel('up')}) suben o bajan la mira (ver «Puntería de los blindados»). <b>${keyLabel('down')}</b> fija la torreta al casco en el ángulo que lleva (gira con él) y, otra vez, la libera. La persecución sigue a la torreta. No cruzan el río salvo por el puente ni el mar; los árboles los derriban al pasar, frenando. Las <b>rocas</b> son coberturas: detrás de una, ni tanques ni lanzacohetes te pueden disparar (y paran sus proyectiles), aunque tampoco tus disparos pasan por encima. Los <b>árboles</b> solo ocultan: uno suelto no te tapa, un bosque sí (los hay agrupados por el frente, junto a pistas de tierra que llevan a los complejos enemigos, protegidos con sacos terreros y búnkeres); las balas los atraviesan, aunque a fuerza de impactos tumban uno, igual que los blindados y las explosiones. Con el mando, el stick derecho mueve la torreta y el cañón; en táctil, la torreta sigue sola al blanco de la cámara.`,
          `The <b>M1A1 Abrams</b> and <b>M2 Bradley</b> start and rearm (stopped inside the yellow box) at the armor park, next to the base (on the beach in the Pacific). ${keyLabel('fwd')}/${keyLabel('back')} drive, brake and reverse; ${keyLabel('left')}/${keyLabel('right')} turn the hull, even when stopped. The <b>arrow keys</b> aim: ← → (or ${keyLabel('strafeL')}/${keyLabel('strafeR')}) traverse the turret, which holds its heading when the hull turns, and ${keyLabel('level')} brings it to the front; ↑ ↓ (or ${keyLabel('up')}) raise or lower the sight (see “Armor gunnery”). <b>${keyLabel('down')}</b> locks the turret to the hull at its current angle (it turns with it) and, pressed again, frees it. The chase camera follows the turret. They cannot cross the river except over the bridge, nor the sea; trees are knocked down as they pass, slowing them. <b>Rocks</b> are cover: behind one, tanks and rocket launchers cannot fire at you (and it stops their rounds), though your shots won't pass over it either. <b>Trees</b> only conceal: a lone tree won't hide you, a wood will (there are woods along the front, next to dirt tracks leading to the enemy sites, which are protected with sandbags and bunkers); bullets go through them, though enough hits knock one down, as do armor and explosions. With a gamepad, the right stick moves turret and gun; on touch, the turret follows the camera's target by itself.`,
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
          `En el Apache, <b>${keyLabel('sight')}</b> abre la mira del tirador: la cámara del morro con aumento ×3, ×6 o ×12 (${keyLabel('zoom')} más, Mayús + ${keyLabel('zoom')} menos; también + − o la rueda). Solo las <b>flechas</b> mueven la mira (↑ ↓ la suben o bajan, ← → la giran; Mayús, más fino); ${keyLabel('fwd')} ${keyLabel('left')} ${keyLabel('back')} ${keyLabel('right')}, ${keyLabel('strafeL')} ${keyLabel('strafeR')} y ${keyLabel('up')} ${keyLabel('down')} siguen pilotando el helicóptero. El láser mide solo la distancia y el cañón apunta al centro con la caída compensada y la ráfaga más agrupada; el Hellfire fija el blanco del centro. ${keyLabel('sight')} otra vez para salir.`,
          `On the Apache, <b>${keyLabel('sight')}</b> opens the gunner's sight: the nose camera with ×3, ×6 or ×12 magnification (${keyLabel('zoom')} in, Shift + ${keyLabel('zoom')} out; also + − or the wheel). Only the <b>arrow keys</b> move the sight (↑ ↓ raise or lower it, ← → turn it; Shift, finer); ${keyLabel('fwd')} ${keyLabel('left')} ${keyLabel('back')} ${keyLabel('right')}, ${keyLabel('strafeL')} ${keyLabel('strafeR')} and ${keyLabel('up')} ${keyLabel('down')} keep flying the helicopter. The laser ranges by itself and the gun aims at the center with drop compensated and a tighter burst; the Hellfire locks the target in the center. ${keyLabel('sight')} again to leave.`,
          false,
        ],
        [
          'Puntería de los blindados',
          'Armor gunnery',
          `Apuntas con la <b>mira</b> (${keyLabel('strafeL')}/${keyLabel('strafeR')} la torreta, ${keyLabel('up')} o ↑ ↓ la elevación) y el cañón se eleva solo sobre ella según la distancia: el <b>láser</b> (${keyLabel('gear')}) fija la mira en el blanco elegido (o en el que tengas en la mira), lo sigue y mide la distancia sin parar; ${keyLabel('gear')} otra vez o mover la mira lo suelta. Sin medir, se ajusta a 500 m. Un toque corto mueve muy poco y, mantenida, la tecla acelera; con <b>Mayús</b> todo va a un 20 %. ${keyLabel('sight')} abre la <b>vista del tirador</b>: la mira ampliada (×3, ×6 o ×12: ${keyLabel('zoom')} más, Mayús + ${keyLabel('zoom')} menos; también + − o la rueda), con la escala en milésimas, la distancia, la elevación y el estado del cañón; más aumento, giro más lento. Con el mando, el stick derecho apunta, pulsarlo mide y la cruceta derecha abre la mira. En táctil la mira sigue y mide sola el blanco de la cámara; la mira ampliada, en el botón MIRA del mapa.`,
          `You aim with the <b>sight</b> (${keyLabel('strafeL')}/${keyLabel('strafeR')} turret, ${keyLabel('up')} or ↑ ↓ elevation) and the gun elevates over it by itself for the range: the <b>laser</b> (${keyLabel('gear')}) locks the sight on the chosen target (or the one in the sight), tracks it and keeps measuring the range; ${keyLabel('gear')} again or moving the sight releases it. Unmeasured, it is set for 500 m. A short tap moves very little and holding the key speeds up; with <b>Shift</b> everything goes at 20 %. ${keyLabel('sight')} opens the <b>gunner's sight</b>: the magnified sight (×3, ×6 or ×12: ${keyLabel('zoom')} in, Shift + ${keyLabel('zoom')} out; also + − or the wheel), with the mil scale, range, elevation and gun status; more magnification, slower traverse. On a gamepad, the right stick aims, clicking it lases and the D-pad right opens the sight. On touch, the sight tracks and ranges the camera's target by itself; the magnified sight is the SIGHT button on the map.`,
          false,
        ],
        [
          'Armas de los blindados',
          'Armor weapons',
          `M1A1: ametralladora coaxial (1), cañón de 120 mm con perforante <b>APFSDS</b> (2, contra carros) y de carga hueca <b>HEAT</b> (3, explosiva, contra todo), que comparten la recarga de unos 4 s, y la <b>M2</b> de 12,7 mm del jefe (4). M2 Bradley: cañón <b>Bushmaster</b> de 25 mm con explosiva (1) o perforante (2), que también derriba helicópteros, el <b>TOW</b> (3, guiado; solo parado, con el lanzador arriba: dos listos y luego recarga) y la coaxial (4). El 0 deja sin arma (no dispara). ${keyLabel('flares')} lanza <b>humo</b>: tras la cortina el enemigo no te ve ni te dispara y los misiles pueden perderte. Contra ellos disparan los tanques (desde lejos), los soldados con lanzacohetes y los helicópteros con misiles; las balas apenas les hacen daño. El blindaje es mayor de frente que de lado, y menor por detrás.`,
          `M1A1: coaxial machine gun (1), 120 mm gun with <b>APFSDS</b> sabot (2, against tanks) and <b>HEAT</b> (3, explosive, against anything), sharing a ~4 s reload, and the commander's <b>M2</b> .50 cal (4). M2 Bradley: 25 mm <b>Bushmaster</b> with high explosive (1) or armor-piercing (2), which also brings down helicopters, the <b>TOW</b> (3, guided; only when stopped, with the launcher raised: two ready, then a reload) and the coaxial (4). 0 leaves no weapon selected (it won't fire). ${keyLabel('flares')} fires <b>smoke</b>: behind the screen the enemy cannot see or shoot you and missiles may lose you. Tanks (from long range), soldiers with rocket launchers and helicopters with missiles fire at them; bullets barely hurt them. Armor is thickest at the front, thinner at the sides and thinnest at the rear.`,
          false,
        ],
        [
          'Qué ataca cada aeronave',
          'What each aircraft attacks',
          `<b>A-10</b> · lo mejor: <b>tanques y columnas blindadas, lanzaderas SAM, antiaéreos, radar y cuarteles</b>. Su cañón GAU-8 deshace un tanque en una ráfaga corta, el Maverick fija a 1000 m y las MK-82 arrasan grupos y edificios. Peor contra helicópteros e infantería dispersa: pasa deprisa y no puede quedarse.<br><br><b>Apache</b> · lo mejor: <b>helicópteros, infantería, camiones y los enemigos pegados a rehenes o tropas propias</b>. Se queda quieto, apunta con calma y se esconde tras árboles y edificios. También destruye tanques con sus 8 Hellfire, que fijan a 1000 m (1500 m con la mira del TADS), y su cañón necesita más tiempo.<br><br><b>F-14</b> · solo <b>cazas y helicópteros</b>: sus misiles no sirven contra tierra.<br><br><b>Blancos comunes del Apache y el A-10:</b> tanques, camiones, antiaéreos, lanzaderas SAM, radar, cuarteles e infantería. Los dos pueden destruirlos todos; cambia lo fácil que les resulta.`,
          `<b>A-10</b> · best at: <b>tanks and armored columns, SAM launchers, AA guns, radar and barracks</b>. Its GAU-8 gun shreds a tank in one short burst, the Maverick locks on at 1000 m and the MK-82s flatten groups and buildings. Worse against helicopters and scattered infantry: it flies past quickly and cannot linger.<br><br><b>Apache</b> · best at: <b>helicopters, infantry, trucks and enemies close to hostages or your own troops</b>. It hovers, takes its time to aim and hides behind trees and buildings. It also destroys tanks with its 8 Hellfires, which lock on at 1000 m (1500 m with the TADS sight), and its gun needs longer.<br><br><b>F-14</b> · only <b>fighters and helicopters</b>: its missiles are useless against the ground.<br><br><b>Targets shared by the Apache and the A-10:</b> tanks, trucks, AA guns, SAM launchers, radar, barracks and infantry. Both can destroy all of them; what changes is how easy it is.`,
          false,
        ],
        [
          'Armas',
          'Weapons',
          `Las miras rojas del HUD marcan dónde impacta cada arma: el retículo del cañón, el rombo de los cohetes y el círculo de la bomba (con una línea desde la aeronave). Si van a dar en un blanco parpadean y suena un pitido. Cada acierto suena con un clic y unas marcas blancas en aspa sobre el blanco; al destruirlo, en rojo, con su nombre («TANQUE DESTRUIDO»). El Hellfire y el Maverick fijan solos el blanco que tengas delante: cuadrado con rombo y LOCK. Contra helicópteros o cazas, el cañón muestra el punto de adelanto. En el panel, el esquema del armamento muestra dónde va cada arma en la aeronave (con su tecla y lo que queda) y la cámara del blanco enfoca el blanco del radar o el fijado, con su distancia, velocidad, rumbo, altura y coordenadas, y una barra que dice si el arma elegida le alcanza (o cuánto te falta). El detector de amenazas (RWR) señala en un círculo de dónde vienen: S SAM, A antiaéreo, F caza, H helicóptero y M misil (rojo); con rombo, las que te tienen a tiro. Antes de lanzarte un misil, la lanzadera SAM y el caza <b>te siguen con el radar y te fijan</b>: mientras te siguen oyes un doble pitido grave cada vez más seguido, el detector las enmarca en ámbar con TRK y un arco ámbar alrededor del centro de la pantalla señala de dónde vienen (arriba, delante; abajo, detrás); al fijarte, un gorjeo continuo, el marco y el arco en rojo parpadeando con LOCK y el aviso «¡CAZA TE FIJA!» o «¡SAM TE FIJA!». Es el momento de romper: un viraje fuerte para sacarte de su morro o un tonel deshacen el fijado del caza; contra el SAM, vuela bajo o ponte tras un obstáculo. El F-14 lleva además un radar con los cazas, su rumbo y su altura y el alcance del misil. En los aviones, la barra de gases enciende AB con el postquemador; el viento se ve junto a la brújula y en el minimapa (la flecha apunta hacia donde empuja).`,
          `The red HUD sights mark where each weapon hits: the gun reticle, the rocket diamond and the bomb circle (with a line from the aircraft). When they're on a target they blink and beep. Each hit clicks and shows white X marks on the target; when it's destroyed they turn red with its name («TANK DESTROYED»). The Hellfire and the Maverick lock on by themselves to the target ahead of you: box with a diamond and LOCK. Against helicopters or fighters, the gun shows the lead point. On the panel, the weapons diagram shows where each weapon hangs on the aircraft (with its key and what's left) and the targeting camera zooms in on the radar or locked target, with its range, speed, heading, altitude and coordinates, and a bar telling whether the selected weapon can reach it (or how far off you are). The threat detector (RWR) shows on a circle where threats come from: S SAM, A AA gun, F fighter, H helicopter and M missile (red); with a diamond, those that have you in range. Before firing a missile at you, SAM launchers and fighters <b>track you with radar and lock on</b>: while tracking you hear a low double beep that speeds up, the detector boxes them in amber with TRK and an amber arc around the screen center shows where they are (top, ahead; bottom, behind); once locked, a continuous warble, the box and arc turn red and blink with LOCK, and the warning “FIGHTER LOCK!” or “SAM LOCK!”. That's the time to break: a hard turn to get out of its nose or a barrel roll breaks a fighter's lock; against a SAM, fly low or get behind cover. The F-14 also carries a radar with the fighters, their heading and altitude and the missile's range. On the jets, the throttle bar lights AB with the afterburner; the wind is shown next to the compass and on the minimap (the arrow points where it pushes).`,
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
          `Los <b>antiaéreos</b> alcanzan a cualquier altura y esperan en silencio, con el radar apagado, hasta tenerte cerca. Destruye el <b>radar</b>: los antiaéreos pierden precisión y los SAM alcance, y deja de avisarles. El enemigo <b>se avisa por radio</b>: la unidad que te ve (o que ve caer a otra) alerta a las de alrededor, que se giran hacia ti, se ponen a cubierto o vienen a buscarte; si caen muchas juntas, <b>pide helicópteros</b>. Las lanzaderas SAM cambian de sitio tras disparar, los convoyes llevan escolta y se dispersan, los tanques sueltan humo contra los misiles guiados y los helicópteros atacan en pareja, uno de frente y otro por detrás. Los tanques y la infantería <b>avanzan por turnos</b>, unos cubriendo a los otros, y el enemigo prepara <b>emboscadas</b> en los bosques junto al camino de tus tropas: esperan callados hasta tenerlas cerca. Un <b>mando enemigo</b> mira todo el frente: manda reservas a la zona más presionada, contraataca con blindados el avance de tus tropas, repliega lo que está perdido y, si una zona se queda sin antiaéreos, la cubre con helicópteros. Los <b>tanques</b> solo te alcanzan si vuelas bajo; la <b>infantería</b>, de cerca. Ninguna unidad te ve a través de rocas, edificios o un bosque: escóndete tras ellos para acercarte sin que den la alarma.`,
          `<b>AA guns</b> reach any altitude and wait in silence, radar off, until you are close. Destroy the <b>radar</b>: AA guns lose accuracy and SAMs range, and it stops warning them. The enemy <b>radios each other</b>: the unit that sees you (or sees another fall) alerts those around it, which turn towards you, take cover or come looking for you; if many fall together, it <b>calls in helicopters</b>. SAM launchers relocate after firing, convoys have an escort and scatter, tanks pop smoke against guided missiles and helicopters attack in pairs, one from the front and one from behind. Tanks and infantry <b>advance in turns</b>, some covering the others, and the enemy sets <b>ambushes</b> in the woods along your troops' path: they wait silently until the troops are close. An <b>enemy commander</b> watches the whole front: it sends reserves to the zone under most pressure, counterattacks your troops' advance with armor, pulls back what is lost and, if a zone loses its AA, covers it with helicopters. <b>Tanks</b> only hit you if you fly low; <b>infantry</b>, up close. No unit sees you through rocks, buildings or a forest: hide behind them to get close without raising the alarm.`,
          false,
        ],
        [
          'Misiles SAM',
          'SAM missiles',
          `Las lanzaderas disparan misiles que te persiguen: suelta <b>bengalas (${keyLabel('flares')})</b> o esquiva con un giro brusco. Una flecha roja en el borde de la pantalla te dice por dónde viene, y el pitido se acelera cuanto más cerca está. <b>Volar bajo</b> ayuda: por debajo de 20 m el radar te ve más tarde y de más cerca, los edificios y árboles te esconden y los misiles que te persiguen pueden perderte; a 5 m o menos del suelo no te ve. Los <b>helicópteros</b> enemigos patrullan y te rodean al verte. Los <b>convoyes</b> recorren su ruta.`,
          `Launchers fire missiles that chase you: drop <b>flares (${keyLabel('flares')})</b> or break hard. A red arrow at the edge of the screen shows where it's coming from, and the beep speeds up as it gets closer. <b>Flying low</b> helps: below 20 m the radar sees you later and closer, buildings and trees hide you and missiles chasing you may lose you; at 5 m or less above the ground it can't see you. Enemy <b>helicopters</b> patrol and circle you once they spot you. <b>Convoys</b> follow their route.`,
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
          `Los vehículos no llevan luces: de noche el enemigo te ve más tarde y apunta peor. ${keyLabel('nvg')}: visión nocturna (verde), que aclara la escena; ${keyLabel('flir')}: cámara térmica.`,
          `Vehicles carry no lights: at night the enemy spots you later and aims worse. ${keyLabel('nvg')}: night vision (green), which brightens the scene; ${keyLabel('flir')}: thermal camera.`,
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
// ---- ACERCA DE ----
// → spec.md §16 Menús y opciones
// la versión publicada (RELEASE, js/release.js: la escribe el hook pre-commit), su fecha y hora locales,
// el commit sobre el que se hizo (el anterior: el suyo no se puede saber al hacerlo), three.js y el repositorio
let aboutBack = 0;
function aboutHtml() {
  const R = typeof RELEASE === 'object' ? RELEASE : null,
    d = R && new Date(R.date),
    when =
      d && !isNaN(d) ? d.toLocaleString(isEN() ? 'en-GB' : 'es-ES', { dateStyle: 'long', timeStyle: 'short' }) : '—',
    row = (k, v) => `<tr><td>${tr(k)}</td><td><b>${v}</b></td></tr>`;
  return `<div class="help about"><p>${tr('Juego arcade de ataque aéreo y combate terrestre en el navegador: AH-64 Apache, A-10, F-14, M1A1 Abrams y M2 Bradley.')}</p>
<table>${row('Versión', R ? `${tr('compilación')} ${R.build}` : '—')}${row('Publicada', when)}${row('Sobre el commit', R?.parent ? `<a href="https://github.com/malbot042/chopper/commit/${R.parent}" target="_blank" rel="noopener">${R.parent}</a>` : '—')}${row('Código', R ? R.version : '—')}${row('Motor 3D', `three.js r${THREE.REVISION}`)}${row('Sin conexión', 'serviceWorker' in navigator && navigator.serviceWorker.controller ? tr('sí, en caché') : tr('no'))}</table>
<p>${tr('Código y novedades:')} <a href="https://github.com/malbot042/chopper" target="_blank" rel="noopener">github.com/malbot042/chopper</a></p></div>`;
}

const menuEl = $('menu'),
  menuBody = $('menuBody');
let menuMode = null,
  menuPage = 'main',
  menuFocus = 0,
  menuItems = [];
let missionTime = 0,
  missionDone = false,
  endTimer = -1;

// → spec.md §9.6 Valoración y progreso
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
// → spec.md §9.1 Misiones aleatorias
// misiones: el escenario elegido en su menú (luego, el vehículo); la misión se sortea al empezar
let misScenario = SCENARIO_IDS[0];
const MIS_HTML = () =>
  `<p class="bdesc">${tr('Cada misión es nueva: eliges el escenario y, al empezar, se sortean el tipo (asalto, rescate, ataque o superioridad aérea), sus defensas y el mapa.')} ${tr('Los enemigos disparan según la dificultad ({d}).', { d: tr(D().name) })}</p>`;
// en el menú de aeronaves, el foco empieza en la siguiente a la que vuelas
const swapFocus = () => (SWAP_ORDER.indexOf(AIRCRAFT) + 1) % SWAP_ORDER.length;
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
            [tr('ACERCA DE'), () => ((aboutBack = menuFocus), go('about'))],
            [tr('REINICIAR MISIÓN'), () => startMission(MISSION.id)],
            [tr('MENÚ PRINCIPAL'), toTitle],
          ],
        }
      : {
          items: [
            [tr('MISIONES'), () => go('missions')],
            [tr('ENTRENAMIENTO'), () => go('training')],
            [tr('VUELO LIBRE'), () => go('free')],
            [tr('OPCIONES'), () => go('options')],
            [tr('AYUDA'), () => ((helpBack = menuFocus), go('help'))],
            ...(isTouch() ? [] : [[tr('TECLADO'), () => go('keys')]]),
            [tr('ACERCA DE'), () => ((aboutBack = menuFocus), go('about'))],
          ],
        },
    about: {
      title: tr('ACERCA DE'),
      html: aboutHtml(),
      items: [[tr('VOLVER'), () => go('main', aboutBack)]],
    },
    missions: {
      title: tr('MISIONES'),
      html: MIS_HTML(),
      items: SCENARIO_IDS.map(sc => [
        `<b>${tr(SCENARIOS[sc].name)}</b><span class="scn">${tr('MISIÓN ALEATORIA')}</span>`,
        () => {
          misScenario = sc;
          go('misac');
        },
      ]).concat([[tr('VOLVER'), () => go('main', 0)]]),
    },
    // el vehículo, y a jugar: la misión (tipo, defensas y mapa) es sorpresa hasta empezar
    misac: {
      title: `${tr('MISIONES')} · ${tr(SCENARIOS[misScenario].name)}`,
      items: [
        ...['apache', 'a10', 'f14', ...GROUND_TYPES].map(a => [
          `${AIRCRAFT_INFO[a].name} <span class="val">${tr(GROUND_TYPES.includes(a) ? 'EN MARCHA' : 'DESPEGAR')}</span>`,
          () => startMission(`op-${misScenario}`, a),
        ]),
        [tr('VOLVER'), () => go('missions', SCENARIO_IDS.indexOf(misScenario))],
      ],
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
      ]).concat([[tr('VOLVER'), () => go('main', 1)]]),
    },
    trainsc: {
      title: `${tr('ENTRENAMIENTO')} · ${AIRCRAFT_INFO[trainAircraft].short}`,
      html: `<p class="bdesc">${tr(TRAINING_INFO[trainAircraft].desc)}</p>`,
      items: SCENARIO_IDS.map(sc => [
        tr(SCENARIOS[sc].name),
        () => startMission(`entreno-${trainAircraft}-${sc}`, trainAircraft),
      ]).concat([[tr('VOLVER'), () => go('training', trainIndex)]]),
    },
    // vuelo libre: escenario y aeronave, y a volar (sin objetivos ni enemigos)
    // → spec.md §16 Menús y opciones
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
      ]).concat([[tr('VOLVER'), () => go('main', 2)]]),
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
            if (!settings.autoQ) setAutoLevel(gpuSafe ? GPU_SAFE_LEVEL : 0);
            saveSettings();
            go('options', 3);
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
            go('options', 6);
          },
        ],
        [
          `${tr('VOZ DE RADIO')} <span class="val">${tr(!radioOk ? 'NO DISPONIBLE' : settings.voice ? 'SÍ' : 'NO')}</span>`,
          () => {
            settings.voice = !settings.voice;
            saveSettings();
            if (!settings.voice) radioStop();
            go('options', 7);
          },
        ],
        [
          `IDIOMA · LANGUAGE <span class="val">${isEN() ? 'ENGLISH' : 'ESPAÑOL'}</span>`,
          () => {
            settings.lang = isEN() ? 'es' : 'en';
            applySettings();
            go('options', 8);
          },
        ],
        // dónde va la consola de la vista de mando (command.js); en vertical, siempre abajo (en el móvil, sin
        // vista de mando, no sale)
        ...(MOBILE
          ? []
          : [
              [
                `${tr('CONSOLA DEL MANDO')} <span class="val">${tr(CMD_DOCK_NAME[cmdDockSet()])}</span>`,
                () => {
                  cmdDockNext();
                  go('options', 9);
                },
              ],
            ]),
        // el mapa (O) en pausa o no (command.js, openCmd)
        [
          `${tr('PAUSA EN EL MAPA')} <span class="val">${tr(settings.mapPause ? 'SÍ' : 'NO')}</span>`,
          () => {
            settings.mapPause = !settings.mapPause;
            saveSettings();
            go('options', MOBILE ? 9 : 10);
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
                  go('options', 11);
                },
              ],
            ]),
        [tr('VOLVER'), () => go('main', 3)],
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
                trainItem('ACTIVOS A LA VEZ', String(T.active), d =>
                  setTrain('active', ((T.active - 1 + d + TRAIN_ACTIVE_MAX) % TRAIN_ACTIVE_MAX) + 1),
                ),
              ]),
          trainItem('DISTANCIA', tr(TRAIN_DIST[T.dist]), cyc('dist', 3)),
          trainItem('ACTITUD', tr(T.passive ? 'PASIVA' : 'AGRESIVA'), () => setTrain('passive', !T.passive)),
          trainItem('DEFENSA DE LA BASE', yn(T.baseDef), () => setTrain('baseDef', !T.baseDef)),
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
        html: `${MISSION?.training ? `<p class="bdesc"><b>${trainStatsHtml()}</b></p>` : ''}<p class="bdesc">${tr('Se aplica al momento y se guarda. Bandidos: los que aparecen a la vez. Activos a la vez: cuántos grupos enemigos hay siempre en el mapa (al destruir uno, aparece otro enseguida). Pasiva: el enemigo no dispara.')}</p>`,
      };
    })(),
    // → spec.md §8.3 Flota y relevo de aeronave (tecla T)
    // T (o PAUSA › CAMBIAR DE AERONAVE): las tres aeronaves; la que vuelas, marcada, sigue el vuelo
    swap: {
      title: tr('CAMBIAR DE AERONAVE'),
      items: [
        ...SWAP_ORDER.map(a => {
          const tag =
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
                    : 'EN LA BASE';
          return [
            `${AIRCRAFT_INFO[a].name} <span class="val">${tr(tag)}</span>`,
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
      // 🔊 ESCUCHAR: lee el tema en voz alta (otra vez, o al salir de la página, se calla)
      items: [
        ...(radioOk
          ? [
              [
                helpReadLabel(),
                () => {
                  if (readingOn) return readStop();
                  readAloud(
                    `${isEN() ? helpTopic()[1] : helpTopic()[0]}. ${isEN() ? helpTopic()[3] : helpTopic()[2]}`,
                    helpReadPaint,
                  );
                  helpReadPaint();
                },
                'read',
              ],
            ]
          : []),
        [tr('VOLVER'), () => go('help', helpIndex())],
      ],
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
        [tr('VOLVER'), () => go('main', 5)],
      ],
    },
    end: {
      title: tr(missionFailed ? 'MISIÓN FALLIDA' : 'MISIÓN CUMPLIDA'),
      html: MISSION ? statsHtml() : '',
      items: [
        // sin SEGUIR VOLANDO: la misión ha acabado. Misión aleatoria: la misma (su semilla: misión, defensas y mapa) u otra nueva en el escenario
        ...(MISSION?.random
          ? [
              [tr('REPETIR ESTA MISIÓN'), () => startMission(MISSION.id, AIRCRAFT, MAP_SEED)],
              [tr('OTRA MISIÓN'), () => startMission(MISSION.id)],
            ]
          : [[tr('REPETIR MISIÓN'), () => startMission(MISSION.id)]]),
        [tr('MENÚ PRINCIPAL'), toTitle],
      ],
    },
  };
}
function setQuality(v) {
  settings.quality = THREE.MathUtils.clamp(v, 0, 2);
  applySettings();
  go('options', 1);
}
// → spec.md §16 Menús y opciones · §18 Rendimiento
function setRes(v) {
  settings.res = THREE.MathUtils.clamp(v, 0, RES.length - 1);
  applySettings();
  go('options', 2);
}
function setDiff(v) {
  settings.diff = v;
  saveSettings();
  go('options', 5);
}
function setTime(v) {
  settings.time = (v + 4) % 4;
  applySettings();
  go('options', 0);
}
// → spec.md §16 Menús y opciones
// barra de nivel para Opciones (calidad, resolución, sonido): ▮▮▮▯▯
const bar = (n, max) => '▮'.repeat(n) + '▯'.repeat(max - n);
function setVolume(v) {
  settings.volume = THREE.MathUtils.clamp(v, 0, 5);
  applySettings();
  go('options', 4);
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
// opciones de barra por fila de la página de opciones: [función, ajuste] (← → las bajan o suben)
// (RESOLUCIÓN: → llena la barra, más resolución; su índice va al revés)
const OPT_SLIDERS = {
  0: [setTime, 'time'],
  1: [setQuality, 'quality'],
  2: [v => setRes(2 * settings.res - v), 'res'],
  4: [setVolume, 'volume'],
};
const isTouch = () => document.body.classList.contains('touch');
// columnas de la página (p.cols): menuCols guarda dónde empieza y acaba cada una, para ← →
let menuCols = [];
// el botón 🔊 de la ayuda: ESCUCHAR o, mientras lee, PARAR (sin redibujar la página: no salta el texto)
const helpReadLabel = () => (readingOn ? `■ ${tr('PARAR')}` : `🔊 ${tr('ESCUCHAR')}`);
function helpReadPaint() {
  const b = menuBody.querySelector('button.read');
  if (b) b.textContent = helpReadLabel();
}
function go(page, focus = 0) {
  if (page !== 'helpSec' && readingOn) readStop(); // (la ayuda leída se calla al salir de ella)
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
    // ← →: bajar o subir las opciones de barra (hora, calidad, resolución, sonido)
    const d = ['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1,
      [set, key] = OPT_SLIDERS[menuFocus];
    set(settings[key] + d);
    beep(660, 0.04, 'square', 0.03);
  } else if (menuItems[menuFocus]?.[3] && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
    menuItems[menuFocus][3](['ArrowRight', 'KeyD'].includes(e.code) ? 1 : -1); // filas con ← → propias
    beep(660, 0.04, 'square', 0.03);
  } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) activate();
  else if (e.code === 'Escape') {
    if (menuPage === 'misac') go('missions', SCENARIO_IDS.indexOf(misScenario));
    else if (menuPage === 'train' || menuPage === 'swap') closeMenu();
    else if (menuPage === 'helpSec') go('help', helpIndex());
    else if (menuPage === 'freeac') go('free', SCENARIO_IDS.indexOf(freeScenario));
    else if (menuPage === 'trainsc') go('training', trainIndex);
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
  if (readingOn) readStop();
  menuMode = null;
  paused = false;
  menuEl.classList.remove('show');
  autoQ.warm = 2;
  autoQ.t = autoQ.frames = 0;
  document.body.classList.remove('in-menu');
  if (audio && settings.sound) audio.resume();
}
