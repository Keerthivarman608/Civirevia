# Civirevia AI · Phase 1

**Galaxy Warriors · DSCET · HackNorth: Polar Edition · Track 1, PS 1.3**  
Petition Triage Engine for Citizen Grievances

A resident reports a leaking pipe at a school three days after a repair ticket closed. **Did the leak ever stop?** Civirevia helps an intake officer find the earlier report, ask that question and decide whether to review the closure or open a related case.


## Run locally

Use Python 3.10 or newer with SQLite and a modern browser. Download and extract the repository, then open a terminal in the folder containing this README.

```sh
python app.py
```

On Windows you can also double-click **START_WINDOWS.bat**. On macOS or Linux, use `python3` if needed. No pip install, network connection or API key is required.

The app opens the address printed in the terminal, usually [http://127.0.0.1:8501](http://127.0.0.1:8501). Keep the terminal open and press Ctrl+C to stop. The first run creates a local `civirevia.sqlite3` register with eight fictional reports. For a fresh demo, stop the app and move that file to a backup folder.


## Try it in one minute

1. Select **Try the school gate case**. The report matches W-041 in ward W07. A school with the same name is in W12.
2. Choose **Never stopped** to flag a potentially unresolved repair. Change the answer to **Stopped, then returned** to see a possible recurrence. **Unsure** prompts the officer to ask for more information.
3. Select **Save for review**, open the saved ID in the queue and complete the review. See the history in **Register** and totals in **Overview**.
4. In **New petition**, load the live-wire example and select **Analyse petition**. The new risk triggers a critical warning. Try the Tamil garbage report, the road crack or the missing location next.

The fictional report clock starts at 09:40 IST on 18 December 2026. Only earlier reports can match. Advance the input time to compare a report with one you just saved.

## How it works

```mermaid
flowchart TD
    A["Browser form"] --> B["Python server validates the petition"]
    B --> C["Glossary and issue terms"]
    C --> D["Naive Bayes department suggestion"]
    B --> E["Priority rules and short summary"]
    C --> F["Rank earlier cases by text, place and time"]
    G[("SQLite register")] --> F
    D --> H["Officer checks evidence and repair history"]
    E --> H
    F --> H
    H --> I["Save the original report and review decision"]
    I --> G
```

[app.py](app.py) serves the [browser interface](app.js) and trains a multinomial Naive Bayes classifier on startup. [model.py](model.py) uses words, an issue tag and a small [Tamil and Tanglish glossary](data/glossary.json) to suggest Water Supply, Roads, Electricity, Sanitation, Health or Police. Rules flag urgent phrases. The summary includes the opening text, landmark and detected critical risk.

A repeat must share an issue and either an asset ID or a ward and landmark. Conflicting sites are excluded. Ranking uses 55% TF-IDF cosine similarity, 35% location and 10% recency. Close scores prompt clarification. Certain issue pairs at one site within seven days trigger cross-department review.

[database.py](database.py) records the officer’s decisions. Approve a link, reject it, defer or keep a separate case. Rejections and department changes require a note. No case closes automatically.

## Reproduce the results

```sh
python -m unittest -v
python evaluate.py --details
```

The tests use an isolated database. The evaluation prints precision, recall, F1, confusion matrices, errors and local timings. See **Model results** for a shorter view.

| Synthetic test | Result |
|---|---|
| Routing on 36 separately written reports | **34/36** (94.4%), macro-F1 0.944 |
| Routing by language on those reports | English 17/18, Tamil 5/6, mixed 12/12 |
| Priority on the same reports | 36/36, including 3 critical examples |
| Template test, 48 reports | Routing 48/48 and priority 48/48 |
| Correct first match on 24 follow-ups | Text alone 2/24, with issue, place and time 22/24 |
| Correct case and relationship on those follow-ups | 5/24 before the scripted answer, 22/24 afterwards |
| Match proposed on a first report | 0/24 |

### Data and limitations

[petitions.csv](data/petitions.csv) contains 240 fictional reports across 120 incidents. Each pair stays in one split. Training uses 144 reports, validation 48 and testing 48. Run `python data/generate.py` to overwrite that CSV with the seed-42 version. Restart the app after changing the training data.

Templates recur across splits and the template test was inspected during development. [checks.csv](data/checks.csv) contains 36 additional examples written after the classifier and glossary were fixed. They were excluded from training. Both sets are small and synthetic.

The comparison uses the same earlier reports for both methods. Text alone ranks by cosine similarity, with ties in input order. The full method proposed 22 correct first matches and abstained twice. C-0005 had only a ward. C-0060 used two different expressions for power failure that the issue rules separated. The follow-up comparison measures how the app uses supplied answers. It cannot establish whether a real repair succeeded.

**Two routing errors** exposed gaps in the vocabulary. Uneven cobblestones went to Electricity instead of Roads. A Tamil description of a shop break-in went to Water Supply instead of Police. Both triggered a department check. An officer can correct the route with a reason.

## Scope and credits

Use fictional reports only. Language and hazard coverage is limited. Read the full complaint. The prototype has no authentication, municipal integration or emergency dispatch.

**Galaxy Warriors** · Keerthi Varman S (team lead), Dharshini M, Kishore A, Dharsini A and Bavatharani S · Dhanalakshmi Srinivasan College of Engineering and Technology.

- Existing materials for this build were the team’s proposal slides, implementation brief and school-gate scenario. This version simplifies earlier local Civirevia prototypes and uses the same concept.
- OpenAI ChatGPT and Codex generated the prototype code, synthetic data and tests from those inputs. The app trains its model locally. It uses no pretrained weights, third-party datasets or hosted AI service.
- Runtime tested with Python 3.12.16 (PSF licence), SQLite 3.55.0 (public domain), HTML, CSS and JavaScript. No third-party Python packages are required.
- Development tools included Playwright and Chromium for browser checks and regression testing.
