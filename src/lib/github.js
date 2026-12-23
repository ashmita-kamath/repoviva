const MAX_FILES = 40
const MAX_BYTES = 80_000
const SKIP =
  /(^|\/)(node_modules|dist|build|vendor|coverage|public|\.[^/]+)\/|\.min\.|\.(test|spec|config|stories)\.|\.d\.ts$|(^|\/)(tests?|__tests__)\//

export function parseRepoUrl(input) {
  const match = input
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i)
  if (!match) return null
  return { owner: match[1], repo: match[2] }
}

export function pickSourceFiles(tree) {
  return tree
    .filter((f) => f.type === 'blob' && /\.(jsx?|tsx?|mjs|cjs)$/.test(f.path))
    .filter((f) => !SKIP.test(f.path) && f.size <= MAX_BYTES)
    .sort((a, b) => b.size - a.size)
    .slice(0, MAX_FILES)
}

// GitHub refuses with 403 or 429 once an internet connection has used its 60 free
// requests for the hour. Everyone on the same Wi-Fi shares those 60.
const isLimited = (res) => res.status === 403 || res.status === 429

function limitMessage(res) {
  const reset = Number(res.headers.get('x-ratelimit-reset'))
  const when = reset
    ? `after ${new Date(reset * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : 'in an hour'
  return `GitHub’s hourly limit for this Wi-Fi is used up, and the backup didn’t have this repo. Try again ${when}, or switch to a phone hotspot.`
}

// jsDelivr is a free public copy of GitHub. It has no hourly limit, but it needs a
// branch name and its copy can be a few hours old, so it is only the backup.
async function listFromBackup({ owner, repo }) {
  const list = async (branch) => {
    const res = await fetch(
      `https://data.jsdelivr.com/v1/packages/gh/${owner}/${repo}@${branch}?structure=flat`,
      { signal: AbortSignal.timeout(40_000) },
    )
    if (!res.ok) throw new Error(`No ${branch} branch`)
    const { files } = await res.json()
    return {
      tree: files.map((f) => ({ type: 'blob', path: f.name.slice(1), size: f.size })),
      base: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}`,
    }
  }
  return Promise.any([list('main'), list('master')])
}

async function listFiles(target, onBackup) {
  const { owner, repo } = target
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`,
  )
  if (res.ok) {
    const { tree } = await res.json()
    return { tree, base: `https://raw.githubusercontent.com/${owner}/${repo}/HEAD` }
  }
  if (isLimited(res)) {
    onBackup()
    try {
      return await listFromBackup(target)
    } catch {
      throw new Error(limitMessage(res))
    }
  }
  if (res.status === 404) {
    throw new Error('Repo not found. Check the link, and make sure the repo is public.')
  }
  if (res.status === 409) throw new Error('This repo is empty.')
  throw new Error(`GitHub returned an error (${res.status}). Try again.`)
}

export async function loadRepo(target, onBackup = () => {}) {
  const { tree, base } = await listFiles(target, onBackup)
  const picked = pickSourceFiles(tree)
  if (picked.length === 0) {
    throw new Error('No JavaScript or TypeScript files found in this repo.')
  }

  const results = await Promise.allSettled(
    picked.map(async ({ path }) => {
      const res = await fetch(`${base}/${path.split('/').map(encodeURIComponent).join('/')}`)
      if (!res.ok) throw new Error(path)
      return { path, code: await res.text() }
    }),
  )
  const files = results.filter((r) => r.status === 'fulfilled').map((r) => r.value)
  if (files.length === 0) throw new Error('Could not download the code. Check your connection.')
  return files
}
