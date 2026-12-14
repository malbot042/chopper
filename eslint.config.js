// ESLint (npm run lint). Los js/*.js son scripts clásicos que comparten el ámbito global: lo que un
// fichero declara arriba del todo (const, let, function, class) se usa en los demás. Por eso cada
// fichero recibe como globales los nombres declarados en los otros, leídos aquí al vuelo.
import { readdirSync, readFileSync } from 'node:fs';
import js from '@eslint/js';
import * as espree from 'espree';
import globals from 'globals';

const FILES = readdirSync('js').filter(f => f.endsWith('.js'));
const declared = Object.fromEntries(
  FILES.map(f => {
    const ast = espree.parse(readFileSync(`js/${f}`, 'utf8'), { ecmaVersion: 'latest', sourceType: 'script' });
    const names = [];
    for (const n of ast.body) {
      if (n.type === 'VariableDeclaration') for (const d of n.declarations) collect(d.id, names);
      else if (n.id && (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration')) names.push(n.id.name);
    }
    return [f, names];
  }),
);
function collect(p, out) {
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach(q => collect(q.value ?? q.argument, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach(q => q && collect(q, out));
  else if (p.type === 'AssignmentPattern') collect(p.left, out);
  else if (p.type === 'RestElement') collect(p.argument, out);
}
const othersOf = f =>
  Object.fromEntries(
    FILES.filter(g => g !== f)
      .flatMap(g => declared[g])
      .map(n => [n, 'writable']),
  );

const rules = {
  ...js.configs.recommended.rules,
  // lo de arriba del todo puede usarse en otro fichero: solo se avisa de lo local sin usar
  'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
  'no-empty': ['warn', { allowEmptyCatch: true }],
  eqeqeq: ['warn', 'smart'],
  // prefer-const no: muchos `let` de un fichero se reasignan en otro, y la regla no lo ve
  'no-var': 'error',
};

export default [
  { ignores: ['vendor/**', 'node_modules/**'] },
  ...FILES.map(f => ({
    files: [`js/${f}`],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser, THREE: 'readonly', ...othersOf(f) },
    },
    rules,
  })),
  {
    files: ['sw.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: globals.serviceworker },
    rules,
  },
  {
    files: ['eslint.config.js', 'tools/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules,
  },
];
