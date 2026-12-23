const mention = (name) => ({ label: `Mentions \`${name}\``, names: [name] })
const idea = (label, words) => ({ label, words })

function questionsFor(fn, all) {
  const out = []
  const add = (kind, weight, start, end, text, points) =>
    out.push({ kind, weight, path: fn.path, fn: fn.name, start, end, text, points })

  if (fn.calls.length >= 2) {
    add('Walkthrough', fn.calls.length, fn.start, fn.end,
      `Walk me through \`${fn.name}\`. What does it do, and in what order?`,
      fn.calls.slice(0, 4).map(mention))
  }

  if (fn.awaits.length > 0) {
    const { start, end } = fn.awaits[0]
    add('Failure', 6 + fn.awaits.length, start, end,
      `This \`await\` in \`${fn.name}\` isn’t inside a try/catch here. If it fails, what happens next, and what does the user see?`,
      [
        idea('Says the promise rejects or an error is thrown', ['reject', 'throw', 'error', 'exception', 'unhandled', 'crash']),
        idea('Says where the error should be handled', ['catch', 'try', 'caller', 'middleware', 'handler', 'boundary']),
        idea('Describes what the user sees', ['user', 'screen', 'message', 'loading', 'spinner', 'blank', 'response', 'status']),
      ])
  }

  for (const c of fn.catches.slice(0, 1)) {
    add('Error handling', c.empty ? 9 : 5, c.start, c.end,
      c.empty
        ? `This catch block in \`${fn.name}\` is empty. What gets hidden, and how would you find out it happened?`
        : `Which failures reach this catch block in \`${fn.name}\`, and what does it do with them?`,
      [
        idea('Names a failure that could land here', ['network', 'timeout', 'invalid', 'parse', 'database', 'missing', 'offline', 'server', 'fetch', 'permission']),
        idea('Explains how the error is reported', ['log', 'message', 'show', 'return', 'status', 'throw', 'silent', 'hidden', 'swallow']),
        ...[...new Set(c.calls)].slice(0, 1).map(mention),
      ])
  }

  const names = [...new Set(fn.branches.flatMap((b) => b.names))]
  if (fn.branches.length >= 2 && names.length > 0) {
    add('Decisions', 3 + fn.branches.length, fn.start, fn.end,
      `\`${fn.name}\` has ${fn.branches.length} if-checks. What does each one protect against?`,
      names.slice(0, 4).map(mention))
  }

  for (const e of fn.effects.filter((x) => x.deps.length > 0).slice(0, 1)) {
    add('React', 8, e.start, e.end,
      `Why does this effect in \`${fn.name}\` depend on ${e.deps.map((d) => `\`${d}\``).join(', ')}? What breaks if you empty that array?`,
      [
        ...e.deps.slice(0, 2).map(mention),
        idea('Says when the effect runs again', ['again', 'rerun', 're-run', 'every time', 'whenever', 'changes']),
        idea('Explains the stale value problem', ['stale', 'old value', 'outdated', 'only once', 'first render', 'mount']),
      ])
  }

  const callers = [...new Set(
    all.filter((o) => o !== fn && o.name !== fn.name && o.directCalls.includes(fn.name)).map((o) => o.name),
  )]
  const unique = all.filter((o) => o.name === fn.name).length === 1
  if (unique && callers.length > 0 && fn.params.length > 0) {
    add('Impact', 4 + callers.length, fn.start, fn.end,
      `You want to change the inputs of \`${fn.name}\`. Which code calls it, and what would you need to update?`,
      [...callers.slice(0, 2), ...fn.params.slice(0, 2)].map(mention))
  }

  return out
}

// Prefer a new kind of question, then a new function, then a richer question.
export function buildQuestions(functions, count = 5) {
  const pool = functions.flatMap((fn) => questionsFor(fn, functions))
  const chosen = []
  while (chosen.length < count && pool.length > 0) {
    const score = (q) =>
      q.weight -
      100 * chosen.filter((c) => c.kind === q.kind).length -
      30 * chosen.filter((c) => c.fn === q.fn && c.path === q.path).length
    pool.sort((a, b) => score(b) - score(a))
    chosen.push(pool.shift())
  }
  return chosen
}
