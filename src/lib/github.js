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

export async function loadRepo({ owner, repo }) {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`,
  )
  if (res.status === 404) {
    throw new Error('Repo not found. Check the link, and make sure the repo is public.')
  }
  if (res.status === 409) throw new Error('This repo is empty.')
  if (res.status === 403 || res.status === 429) {
    throw new Error('GitHub’s hourly limit is used up. Try again in a while.')
  }
  if (!res.ok) throw new Error(`GitHub returned an error (${res.status}). Try again.`)

  const { tree } = await res.json()
  const picked = pickSourceFiles(tree)
  if (picked.length === 0) {
    throw new Error('No JavaScript or TypeScript files found in this repo.')
  }

  const results = await Promise.allSettled(
    picked.map(async ({ path }) => {
      const encoded = path.split('/').map(encodeURIComponent).join('/')
      const raw = await fetch(
        `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${encoded}`,
      )
      if (!raw.ok) throw new Error(path)
      return { path, code: await raw.text() }
    }),
  )
  const files = results.filter((r) => r.status === 'fulfilled').map((r) => r.value)
  if (files.length === 0) throw new Error('Could not download the code. Check your connection.')
  return files
}
