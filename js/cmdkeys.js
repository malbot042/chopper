// → spec.md §8.6 Modo Mando
// El teclado del modo Mando: lo que hace cada tecla, para dibujarlo en la AYUDA (pestaña TECLADO,
// command.js) y en la documentación (tools/teclado.mjs → docs/teclado-mando.svg y docs/HOWTO.md).
// Solo datos (sin usar nada de otros ficheros), para que la herramienta pueda leerlo en Node.
// Cada tecla: k (lo que pone en la tapa), w (ancho, en teclas), g (grupo), t (rótulo corto [es, en]),
// s (con Mayús [es, en]), d (qué hace [es, en]), dk (las teclas de esa línea, si son varias); sin g, una tecla que el Mando no usa; gap, un hueco.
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
        'Olvida la orden a medias; luego, vacía lo elegido; luego, cierra la vista.',
        'Drops the half-given order; then clears the selection; then closes the view.',
      ],
    },
    { gap: 14 },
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
      // (una sola línea para las cinco)
      ...(k === '1' && {
        dk: '1–5',
        d: ['Por tipo: todas, una a una, de dos en dos o ninguna.', 'By type: all, one by one, in pairs or none.'],
      }),
    })),
    { k: '6' },
    { k: '7' },
    { k: '8' },
    { k: '9' },
    {
      k: '0',
      g: 'elegir',
      t: ['TODAS', 'ALL'],
      d: ['Todas tus unidades o ninguna.', 'All your units or none.'],
    },
    { k: "'" },
    { k: '¡' },
    {
      k: '⌫',
      w: 2,
      g: 'orden',
      t: ['AVISO: A LA BASE', 'ALERT: TO BASE'],
      d: [
        'Con un aviso (blindaje o combustible bajo), esa unidad, a la base.',
        'With an alert (low armor or fuel), that unit goes to base.',
      ],
    },
  ],
  [
    { k: 'Tab', w: 1.5 },
    { k: 'Q', g: 'vista', t: ['GIRAR', 'ROTATE'], dk: 'Q E', d: ['Giran la vista.', 'Rotate the view.'] },
    {
      k: 'W',
      g: 'vista',
      t: ['MOVER', 'MOVE'],
      dk: 'W A S D ↑ ↓ ← →',
      d: ['Mueven la vista y la cruz del centro.', 'Move the view and the center cross.'],
    },
    { k: 'E', g: 'vista', t: ['GIRAR', 'ROTATE'] },
    {
      k: 'R',
      g: 'vista',
      t: ['CENITAL', 'TOP-DOWN'],
      dk: 'R V',
      d: ['Inclinan la vista.', 'Tilt the view.'],
    },
    {
      k: 'T',
      g: 'orden',
      t: ['ATACAR', 'ATTACK'],
      d: ['ATACAR al elegido (N), al tipo de O o en la cruz.', 'ATTACK the picked enemy (N), the O type or the cross.'],
    },
    {
      k: 'Y',
      g: 'consola',
      t: ['CONTROL', 'CONTROL'],
      d: [
        'A los mandos de la elegida o, sin ninguna, de la tuya.',
        'At the controls of the picked unit or, with none, of yours.',
      ],
    },
    {
      k: 'U',
      g: 'elegir',
      t: ['UNA A UNA', '1 BY 1'],
      s: ['ATRÁS', 'BACK'],
      d: ['Tus unidades, una a una, con la vista en cada una.', 'Your units, one by one, with the view on each.'],
    },
    {
      k: 'I',
      g: 'orden',
      t: ['IR', 'GO'],
      d: ['IR a la cruz y esperar allí.', 'GO to the cross and wait there.'],
    },
    {
      k: 'O',
      g: 'enemigo',
      t: ['OBJETIVOS', 'TARGETS'],
      d: ['O y un número: qué tipos atacan (O 0, TODO).', 'O and a number: which types they attack (O 0, ALL).'],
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
        'G y un número (1–9): guarda lo elegido en ese grupo o, sin nada elegido, lo elige.',
        'G and a number (1–9): saves the selection in that group or, with nothing picked, picks it.',
      ],
    },
    { k: 'H', g: 'consola', t: ['AYUDA', 'HELP'], d: ['Esta ayuda (pausa el juego).', 'This help (pauses the game).'] },
    {
      k: 'J',
      g: 'orden',
      t: ['ACTITUD', 'STANCE'],
      d: ['La actitud: AGRESIVA, DEFENSIVA o NO DISPARAR.', 'The stance: AGGRESSIVE, DEFENSIVE or HOLD FIRE.'],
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
        'Da la orden en la cruz o ataca al enemigo elegido (Mayús: tras la que llevan).',
        'Gives the order at the cross or attacks the picked enemy (Shift: after the current one).',
      ],
    },
  ],
  [
    {
      k: 'Mayús',
      w: 2.25,
      g: 'consola',
      t: ['CON MAYÚS', 'WITH SHIFT'],
      d: ['Lo de arriba de cada tecla, en naranja.', 'What is at the top of each key, in orange.'],
    },
    {
      k: 'Z',
      g: 'orden',
      t: ['ZONA', 'ZONE'],
      d: ['DEFENDER LA ZONA de la cruz.', 'DEFEND THE ZONE at the cross.'],
    },
    { k: 'X', g: 'consola', t: ['MENÚ', 'MENU'], d: ['El menú de pausa.', 'The pause menu.'] },
    { k: 'C' },
    {
      k: 'V',
      g: 'vista',
      t: ['RASANTE', 'FLATTER'],
    },
    { k: 'B', g: 'orden', t: ['BASE', 'BASE'], d: ['Vuelven a la base.', 'Back to base.'] },
    {
      k: 'N',
      g: 'enemigo',
      t: ['SIGUIENTE', 'NEXT'],
      s: ['ATRÁS', 'BACK'],
      d: [
        'El enemigo siguiente de la lista: lo elige y lleva allí la vista.',
        'The next enemy in the list: picks it and takes the view there.',
      ],
    },
    { k: 'M' },
    {
      k: ',',
      g: 'orden',
      t: ['RADIO −', 'RADIUS −'],
      dk: ', .',
      d: [
        'Achican o agrandan la zona de las elegidas (o la recién dada).',
        'Shrink or grow the picked units’ zone (or the one just given).',
      ],
    },
    {
      k: '.',
      g: 'orden',
      t: ['RADIO +', 'RADIUS +'],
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
      d: ['Pausa, sin dejar de mandar.', 'Pause, and you can keep commanding.'],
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
      dk: 'RePág AvPág',
      d: ['Acercan y alejan la vista (también + − y la rueda).', 'Zoom the view in and out (also + − and the wheel).'],
    },
    { k: 'AvPág', g: 'vista', t: ['ALEJAR', 'ZOOM OUT'] },
  ],
  [{ gap: 1 }, { k: '↑', g: 'vista', t: ['MOVER', 'MOVE'] }],
  [
    { k: '←', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: '↓', g: 'vista', t: ['MOVER', 'MOVE'] },
    { k: '→', g: 'vista', t: ['MOVER', 'MOVE'] },
  ],
];

// → spec.md §8.6 Modo Mando
// Los mensajes de la consola en escritorio: qué teclas sirven en cada caso (los muestra command.js y los
// lista la AYUDA, pestaña LA CONSOLA, y docs/HOWTO.md). id, cuándo sale [es, en] y el mensaje [es, en].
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
