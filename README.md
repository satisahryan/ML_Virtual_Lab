# Machine Learning — Virtual Lab (SETE10)

Interactive, browser-based experiments for the VI-semester course **Machine Learning (SETE10)**, Dept. of Electronics & Telecommunication Engineering, Siddaganga Institute of Technology, Tumakuru (Even 2025-26). Text: Alpaydin, *Introduction to Machine Learning*, 2nd ed.

Every algorithm is implemented in plain JavaScript and runs in the student's browser. Experiments **open one after the other** and every checkpoint is **graded**. Marks can be collected automatically in a Google Sheet that only the faculty member owns.

| # | Experiment | Unit | Lectures |
|---|---|---|---|
| E1 | Learning a class from examples: S, G, noise, VC dimension, PAC bound | 1 | 2–4 |
| E2 | Regression, model selection, bias–variance, ridge | 1/2 | 5–7, 14 |
| E3 | Bayesian decision theory: posteriors, losses, reject, Bayes error | 1 | 8–10 |
| E4 | Maximum likelihood, bias/variance/MSE of estimators, Bayes' estimator | 2 | 11–13 |
| E5 | Multivariate normal, Mahalanobis distance, quadratic / linear / naive / nearest-mean classifiers | 2 | 15–18 |
| E6 | Principal components analysis, proportion of variance, reconstruction | 3 | 19–20 |
| E7 | Linear discriminant analysis (Fisher) vs PCA | 3 | 21 |
| E8 | k-means: Lloyd iterations, initialisation, elbow | 3 | 22–23 |
| E9 | EM for Gaussian mixtures | 3 | 24–25 |
| E10 | Hierarchical clustering: single, complete, average and Ward linkage, dendrogram | 3 | 26 |
| E11 | Nonparametric density estimation (histogram, naive, kernel, k-NN) and the k-NN classifier | 4 | 27–30 |
| E12 | Decision trees: entropy/Gini, pruning, rule extraction | 4 | 31–34 |
| E13 | Perceptron learning, Boolean functions, SVM (SMO), hyperplane geometry | 5 | 35–40 |
| E14 | Multilayer perceptron and backpropagation (classification and regression) | 5 | 39–42 |

## Sequential access and grading

* The student signs in with **name + USN**. Only E1 is open; each checkpoint unlocks the next experiment.
* Each checkpoint has **3 numerical tasks** solved with the simulation (values personalised from the USN) and **2 concept questions**.
* **Marks per experiment (max 10)** = 5 for completing + 1 for each item correct at the **first complete submission**. Blank submissions are refused, not graded. The student then corrects until everything is right, which unlocks the next experiment. With 14 experiments the total is out of 140.
* Each completion gives a **code** that depends on USN, experiment and marks, so a report with edited marks fails verification.
* Settings (marks scheme, salt, passcode, endpoint) are at the top of `assets/js/gate.js`.

## Seeing the students' grades

1. **Google Sheet (recommended).** Follow [`backend/SETUP.md`](backend/SETUP.md): paste `backend/Code.gs` into Apps Script, deploy it as a web app and put its URL into `ENDPOINT` in `assets/js/gate.js`. After that:
   * every graded submission and completion goes to the **Log** tab, and the **Grades** tab keeps one row per student (E1…E14, total, flags);
   * `faculty.html` → passcode → faculty key → **Load grades** shows the class table, with a CSV download;
   * students can **Restore from server** on a new device.
   If a student is offline, results wait in the browser and are sent at the next visit.
2. **Without the Sheet.** Students download or copy their **progress report**; paste one or many reports into `faculty.html` → *Verify* to get a checked marks table and a CSV.

Faculty passcode for `faculty.html`: **`photonics@sit`** (the same as the Photonics lab). Change it on the faculty page.

*Honest limits:* GitHub Pages is static and the endpoint is public, so a technically skilled student could still post fabricated results. The sheet records every event with time stamps and flags inconsistencies, which makes this visible.

## Publish on GitHub Pages

1. Create a public repository, e.g. `ML_Virtual_Lab`, and upload this folder's contents (`index.html`, `faculty.html`, `assets/`, `experiments/`, `backend/`, `.nojekyll`).
2. **Settings → Pages → Deploy from a branch → main / (root)**. The lab is then live at `https://<user>.github.io/ML_Virtual_Lab/`.

## Structure

```
index.html              sign-in, progress, marks, locked/unlocked cards
faculty.html            class grades from the Sheet, report verification, classroom mode
assets/js/gate.js       experiment list, sequential unlocking, grading, codes, sync to Sheet
assets/js/ml.js         numerics: RNG, linear algebra, eigen, Gaussian helpers, datasets, region maps
assets/js/plot.js       dependency-free canvas plots with PNG export
assets/js/ui.js         page scaffold and controls
experiments/eNN-*.html  one page per experiment (controls + live model + theory + procedure + checkpoint)
backend/Code.gs         Google Apps Script grade collector
backend/SETUP.md        step-by-step connection guide
```

---
Dr. Sathisha R N · Dept. of ETE, Siddaganga Institute of Technology, Tumakuru
