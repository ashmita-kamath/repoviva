import { parse } from '@babel/parser'

const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
])

const NOISE = new Set([
  'log', 'error', 'warn', 'map', 'filter', 'forEach', 'push', 'join', 'split', 'trim',
  'toString', 'slice', 'includes', 'String', 'Number', 'Boolean', 'then', 'catch', 'json',
  'preventDefault', 'require', 'keys', 'values', 'entries', 'find', 'some', 'every',
  'get', 'set', 'has', 'delete', 'encodeURIComponent',
])

function children(node) {
  const found = []
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments')) continue
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item && typeof item.type === 'string') found.push(item)
    }
  }
  return found
}

function nameOf(node) {
  if (!node) return null
  if (node.type === 'Identifier') return node.name
  if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
    return node.computed ? null : nameOf(node.property)
  }
  return null
}

function identifiersIn(node, names = new Set()) {
  if (node.type === 'Identifier' && node.name !== 'undefined') names.add(node.name)
  children(node).forEach((child) => identifiersIn(child, names))
  return [...names]
}

const lines = (node) => ({ start: node.loc.start.line, end: node.loc.end.line })

function functionName(node, parent) {
  if (node.id) return node.id.name
  if (node.type === 'ObjectMethod' || node.type === 'ClassMethod') return nameOf(node.key)
  if (parent?.type === 'VariableDeclarator') return nameOf(parent.id)
  if (parent?.type === 'AssignmentExpression') return nameOf(parent.left)
  if (parent?.type === 'ObjectProperty') return nameOf(parent.key)
  return null
}

// Anonymous callbacks count towards the named function they sit in.
// Named inner functions are recorded separately.
export function analyzeFile({ path, code }) {
  let ast
  try {
    ast = parse(code, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      plugins: ['jsx', ...(/\.tsx?$/.test(path) ? ['typescript'] : [])],
    })
  } catch {
    return []
  }

  const functions = []

  function visit(node, parent, current, guarded) {
    if (FUNCTION_TYPES.has(node.type)) {
      const name = functionName(node, parent)
      if (name) {
        current = {
          name, path, ...lines(node),
          params: node.params.flatMap((p) => identifiersIn(p)),
          calls: [], directCalls: [], awaits: [], branches: [], catches: [], effects: [],
        }
        functions.push(current)
        guarded = false
      }
    }

    if (current) {
      if (node.type === 'CallExpression') {
        const callee = nameOf(node.callee)
        if (callee === 'catch') guarded = true
        if (callee && !NOISE.has(callee) && !current.calls.includes(callee)) {
          current.calls.push(callee)
        }
        // `get()` is this repo's function, but `params.get()` may belong to something else.
        if (node.callee.type === 'Identifier') current.directCalls.push(callee)
        const deps = node.arguments[1]
        if (callee === 'useEffect' && deps?.type === 'ArrayExpression') {
          current.effects.push({ ...lines(node), deps: identifiersIn(deps) })
        }
      }
      if (node.type === 'AwaitExpression' && !guarded) current.awaits.push(lines(node))
      if (node.type === 'IfStatement') {
        current.branches.push({ start: node.loc.start.line, names: identifiersIn(node.test) })
      }
      if (node.type === 'CatchClause') {
        const calls = []
        const collect = (n) => {
          if (n.type === 'CallExpression' && nameOf(n.callee)) calls.push(nameOf(n.callee))
          children(n).forEach(collect)
        }
        collect(node.body)
        current.catches.push({ ...lines(node), empty: node.body.body.length === 0, calls })
      }
    }

    for (const child of children(node)) {
      const inTry = node.type === 'TryStatement' && child === node.block && node.handler
      visit(child, node, current, guarded || Boolean(inTry))
    }
  }

  visit(ast.program, null, null, false)
  return functions
}

export const analyzeRepo = (files) => files.flatMap(analyzeFile)
