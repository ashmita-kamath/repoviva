import { useEffect, useRef } from 'react'

export default function CodeView({ file, start, end, href }) {
  const box = useRef(null)
  const target = useRef(null)

  useEffect(() => {
    if (box.current && target.current) {
      box.current.scrollTop = target.current.offsetTop - 56
    }
  }, [file, start])

  return (
    <section className="code" aria-label={`Code from ${file.path}`}>
      <header>
        <span>{file.path}</span>
        <a href={href} target="_blank" rel="noreferrer">
          {start === end ? `Line ${start}` : `Lines ${start}–${end}`} on GitHub
        </a>
      </header>
      <div className="lines" ref={box} tabIndex={0}>
        {file.code.split('\n').map((line, i) => {
          const n = i + 1
          return (
            <div
              key={n}
              ref={n === start ? target : null}
              className={n >= start && n <= end ? 'line marked' : 'line'}
            >
              <span className="number">{n}</span>
              <code>{line || ' '}</code>
            </div>
          )
        })}
      </div>
    </section>
  )
}
