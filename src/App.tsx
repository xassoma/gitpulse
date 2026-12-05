import { useEffect, useState, type FormEvent } from 'react'
import { analyze, type GhRepo, type GhUser, type Report, type Status } from './lib/analyze'

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; login: string }
  | { kind: 'error'; message: string }
  | { kind: 'done'; user: GhUser; report: Report; at: Date }

const FLAG: Record<Status, string> = { pass: 'In range', borderline: 'Borderline', fail: 'Out of range' }
const LANG_COLORS = ['#10233a', '#2f6f8f', '#7aa9bf', '#b9cfd9', '#d9e4ea']

async function fetchProfile(login: string): Promise<{ user: GhUser; repos: GhRepo[] }> {
  const api = (path: string) =>
    fetch(`https://api.github.com${path}`, { headers: { Accept: 'application/vnd.github+json' } }).then(async (res) => {
      if (res.status === 404) throw new Error(`No GitHub user called "${login}". Check the spelling and try again.`)
      if (res.status === 403 || res.status === 429)
        throw new Error('GitHub allows 60 lookups an hour without signing in, and this network has used them. Try again in a few minutes.')
      if (!res.ok) throw new Error(`GitHub answered with status ${res.status}. Try again shortly.`)
      return res.json()
    })
  const [user, repos] = await Promise.all([api(`/users/${encodeURIComponent(login)}`), api(`/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed`)])
  return { user, repos }
}

export default function App() {
  const initial = new URLSearchParams(location.search).get('u') ?? ''
  const [login, setLogin] = useState(initial)
  const [state, setState] = useState<State>({ kind: 'idle' })

  const run = async (name: string) => {
    const clean = name.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//, '').split('/')[0]
    if (!clean) return
    setState({ kind: 'loading', login: clean })
    history.replaceState(null, '', `?u=${encodeURIComponent(clean)}`)
    try {
      const { user, repos } = await fetchProfile(clean)
      setState({ kind: 'done', user, report: analyze(user, repos), at: new Date() })
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Something went wrong while reading GitHub.' })
    }
  }

  useEffect(() => {
    if (initial) run(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(login)
  }

  return (
    <div className="page">
      <header className="masthead">
        <div className="brand">
          <svg viewBox="0 0 40 16" aria-hidden="true">
            <polyline points="0,8 12,8 15,2 19,14 23,5 26,8 40,8" />
          </svg>
          gitpulse
        </div>
        <p>A check-up for GitHub profiles: what a recruiter sees, and what to fix first.</p>
      </header>

      <form className="intake" onSubmit={submit}>
        <label htmlFor="login">GitHub username</label>
        <div className="intake-row">
          <span aria-hidden="true">github.com/</span>
          <input id="login" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="torvalds" autoComplete="off" spellCheck={false} />
          <button type="submit" disabled={state.kind === 'loading'}>
            {state.kind === 'loading' ? 'Reading…' : 'Run check-up'}
          </button>
        </div>
      </form>

      {state.kind === 'idle' && (
        <section className="note">
          <p>Enter any public username. gitpulse reads the profile and up to 100 repositories from the public GitHub API, right in your browser. Nothing is stored.</p>
          <p>
            Try <button className="inline" onClick={() => { setLogin('xassoma'); run('xassoma') }}>xassoma</button> or{' '}
            <button className="inline" onClick={() => { setLogin('sindresorhus'); run('sindresorhus') }}>sindresorhus</button>.
          </p>
        </section>
      )}
      {state.kind === 'loading' && <p className="note" role="status">Reading @{state.login} from GitHub…</p>}
      {state.kind === 'error' && (
        <p className="note error" role="alert">
          {state.message}
        </p>
      )}
      {state.kind === 'done' && <ReportSheet user={state.user} report={state.report} at={state.at} />}

      <footer className="foot">
        Open source · React, TypeScript, Vite, Vitest · <a href="https://github.com/xassoma/gitpulse">github.com/xassoma/gitpulse</a>
      </footer>
    </div>
  )
}

function ReportSheet({ user, report, at }: { user: GhUser; report: Report; at: Date }) {
  const totalLang = report.languages.reduce((s, l) => s + l.count, 0)
  const verdict = report.score >= 80 ? 'Healthy profile' : report.score >= 50 ? 'Needs some attention' : 'Needs work before you share it'
  const order: Record<Status, number> = { fail: 0, borderline: 1, pass: 2 }
  const todo = [...report.findings].filter((f) => f.status !== 'pass').sort((a, b) => order[a.status] - order[b.status] || b.weight - a.weight)

  return (
    <article className="sheet" aria-labelledby="sheet-title">
      <header className="sheet-head">
        <img src={user.avatar_url} alt="" width={64} height={64} />
        <div>
          <h1 id="sheet-title">
            <a href={user.html_url}>{user.name || user.login}</a>
          </h1>
          <p>
            @{user.login} · {user.public_repos} public repos · {user.followers} {user.followers === 1 ? 'follower' : 'followers'} · on GitHub since {user.created_at.slice(0, 4)}
          </p>
        </div>
        <dl className="sheet-meta">
          <dt>Report date</dt>
          <dd>{at.toLocaleDateString()}</dd>
        </dl>
      </header>

      <section className="score" aria-label="Overall score">
        <div className="score-num">
          {report.score}
          <span>/100</span>
        </div>
        <div className="score-scale" aria-hidden="true">
          <span className="zone fail" />
          <span className="zone borderline" />
          <span className="zone pass" />
          <span className="pin" style={{ left: `${report.score}%` }} />
        </div>
        <p className="verdict">{verdict}</p>
      </section>

      <section>
        <h2>Results</h2>
        <table className="results">
          <thead>
            <tr>
              <th>Test</th>
              <th>Result</th>
              <th>Reference</th>
              <th>Flag</th>
            </tr>
          </thead>
          <tbody>
            {report.findings.map((f) => (
              <tr key={f.id} className={f.status}>
                <td>{f.test}</td>
                <td className="val">{f.result}</td>
                <td className="ref">{f.reference}</td>
                <td>
                  <span className={`flag ${f.status}`}>{FLAG[f.status]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {todo.length > 0 && (
        <section>
          <h2>What to fix, in order</h2>
          <ol className="todo">
            {todo.map((f) => (
              <li key={f.id}>
                <strong>{f.test}.</strong> {f.advice}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="split">
        <section>
          <h2>Languages in original repos</h2>
          {totalLang === 0 ? (
            <p className="muted">No language detected in non-fork repositories.</p>
          ) : (
            <>
              <div className="langbar" role="img" aria-label={report.languages.map((l) => `${l.name} ${l.count}`).join(', ')}>
                {report.languages.slice(0, 5).map((l, i) => (
                  <span key={l.name} style={{ flexGrow: l.count, background: LANG_COLORS[i] }} />
                ))}
              </div>
              <ul className="legend">
                {report.languages.slice(0, 5).map((l, i) => (
                  <li key={l.name}>
                    <i style={{ background: LANG_COLORS[i] }} />
                    {l.name} <span className="muted">{l.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section>
          <h2>Cleanup candidates</h2>
          {report.cleanup.length === 0 ? (
            <p className="muted">Nothing to remove. Every repository earns its place.</p>
          ) : (
            <ul className="cleanup">
              {report.cleanup.map(({ repo, reason }) => (
                <li key={repo.name}>
                  <a href={repo.html_url}>{repo.name}</a>
                  <span className="muted">{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  )
}
