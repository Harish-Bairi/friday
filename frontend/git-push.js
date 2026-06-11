/**
 * git-push.js  ·  FRIDAY Git Movement Architecture
 * ──────────────────────────────────────────────────
 * Additive patch — wraps renderResults() to inject the
 * Git Movement Architecture panel under Scan Results.
 * Zero modifications to existing app.js / styles.css.
 */

(function () {
  "use strict";

  /* ── Wrap renderResults after app.js has defined it ── */
  window.addEventListener("load", function () {

    const _origRenderResults = window.renderResults || renderResults;

    function patchedRenderResults(results) {
      _origRenderResults(results);          // run existing logic untouched
      injectGitSection();                   // append our new section
    }

    /* Expose so run() picks up the wrapped version */
    window.renderResults = patchedRenderResults;
  });

  /* ════════════════════════════════════════════════════════
     GIT SECTION BUILDER
  ════════════════════════════════════════════════════════ */
  function injectGitSection() {
    const container = document.getElementById("results");
    if (!container) return;

    /* Remove any previous injection to avoid duplicates on re-scan */
    const old = document.getElementById("git-movement-section");
    if (old) old.remove();

    const wrapper = document.createElement("div");
    wrapper.id = "git-movement-section";
    wrapper.innerHTML = buildGitSectionHTML();
    container.appendChild(wrapper);

    /* Wire up interactions AFTER DOM is in place */
    bindGitInteractions();
  }

  /* ── HTML template ── */
  function buildGitSectionHTML() {
    return `
    <!-- ════════════════════════════════════════
         GIT MOVEMENT ARCHITECTURE
    ════════════════════════════════════════ -->
    <div class="git-section-heading">
      <div class="git-heading-left">
        <i class="ri-git-branch-line"></i>
        Git Movement Architecture
      </div>
      <div class="git-inprogress-badge">
        <span class="git-inprogress-dot"></span>
        In Progress Development
      </div>
    </div>

    <!-- ARCHITECTURE FLOW DIAGRAM -->
    <div class="git-arch-card">
      <div class="git-arch-title">
        <i class="ri-node-tree"></i>
        Pipeline Overview
      </div>
      <div class="git-arch-flow">

        <div class="git-arch-node git-arch-node--workspace">
          <div class="git-arch-node-icon"><i class="ri-folder-open-line"></i></div>
          <div class="git-arch-node-label">Local Workspace</div>
          <div class="git-arch-node-sub">Scanned files</div>
        </div>

        <div class="git-arch-connector">
          <div class="git-arch-line"></div>
          <div class="git-arch-arrow-label">Stage</div>
          <i class="ri-arrow-right-s-line git-arch-arrow-icon"></i>
        </div>

        <div class="git-arch-node git-arch-node--stage">
          <div class="git-arch-node-icon"><i class="ri-stack-line"></i></div>
          <div class="git-arch-node-label">Staging Area</div>
          <div class="git-arch-node-sub">git add</div>
        </div>

        <div class="git-arch-connector">
          <div class="git-arch-line"></div>
          <div class="git-arch-arrow-label">Commit</div>
          <i class="ri-arrow-right-s-line git-arch-arrow-icon"></i>
        </div>

        <div class="git-arch-node git-arch-node--commit">
          <div class="git-arch-node-icon"><i class="ri-git-commit-line"></i></div>
          <div class="git-arch-node-label">Local Commit</div>
          <div class="git-arch-node-sub">git commit</div>
        </div>

        <div class="git-arch-connector">
          <div class="git-arch-line"></div>
          <div class="git-arch-arrow-label">Push</div>
          <i class="ri-arrow-right-s-line git-arch-arrow-icon"></i>
        </div>

        <div class="git-arch-node git-arch-node--remote">
          <div class="git-arch-node-icon"><i class="ri-github-fill"></i></div>
          <div class="git-arch-node-label">Remote Repo</div>
          <div class="git-arch-node-sub">GitHub origin</div>
        </div>

        <div class="git-arch-connector">
          <div class="git-arch-line"></div>
          <div class="git-arch-arrow-label">PR</div>
          <i class="ri-arrow-right-s-line git-arch-arrow-icon"></i>
        </div>

        <div class="git-arch-node git-arch-node--pr">
          <div class="git-arch-node-icon"><i class="ri-git-pull-request-line"></i></div>
          <div class="git-arch-node-label">Pull Request</div>
          <div class="git-arch-node-sub">Review &amp; merge</div>
        </div>

      </div>
    </div>

    <!-- PUSH CONFIGURATION -->
    <div class="git-config-card">
      <div class="git-config-title">
        <i class="ri-settings-3-line"></i>
        Push Configuration
        <span class="git-config-badge">Step 1 of 2</span>
      </div>

      <div class="git-config-grid">

        <!-- GitHub Path -->
        <div class="git-field-group">
          <label class="git-field-label" for="gitRepoPath">
            <i class="ri-folder-2-line"></i>
            GitHub Repository Path
          </label>
          <div class="git-input-wrap">
            <i class="ri-github-fill git-input-icon"></i>
            <input
              id="gitRepoPath"
              class="git-input"
              type="text"
              placeholder="e.g. https://github.com/org/repo  or  owner/repo-name"
              autocomplete="off"
            />
            <button class="git-input-clear" onclick="document.getElementById('gitRepoPath').value=''" title="Clear">
              <i class="ri-close-line"></i>
            </button>
          </div>
          <div class="git-field-hint">Paste the full GitHub URL or shorthand owner/repository</div>
        </div>

        <!-- Branch Selector -->
        <div class="git-field-group">
          <label class="git-field-label" for="gitBranch">
            <i class="ri-git-branch-line"></i>
            Target Branch
          </label>
          <div class="git-select-wrap">
            <i class="ri-git-branch-fill git-select-icon"></i>
            <select id="gitBranch" class="git-select">
              <option value="">— Select a branch —</option>
              <option value="main">main</option>
              <option value="master">master</option>
              <option value="develop">develop</option>
              <option value="staging">staging</option>
              <option value="release">release</option>
              <option value="feature/friday-review">feature/friday-review</option>
              <option value="feature/ai-code-review">feature/ai-code-review</option>
              <option value="hotfix">hotfix</option>
              <option value="__custom__">✎ Type a custom branch…</option>
            </select>
            <i class="ri-arrow-down-s-line git-select-chevron"></i>
          </div>
          <div class="git-field-hint" id="gitBranchHint">Choose the remote branch you want to push to</div>
          <!-- Custom branch input (hidden by default) -->
          <div class="git-input-wrap" id="gitCustomBranchWrap" style="display:none;margin-top:8px;">
            <i class="ri-git-branch-line git-input-icon"></i>
            <input
              id="gitCustomBranch"
              class="git-input"
              type="text"
              placeholder="Enter custom branch name…"
            />
          </div>
        </div>

      </div>

      <!-- Commit message -->
      <div class="git-field-group" style="margin-top:16px;">
        <label class="git-field-label" for="gitCommitMsg">
          <i class="ri-message-2-line"></i>
          Commit Message
        </label>
        <div class="git-input-wrap">
          <i class="ri-pencil-line git-input-icon"></i>
          <input
            id="gitCommitMsg"
            class="git-input"
            type="text"
            placeholder="e.g. fix: apply FRIDAY code-review suggestions"
            value="fix: apply FRIDAY code-review suggestions"
          />
        </div>
      </div>

      <!-- Push Button -->
      <div class="git-push-row">
        <div class="git-push-summary" id="gitPushSummary">
          Fill in the repository path and select a branch to enable push.
        </div>
        <button class="git-push-btn" id="gitPushBtn" onclick="triggerGitPush()" disabled>
          <i class="ri-upload-cloud-2-line"></i>
          Push to GitHub
        </button>
      </div>
    </div>

    <!-- MONITOR PANEL -->
    <div class="git-monitor-card" id="gitMonitorCard" style="display:none;">
      <div class="git-monitor-header">
        <div class="git-monitor-title">
          <i class="ri-terminal-box-line"></i>
          Git Push Monitor
        </div>
        <div class="git-monitor-status" id="gitMonitorStatus">
          <span class="git-status-dot git-status-dot--running"></span>
          Running…
        </div>
      </div>

      <!-- Progress bar -->
      <div class="git-monitor-progress-wrap">
        <div class="git-monitor-progress-bar" id="gitProgressBar" style="width:0%"></div>
      </div>
      <div class="git-monitor-progress-label" id="gitProgressLabel">Initialising…</div>

      <!-- Live log -->
      <div class="git-monitor-log" id="gitMonitorLog">
        <div class="git-log-line git-log-info">
          <i class="ri-information-line"></i>
          Waiting for push to start…
        </div>
      </div>

      <!-- Summary chips (shown on complete) -->
      <div class="git-monitor-summary" id="gitMonitorSummary" style="display:none;">
        <div class="git-summary-chip git-chip-green">
          <i class="ri-checkbox-circle-fill"></i>
          <span id="gitSummaryChipMsg">Push successful</span>
        </div>
        <div class="git-summary-chip git-chip-blue">
          <i class="ri-git-commit-fill"></i>
          <span id="gitSummaryCommitHash">SHA: —</span>
        </div>
        <div class="git-summary-chip git-chip-purple">
          <i class="ri-time-line"></i>
          <span id="gitSummaryTime">—</span>
        </div>
      </div>
    </div>
    `;
  }

  /* ════════════════════════════════════════════════════════
     INTERACTIONS
  ════════════════════════════════════════════════════════ */
  function bindGitInteractions() {

    /* Branch dropdown → show custom input / update summary */
    const branchSel = document.getElementById("gitBranch");
    const customWrap = document.getElementById("gitCustomBranchWrap");
    const hintEl = document.getElementById("gitBranchHint");

    if (branchSel) {
      branchSel.addEventListener("change", function () {
        if (this.value === "__custom__") {
          customWrap.style.display = "flex";
          hintEl.textContent = "Type your branch name above";
        } else {
          customWrap.style.display = "none";
          hintEl.textContent = "Choose the remote branch you want to push to";
        }
        updateGitPushSummary();
      });
    }

    /* Repo path input → update summary */
    const pathInput = document.getElementById("gitRepoPath");
    if (pathInput) {
      pathInput.addEventListener("input", updateGitPushSummary);
    }

    const customBranch = document.getElementById("gitCustomBranch");
    if (customBranch) {
      customBranch.addEventListener("input", updateGitPushSummary);
    }
  }

  /* Update push summary line + enable/disable button */
  function updateGitPushSummary() {
    const pathVal   = (document.getElementById("gitRepoPath")?.value || "").trim();
    const branchRaw = document.getElementById("gitBranch")?.value || "";
    const customVal = (document.getElementById("gitCustomBranch")?.value || "").trim();

    const branch = branchRaw === "__custom__" ? customVal : branchRaw;
    const btn    = document.getElementById("gitPushBtn");
    const summary = document.getElementById("gitPushSummary");

    if (pathVal && branch) {
      summary.innerHTML = `
        <i class="ri-github-fill" style="color:#6366f1"></i>
        <strong>${escapeHtml(pathVal)}</strong>
        <i class="ri-arrow-right-line" style="color:var(--text-muted);font-size:11px;"></i>
        <i class="ri-git-branch-line" style="color:#10b981"></i>
        <strong>${escapeHtml(branch)}</strong>
      `;
      if (btn) btn.disabled = false;
    } else {
      summary.textContent = "Fill in the repository path and select a branch to enable push.";
      if (btn) btn.disabled = true;
    }
  }

  /* ── Expose triggerGitPush globally so the onclick works ── */
  window.triggerGitPush = function () {
    const pathVal   = (document.getElementById("gitRepoPath")?.value || "").trim();
    const branchRaw = document.getElementById("gitBranch")?.value || "";
    const customVal = (document.getElementById("gitCustomBranch")?.value || "").trim();
    const commitMsg = (document.getElementById("gitCommitMsg")?.value || "fix: apply FRIDAY code-review suggestions").trim();
    const branch    = branchRaw === "__custom__" ? customVal : branchRaw;

    if (!pathVal || !branch) {
      alert("Please fill in the repository path and select a branch.");
      return;
    }

    showMonitor(pathVal, branch, commitMsg);
  };

  /* ── Simulated push monitor (dummy — InProgress) ── */
  function showMonitor(repo, branch, commitMsg) {
    const card = document.getElementById("gitMonitorCard");
    if (!card) return;
    card.style.display = "block";
    card.scrollIntoView({ behavior: "smooth", block: "start" });

    /* Reset */
    document.getElementById("gitProgressBar").style.width = "0%";
    document.getElementById("gitProgressLabel").textContent = "Initialising…";
    document.getElementById("gitMonitorSummary").style.display = "none";
    document.getElementById("gitMonitorStatus").innerHTML = `
      <span class="git-status-dot git-status-dot--running"></span> Running…`;

    const logEl = document.getElementById("gitMonitorLog");
    logEl.innerHTML = "";

    const steps = [
      { pct:  5, icon: "ri-refresh-line",           cls: "git-log-info",    msg: `Initialising git context…` },
      { pct: 15, icon: "ri-folder-2-line",           cls: "git-log-info",    msg: `Resolving remote: <b>${escapeHtml(repo)}</b>` },
      { pct: 28, icon: "ri-git-branch-line",         cls: "git-log-info",    msg: `Checking out branch: <b>${escapeHtml(branch)}</b>` },
      { pct: 40, icon: "ri-file-list-3-line",        cls: "git-log-info",    msg: `Staging reviewed files (git add .)` },
      { pct: 55, icon: "ri-git-commit-line",         cls: "git-log-info",    msg: `Committing: <em>"${escapeHtml(commitMsg)}"</em>` },
      { pct: 68, icon: "ri-lock-password-line",      cls: "git-log-info",    msg: `Authenticating with GitHub…` },
      { pct: 80, icon: "ri-upload-cloud-2-line",     cls: "git-log-info",    msg: `Pushing objects to remote… (0/3 objects)` },
      { pct: 88, icon: "ri-upload-cloud-2-line",     cls: "git-log-info",    msg: `Pushing objects to remote… (2/3 objects)` },
      { pct: 95, icon: "ri-upload-cloud-2-line",     cls: "git-log-info",    msg: `Pushing objects to remote… (3/3 objects)` },
      { pct:100, icon: "ri-checkbox-circle-line",    cls: "git-log-success", msg: `✓ Push complete — branch <b>${escapeHtml(branch)}</b> updated on origin` },
    ];

    let i = 0;

    function runStep() {
      if (i >= steps.length) {
        onPushComplete(repo, branch);
        return;
      }

      const s = steps[i++];

      /* Progress bar */
      document.getElementById("gitProgressBar").style.width = s.pct + "%";
      document.getElementById("gitProgressLabel").textContent = s.msg.replace(/<[^>]+>/g, "");

      /* Log line */
      const line = document.createElement("div");
      line.className = `git-log-line ${s.cls}`;
      line.innerHTML = `<i class="${s.icon}"></i><span>${s.msg}</span>`;
      logEl.appendChild(line);
      logEl.scrollTop = logEl.scrollHeight;

      /* Randomise timing for realism */
      const delay = 500 + Math.random() * 600;
      setTimeout(runStep, delay);
    }

    runStep();
  }

  function onPushComplete(repo, branch) {
    const fakeHash = Math.random().toString(16).slice(2, 9).toUpperCase();
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    document.getElementById("gitMonitorStatus").innerHTML = `
      <span class="git-status-dot git-status-dot--done"></span> Done`;

    document.getElementById("gitProgressBar").style.background = "#10b981";

    const summaryEl = document.getElementById("gitMonitorSummary");
    document.getElementById("gitSummaryChipMsg").textContent  = "Push successful";
    document.getElementById("gitSummaryCommitHash").textContent = `SHA: ${fakeHash}`;
    document.getElementById("gitSummaryTime").textContent = `Completed at ${now}`;
    summaryEl.style.display = "flex";
  }

  /* ── tiny HTML escape util (in case app.js escapeHtml not accessible) ── */
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

})();
