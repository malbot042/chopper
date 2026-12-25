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
    ...[
      ['6', 'ALFA', 'ALPHA'],
      ['7', 'BRAVO', 'BRAVO'],
      ['8', 'CHARLIE', 'CHARLIE'],
      ['9', 'DELTA', 'DELTA'],
      ['0', 'ECO', 'ECHO'],
    ].map(([k, es, en]) => ({
      k,
      g: 'elegir',
      t: [es, en],
      s: ['GUARDAR', 'SAVE'],
      d: [
        `El grupo ${es}: lo añade a lo elegido o, si ya está entero, lo quita. Mayús + ${k} guarda en él lo elegido (una unidad puede estar en varios grupos).`,
        `Group ${en}: adds it to the selection or, if it is all in, removes it. Shift + ${k} saves the selection in it (a unit can be in several groups).`,
      ],
    })),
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
      d: ['ATACAR: la cruz al enemigo e Intro.', 'ATTACK: the cross on the enemy and Enter.'],
    },
    { k: 'Y', g: 'consola', t: ['MI UNIDAD', 'MY UNIT'], d: ['Vuelve a tu unidad.', 'Back to your unit.'] },
    {
      k: 'U',
      g: 'orden',
      t: ['CUBRIR', 'COVER'],
      d: [
        'CUBRIR (aviones): la cruz a una unidad propia e Intro.',
        'COVER (jets): the cross on a friendly unit and Enter.',
      ],
    },
    {
      k: 'I',
      g: 'orden',
      t: ['IR', 'GO'],
      d: ['IR: la cruz adonde ir e Intro; esperan allí.', 'GO: the cross where to go and Enter; they wait there.'],
    },
    { k: 'O' },
    {
      k: 'P',
      g: 'orden',
      t: ['TAREAS', 'TASKS'],
      d: [
        'TAREAS POR TIPO: cada una, lo suyo (el F-14, cazas y helicópteros…).',
        'TASKS BY TYPE: each one its own (the F-14, fighters and helicopters…).',
      ],
    },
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
      g: 'enemigo',
      t: ['OBJETIVOS', 'TARGETS'],
      d: [
        'Con unidades elegidas, numera sus OBJETIVOS: 1–7 marcan cada tipo, 0 TODOS. Sin nada elegido, BUSCAR: 1–7, el siguiente complejo con ese tipo de enemigo. G, Intro o Esc terminan.',
        'With units picked, numbers their TARGETS: 1–7 toggle each type, 0 ALL. With nothing picked, FIND: 1–7, the next site with that enemy type. G, Enter or Esc finish.',
      ],
    },
    { k: 'H', g: 'consola', t: ['AYUDA', 'HELP'], d: ['Esta ayuda (pausa el juego).', 'This help (pauses the game).'] },
    {
      k: 'J',
      g: 'orden',
      t: ['ACTITUD', 'STANCE'],
      d: [
        'La actitud de lo elegido: AGRESIVA, DEFENSIVA o NO DISPARAR.',
        'The picked units’ stance: AGGRESSIVE, DEFENSIVE or HOLD FIRE.',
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
      s: ['ANTIAÉREO', 'ANTI-AIR'],
      d: [
        'Con un objetivo elegido, ENVIAR lo elegido; con una posición elegida, tomarla o defenderla con lo elegido (Mayús + Intro, en una tuya: un antiaéreo); con una orden a medias, la da en la cruz del centro; con una sola unidad elegida, TOMAR EL MANDO.',
        'With a target picked, SEND the selection; with a position picked, take or defend it with the selection (Shift + Enter, in one of yours: an anti-air gun); with an order half-given, gives it at the center cross; with one unit picked, TAKE CONTROL.',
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
    {
      k: 'C',
      g: 'orden',
      t: ['ESCOLTAR', 'ESCORT'],
      d: ['ESCOLTAR: la cruz a una unidad propia e Intro.', 'ESCORT: the cross on a friendly unit and Enter.'],
    },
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
        'Recorre la lista de enemigos y posiciones de la barra, de la más cercana a tu base a la más lejana (Mayús, hacia atrás), y lleva allí la vista. Un enemigo queda elegido como objetivo (con quién va propuesto); una posición, para tomarla o defenderla.',
        'Goes through the bar’s list of enemies and positions, from nearest your base to farthest (Shift: backwards), and takes the view there. An enemy becomes the target (with who goes proposed); a position, to take or defend it.',
      ],
    },
    {
      k: 'M',
      g: 'orden',
      t: ['MANTENER', 'HOLD'],
      d: ['MANTENER: se quedan donde están.', 'HOLD: they stay where they are.'],
    },
    {
      k: ',',
      g: 'orden',
      t: ['RADIO −', 'RADIUS −'],
      d: [
        'Con un objetivo elegido, menos de lo que hay alrededor (hasta SOLO ÉL); si no, achica la zona de las elegidas.',
        'With a target picked, less of what is around it (down to ONLY IT); otherwise shrinks the picked units’ zone.',
      ],
    },
    {
      k: '.',
      g: 'orden',
      t: ['RADIO +', 'RADIUS +'],
      d: [
        'Con un objetivo elegido, también lo que hay alrededor (250, 400, 600 o 900 m: se ataca como una zona); si no, agranda la zona de las elegidas.',
        'With a target picked, also what is around it (250, 400, 600 or 900 m: attacked as a zone); otherwise grows the picked units’ zone.',
      ],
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
      'NADA ELEGIDO · 1–5: ELEGIR POR TIPO · 6–0: UN GRUPO · N: ENEMIGO O POSICIÓN · H: AYUDA',
      'NOTHING SELECTED · 1–5: PICK BY TYPE · 6–0: A GROUP · N: ENEMY OR POSITION · H: HELP',
    ],
  },
  {
    id: 'sel',
    when: ['Con unidades elegidas', 'With units picked'],
    t: [
      'T ATACAR · C ESCOLTAR · U CUBRIR · I IR · Z ZONA · M MANTENER · B BASE · N ENEMIGO O POSICIÓN · F CENTRAR · ESC VACIAR',
      'T ATTACK · C ESCORT · U COVER · I GO · Z ZONE · M HOLD · B BASE · N ENEMY OR POSITION · F CENTER · ESC CLEAR',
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
    id: 'escolta',
    when: ['Tras C (ESCOLTAR)', 'After C (ESCORT)'],
    t: [
      'ESCOLTAR: W A S D LLEVAN LA CRUZ A UNA UNIDAD PROPIA · INTRO: ESCOLTARLA · ESC: CANCELAR',
      'ESCORT: W A S D MOVE THE CROSS TO A FRIENDLY UNIT · ENTER: ESCORT IT · ESC: CANCEL',
    ],
  },
  {
    id: 'cubrir',
    when: ['Tras U (CUBRIR)', 'After U (COVER)'],
    t: [
      'CUBRIR: W A S D LLEVAN LA CRUZ A UNA UNIDAD PROPIA · INTRO: CUBRIRLA · ESC: CANCELAR',
      'COVER: W A S D MOVE THE CROSS TO A FRIENDLY UNIT · ENTER: COVER IT · ESC: CANCEL',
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
      '1–5: QUIÉN VA DE CADA TIPO · , .: Y ALREDEDOR · INTRO: ENVIAR · N: SIGUIENTE · ESC: CANCELAR',
      '1–5: WHO GOES OF EACH TYPE · , .: AND AROUND · ENTER: SEND · N: NEXT · ESC: CANCEL',
    ],
  },
  {
    id: 'post',
    when: ['Con una posición elegida (N), sin enemigos', 'With a position picked (N), no enemies'],
    t: [
      '1–5 6–0: QUIÉN VA · INTRO: TOMARLA O DEFENDERLA · MAYÚS + INTRO: ANTIAÉREO (TUYA) · N: SIGUIENTE · ESC: CANCELAR',
      '1–5 6–0: WHO GOES · ENTER: TAKE OR DEFEND IT · SHIFT + ENTER: ANTI-AIR (YOURS) · N: NEXT · ESC: CANCEL',
    ],
  },
  {
    id: 'tareas',
    when: ['G con unidades elegidas: sus OBJETIVOS', 'G with units picked: their TARGETS'],
    t: ['OBJETIVOS: 1–7 CADA TIPO · 0 TODOS · G: TERMINAR', 'TARGETS: 1–7 EACH TYPE · 0 ALL · G: DONE'],
  },
  {
    id: 'buscar',
    when: ['G sin nada elegido: BUSCAR por tipo', 'G with nothing picked: FIND by type'],
    t: [
      'BUSCAR: 1–7 CADA TIPO (OTRA VEZ: EL SIGUIENTE) · 0 CUALQUIERA · G: TERMINAR',
      'FIND: 1–7 EACH TYPE (AGAIN: THE NEXT) · 0 ANY · G: DONE',
    ],
  },
];
