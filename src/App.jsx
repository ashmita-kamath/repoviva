import { useState } from 'react'
import CodeView from './CodeView.jsx'
import { analyzeRepo } from './lib/analyze.js'
import { loadRepo, parseRepoUrl } from './lib/github.js'
import { gradeAnswer } from './lib/grade.js'
import { buildQuestions } from './lib/questions.js'

const withCode = (text) =>
  text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))

export default function App() {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [usingBackup, setUsingBackup] = useState(false)
  const [session, setSession] = useState(null)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [results, setResults] = useState([])

  async function start(event) {
    event.preventDefault()
    const target = parseRepoUrl(url)
    if (!target) {
      setError('That doesn’t look like a GitHub repo link. Try github.com/owner/repo.')
      return
    }
    setError('')
    setUsingBackup(false)
    setStatus('loading')
    try {
      const files = await loadRepo(target, () => setUsingBackup(true))
      const questions = buildQuestions(analyzeRepo(files))
      if (questions.length === 0) {
        throw new Error('This repo has too little code to ask about. Try a bigger project.')
      }
      setSession({ ...target, files, questions })
      setIndex(0)
      setAnswer('')
      setResults([])
      setStatus('asking')
    } catch (e) {
      setError(e.message)
      setStatus('idle')
    }
  }

  function next() {
    setAnswer('')
    if (index + 1 < session.questions.length) setIndex(index + 1)
    else setStatus('done')
  }

  if (status === 'idle' || status === 'loading') {
    return (
      <main className="start">
        <p className="brand">RepoViva</p>
        <h1>Can you explain your own code?</h1>
        <p>Paste a project. You’ll get up to five questions about specific lines in it.</p>
        <form onSubmit={start}>
          <label htmlFor="url">Public GitHub repo (JavaScript or TypeScript)</label>
          <div className="row">
            <input
              id="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="github.com/owner/repo"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <button disabled={status === 'loading'}>
              {status === 'loading' ? 'Reading code…' : 'Start viva'}
            </button>
          </div>
          {status === 'loading' && usingBackup && (
            <p role="status">GitHub’s hourly limit is used up, so this is using a backup copy. It can take up to 40 seconds.</p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      </main>
    )
  }

  if (status === 'done') {
    const hits = results.reduce((sum, r) => sum + r.hits, 0)
    const total = results.reduce((sum, r) => sum + r.total, 0)
    return (
      <main className="report">
        <p className="brand">RepoViva</p>
        <h1>You covered {hits} of {total} points</h1>
        <p>This checks what you mentioned, not whether it was right. Reread the lines you missed.</p>
        <ol>
          {session.questions.map((q, i) => (
            <li key={i}>
              <p>{withCode(q.text)}</p>
              <p className="where">{q.path}, line {q.start}</p>
              <p className="where">{results[i].hits} of {results[i].total} points</p>
            </li>
          ))}
        </ol>
        <button onClick={() => setStatus('idle')}>Try another repo</button>
      </main>
    )
  }

  const question = session.questions[index]
  const result = results[index]
  const file = session.files.find((f) => f.path === question.path)
  const path = question.path.split('/').map(encodeURIComponent).join('/')

  return (
    <main className="viva">
      <CodeView
        file={file}
        start={question.start}
        end={question.end}
        href={`https://github.com/${session.owner}/${session.repo}/blob/HEAD/${path}#L${question.start}-L${question.end}`}
      />
      <section className="ask">
        <p className="where">
          Question {index + 1} of {session.questions.length}, {question.kind.toLowerCase()}
        </p>
        <h2>{withCode(question.text)}</h2>
        <label htmlFor="answer">Your answer</label>
        <textarea
          id="answer"
          key={index}
          rows={7}
          value={answer}
          readOnly={Boolean(result)}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Answer as you would out loud"
        />
        {result ? (
          <div role="status">
            <ul className="points">
              {result.points.map((p) => (
                <li key={p.label} className={p.hit ? 'hit' : 'miss'}>
                  <strong>{p.hit ? 'Covered' : 'Missed'}</strong>
                  <span>{withCode(p.label)}</span>
                </li>
              ))}
            </ul>
            <button onClick={next}>
              {index + 1 < session.questions.length ? 'Next question' : 'See results'}
            </button>
          </div>
        ) : (
          <button
            disabled={!answer.trim()}
            onClick={() => setResults([...results, gradeAnswer(question, answer)])}
          >
            Check answer
          </button>
        )}
      </section>
    </main>
  )
}
