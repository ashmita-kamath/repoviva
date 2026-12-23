# RepoViva

Practise explaining your own code before an interviewer asks.

Paste a public GitHub repo. RepoViva reads the code and asks up to five questions about specific lines. You answer, and it shows which points you covered and which you missed.

## Why

Students often show projects built with AI or in a team. The hard part comes when an interviewer points at a function and asks why it works that way.

## Run it

Needs Node 22 or newer.

```
npm install
npm run dev
```

Run the tests with `npm test`.

## How it works

1. `src/lib/github.js` lists the repo's files and downloads up to 40 source files.
2. `src/lib/analyze.js` parses each file with Babel and records its functions, calls, awaits, if-checks, catch blocks and React effects.
3. `src/lib/questions.js` turns those facts into questions and picks a varied set.
4. `src/lib/grade.js` checks the answer against points taken from the code.

Everything runs in the browser. There is no server and no API key.

## Current limits

- JavaScript and TypeScript only.
- Public repos only. GitHub allows 60 requests an hour per internet connection without signing in, shared by everyone on the same Wi-Fi. When they run out, RepoViva uses jsDelivr's public copy, which can be a few hours old and only covers `main` or `master`.
- Questions come from fixed templates. **There is no AI model yet.**
- Grading looks for key words, so it can tell that you mentioned something but not that you were right.

## Next

- [ ] Try it with 5 batchmates on their own repos and note which questions were useful
- [ ] Add an AI model for follow-up questions and for judging answers
- [ ] Measure that grading against answers marked by hand
- [ ] Voice answers
- [ ] Python support
