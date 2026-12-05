# gitpulse

**A check-up for GitHub profiles, laid out like a lab report.** Enter a username and get a score out of 100, every check with its reference range, a prioritised list of fixes, and the repositories worth deleting.

**[Open the live demo →](https://xassoma.github.io/gitpulse/?u=xassoma)**

![gitpulse report for a profile scoring 28 out of 100](docs/screenshot.png)

## Why I built it

My own profile was full of empty bootcamp repos and forks I never touched. I wanted a fast, honest way to see it the way a recruiter does, and a checklist to fix it. The screenshot above is my profile *before* the cleanup.

## What it checks

| Check | Reference |
| --- | --- |
| Profile details (name, bio, link, location) | all 4 |
| Profile README | present |
| Repos with a description | ≥ 80% |
| Empty repositories | 0 |
| Share of forks | ≤ 20% |
| Repos with a live demo link | ≥ 2 |
| Days since last push | ≤ 30 |
| Repos tagged with topics | ≥ 50% |

Each check is weighted; borderline results earn half the points. Cleanup candidates are empty repos, forks untouched for a year, and tiny undescribed repos inactive for a year.

## Stack

React 19 · TypeScript · Vite · Vitest · GitHub REST API · GitHub Actions + GitHub Pages

## How it is built

- Runs entirely in the browser against the public GitHub API. No backend, no token, nothing stored.
- Scoring is a pure function, [`analyze()`](src/lib/analyze.ts), tested in [`analyze.test.ts`](src/lib/analyze.test.ts) with fixture profiles.
- The username is kept in the URL (`?u=`), so every report is a shareable link.
- Clear messages for unknown users and for GitHub's 60-requests-per-hour anonymous limit.

## Run it locally

```bash
npm install
npm run dev     # http://localhost:5173
npm test
```

## Roadmap

- Optional personal token for higher rate limits
- Check each repo for a README file
- Compare two profiles side by side
