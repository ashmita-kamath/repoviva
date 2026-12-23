const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const hasWord = (text, word) => new RegExp(`(^|[^a-z0-9_$])${escape(word)}`, 'i').test(text)

const hasExact = (text, word) =>
  new RegExp(`(^|[^a-z0-9_$])${escape(word)}($|[^a-z0-9_$])`, 'i').test(text)

// Accepts `loadRepo` or the same words in plain English: "it loads the repo".
function mentionsName(text, name) {
  if (hasExact(text, name)) return true
  const parts = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_$]+/)
    .filter(Boolean)
  return parts.length > 1 && parts.every((part) => hasWord(text, part))
}

export function gradeAnswer(question, answer) {
  const points = question.points.map(({ label, names = [], words = [] }) => ({
    label,
    hit: names.some((n) => mentionsName(answer, n)) || words.some((w) => hasWord(answer, w)),
  }))
  return { points, hits: points.filter((p) => p.hit).length, total: points.length }
}
