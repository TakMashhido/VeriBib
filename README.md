<div align="center">

<img src="public/icon-192.png" width="88" alt="VeriBib logo">

# VeriBib

**Catch fake citations before your reviewers do.**

A free citation checker that finds AI-hallucinated references.<br>
Paste a bibliography, and every entry is checked against real scholarly records.

[![CI](https://github.com/TakMashhido/VeriBib/actions/workflows/ci.yml/badge.svg)](https://github.com/TakMashhido/VeriBib/actions/workflows/ci.yml)
[![Node.js 20+](https://img.shields.io/badge/node-20%2B-10b981.svg)](package.json)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-8b5cf6.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-6366f1.svg)](LICENSE)

### [Check your references →](https://koustavmondal.com/VeriBib/)

No sign-up, no cookies, no analytics.

[How it works](#how-it-works) · [Run it yourself](#run-it-yourself) · [API](#api) · [Limits](#limits) · [Development](#development)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/results-dark.png">
  <img src="docs/results-light.png" width="820" alt="VeriBib results for four references: two verified, one to review and one likely fake, with the matched record, the evidence and a corrected citation">
</picture>

</div>

## Why VeriBib

AI tools write references that look right: a convincing title, real researchers, a well-formed DOI. Some of those papers don't exist. VeriBib looks each one up and shows you the evidence.

| It catches | For example |
| --- | --- |
| **Fabricated DOIs** | A DOI that no agency has registered |
| **Borrowed identifiers** | A real DOI or arXiv ID attached to a different paper |
| **Wrong authors or year** | A real title credited to other people, or a year that doesn't match the record |
| **Dead or mismatched links** | A blog post that is gone, or a page about something else |
| **Duplicates** | The same work listed twice |

## What you can paste

| | Supported |
| --- | --- |
| **Citation styles** | APA, MLA, Chicago, Harvard, IEEE, Vancouver |
| **Reference manager exports** | BibTeX, RIS |
| **Bare identifiers** | DOI, arXiv ID, PubMed ID, ISBN, URL |
| **Text copied from a PDF** | Wrapped lines, broken words, page numbers and missing spaces are repaired |

Mixed lists work too. Verified entries can be copied as **APA, IEEE, MLA or BibTeX**, or exported as `.bib`, `.md`, `.csv` or `.json`.

## How it works

```mermaid
flowchart LR
    A[Your bibliography] --> B[Split and parse<br>each reference]
    B --> C[Resolve identifiers<br>DOI, arXiv, PubMed, ISBN, URL]
    C --> D[Search registries<br>if still unsettled]
    D --> E[Score the<br>closest record]
    E --> F([Verified])
    E --> G([Needs review])
    E --> H([Likely fabricated])
```

**Sources:** Crossref, OpenAlex, DataCite, arXiv, PubMed, Google Books, doi.org and the cited web pages themselves.

The closest record is scored on title (55), authors (25), year (15) and venue (5). A matching identifier counts as extra evidence.

| Verdict | Meaning |
| --- | --- |
| ✅ **Verified** | The work exists, and the details match a record |
| ⚠️ **Needs review** | There is a close match with something to check, or a source couldn't be reached |
| ❌ **Likely fabricated** | No matching record, or strong signs of a fake such as an unregistered DOI |

A paper published online in one year and in a journal issue in a later one can be cited with either year.

## Run it yourself

You need Node.js 20 or newer. There is nothing to install.

```bash
git clone https://github.com/TakMashhido/VeriBib.git
cd VeriBib
npm start
```

Then open http://localhost:3847.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3847` | Port to listen on |
| `HOST` | `0.0.0.0` | Address to listen on. Use `127.0.0.1` to keep it on your own machine |
| `CONTACT_EMAIL` | none | Sent to Crossref, OpenAlex and NCBI to join their faster "polite" pools. Recommended |
| `OPENALEX_API_KEY` | none | OpenAlex key for higher search limits |

### Website or your own server?

Both use the same engine.

| | Website / static hosting | Your own server |
| --- | --- | --- |
| Where checks run | In your browser | On your server |
| Cited web pages | Confirms that the host responds | Opens the page and compares its title and author |
| HTTP API | No | Yes |

`public/` is a complete static site, and the included workflow deploys it to GitHub Pages from `main`.

## API

```bash
curl -X POST http://localhost:3847/api/verify \
  -H 'Content-Type: application/json' \
  -d '{"text": "LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436-444."}'
```

The response, shortened:

```json
{
  "bibliography": { "count": 1, "style": "apa" },
  "summary": { "total": 1, "verified": 1, "needsReview": 0, "notFound": 0 },
  "results": [
    {
      "index": 1,
      "verification": {
        "status": "verified",
        "confidence": 100,
        "message": "Matches a published record in OpenAlex.",
        "checks": [],
        "flags": [],
        "matchedRecord": { "doi": "10.1038/nature14539" },
        "citations": { "apa": "…", "ieee": "…", "mla": "…", "bibtex": "…" }
      }
    }
  ]
}
```

| Endpoint | Purpose |
| --- | --- |
| `POST /api/verify` | Check a bibliography |
| `POST /api/verify?stream=1` | The same, as one JSON line per reference as each finishes (NDJSON) |
| `GET /api/health` | Version and limits |

`status` is `verified`, `needs_review` or `not_found`. A request can hold up to 150 references and 1 MB, and each IP address gets 20 requests a minute.

## Limits

- **Verified means the work exists.** It doesn't mean the source supports your claim, so still read what you cite.
- **Not everything is indexed.** Theses, reports, older books and regional journals may be missing from the registries. Check a "likely fabricated" result by hand before you drop it.
- **Lists that are unnumbered and have lost their spaces** can occasionally have two references joined. Number them or put each on its own paragraph.

## Privacy

There are no accounts, cookies or analytics, and your draft stays in your browser's local storage. Titles, author names and identifiers are sent to the public registries to look them up. If you use a VeriBib server, the text you check is sent to that server.

## Development

```bash
npm test
```

The tests run offline against stubbed registry responses.

```
server.js          HTTP server and API
public/            static site (index.html, app.js, styles.css)
public/lib/        verification engine, shared by server and browser
  audit.js         runs a whole bibliography and finds duplicates
  parse.js         splitting, PDF clean-up and field extraction
  providers.js     registry clients, rate limiting, link inspection
  fuzzy.js         title and name comparison
  verify.js        scoring and verdicts
  format.js        APA, IEEE, MLA and BibTeX output
test/              node:test suites
```

Found a reference that gets the wrong verdict? [Open an issue](https://github.com/TakMashhido/VeriBib/issues) and paste its text exactly as you entered it. For anything else, write to [contact@koustavmondal.com](mailto:contact@koustavmondal.com).

## License

[MIT](LICENSE) © [Koustav Kumar Mondal](https://koustavmondal.com)
