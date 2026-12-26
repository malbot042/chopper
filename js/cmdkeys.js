// → requirements.md §8.6 Modo Mando
// El teclado del modo Mando: lo que hace cada tecla, para dibujarlo en la AYUDA (pestaña TECLADO,
// command.js) y en la documentación (tools/teclado.mjs → docs/teclado-mando.svg y docs/HOWTO.md).
// Solo datos (sin usar nada de otros ficheros), para que la herramienta pueda leerlo en Node.
// Cada tecla: k (lo que pone en la tapa), w (ancho, en teclas), g (grupo), t (rótulo corto [es, en]),
// s (con Mayús [es, en]), d (qué hace [es, en]); sin g, una tecla que el Mando no usa; gap, un hueco.
const CMD_KB_GROUPS = {
  vista: { name: ['VISTA', 'VIEW'], color: '#7fd8ff' },
  elegir: { name: ['ELEGIR', 'PICK'], color: '#8fe08f' },
  orden: { name: ['ÓRDENES', 'ORDERS'], color: '#ffc857' },
  enemigo: { name: ['ENEMIGO Y OBJETIVO', 'ENEMY AND TARGET'], color: '#ff8a7a' },
  consola: { name: ['CONSOLA', 'CONSOLE'], color: '#c9b2ff' },
};
const CMD_KB_ROWS = [
  [
    {
      k: 'Esc',
      g: 'elegir',
      t: ['VACIAR', 'CLEAR'],
      d: [
        'Por pasos: olvida la orden a medias o el objetivo elegido; luego vacía lo elegido; la siguiente cierra la vista.',
        'Step by step: drops the half-given order or the picked target; then clears the selection; the next one closes the view.',
      ],
    },
  ],
  [
    { k: 'º' },
    ...[
      ['1', 'F-14'],
      ['2', 'A-10'],
      ['3', 'APACHE'],
      ['4', 'M1A1'],
      ['5', 'M2'],
    ].map(([k, n]) => ({
      k,
      g: 'elegir',
      t: [n, n],
      s: ['ATRÁS', 'BACK'],
      d: [
        `Los ${n}: cada pulsación cambia cuáles van elegidos sin tocar los demás tipos (todos, uno a uno, de dos en dos, ninguno); Mayús, al revés. Con un objetivo elegido, quién va de ese tipo.`,
        `The ${n}s: each press changes which ones are picked, leaving the other types alone (all, one by one, in pairs, none); Shift goes backwards. With a target picked, who goes of that type.`,
      ],
    })),
    { k: '6' },
    { k: '7' },
    { k: '8' },
    { k: '9' },
    {
      k: '0',
      g: 'elegir',
      t: ['TODAS', 'ALL'],
      d: [
        'Todas tus unidades; si ya lo están, ninguna. Con un objetivo elegido, van todas las que pueden atacarlo.',
        'All your units; if they already are, none. With a target picked, all that can attack it go.',
      ],
    },
    { k: "'" },
    { k: '¡' },
    {
      k: '⌫',
      w: 2,
      g: 'orden',
      t: ['AVISO: A LA BASE', 'ALERT: TO BASE'],
      d: [
        'Con un aviso pendiente (blindaje o combustible bajo), manda esa unidad a la base sin tocar lo elegido.',
        'With an alert pending (low armor or fuel), sends that unit to base without touching the selection.',
      ],
    },
  ],
  [
    { k: 'Tab', w: 1.5 },
    { k: 'Q', g: 'vista', t: ['GIRAR', 'ROTATE'], d: ['Gira la vista.', 'Rotates the view.'] },
    {
      k: 'W',
      g: 'vista',
      t: ['MOVER', 'MOVE'],
      d: [
        'W A S D mueven la vista (Mayús, más deprisa) y con ella la cruz del centro.',
        'W A S D move the view (Shift: faster) and with it the center cross.',
      ],
    },
    { k: 'E', g: 'vista', t: ['GIRAR', 'ROTATE'], d: ['Gira la vista.', 'Rotates the view.'] },
    {
      k: 'R',
      g: 'vista',
      t: ['CENITAL', 'TOP-DOWN'],
      d: ['Inclina la vista hacia cenital.', 'Tilts the view towards top-down.'],
    },
    {
      k: 'T',
      g: 'orden',
      t: ['ATACAR', 'ATTACK'],
      d: [
        'ATACAR: con un enemigo elegido (N), al momento; si no, la cruz al enemigo e Intro.',
        'ATTACK: with an enemy picked (N), at once; if not, the cross on the enemy and Enter.',
      ],
    },
    {
      k: 'Y',
      g: 'consola',
      t: ['CONTROL', 'CONTROL'],
      d: [
        'A los mandos de la elegida (una sola); sin nada elegido, vuelve a la unidad con la que empezaste la misión.',
        'At the controls of the picked unit (just one); with nothing picked, back to the unit you started the mission with.',
      ],
    },
    {
      k: 'U',
      g: 'elegir',
      t: ['UNA A UNA', 'ONE BY ONE'],
      s: ['ATRÁS', 'BACK'],
      d: [
        'Tus unidades una a una: deja elegida solo la siguiente y lleva la vista a ella (Mayús, hacia atrás).',
        'Your units one by one: picks only the next one and brings the view to it (Shift, backwards).',
      ],
    },
    {
      k: 'I',
      g: 'orden',
      t: ['IR', 'GO'],
      d: ['IR: la cruz adonde ir e Intro; esperan allí.', 'GO: the cross where to go and Enter; they wait there.'],
    },
    {
      k: 'O',
      g: 'enemigo',
      t: ['OBJETIVOS', 'TARGETS'],
      d: [
        'Los OBJETIVOS de lo elegido: O y un número activa o quita ese tipo (1 cazas, 2 helicópteros, 3 SAM, 4 radar, 5 antiaéreos, 6 tanques, 7 camiones, 8 infantería); O 0, TODO.',
        'The picked units’ TARGETS: O and a number turns that type on or off (1 fighters, 2 helicopters, 3 SAM, 4 radar, 5 AA guns, 6 tanks, 7 trucks, 8 infantry); O 0, ALL.',
      ],
    },
    { k: 'P' },
    { k: '`' },
    { k: '+' },
    { k: 'Ç', w: 1.5 },
  ],
  [
    { k: 'Bloq Mayús', w: 1.75 },
    { k: 'A', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: 'S', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: 'D', g: 'vista', t: ['MOVER', 'MOVE'] },
    {
      k: 'F',
      g: 'vista',
      t: ['CENTRAR', 'CENTER'],
      d: ['Centra la vista en lo elegido (o en tu unidad).', 'Centers the view on the selection (or your unit).'],
    },
    {
      k: 'G',
      g: 'elegir',
      t: ['GRUPO', 'GROUP'],
      d: [
        'G y un número (1–9): con unidades elegidas, las guarda en ese grupo; sin nada elegido, elige el grupo; si lo elegido ya es ese grupo, centra la vista en él (G 1 G 1). Una unidad puede estar en varios grupos.',
        'G and a number (1–9): with units picked, saves them in that group; with nothing picked, picks the group; if the selection already is that group, centers the view on it (G 1 G 1). A unit can be in several groups.',
      ],
    },
    { k: 'H', g: 'consola', t: ['AYUDA', 'HELP'], d: ['Esta ayuda (pausa el juego).', 'This help (pauses the game).'] },
    {
      k: 'J',
      g: 'orden',
      t: ['ACTITUD', 'STANCE'],
      d: [
        'La actitud de lo elegido, cada pulsación la siguiente: AGRESIVA, DEFENSIVA o NO DISPARAR.',
        'The picked units’ stance, each press the next: AGGRESSIVE, DEFENSIVE or HOLD FIRE.',
      ],
    },
    { k: 'K' },
    {
      k: 'L',
      g: 'orden',
      t: ['LIBRE', 'FREE'],
      d: ['LIBRE: buscan blancos por su cuenta.', 'FREE: they look for targets on their own.'],
    },
    { k: 'Ñ' },
    { k: '´' },
    {
      k: 'Intro',
      w: 2.25,
      g: 'orden',
      t: ['DAR LA ORDEN', 'GIVE ORDER'],
      s: ['UN PASO MÁS', 'ONE MORE STEP'],
      d: [
        'Con un objetivo elegido, ATACAR con lo elegido; con una orden a medias, la da en la cruz del centro (Mayús + Intro: como un paso más, tras la que llevan).',
        'With a target picked, ATTACK with the selection; with an order half-given, gives it at the center cross (Shift + Enter: as one more step, after the current one).',
      ],
    },
  ],
  [
    {
      k: 'Mayús',
      w: 2.25,
      g: 'consola',
      t: ['CON MAYÚS', 'WITH SHIFT'],
      d: [
        'Lo que va arriba de cada tecla, en otro color.',
        'What is written at the top of each key, in another color.',
      ],
    },
    {
      k: 'Z',
      g: 'orden',
      t: ['ZONA', 'ZONE'],
      d: [
        'DEFENDER LA ZONA: la cruz en su centro e Intro; luego , y . su radio.',
        'DEFEND THE ZONE: the cross on its center and Enter; then , and . its radius.',
      ],
    },
    { k: 'X', g: 'consola', t: ['MENÚ', 'MENU'], d: ['El menú de pausa.', 'The pause menu.'] },
    { k: 'C' },
    {
      k: 'V',
      g: 'vista',
      t: ['RASANTE', 'FLATTER'],
      d: ['Inclina la vista hacia rasante.', 'Tilts the view flatter.'],
    },
    { k: 'B', g: 'orden', t: ['BASE', 'BASE'], d: ['Vuelven a la base.', 'Back to base.'] },
    {
      k: 'N',
      g: 'enemigo',
      t: ['SIGUIENTE', 'NEXT'],
      s: ['ANTERIOR', 'PREVIOUS'],
      d: [
        'Recorre la lista de enemigos de la barra, del más cercano a tu base al más lejano (Mayús, hacia atrás), y lleva allí la vista. El enemigo queda elegido como objetivo (van las elegidas).',
        'Goes through the bar’s list of enemies, from nearest your base to farthest (Shift: backwards), and takes the view there. The enemy becomes the target (the picked units go).',
      ],
    },
    { k: 'M' },
    {
      k: ',',
      g: 'orden',
      t: ['RADIO −', 'RADIUS −'],
      d: ['Achica la zona de las elegidas.', 'Shrinks the picked units’ zone.'],
    },
    {
      k: '.',
      g: 'orden',
      t: ['RADIO +', 'RADIUS +'],
      d: ['Agranda la zona de las elegidas.', 'Grows the picked units’ zone.'],
    },
    { k: '-' },
    { k: 'Mayús', w: 2.75, g: 'consola', t: ['CON MAYÚS', 'WITH SHIFT'] },
  ],
  [
    { gap: 3.75 },
    {
      k: 'Espacio',
      w: 6.25,
      g: 'consola',
      t: ['PAUSA', 'PAUSE'],
      s: ['×2', '×2'],
      d: [
        'Pausa (puedes seguir mandando); Mayús, a doble velocidad.',
        'Pause (you can keep commanding); Shift, double speed.',
      ],
    },
  ],
];
// en inglés, lo que pone en la tapa de algunas
const CMD_KB_CAP_EN = {
  Esc: 'Esc',
  Intro: 'Enter',
  Mayús: 'Shift',
  'Bloq Mayús': 'Caps Lock',
  Espacio: 'Space',
  RePág: 'PgUp',
  AvPág: 'PgDn',
};
// a la derecha: el zoom y las flechas
const CMD_KB_NAV = [
  [
    {
      k: 'RePág',
      g: 'vista',
      t: ['ACERCAR', 'ZOOM IN'],
      d: ['Acercan y alejan la vista (también + − y la rueda).', 'Zoom the view in and out (also + − and the wheel).'],
    },
    { k: 'AvPág', g: 'vista', t: ['ALEJAR', 'ZOOM OUT'] },
  ],
  [{ gap: 1 }, { k: '↑', g: 'vista', t: ['MOVER', 'MOVE'], d: ['Como W A S D.', 'Like W A S D.'] }],
  [
    { k: '←', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: '↓', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: '→', g: 'vista', t: ['MOVER', 'MOVE'] },
  ],
];

// → requirements.md §8.6 Modo Mando
// Los mensajes de la consola en escritorio: qué teclas sirven en cada caso (los muestra command.js y los
// lista la AYUDA, pestaña TECLADO, y docs/HOWTO.md). id, cuándo sale [es, en] y el mensaje [es, en].
const CMD_KB_HINTS = [
  {
    id: 'nada',
    when: ['Sin nada elegido (en el recuadro de lo elegido)', 'With nothing picked (in the selection box)'],
    t: [
      'NADA ELEGIDO · 1–5: POR TIPO · U: UNA A UNA · 0: TODAS · G + 1–9: UN GRUPO · N: ENEMIGO · H: AYUDA',
      'NOTHING SELECTED · 1–5: BY TYPE · U: ONE BY ONE · 0: ALL · G + 1–9: A GROUP · N: ENEMY · H: HELP',
    ],
  },
  {
    id: 'sel',
    when: ['Con unidades elegidas', 'With units picked'],
    t: [
      'T ATACAR · I IR · Z ZONA · L LIBRE · B BASE · N ENEMIGO · G + 1–9 GRUPO · ESC VACIAR',
      'T ATTACK · I GO · Z ZONE · L FREE · B BASE · N ENEMY · G + 1–9 GROUP · ESC CLEAR',
    ],
  },
  {
    id: 'atacar',
    when: ['Tras T (ATACAR)', 'After T (ATTACK)'],
    t: [
      'ATACAR: W A S D LLEVAN LA CRUZ AL ENEMIGO · INTRO: ATACARLO · ESC: CANCELAR',
      'ATTACK: W A S D MOVE THE CROSS TO THE ENEMY · ENTER: ATTACK IT · ESC: CANCEL',
    ],
  },
  {
    id: 'ir',
    when: ['Tras I (IR)', 'After I (GO)'],
    t: [
      'IR: W A S D LLEVAN LA CRUZ ADONDE IR · INTRO: IR AHÍ · ESC: CANCELAR',
      'GO: W A S D MOVE THE CROSS WHERE TO GO · ENTER: GO THERE · ESC: CANCEL',
    ],
  },
  {
    id: 'zona',
    when: ['Tras Z (ZONA)', 'After Z (ZONE)'],
    t: [
      'ZONA: W A S D LLEVAN LA CRUZ AL CENTRO · INTRO: DEFENDERLA (LUEGO , . SU RADIO) · ESC: CANCELAR',
      'ZONE: W A S D MOVE THE CROSS TO ITS CENTER · ENTER: DEFEND IT (THEN , . ITS RADIUS) · ESC: CANCEL',
    ],
  },
  {
    id: 'obj',
    when: ['Con un enemigo elegido (N, o un clic en él)', 'With an enemy picked (N, or a click on it)'],
    t: [
      '1–5, 0, G + 1–9: QUIÉN VA · T O INTRO: ATACAR · N: SIGUIENTE · ESC: CANCELAR',
      '1–5, 0, G + 1–9: WHO GOES · T OR ENTER: ATTACK · N: NEXT · ESC: CANCEL',
    ],
  },
];
