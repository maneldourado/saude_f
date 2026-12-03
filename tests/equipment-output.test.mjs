import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { randomUUID } from 'node:crypto';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function loadModule(path, mocks = {}, globals = {}) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  const module = { exports };
  runInNewContext(code, {
    module, exports, console, Date, setTimeout: () => 0,
    crypto: { randomUUID }, ...globals,
    require: (name) => name in mocks ? mocks[name] : require(name),
  });
  return module.exports;
}

const equipment = loadModule('../app/lib/equipmentInventory.ts');
const fileBuckets = loadModule('../app/lib/fileBuckets.ts');

function renderOutput(items, selectedId, fixtures = {}, isAdmin = false) {
  const state = [];
  Object.assign(state, {
    0: items, 1: [], 2: ['Santos Scout'], 3: false,
    11: true, 14: selectedId, 34: 'send', 35: 1, 36: 'Santos Scout',
  });
  const operations = [];
  let effect;
  const fetch = async (_url, options) => {
    operations.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ ok: true }) };
  };
  let index = 0;
  const react = {
    useState(initial) {
      const current = index++;
      if (!(current in state)) state[current] = initial;
      return [state[current], (value) => { state[current] = value; }];
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect(fn) { effect = fn; },
    useRef: () => ({ current: null }),
  };
  const store = {
    from(table) {
      return {
        update(payload) {
          return { eq: async (column, value) => {
            operations.push({ table, action: 'update', payload, column, value });
            return { error: null };
          } };
        },
        insert(payload) {
          operations.push({ table, action: 'insert', payload });
          return Promise.resolve({ error: null });
        },
        select() {
          return {
            order() { return this; },
            range: async () => ({ data: fixtures[table] || [], error: null }),
            then(resolve, reject) {
              return Promise.resolve({ data: fixtures[table] || [], error: null }).then(resolve, reject);
            },
          };
        },
      };
    },
  };
  const component = loadModule('../app/modules/EmergencyKitModule.tsx', {
    react,
    '../lib/localDataStore': { localDataStore: store },
    '../lib/fileBuckets': fileBuckets,
    '../lib/equipmentInventory': equipment,
    '../components/LoadingIndicator': { default: () => null },
  }, { fetch }).default;
  function render() {
    index = 0;
    return component({ styles: {}, isAdmin });
  }
  return { render, state, operations, runEffects: () => effect() };
}

function findElements(node, predicate, result = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => findElements(child, predicate, result));
  } else if (node && typeof node === 'object' && node.props) {
    if (predicate(node)) result.push(node);
    findElements(node.props.children, predicate, result);
  }
  return result;
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (node && typeof node === 'object' && node.props) return text(node.props.children);
  return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}

const item = (id, certificate, overrides = {}) => ({
  id, name: 'Monitor', category: 'equipamento', quantity: 3,
  location: 'Inventário da base', expiryDate: '', status: 'ok',
  certificado_calibracao: certificate, certificado_url: `/api/files/medicamentos/${certificate}`,
  data_calibragem: '2026-01-01', data_proxima_calibracao: '2999-01-01',
  ...overrides,
});

test('equipment output selects a certificate and transfers its calibration details', async () => {
  const { render, operations } = renderOutput([
    item(1, 'CERT-1'),
    item(2, 'CERT-2'),
    item(3, 'CERT-3', { quantity: 0 }),
    item(4, 'CERT-4', { location: 'Santos Scout' }),
  ], 1);
  let tree = render();
  const select = findElements(tree, (element) => element.props.id === 'equipment-certificate-selection')[0];
  assert.ok(select);
  assert.doesNotMatch(text(tree), /Número do Lote/);
  assert.match(text(select), /CERT-1/);
  assert.match(text(select), /CERT-2/);
  assert.doesNotMatch(text(select), /CERT-3|CERT-4/);
  select.props.onChange({ target: { value: '2' } });

  tree = render();
  const submit = findElements(tree, (element) => element.type === 'button' && text(element) === 'Confirmar Envio')[0];
  await submit.props.onClick();
  assert.equal(operations.length, 1);
  assert.equal(operations[0].action, 'send');
  assert.equal(operations[0].itemId, 2);
  assert.equal(operations[0].quantity, 1);
  assert.equal(operations[0].destination, 'Santos Scout');
  assert.equal('batch' in operations[0], false);
});

test('medication output retains the batch field', () => {
  const { render } = renderOutput([
    item(1, '', { category: 'medicamento', batch: 'LOTE-1' }),
  ], 1);
  const tree = render();
  assert.match(text(tree), /Número do Lote/);
  const batch = findElements(tree, (element) => element.type === 'input' && element.props.value === 'LOTE-1')[0];
  assert.equal(batch.props.readOnly, true);
  assert.equal(findElements(tree, (element) => element.props.id === 'equipment-certificate-selection').length, 0);
});

test('equipment with different or missing certificates is not merged', () => {
  assert.equal(equipment.sameEquipmentCertificate(item(1, 'CERT-1'), item(2, 'CERT-2')), false);
  assert.equal(equipment.sameEquipmentCertificate(item(1, ''), item(2, '')), false);
  assert.equal(equipment.sameEquipmentCertificate(item(1, 'CERT-1'), item(2, 'CERT-1')), true);
});

test('named output and history buttons retain their actions and stock restriction', () => {
  const { render, state } = renderOutput([item(1, 'CERT-1')], null);
  state[11] = false;
  let tree = render();
  const output = findElements(tree, (element) => element.type === 'button' && text(element) === 'Saída')[0];
  assert.equal(output.props.disabled, false);
  output.props.onClick();
  assert.equal(state[14], 1);
  assert.equal(state[11], true);
  tree = render();
  findElements(tree, (element) => element.type === 'button' && text(element) === 'Histórico')[0].props.onClick();
  assert.equal(state[12], true);
  const empty = renderOutput([item(2, 'CERT-2', { quantity: 0 })], null).render();
  assert.equal(findElements(empty, (element) => element.type === 'button' && text(element) === 'Saída')[0].props.disabled, true);
});

test('equipment at a service front can be returned to a base stock', async () => {
  const { render, operations } = renderOutput([item(1, 'CERT-1', { location: 'Santos Scout' })], 1);
  let tree = render();
  const destination = findElements(tree, (element) =>
    element.type === 'select' && text(element).includes('Inventário da base'))[0];
  assert.ok(destination);
  destination.props.onChange({ target: { value: 'Inventário da base' } });
  tree = render();
  const submit = findElements(tree, (element) => element.type === 'button' && text(element) === 'Confirmar Envio')[0];
  await submit.props.onClick();
  assert.equal(operations[0].destination, 'Inventário da base');
});

test('calibration control opens for equipment', () => {
  const { render } = renderOutput([item(1, 'CERT-1')], 1);
  let tree = render();
  const button = findElements(tree, (element) => element.props.title === 'Atualizar calibração')[0];
  assert.ok(button);
  button.props.onClick();
  tree = render();
  assert.ok(findElements(tree, (element) => element.props.id === 'calibration-title').length);
});

test('history resolves legacy item names and displays certificate snapshots', async () => {
  const { render, state, runEffects } = renderOutput([], null, {
    emergency_kits: [{ ...item(10, 'CURRENT'), archived: true }],
    movements: [{
      id: 20, item_id: 10, type: 'out', quantity: 1, destination: 'Santos Scout',
      certificado_calibracao: 'CERT-OLD', created_at: '2026-01-01T12:00:00Z',
    }, {
      id: 21, item_id: 10, type: 'in', quantity: 1,
      actor_id: 2, actor_name: 'Operador', actor_username: 'operador',
      created_at: '2026-01-01T12:00:00Z',
    }],
  });

  state[11] = false;
  state[13] = true;
  render();
  runEffects();
  await new Promise((resolve) => setImmediate(resolve));
  const tree = render();
  assert.match(text(tree), /Monitor/);
  assert.match(text(tree), /CERT-OLD/);
  assert.match(text(tree), /Usuário: Operador \(operador\)/);
  assert.match(text(tree), /Usuário: Não registrado/);
  assert.doesNotMatch(text(tree), /Item removido/);
  state[13] = false;
  state[12] = true;
  state[14] = 10;
  const individual = render();
  assert.match(text(individual), /Usuário: Operador \(operador\)/);
  assert.match(text(individual), /Usuário: Não registrado/);
});

test('only administrators see archive action on medications', () => {
  const medicine = item(1, '', { category: 'medicamento', batch: 'A' });
  const regularTree = renderOutput([medicine], null).render();
  assert.equal(findElements(regularTree, (element) => element.props.title === 'Arquivar item').length, 0);
  const adminTree = renderOutput([medicine], null, {}, true).render();
  assert.equal(findElements(adminTree, (element) => element.props.title === 'Arquivar item').length, 1);
});

test('medication suggestions appear while typing and can be selected', () => {
  const { render, state } = renderOutput([], null);
  state[11] = false;
  state[10] = true;
  let tree = render();
  const search = findElements(tree, (element) => element.props['aria-label'] === 'Pesquisar medicamento')[0];
  search.props.onChange({ target: { value: 'alcool' } });
  tree = render();
  let list = findElements(tree, (element) => element.props.role === 'listbox')[0];
  assert.match(text(list), /Álcool 70%/);
  assert.doesNotMatch(text(list), /Aspirina/);
  findElements(list, (element) => element.props.role === 'option')[0].props.onClick();
  tree = render();
  let input = findElements(tree, (element) => element.props['aria-label'] === 'Pesquisar medicamento')[0];
  assert.equal(input.props.value, 'Álcool 70% 100 ml');
  assert.equal(findElements(tree, (element) => element.props.role === 'listbox').length, 0);
  input.props.onChange({ target: { value: 'aspirina' } });
  tree = render();
  list = findElements(tree, (element) => element.props.role === 'listbox')[0];
  assert.match(text(list), /Aspirina/);
  assert.doesNotMatch(text(list), /Álcool/);
  input = findElements(tree, (element) => element.props.role === 'combobox')[0];
  input.props.onKeyDown({ key: 'ArrowDown', preventDefault() {} });
  tree = render();
  input = findElements(tree, (element) => element.props.role === 'combobox')[0];
  input.props.onKeyDown({ key: 'Enter', preventDefault() {} });
  tree = render();
  assert.equal(findElements(tree, (element) => element.props.role === 'combobox')[0].props.value, 'Aspirina infantil 100 mg');
  findElements(tree, (element) => element.props.role === 'combobox')[0]
    .props.onChange({ target: { value: 'nao existe' } });
  tree = render();
  assert.match(text(tree), /Nenhum medicamento encontrado/);
});
