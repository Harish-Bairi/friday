/**
 * git-push-server.js  ·  FRIDAY Git Push Backend
 * ─────────────────────────────────────────────────
 * Lightweight Express server that runs real git commands.
 * Start with:  node git-push-server.js
 *
 * Listens on http://localhost:3456
 * CORS-enabled so the browser app can call it directly.
 *
 * Usage:
 *   1. npm install express cors   (one-time)
 *   2. node git-push-server.js
 */

"use strict";

const express    = require("express");
const cors       = require("cors");
const { exec }   = require("child_process");
const path       = require("path");

const app  = express();
const PORT = 3456;

app.use(cors());
app.use(express.json());

/**
 * POST /git-push
 * Body: { repoPath, remote, branch, commitMessage }
 *
 * Streams back newline-delimited JSON log events:
 *   { type: "log"|"progress"|"done"|"error", message, pct? }
 */
app.post("/git-push", (req, res) => {
  const {
    repoPath    = "C:\\Users\\Public\\agentic-ai-platform_3",
    remote      = "https://github.com/Harish-Bairi/friday",
    branch      = "dev",
    commitMessage = "fix: apply FRIDAY code-review suggestions",
  } = req.body;

  /* ── Set response to streaming plain text ── */
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Transfer-Encoding", "chunked");
  res.setHeader("Cache-Control", "no-cache");

  const emit = (type, message, pct) => {
    const payload = { type, message };
    if (pct !== undefined) payload.pct = pct;
    res.write(JSON.stringify(payload) + "\n");
  };

  /* ── Helper: run a shell command and stream its output ── */
  function run(cmd, label, pct) {
    return new Promise((resolve, reject) => {
      emit("progress", label, pct);
      exec(cmd, { cwd: repoPath, windowsHide: true }, (err, stdout, stderr) => {
        const out = (stdout + stderr).trim();
        if (out) emit("log", out);
        if (err) {
          reject(new Error(out || err.message));
        } else {
          resolve(out);
        }
      });
    });
  }

  /* ── Git pipeline ── */
  (async () => {
    try {
      emit("log", `Working directory: ${repoPath}`, undefined);
      emit("progress", "Checking git status…", 5);

      /* 1. Make sure we're inside a git repo */
      await run(`git rev-parse --is-inside-work-tree`, "Verifying git repo…", 10);

      /* 2. Set remote URL (update-or-add so it's always correct) */
      await run(
        `git remote set-url origin ${remote} || git remote add origin ${remote}`,
        `Setting remote origin → ${remote}`,
        20
      );

      /* 3. Fetch remote so we have ref info (non-fatal if offline) */
      try {
        await run(`git fetch origin`, "Fetching from remote…", 30);
      } catch {
        emit("log", "⚠ fetch skipped (offline or no network) — continuing");
      }

      /* 4. Stage all changes */
      await run(`git add .`, "Staging all changes (git add .)…", 45);

      /* 5. Commit — skip if nothing to commit */
      try {
        await run(
          `git commit -m "${commitMessage.replace(/"/g, '\\"')}"`,
          `Committing: "${commitMessage}"…`,
          60
        );
      } catch (e) {
        if (/nothing to commit/i.test(e.message)) {
          emit("log", "ℹ Nothing new to commit — pushing existing HEAD.");
        } else {
          throw e;
        }
      }

      /* 6. Push */
      await run(
        `git push origin HEAD:${branch} --force`,
        `Pushing to origin/${branch}…`,
        80
      );

      /* 7. Get the real commit SHA */
      const sha = await run(`git rev-parse --short HEAD`, "Fetching commit SHA…", 95);

      emit("done", `✓ Push complete — origin/${branch} is up to date`, 100);
      emit("sha", sha.trim());

    } catch (err) {
      emit("error", err.message);
    } finally {
      res.end();
    }
  })();
});

app.listen(PORT, () => {
  console.log(`\n✅  FRIDAY Git Push Server running at http://localhost:${PORT}`);
  console.log(`   POST /git-push  to trigger a real push\n`);
});
