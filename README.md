# Civirevia

**Petition triage and repair follow-up** · Galaxy Warriors · HackNorth Polar Edition · AI & Machine Learning · PS 1.3

A resident reports a leaking pipe at a school gate. The register shows a repair at the same gate four days earlier. Did the leak ever stop? Civirevia asks that question before a supervisor links the reports. A continuing fault and a new failure after a repair deserve different follow-up.

The local service desk routes petitions to Water Supply, Roads, Electricity, Sanitation, Health or Police. It shows a short summary, priority evidence and earlier reports. Every submission keeps its own ID, history and private receipt.

## Run locally

Use **Node.js 24 with npm** and **Python 3.12** with pip, venv and SQLite. The application targets Node.js 22.13 or newer and Python 3.11 or newer. Setup needs internet access for packages. The trained model, glossary and sample cases are included.

From the directory containing `package.json`, run these commands in Windows PowerShell.

```powershell
npm.cmd run setup
npm.cmd start
```

On Linux or macOS, run `npm run setup` followed by `npm start`. Setup creates an isolated Python environment, installs the locked web dependencies, type-checks React and builds the interface. Subsequent launches need only the start command. Stop both services with **Ctrl+C**.

Open [127.0.0.1:4173](http://127.0.0.1:4173). The terminal prints fresh **Officer** and **Supervisor** access codes on each start. Select the matching role at sign-in. To keep two sessions open, use separate browser profiles or a normal window and a private window. Residents can use **Report issue** and **Track status** without signing in.

> Use fictional reports only. The app runs on one computer. It has no connection to a government service or emergency dispatcher.

![Officer dashboard showing open petitions, a fictional ward map, workload and the review queue](docs/overview.png)

## Case workflow

| View | Available actions |
| --- | --- |
| Resident | Submit a petition, keep the full private receipt, check public updates and confirm or dispute a repair. |
| Officer | Analyse a complaint, inspect match evidence, record what happened after a repair and send it for review. |
| Supervisor | Correct the route or priority, approve or reject a link, keep the report separate, post work updates and reopen disputes. |
| Shared staff views | Search the register, filter by ward or department, review case histories and inspect evaluation errors. |

The first launch creates 20 fictional historical reports and four pending petitions. **New petition → Try the school gate case** loads a Tamil–English example in W07. The asset and landmark identify case W-041. A different ward has a school with the same name. **Never stopped** suggests an unresolved fault. **Stopped, then returned** suggests a recurrence. **Unsure** leaves the relationship open for review.

A supervisor's decision assigns the case. Work progresses through **In progress** and **Resolved**. The receipt holder can confirm a repair or send it back to the queue. A disputed closure needs a documented follow-up. Internal notes, candidate reports and the complaint text stay out of the receipt response. Public updates are visible to anyone with the complete receipt.

## Implementation

1. **Capture** — React 19 and TypeScript collect the complaint, ward, landmark and optional asset ID. The UI includes locally bundled fonts for Indic scripts. Dictation requires browser support for on-device speech recognition, an installed language pack and microphone permission. Typing remains available.
2. **Serve** — The Node.js gateway serves the Vite build, limits request sizes, checks the origin of writes and starts FastAPI on a private loopback port. A per-launch token authenticates the gateway to the API. Pydantic validates requests. Server-sent events signal changes so staff clients can refresh the register.
3. **Route** — Unicode normalisation and a small glossary cover English, Tamil, Tanglish, Hindi and Telugu. The classifier uses word unigrams and bigrams, character 3–5 grams, TF-IDF and logistic regression. It presents two department scores and flags unfamiliar wording. Separate rules look for active hazards, negation and service disruption. The summary extracts the first sentence and location, retaining critical evidence.
4. **Find related reports** — Only earlier, available reports and events known at intake time qualify. A 32-dimensional SVD projection trained on paired reports complements lexical cosine similarity. The text score combines 40% lexical and 60% projected similarity. Overall ranking weights text at 55%, site evidence at 35% and exponential recency at 10% with a 30-day decay constant.
5. **Check the evidence** — Conflicting locations disqualify a match. A same-issue link needs matching asset IDs or a matching ward and landmark, plus a score of at least 0.45. Close scores trigger clarification. The engine removes one location clue at a time and repeats the search. When a site is ambiguous, it ranks missing fields by how well their known values separate the candidates. A separate seven-day rule surfaces related issues across departments for review.
6. **Record decisions** — A supervisor confirms every assignment. Overrides, critical cases, uncertain routes, rejections and fragile links require a note. A revision number and evidence fingerprint protect against stale reviews. Request IDs make retries idempotent. SQLite records each change in an append-only journal and verifies an HMAC chain when loading it. No link merges or deletes a petition.

### Source layout

| Path | Responsibility |
| --- | --- |
| [web/src](web/src) | Pages, components, typed API client, icons and styles |
| [server](server) | Node.js process management, gateway and gateway tests |
| [api/civirevia](api/civirevia) | FastAPI routes, authentication, inference, matching and journal |
| [api/data](api/data) | Seeded generator, synthetic cases, language glossary and evaluation sets |
| [api/models](api/models) | Portable compressed JSON weights and measured results |
| [api/scripts](api/scripts) | Training, evaluation and local timing measurements |
| [api/tests](api/tests) and [tests](tests) | Model, storage, API and Playwright tests |
| [tools](tools) | Cross-platform build and test commands |

The [health endpoint](http://127.0.0.1:4173/api/v1/health) reports readiness and the model version. The [OpenAPI schema](http://127.0.0.1:4173/api/openapi.json) describes the versioned API.

## Evaluation

The seeded [dataset](api/data/petitions.csv) contains **360 synthetic reports across 180 incidents**. Both descriptions of an incident stay in the same split. Training uses 216 reports, validation reserves 72 and testing replays 72. Two earlier development sets contain 66 checks. The separate [wording holdout](api/data/holdout.csv) contains 54 examples excluded from fitting and checked for exact text overlap with those files.

| Measurement | Result |
| --- | ---: |
| Department on the wording holdout | 53/54 (98.1%) |
| Department macro-F1 | 0.9814 |
| Priority on the wording holdout | 54/54, including 4 critical |
| Earlier case ranked first using TF-IDF alone | 7/36 |
| Earlier case ranked first using both text representations | 8/36 |
| Earlier case ranked first using issue, location, text and time | 35/36 |
| Matches proposed for first reports | 0/36 |

The holdout contained 18 English, 12 Tamil, 12 mixed-language, six Hindi and six Telugu examples. The single routing error was an English description of water escaping through an overhead tank wall. It went to Electricity and triggered a manual check. Follow-up C-0005 had only a ward, so the desk withheld a link. The map covers 12 fictional wards and counts reports outside the grid separately.

The correct case **and** relationship matched 8/36 times before clarification and 35/36 after scripted repair answers. Eight answers were unsure. Those count as correct when the system identifies the right case and leaves the relationship uncertain. These answers supply facts about a repair. The system cannot establish repair quality from text alone.

The generated test split scored 72/72 for department, but repeated templates make that result optimistic. The small synthetic samples, especially four critical examples, cannot establish field accuracy. Location identifiers help considerably in this dataset. Model scores are uncalibrated. See [metrics.json](api/models/metrics.json) or **Model results** for the confusion matrix and per-language results.

## Development and testing

| Command | Effect |
| --- | --- |
| `npm run build` | Type-check and rebuild the web app after frontend edits |
| `npm test` | Run Python tests, rebuild the web app and run the gateway test |
| `npm run evaluate` | Recompute the JSON results from the supplied weights |
| `npx playwright install chromium` | Download the optional browser used for end-to-end testing |
| `npm run test:browser` | Exercise the three roles in separate sessions with a temporary database |

In PowerShell, use `npm.cmd` and `npx.cmd` if script execution is restricted. The browser test also accepts `CHROMIUM_PATH` pointing to an installed Chromium executable.

### Rebuild the model

The following optional commands regenerate the dataset and replace the local model and measurements. Run with the desk stopped, starting in the project root. The generator uses seeds 42 and 43. Training checks exported scores and embeddings against scikit-learn.

```powershell
cd api
..\.venv\Scripts\python.exe -m pip install -r requirements-train.txt
..\.venv\Scripts\python.exe data\generate.py
..\.venv\Scripts\python.exe -m scripts.train
..\.venv\Scripts\python.exe -m scripts.evaluate
..\.venv\Scripts\python.exe -m scripts.benchmark
cd ..
```

On Linux and macOS, use `../.venv/bin/python` and `data/generate.py`. The benchmark times 162 warm analyses against a fresh 24-report desk, including journal verification. It excludes HTTP, browser rendering and write operations.

### Runtime configuration

| Variable | Default and behaviour |
| --- | --- |
| `PORT` | `4173`. Set a different port if another service is using it. |
| `CIVI_PYTHON` | Optional full path to a Python executable for initial setup |
| `CIVI_HOME` | Defaults to `.local`. An absolute path to a new empty directory creates a separate desk. |
| `CIVI_OFFICER_CODE` and `CIVI_SUPERVISOR_CODE` | Optional distinct access codes of 12–128 characters. Otherwise generated at startup. |

Keep `cases.sqlite3` and `journal.key` together when backing up the stopped desk. Both are excluded from version control. The journal can detect altered events, but a person controlling the database and its local key could rewrite history. Sessions expire after one hour. Shared role codes, in-memory sessions and replaying the full journal suit a small local demonstration. A public deployment would need individual identities, protected key storage, retention controls, load testing and review of privacy and accessibility.

## Project history

Civirevia builds on the Galaxy Warriors problem proposal, implementation brief and earlier Phase 2 prototype. OpenAI ChatGPT and Codex assisted with code generation, synthetic examples, testing and documentation. Analysis runs locally with the bundled model. [Third-party notices](THIRD_PARTY_NOTICES.md) list the software and font sources.
