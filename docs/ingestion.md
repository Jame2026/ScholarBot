# Ingestion

How Khmer lesson source documents become catalog rows. This file documents the
contract the code enforces; when the two disagree, the code wins and this file
is the bug.

## Source location

Documents live in one directory, configured by `INGEST_SOURCES_PATH`
(default `./uploads/sources`). `uploads/` is git-ignored: sources are content,
not code, and are supplied per environment.

A run attributes every document in that directory to one curriculum scope,
passed on the command line: `-grade`, `-subject`, `-year` (defaults to the
current year). One directory therefore holds one grade+subject+year at a time.
If a directory ever needs to mix scopes, the layout must change first — the
parser does not read grade or subject from document content.

## Running a pass

```sh
cd backend
make ingest GRADE=grade_12 SUBJECT=chemistry YEAR=2026
# or
go run ./cmd/ingest -grade=grade_12 -subject=chemistry -year=2026 -dir=./uploads/sources
```

The same work also runs as the `ingestion.run` queue job, registered in
`backend/internal/modules/ingestion/jobs/jobs.go`. Both paths call `ingestion.Service.Run`, so they
share every rule below.

Exit status is non-zero only when the pass itself could not run (bad
configuration, unreadable directory) or every document failed. Per-document
problems are reported in the run summary and the `ingestion_run_items` rows.

## Supported formats

`.docx` only, via `internal/modules/ingestion/parser`. The parser is a pure
function over bytes and is tested against `testdata/`.

Other extensions are **not** errors: they are invisible to the run, so an
`uploads/sources` directory holding a `.pdf` or a stray `.txt` simply ignores
it. Adding a format means adding a `Parser` and registering it in
`internal/app/wiring.go`.

## Mapping to the schema

Documents are grouped by Khmer markers, not by Word styles, so the same rules
work for files produced by different offices:

| Source | Schema |
|---|---|
| `ជំពូក…` paragraph | `chapters.number`, `chapters.title_km` |
| `មេរៀន…` paragraph | `lessons.number`, `lessons.title_km` |
| `ឧទាហរណ៍…` body | `lesson_sections.type = 'example'` |
| `លំហាត់…`, `ចម្លើយ…`, `សំណួរ…` body | `lesson_sections.type = 'exercise'` |
| `សេចក្តីសង្ខេប…` body | `lesson_sections.type = 'summary'` |
| any other body paragraph | `lesson_sections.type = 'text'` |

The curriculum is created on demand: `UpsertChapter` resolves the grade and
subject codes, then upserts `curricula` and `chapters`. An unknown grade or
subject code fails the document with a validation error rather than creating a
half-mapped lesson.

Lesson numbers are assigned by order of appearance within a chapter. Renumbering
a document therefore moves lessons; content is matched by
`(chapter_id, number)`, never by title.

## Khmer text handling

Every paragraph is normalized to NFC before it is hashed or stored
(`khmer.Normalize`). Text that is not valid UTF-8 is rejected, never replaced.
Summaries are truncated on grapheme-cluster boundaries so a stacked vowel or
subscript consonant is never split (`khmer.TruncateEllipsis`).

## Idempotency

A re-run of an unmodified corpus must write nothing. This rests on two hashes:

- **Document hash** — SHA-256 of the file bytes, stored on
  `source_documents.content_hash`.
- **Lesson hash** — SHA-256 of the lesson's normalized title, summary and
  section bodies, stored on `lessons.content_hash`.

`UpsertLesson` compares the lesson hash and returns one of three outcomes:

| Outcome | Effect |
|---|---|
| `created` | Row inserted; sections written; embedding queued. |
| `updated` | Hash differs: title/summary/hash refreshed; sections replaced; embedding queued. |
| `unchanged` | Nothing written. Sections are **not** touched, so their ids stay stable and `lesson_chunks` keeps pointing at them; no embedding is queued. |

Two consequences worth stating explicitly:

- A published lesson is never silently unpublished by a re-ingest. The upsert
  does not write `lessons.status` on the update path, so a staff review decision
  survives.
- `unchanged` is a success, not a skip. `ingestion_runs.unchanged` counts it and
  `ingestion_run_items.status` records it. `skipped` is reserved for documents
  that could not be read or mapped, and those are what the run summary flags for
  human review.

## Failure and skip handling

A document is recorded as `skipped` with a message when it cannot be read, is
not a Word document, has no readable text, or yields no lessons. A document
recorded as `failed` hit a database error and is rolled back whole: each document
is written in one transaction, so a partial import cannot exist.

Run status follows from the counters:

| Condition | Status |
|---|---|
| No errors | `completed` |
| Some errors, at least one lesson written | `partial` |
| Errors and nothing written | `failed` |

`unchanged` lessons do not prevent `completed`: a no-op re-run reports
`completed` with `unchanged > 0`.

## What a run never does

- It never deletes a lesson, chapter or subject.
- It never overwrites `lessons.status`.
- It never guesses at an ambiguous document; it skips and reports it.
- It never logs document text. Only counts, run ids and file names appear in
  logs; student data never enters this pipeline.
