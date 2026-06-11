/**
 * git-push.js  ·  FRIDAY Git Movement Architecture
 * ──────────────────────────────────────────────────
 * Additive patch — wraps renderResults() to inject the
 * Git Movement Architecture panel under Scan Results.
 * Zero modifications to existing app.js / styles.css.
 *
 * REAL PUSH: calls the local git-push-server.js backend
 * (node git-push-server.js) at http://localhost:3456
 */

(function () {
  "use strict";

  /* ── Pre-filled defaults ── */
  const DEFAULT_REPO   = "https://github.com/Harish-Bairi/friday";
  const DEFAULT_BRANCH = "dev";
  const DEFAULT_PATH   = "C:\\Users\\Public\\agentic-ai-platform_3";
  const BACKEND_URL    = "http://localhost:3456/git-push";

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
              value="${DEFAULT_REPO}"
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
              <option value="dev" selected>dev</option>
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

      <!-- Local repo path (new field — needed by backend) -->
      <div class="git-field-group" style="margin-top:16px;">
        <label class="git-field-label" for="gitLocalPath">
          <i class="ri-folder-open-line"></i>
          Local Repository Path
        </label>
        <div class="git-input-wrap">
          <i class="ri-folder-3-line git-input-icon"></i>
          <input
            id="gitLocalPath"
            class="git-input"
            type="text"
            placeholder="e.g. C:\\Users\\Public\\agentic-ai-platform_3"
            value="${DEFAULT_PATH}"
          />
        </div>
        <div class="git-field-hint">Absolute path to the local git repository on this machine</div>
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
        <button class="git-push-btn" id="gitPushBtn" onclick="triggerGitPush()">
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

    /* Trigger initial summary render with pre-filled values */
    updateGitPushSummary();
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
    const repoUrl   = (document.getElementById("gitRepoPath")?.value  || "").trim();
    const localPath = (document.getElementById("gitLocalPath")?.value || DEFAULT_PATH).trim();
    const branchRaw = document.getElementById("gitBranch")?.value || "";
    const customVal = (document.getElementById("gitCustomBranch")?.value || "").trim();
    const commitMsg = (document.getElementById("gitCommitMsg")?.value  || "fix: apply FRIDAY code-review suggestions").trim();
    const branch    = branchRaw === "__custom__" ? customVal : branchRaw;

    if (!repoUrl || !branch) {
      alert("Please fill in the repository path and select a branch.");
      return;
    }

    runRealPush({ repoPath: localPath, remote: repoUrl, branch, commitMessage: commitMsg });
  };

  /* ════════════════════════════════════════════════════════
     REAL PUSH  — streams from git-push-server.js backend
  ════════════════════════════════════════════════════════ */
  function runRealPush({ repoPath, remote, branch, commitMessage }) {
    const card = document.getElementById("gitMonitorCard");
    if (!card) return;

    /* Show monitor */
    card.style.display = "block";
    card.scrollIntoView({ behavior: "smooth", block: "start" });

    /* Reset UI */
    document.getElementById("gitProgressBar").style.width      = "0%";
    document.getElementById("gitProgressBar").style.background = "";
    document.getElementById("gitProgressLabel").textContent    = "Connecting to local git server…";
    document.getElementById("gitMonitorSummary").style.display = "none";
    document.getElementById("gitMonitorStatus").innerHTML      = `
      <span class="git-status-dot git-status-dot--running"></span> Running…`;

    const logEl = document.getElementById("gitMonitorLog");
    logEl.innerHTML = "";

    appendLog("git-log-info", "ri-information-line",
      `Connecting to FRIDAY git backend at <b>${BACKEND_URL}</b>…`);

    /* ── POST to backend and read the streaming response ── */
    fetch(BACKEND_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ repoPath, remote, branch, commitMessage }),
    })
    .then(res => {
      if (!res.ok) throw new Error(`Backend returned HTTP ${res.status}`);

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";

      function pump() {
        return reader.read().then(({ done, value }) => {
          if (done) return;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop();               // keep incomplete tail

          lines.forEach(line => {
            line = line.trim();
            if (!line) return;
            try {
              handleEvent(JSON.parse(line), branch);
            } catch {
              /* not JSON — log raw */
              appendLog("git-log-info", "ri-terminal-line", escapeHtml(line));
            }
          });

          return pump();
        });
      }

      return pump();
    })
    .catch(err => {
      appendLog("git-log-error", "ri-error-warning-line",
        `❌ Cannot reach git backend: ${escapeHtml(err.message)}<br>
         <small>Make sure <code>node git-push-server.js</code> is running on this machine.</small>`);
      setStatus("error");
    });
  }

  /* Handle one streamed event object from the backend */
  function handleEvent(evt, branch) {
    const { type, message, pct, sha } = evt;

    switch (type) {

      case "progress":
        if (pct !== undefined) {
          document.getElementById("gitProgressBar").style.width = pct + "%";
        }
        document.getElementById("gitProgressLabel").textContent =
          message.replace(/<[^>]+>/g, "");
        appendLog("git-log-info", "ri-loader-4-line", escapeHtml(message));
        break;

      case "log":
        appendLog("git-log-info", "ri-terminal-line", escapeHtml(message));
        break;

      case "done":
        document.getElementById("gitProgressBar").style.width      = "100%";
        document.getElementById("gitProgressBar").style.background = "#10b981";
        document.getElementById("gitProgressLabel").textContent    = message;
        appendLog("git-log-success", "ri-checkbox-circle-line", escapeHtml(message));
        setStatus("done");
        break;

      case "sha":
        onPushComplete(branch, message);
        break;

      case "error":
        appendLog("git-log-error", "ri-close-circle-line", `❌ ${escapeHtml(message)}`);
        setStatus("error");
        break;
    }
  }

  /* ── UI helpers ── */
  function appendLog(cls, icon, html) {
    const logEl = document.getElementById("gitMonitorLog");
    const line  = document.createElement("div");
    line.className   = `git-log-line ${cls}`;
    line.innerHTML   = `<i class="${icon}"></i><span>${html}</span>`;
    logEl.appendChild(line);
    logEl.scrollTop  = logEl.scrollHeight;
  }

  function setStatus(state) {
    const el = document.getElementById("gitMonitorStatus");
    if (state === "done") {
      el.innerHTML = `<span class="git-status-dot git-status-dot--done"></span> Done`;
    } else if (state === "error") {
      el.innerHTML = `<span class="git-status-dot" style="background:#ef4444"></span> Failed`;
    }
  }

  function onPushComplete(branch, sha) {
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });

    const summaryEl = document.getElementById("gitMonitorSummary");
    document.getElementById("gitSummaryChipMsg").textContent    = "Push successful";
    document.getElementById("gitSummaryCommitHash").textContent = `SHA: ${sha || "—"}`;
    document.getElementById("gitSummaryTime").textContent       = `Completed at ${now}`;
    summaryEl.style.display = "flex";
  }

  /* ── tiny HTML escape util ── */
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

})();
