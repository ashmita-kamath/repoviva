import { afterEach, describe, expect, it, vi } from 'vitest'
import { analyzeFile } from '../src/lib/analyze.js'
import { loadRepo, parseRepoUrl, pickSourceFiles } from '../src/lib/github.js'
import { gradeAnswer } from '../src/lib/grade.js'
import { buildQuestions } from '../src/lib/questions.js'

const code = `
async function saveUser(user) {
  if (!user.email) return
  if (user.blocked) return
  const row = await insertRow(user)
  sendWelcome(row)
}
async function onSubmit(form) {
  try {
    await saveUser(form)
  } catch (e) {
    showToast(e)
  }
}
const load = () => fetchAll().catch(() => null)
`
const functions = analyzeFile({ path: 'a.js', code })
const named = (name) => functions.find((f) => f.name === name)

describe('parseRepoUrl', () => {
  it.each([
    'https://github.com/ada/engine',
    'github.com/ada/engine.git',
    'ada/engine',
    'https://github.com/ada/engine/tree/main/src',
  ])('reads %s', (url) => {
    expect(parseRepoUrl(url)).toEqual({ owner: 'ada', repo: 'engine' })
  })

  it.each(['', 'hello', 'https://gitlab.com/ada/engine'])('rejects "%s"', (url) => {
    expect(parseRepoUrl(url)).toBeNull()
  })
})

it('skips dependencies, builds, tests and non-code files', () => {
  const tree = ['src/a.js', 'node_modules/x/i.js', 'dist/a.js', 'a.test.js', 'README.md', 'b.min.js']
    .map((path) => ({ path, type: 'blob', size: 10 }))
  expect(pickSourceFiles(tree).map((f) => f.path)).toEqual(['src/a.js'])
})

describe('loadRepo', () => {
  const target = { owner: 'ada', repo: 'engine' }
  const limited = () =>
    new Response('{}', { status: 403, headers: { 'x-ratelimit-reset': '1798016188' } })
  const serve = (routes) =>
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const match = Object.keys(routes).find((part) => url.includes(part))
      return match ? routes[match]() : new Response('', { status: 404 })
    }))
  afterEach(() => vi.unstubAllGlobals())

  it('reads from GitHub first', async () => {
    const onBackup = vi.fn()
    serve({
      'api.github.com': () => Response.json({ tree: [{ type: 'blob', path: 'a.js', size: 5 }] }),
      'raw.githubusercontent.com': () => new Response('let a'),
    })
    expect(await loadRepo(target, onBackup)).toEqual([{ path: 'a.js', code: 'let a' }])
    expect(onBackup).not.toHaveBeenCalled()
  })

  it('uses the backup when the limit is used up, on main or master', async () => {
    const onBackup = vi.fn()
    serve({
      'api.github.com': limited,
      '@master?': () => Response.json({ files: [{ name: '/src/a.js', size: 5 }] }),
      'cdn.jsdelivr.net/gh/ada/engine@master/src/a.js': () => new Response('let b'),
    })
    expect(await loadRepo(target, onBackup)).toEqual([{ path: 'src/a.js', code: 'let b' }])
    expect(onBackup).toHaveBeenCalledOnce()
  })

  it('explains the limit when the backup fails too', async () => {
    serve({ 'api.github.com': limited })
    await expect(loadRepo(target)).rejects.toThrow(/hourly limit.*Try again after .*hotspot/)
  })

  it('says when a repo does not exist', async () => {
    serve({})
    await expect(loadRepo(target)).rejects.toThrow('Repo not found')
  })
})

describe('analyzeFile', () => {
  it('records names, lines, inputs and calls', () => {
    expect(named('saveUser')).toMatchObject({
      start: 2, end: 7, params: ['user'], calls: ['insertRow', 'sendWelcome'],
    })
  })

  it('separates guarded and unguarded awaits', () => {
    expect(named('saveUser').awaits).toEqual([{ start: 5, end: 5 }])
    expect(named('onSubmit').awaits).toEqual([])
  })

  it('returns nothing for code it cannot parse', () => {
    expect(analyzeFile({ path: 'b.js', code: 'function (((' })).toEqual([])
  })

  it('reads React effects', () => {
    const [fn] = analyzeFile({
      path: 'c.jsx',
      code: 'function C({ id }) { useEffect(() => { go(id) }, [id]); return <p>{id}</p> }',
    })
    expect(fn.effects[0].deps).toEqual(['id'])
  })
})

it('does not confuse a method with a function of the same name', () => {
  const fns = analyzeFile({
    path: 'd.js',
    code: `function get(path) { return path }
      function Page(params) { params.get('id') }
      function load() { get('/a') }`,
  })
  const impact = buildQuestions(fns).find((q) => q.kind === 'Impact')
  expect(impact.points.map((p) => p.label)).toEqual(['Mentions `load`', 'Mentions `path`'])
})

it('builds varied questions that point at real lines', () => {
  const questions = buildQuestions(functions)
  expect(questions).toHaveLength(5)
  expect(new Set(questions.map((q) => q.kind)).size).toBe(5)
  for (const q of questions) {
    expect(q.start).toBeGreaterThan(0)
    expect(q.end).toBeGreaterThanOrEqual(q.start)
    expect(q.points.length).toBeGreaterThan(0)
  }
})

describe('gradeAnswer', () => {
  const question = { points: [{ label: 'x', names: ['insertRow'] }, { label: 'y', names: ['id'] }] }

  it('accepts the exact name or the same words in plain English', () => {
    expect(gradeAnswer(question, 'calls insertRow').hits).toBe(1)
    expect(gradeAnswer(question, 'it inserts the rows').hits).toBe(1)
  })

  it('does not match short names inside other words', () => {
    expect(gradeAnswer(question, 'an idea about video').hits).toBe(0)
  })
})
