# Connect the lab to your Google Sheet (one-time, about 10 minutes)

After this, every student's graded first submission and every completion is written to a Google Sheet that only you own, and the faculty page (`faculty.html`) can load the whole class's marks.

## 1. Create the Sheet and the script

1. Open <https://sheets.new> (logged in with your SIT Google account) and name the sheet, e.g. **ML Virtual Lab — Grades 2025-26**.
2. **Extensions → Apps Script**. Delete the sample code and paste the whole of `backend/Code.gs`.
3. At the top of the script, change
   ```js
   var FACULTY_KEY = 'change-this-faculty-key';
   ```
   to a secret of your own (for example a long random phrase). Leave `SALT` exactly as it is in `assets/js/gate.js`.
4. Click 💾 **Save**, choose the function **setup** in the toolbar and press ▶ **Run**. Google asks for permission ("This app isn't verified" → *Advanced* → *Go to … (unsafe)* → *Allow*). This is your own script acting only on your own sheet. The tabs **Log** and **Grades** appear in the sheet.

## 2. Deploy it as a web app

1. **Deploy → New deployment** → ⚙ *Select type* → **Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone** (students are not asked to log in).
3. **Deploy**, then copy the **Web app URL** (it ends in `/exec`).

## 3. Put the URL in the lab

In `assets/js/gate.js` set

```js
const ENDPOINT = 'https://script.google.com/macros/s/XXXXXXXXXXXX/exec';
```

and upload the changed file to the GitHub repository. That's it.

## 4. Check it

1. Open the lab, sign in with a test USN, and submit E1's checkpoint.
2. A new row appears in **Log** and a row for the USN in **Grades** within a few seconds.
3. Open `faculty.html` → passcode → enter your FACULTY_KEY → **Load grades**.

## What the sheet records

| Tab | Content |
|---|---|
| **Log** | One row per event: time, USN, name, experiment, `first` (graded first submission) or `complete`, items correct, marks, number of checks, completion code, whether the code is valid. |
| **Grades** | One row per student: marks E1…E14, number completed, total out of 140, flags, last activity. A mark appears only when the experiment is completed; "attempted" means graded but not yet finished. |

**Marks** are taken from the first graded submission that reached the server, so a student who clears the browser and tries again cannot raise them. The **Flags** column shows suspicious events, such as invalid codes or a completion that claims different marks from the first submission.

## If you edit Code.gs later

Use **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. This keeps the same URL. Creating a *new* deployment gives a new URL, which you would then have to paste into gate.js again.

## Each new semester

Change `SALT` in **both** `gate.js` and `Code.gs`, and start a fresh Sheet (or delete the rows in Log and Grades).
