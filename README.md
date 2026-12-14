# NAPLAN Prep – Year 5 (website)

Free practice for the four Year 5 NAPLAN domains – **Numeracy**, **Reading**, **Language Conventions** and
**Writing** – that runs entirely in the browser.

**Live site: <https://bksourabh.github.io/naplan-prep-year5/>**

* **60 practice tests** – 15 per subject, 990 questions plus 15 writing tasks.
* **Challenge tests** – tests 11–15 of every subject are a harder set: multi-step numeracy, tougher spelling and
  grammar, longer and denser reading texts, and writing prompts with an extra demand.
* **Timed Test mode** – a countdown per test that keeps running if you reload or leave the page, flag-and-return,
  a question navigator, automatic hand-in when time runs out, then a score, stars, a per-skill breakdown and a
  review of every question.
* **Training mode** – no clock. A hint on request, then each answer is checked on the spot with a plain-language
  explanation and worked steps.
* **3D geometry** – in training and review, solids, cube buildings and nets open as an interactive model: drag to
  turn it, count faces / edges / vertices, pull a cube building apart into layers, look at it from the top / front /
  side, and fold a net to see whether it really closes.
* **Writing** – narrative and persuasive prompts with a 42-minute clock, a word count, a coach (plan, sentence
  starters, word bank, annotated model answer) and a self-marking checklist based on the ten NAPLAN criteria.
* **Progress** – streak, stars, averages per subject and accuracy per skill, saved only in the visitor's browser
  (`localStorage`). There are no accounts, no tracking and no server.

All questions and texts are original and were written for this project. NAPLAN is run by ACARA, which has no
connection with this site; scores and levels are a practice guide only.

## Run it locally

It is a plain static site: no build step, no dependencies to install.

```sh
python3 -m http.server 8000      # from this folder
# then open http://localhost:8000
```

(Opening `index.html` straight from disk does not work, because browsers block ES modules on `file://`.)

## Layout

```
index.html            the single page
css/                  theme tokens, screens, figures, 3D explorer
js/main.js            start-up and hash-based routing (#/subject/numeracy, #/session/numeracy-01/test …)
js/views/             home + subject list, test/training session, writing, results/review/progress
js/session.js         one run through a test: answers, flags, deadline clock, hand-in
js/checker.js         answer matching and marking
js/store.js           saved progress
js/figures2d.js       2D diagrams as SVG (charts, clocks, grids, angles, shapes …)
js/scene3d.js         static 3D pictures (SVG) and the interactive explorer (three.js)
js/geometry3d.js      pure geometry: polyhedra, cube buildings, net folding
content/              the practice tests, one JSON file each, plus index.json
vendor/               three.js (MIT licence, see vendor/three-LICENSE.txt)
dev/                  test pages and Node checks
```

## Checks

```sh
node dev/tests.mjs    # marking, session clock, saved progress, every stored answer marks as correct
```

`dev/figures.html` and `dev/scene3d.html` render every diagram used by the content for a visual check.

## Hosting

Any static host works. On GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root*.
The empty `.nojekyll` file tells Pages to serve the files as they are.
