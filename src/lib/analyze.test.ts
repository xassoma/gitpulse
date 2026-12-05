import { describe, expect, it } from 'vitest'
import { analyze, cleanupReason, type GhRepo, type GhUser } from './analyze'

const now = new Date('2026-12-04T00:00:00Z')

const user = (over: Partial<GhUser> = {}): GhUser => ({
  login: 'dev',
  name: 'Dev',
  bio: 'Builds web apps',
  blog: 'https://dev.example',
  location: 'São Paulo',
  avatar_url: '',
  public_repos: 0,
  followers: 0,
  created_at: '2020-01-01T00:00:00Z',
  html_url: 'https://github.com/dev',
  ...over,
})

const repo = (over: Partial<GhRepo> = {}): GhRepo => ({
  name: 'app',
  html_url: '',
  fork: false,
  archived: false,
  description: 'An app',
  language: 'TypeScript',
  stargazers_count: 0,
  forks_count: 0,
  size: 120,
  pushed_at: '2026-11-30T00:00:00Z',
  homepage: 'https://dev.example/app',
  topics: ['react'],
  ...over,
})

describe('analyze', () => {
  it('scores a well-kept profile at 100', () => {
    const r = analyze(user(), [repo({ name: 'dev' }), repo({ name: 'a' }), repo({ name: 'b' })], now)
    expect(r.score).toBe(100)
    expect(r.findings.every((f) => f.status === 'pass')).toBe(true)
  })

  it('flags a bare profile', () => {
    const r = analyze(user({ bio: null, blog: null, location: null }), [repo({ description: null, homepage: null, topics: [], pushed_at: '2023-01-01T00:00:00Z' })], now)
    expect(r.score).toBeLessThan(40)
    expect(r.findings.find((f) => f.id === 'readme')?.status).toBe('fail')
    expect(r.findings.find((f) => f.id === 'recent')?.status).toBe('fail')
  })

  it('ranks languages by repo count, ignoring forks', () => {
    const r = analyze(user(), [repo({ language: 'Java' }), repo({ language: 'Java' }), repo({ language: 'HTML' }), repo({ language: 'Go', fork: true })], now)
    expect(r.languages).toEqual([
      { name: 'Java', count: 2 },
      { name: 'HTML', count: 1 },
    ])
  })
})

describe('cleanupReason', () => {
  it('catches empty repos', () => expect(cleanupReason(repo({ size: 0 }), now)).toMatch(/Empty/))
  it('catches stale untouched forks', () => expect(cleanupReason(repo({ fork: true, pushed_at: '2023-03-08T00:00:00Z' }), now)).toMatch(/Fork/))
  it('keeps real projects', () => expect(cleanupReason(repo(), now)).toBeNull())
  it('leaves archived repos alone', () => expect(cleanupReason(repo({ size: 0, archived: true }), now)).toBeNull())
})
