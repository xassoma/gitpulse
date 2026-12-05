/** The subset of the GitHub REST API we read. */
export type GhUser = {
  login: string
  name: string | null
  bio: string | null
  blog: string | null
  location: string | null
  avatar_url: string
  public_repos: number
  followers: number
  created_at: string
  html_url: string
}

export type GhRepo = {
  name: string
  html_url: string
  fork: boolean
  archived: boolean
  description: string | null
  language: string | null
  stargazers_count: number
  forks_count: number
  size: number
  pushed_at: string
  homepage: string | null
  topics?: string[]
}

export type Status = 'pass' | 'borderline' | 'fail'

export type Finding = {
  id: string
  test: string
  result: string
  reference: string
  status: Status
  advice: string
  weight: number
}

export type Report = {
  score: number
  findings: Finding[]
  languages: { name: string; count: number }[]
  highlights: GhRepo[]
  cleanup: { repo: GhRepo; reason: string }[]
}

const DAY = 86_400_000
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 100))
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

function grade(value: number, passAt: number, borderlineAt: number): Status {
  if (value >= passAt) return 'pass'
  if (value >= borderlineAt) return 'borderline'
  return 'fail'
}

/** Why a repo is a cleanup candidate, or null if it earns its place. */
export function cleanupReason(r: GhRepo, now: Date): string | null {
  if (r.archived) return null
  const ageDays = (now.getTime() - new Date(r.pushed_at).getTime()) / DAY
  if (r.size === 0) return 'Empty: no files were ever pushed'
  if (r.fork && r.stargazers_count === 0 && ageDays > 365) return 'Fork untouched for over a year'
  if (!r.description && r.stargazers_count === 0 && r.size < 5 && ageDays > 365) return 'Tiny, undescribed and inactive'
  return null
}

export function analyze(user: GhUser, repos: GhRepo[], now = new Date()): Report {
  const own = repos.filter((r) => !r.fork)
  const active = repos.filter((r) => !r.archived)
  const findings: Finding[] = []

  // Profile basics
  const profileFields = [user.name, user.bio, user.blog, user.location].filter((v) => v && v.trim()).length
  findings.push({
    id: 'profile',
    test: 'Profile details',
    result: `${profileFields} of 4 filled`,
    reference: 'name, bio, link, location',
    status: grade(profileFields, 4, 2),
    advice: 'Recruiters read the bio first. One line on what you build and the stack you use, plus a link to a portfolio.',
    weight: 15,
  })

  const hasReadme = repos.some((r) => r.name.toLowerCase() === user.login.toLowerCase() && r.size > 0)
  findings.push({
    id: 'readme',
    test: 'Profile README',
    result: hasReadme ? 'Present' : 'Missing',
    reference: `repo named ${user.login}`,
    status: hasReadme ? 'pass' : 'fail',
    advice: `Create a public repo called ${user.login} with a README.md. It is shown at the top of your profile.`,
    weight: 15,
  })

  // Repository hygiene
  const described = own.filter((r) => r.description?.trim()).length
  const descPct = pct(described, own.length)
  findings.push({
    id: 'descriptions',
    test: 'Repos with a description',
    result: `${descPct}% (${described} of ${own.length})`,
    reference: '≥ 80%',
    status: grade(descPct, 80, 50),
    advice: 'Add a one-sentence description to every repo you keep. It is the only text visible in search and lists.',
    weight: 15,
  })

  const empty = active.filter((r) => r.size === 0).length
  findings.push({
    id: 'empty',
    test: 'Empty repositories',
    result: plural(empty, 'repo'),
    reference: '0',
    status: empty === 0 ? 'pass' : empty <= 2 ? 'borderline' : 'fail',
    advice: 'Delete empty repos, or push the project they were made for.',
    weight: 10,
  })

  const forkPct = pct(repos.filter((r) => r.fork).length, repos.length)
  findings.push({
    id: 'forks',
    test: 'Share of forks',
    result: `${forkPct}%`,
    reference: '≤ 20%',
    status: forkPct <= 20 ? 'pass' : forkPct <= 40 ? 'borderline' : 'fail',
    advice: 'Forks you never changed make your own work harder to find. Delete or archive them.',
    weight: 10,
  })

  const demos = own.filter((r) => r.homepage?.trim()).length
  findings.push({
    id: 'demos',
    test: 'Repos with a live demo link',
    result: plural(demos, 'repo'),
    reference: '≥ 2',
    status: grade(demos, 2, 1),
    advice: 'Deploy your best projects (GitHub Pages is free) and set the link in the repo "About" box.',
    weight: 15,
  })

  const lastPush = Math.max(0, ...repos.map((r) => new Date(r.pushed_at).getTime()))
  const daysSince = repos.length ? Math.floor((now.getTime() - lastPush) / DAY) : Infinity
  findings.push({
    id: 'recent',
    test: 'Days since last push',
    result: Number.isFinite(daysSince) ? String(daysSince) : 'Never',
    reference: '≤ 30',
    status: daysSince <= 30 ? 'pass' : daysSince <= 120 ? 'borderline' : 'fail',
    advice: 'Recent activity signals you are still building. Small, regular commits count.',
    weight: 10,
  })

  const topical = own.filter((r) => (r.topics ?? []).length > 0).length
  findings.push({
    id: 'topics',
    test: 'Repos tagged with topics',
    result: `${pct(topical, own.length)}%`,
    reference: '≥ 50%',
    status: grade(pct(topical, own.length), 50, 20),
    advice: 'Topics (react, typescript, spring-boot…) make repos discoverable and show your stack at a glance.',
    weight: 10,
  })

  const earned = findings.reduce((s, f) => s + (f.status === 'pass' ? f.weight : f.status === 'borderline' ? f.weight / 2 : 0), 0)
  const total = findings.reduce((s, f) => s + f.weight, 0)

  const langCount = new Map<string, number>()
  for (const r of own) if (r.language) langCount.set(r.language, (langCount.get(r.language) ?? 0) + 1)
  const languages = [...langCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)

  const highlights = [...own]
    .filter((r) => r.size > 0)
    .sort((a, b) => b.stargazers_count - a.stargazers_count || +new Date(b.pushed_at) - +new Date(a.pushed_at))
    .slice(0, 4)

  const cleanup = repos.flatMap((repo) => {
    const reason = cleanupReason(repo, now)
    return reason ? [{ repo, reason }] : []
  })

  return { score: Math.round((earned / total) * 100), findings, languages, highlights, cleanup }
}
