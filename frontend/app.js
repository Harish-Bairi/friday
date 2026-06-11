let globalResults = [];
let currentJobId = null;
let pollingStarted = false;
let lastLiveErrorCount = 0;
let cyInstance = null;
let currentFlowPath = "";

/* ── LANGUAGE CONFIG ── */
const LANG_CONFIG = {
  python:     { label: "Python",     color: "#3b82f6", bg: "#eff6ff", icon: "PY" },
  javascript: { label: "JavaScript", color: "#d97706", bg: "#fffbeb", icon: "JS" },
  typescript: { label: "TypeScript", color: "#6366f1", bg: "#eef2ff", icon: "TS" },
  java:       { label: "Java",       color: "#ef4444", bg: "#fef2f2", icon: "JV" },
  csharp:     { label: "C#",         color: "#8b5cf6", bg: "#f5f3ff", icon: "C#" },
  html:       { label: "HTML",       color: "#ea580c", bg: "#fff7ed", icon: "HT" },
  css:        { label: "CSS",        color: "#0891b2", bg: "#ecfeff", icon: "CS" },
  sql:        { label: "SQL",        color: "#059669", bg: "#ecfdf5", icon: "SQ" },
  yaml:       { label: "YAML",       color: "#be185d", bg: "#fdf2f8", icon: "YM" },
  xml:        { label: "XML",        color: "#b45309", bg: "#fffbeb", icon: "XM" },
  other:      { label: "Other",      color: "#6b7280", bg: "#f9fafb", icon: "??" },
};

const BAR_COLORS = [
  "#6366f1","#06b6d4","#10b981","#f59e0b","#f43f5e",
  "#8b5cf6","#3b82f6","#ef4444","#d97706","#be185d","#6b7280"
];

function cleanAIText(text) {
  if (!text) return "";

  return text
    .replace(/JSON array:/gi, "")
    .replace(/Here is the JSON array.*?:/gi, "")
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "")
    .trim();
}

function sanitizeId(id) {
  return String(id).replace(/[^a-zA-Z0-9_]/g, "_");
}
function normalizeSeverity(sev) {
  if (!sev) return "LOW";

  sev = String(sev).toUpperCase();

  if (sev === "CRITICAL") return "HIGH";
  if (sev === "HIGH") return "HIGH";
  if (sev === "MEDIUM") return "MEDIUM";
  return "LOW";
}

function setActive(el) {
  // remove active from all menu titles
  document.querySelectorAll('.menu-title').forEach(item => {
    item.classList.remove('active');
  });

  // add active to clicked one
  el.classList.add('active');
}
/* ── AI EXPLANATION RENDERER ── */
function renderAIExplanation(container, text) {
  if (!container) return;

  // Placeholder / loading states — show as-is with a styled pill
  const plainStates = ["🤖 Thinking...", "", "❌ AI explanation failed.", "Click a node on the graph to generate an AI explanation…"];
  if (plainStates.includes(text) || text.startsWith("❌")) {
    const isError   = text.startsWith("❌");
    const isLoading = text === "🤖 Thinking...";
    container.innerHTML = `
      <div class="aie-placeholder ${isError ? "aie-error" : isLoading ? "aie-loading" : ""}">
        ${isLoading ? '<span class="aie-spinner"></span>' : ""}
        <span>${text || "Click a node on the graph to generate an AI explanation…"}</span>
      </div>`;
    return;
  }

  // Split into logical lines: numbered items, bullet points, or sentence-wrapped lines
  const rawLines = text
    .split(/\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  // If only one paragraph was returned (no newlines), split by sentences
  const lines = rawLines.length === 1
    ? text.match(/[^.!?]+[.!?]+/g)?.map(s => s.trim()).filter(Boolean) || rawLines
    : rawLines;

  // Icon palette cycling for variety
  const LINE_ICONS = ["ri-arrow-right-s-line", "ri-focus-3-line", "ri-code-s-slash-line",
                      "ri-git-branch-line", "ri-lightbulb-line", "ri-shield-check-line",
                      "ri-information-line", "ri-terminal-box-line"];

  const rows = lines.map((line, i) => {
    // Detect special prefixes
    const isBullet   = /^[-•*]\s/.test(line);
    const isNumbered = /^\d+[.)]\s/.test(line);
    const isHeader   = /^#{1,3}\s/.test(line) || /^[A-Z][^a-z]{4,}:/.test(line);
    const isCode     = /`[^`]+`/.test(line);

    let cleanLine = line
      .replace(/^[-•*]\s+/, "")
      .replace(/^\d+[.)]\s+/, "")
      .replace(/^#{1,3}\s+/, "");

    // Inline code highlighting
    cleanLine = cleanLine.replace(/`([^`]+)`/g, '<code class="aie-inline-code">$1</code>');

    if (isHeader) {
      return `<div class="aie-line aie-line-header">
        <div class="aie-line-icon aie-icon-header"><i class="ri-bookmark-3-fill"></i></div>
        <div class="aie-line-text">${cleanLine}</div>
      </div>`;
    }

    const iconClass = LINE_ICONS[i % LINE_ICONS.length];
    const numLabel  = isNumbered ? `<span class="aie-num">${i + 1}</span>` : "";
    const iconEl    = isNumbered
      ? `<div class="aie-line-icon aie-icon-num">${numLabel}</div>`
      : `<div class="aie-line-icon"><i class="${iconClass}"></i></div>`;

    return `<div class="aie-line ${isBullet ? "aie-line-bullet" : ""} ${isCode ? "aie-line-code" : ""}">
      ${iconEl}
      <div class="aie-line-text">${cleanLine}</div>
    </div>`;
  });

  container.innerHTML = `<div class="aie-lines-wrap">${rows.join("")}</div>`;
}

/* ── TOGGLE MENU ── */
function toggleMenu(id) {
  const el   = document.getElementById(id);
  const chev = document.getElementById("chev-" + id);
  const open = el.style.display === "block";
  el.style.display = open ? "none" : "block";
  if (chev) chev.style.transform = open ? "" : "rotate(90deg)";
}

/* ── LOAD TAB ── */
function loadTab(tab) {
  // Update active menu item
  document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
  const mapping = { review: 'review', docs: 'docs', tests: 'tests', api: 'api', understand: 'understand' };
  if (mapping[tab]) {
    document.querySelectorAll('.menu-item').forEach(el => {
      if (el.getAttribute('onclick') && el.getAttribute('onclick').includes("'" + tab + "'")) {
        el.classList.add('active');
      }
    });
  }

  let html = "";

  if (tab === "home") {
    html = `
    <div class="home-page">

      <!-- HERO -->
      <div class="home-hero">
        <div class="home-hero-bg">
          <div class="hero-orb hero-orb-1"></div>
          <div class="hero-orb hero-orb-2"></div>
          <div class="hero-orb hero-orb-3"></div>
          <div class="hero-grid"></div>
        </div>
        <div class="home-hero-content">
          <div class="hero-badge">
            <span class="hero-badge-dot"></span>
            <span>Hybrid AI · Zero External APIs · No Cost</span>
          </div>
          <h1 class="hero-title">
            Agentic AI<br>
            <span class="hero-title-accent">Developer Platform</span>
          </h1>
          <p class="hero-desc">
            Five intelligent agents working in concert — reviewing code, generating docs, predicting failures, 
            and understanding your entire codebase at machine speed.
          </p>
          <div class="hero-cta-row">
            <button class="hero-btn-primary" onclick="loadTab('review')">
              <i class="ri-scan-2-line"></i> Launch Code Review
            </button>
            <button class="hero-btn-ghost" onclick="document.getElementById('home-modules').scrollIntoView({behavior:'smooth'})">
              <i class="ri-arrow-down-line"></i> Explore Agents
            </button>
          </div>
          <div class="hero-stats">
            <div class="hero-stat">
              <span class="hero-stat-num">5</span>
              <span class="hero-stat-label">AI Agents</span>
            </div>
            <div class="hero-stat-div"></div>
            <div class="hero-stat">
              <span class="hero-stat-num">100%</span>
              <span class="hero-stat-label">Free & Local</span>
            </div>
            <div class="hero-stat-div"></div>
            <div class="hero-stat">
              <span class="hero-stat-num">∞</span>
              <span class="hero-stat-label">Languages</span>
            </div>
            <div class="hero-stat-div"></div>
            <div class="hero-stat">
              <span class="hero-stat-num">0</span>
              <span class="hero-stat-label">API Costs</span>
            </div>
          </div>
        </div>
        <div class="home-hero-visual">
          <div class="hero-agent-cluster">
            <div class="hac-center">
              <i class="ri-cpu-line blink"></i>
              <span>AI Core</span>
            </div>
            <div class="hac-node hac-n1" onclick="loadTab('review')">
              <i class="ri-shield-check-line"></i>
              <span>Code Review</span>
            </div>
            <div class="hac-node hac-n2" onclick="loadTab('docs')">
              <i class="ri-file-text-line"></i>
              <span>Auto Docs</span>
            </div>
            <div class="hac-node hac-n3" onclick="loadTab('tests')">
              <i class="ri-test-tube-line"></i>
              <span>Test Gen</span>
            </div>
            <div class="hac-node hac-n4" onclick="loadTab('api')">
              <i class="ri-server-line"></i>
              <span>API Predict</span>
            </div>
            <div class="hac-node hac-n5" onclick="loadTab('understand')">
              <i class="ri-brain-line"></i>
              <span>Codebase AI</span>
            </div>
            <svg class="hac-lines" viewBox="0 0 300 300">
              <line x1="150" y1="150" x2="150" y2="30" class="hac-line"/>
              <line x1="150" y1="150" x2="255" y2="97" class="hac-line"/>
              <line x1="150" y1="150" x2="220" y2="220" class="hac-line"/>
              <line x1="150" y1="150" x2="80" y2="220" class="hac-line"/>
              <line x1="150" y1="150" x2="45" y2="97" class="hac-line"/>
            </svg>
          </div>
        </div>
      </div>

      <!-- ARCHITECTURE BANNER -->
      <div class="home-arch-banner">
        <div class="arch-pill"><i class="ri-cpu-line"></i> Rules Engine</div>
        <div class="arch-arrow"><i class="ri-arrow-right-line"></i></div>
        <div class="arch-pill arch-pill-orange"><i class="ri-robot-2-line"></i> Ollama LLM</div>
        <div class="arch-arrow"><i class="ri-arrow-right-line"></i></div>
        <div class="arch-pill"><i class="ri-git-branch-line"></i> Agent Orchestrator</div>
        <div class="arch-arrow"><i class="ri-arrow-right-line"></i></div>
        <div class="arch-pill arch-pill-purple"><i class="ri-dashboard-3-line"></i> Live Dashboard</div>
        <div class="arch-arrow"><i class="ri-arrow-right-line"></i></div>
        <div class="arch-pill"><i class="ri-file-download-line"></i> Reports & Exports</div>
      </div>

      <!-- MODULE CARDS -->
      <div class="home-section" id="home-modules">
        <div class="home-section-header">
          <h2>Intelligent Agents</h2>
          <p>Click any agent card to launch it directly</p>
        </div>
        <div class="home-cards">

          <div class="home-card hc-orange" onclick="loadTab('review')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#FF6200,#D94F00)">
                <i class="ri-shield-check-line"></i>
              </div>
              <div class="hc-badge">Agent 01</div>
            </div>
            <h3>Smart Code Review</h3>
            <p>Hybrid Rules + AI scanning. Reads Excel rules, scans codebase, applies AI reasoning and suggests code patches.</p>
            <div class="hc-tags">
              <span>flake8</span><span>pylint</span><span>AI Patches</span><span>PRs</span>
            </div>
            <div class="hc-agents-row">
              <div class="hc-agent-chip"><i class="ri-radar-line"></i> Scanner</div>
              <div class="hc-agent-chip"><i class="ri-book-line"></i> Rule Engine</div>
              <div class="hc-agent-chip"><i class="ri-lightbulb-line"></i> Fix Suggester</div>
            </div>
            <div class="hc-footer">
              <span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span>
            </div>
          </div>

          <div class="home-card hc-cyan" onclick="loadTab('docs')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#0891B2,#0E7490)">
                <i class="ri-file-text-line"></i>
              </div>
              <div class="hc-badge">Agent 02</div>
            </div>
            <h3>Auto Documentation</h3>
            <p>Reads your code and generates living API docs, architecture diagrams, and always-updated developer guides.</p>
            <div class="hc-tags">
              <span>API Docs</span><span>Architecture</span><span>Markdown</span>
            </div>
            <div class="hc-agents-row">
              <div class="hc-agent-chip"><i class="ri-code-s-slash-line"></i> Code Reader</div>
              <div class="hc-agent-chip"><i class="ri-draft-line"></i> Doc Writer</div>
            </div>
            <div class="hc-footer">
              <span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span>
            </div>
          </div>

          <div class="home-card hc-emerald" onclick="loadTab('tests')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#10B981,#059669)">
                <i class="ri-test-tube-line"></i>
              </div>
              <div class="hc-badge">Agent 03</div>
            </div>
            <h3>AI Test Case Generator</h3>
            <p>Reads your codebase and intelligently generates pytest unit and integration test cases powered by LLaMA.</p>
            <div class="hc-tags">
              <span>pytest</span><span>Unit Tests</span><span>LLaMA</span><span>CSV Export</span>
            </div>
            <div class="hc-agents-row">
              <div class="hc-agent-chip"><i class="ri-search-eye-line"></i> Code Analyzer</div>
              <div class="hc-agent-chip"><i class="ri-flask-line"></i> Test Builder</div>
            </div>
            <div class="hc-footer">
              <span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span>
            </div>
          </div>

          <div class="home-card hc-amber" onclick="loadTab('api')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F59E0B,#D97706)">
                <i class="ri-server-line"></i>
              </div>
              <div class="hc-badge">Agent 04</div>
            </div>
            <h3>API Intelligence</h3>
            <p>Before your API fails, AI predicts latency spikes and error rate surges — then triggers scaling and alerts.</p>
            <div class="hc-tags">
              <span>Latency</span><span>Anomaly</span><span>Live Monitor</span>
            </div>
            <div class="hc-agents-row">
              <div class="hc-agent-chip"><i class="ri-line-chart-line"></i> ML Predictor</div>
              <div class="hc-agent-chip"><i class="ri-alarm-warning-line"></i> Alert Engine</div>
            </div>
            <div class="hc-footer">
              <span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span>
            </div>
          </div>

          <div class="home-card hc-rose" onclick="loadTab('understand')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F43F5E,#E11D48)">
                <i class="ri-brain-line"></i>
              </div>
              <div class="hc-badge">Agent 05</div>
            </div>
            <h3>AI Codebase</h3>
            <p>Scans your entire codebase, explains execution flow, maps dependencies and shows architecture visually.</p>
            <div class="hc-tags">
              <span>Flow Graph</span><span>Dependencies</span><span>Architecture</span>
            </div>
            <div class="hc-agents-row">
              <div class="hc-agent-chip"><i class="ri-share-circle-line"></i> Flow Mapper</div>
              <div class="hc-agent-chip"><i class="ri-node-tree"></i> Dep Analyzer</div>
            </div>
            <div class="hc-footer">
              <span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span>
            </div>
          </div>

        </div>
      </div>

      <!-- TECH STACK -->
      <div class="home-section">
        <div class="home-section-header">
          <h2>Technology Stack</h2>
          <p>100% free, local, and open-source — no vendor lock-in</p>
        </div>
        <div class="home-tech-grid">
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#FF6200"><i class="ri-robot-2-line"></i></div>
            <div class="tech-name">Ollama</div>
            <div class="tech-desc">Local LLM inference engine running LLaMA, Mistral and Code models</div>
          </div>
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#3b82f6"><i class="ri-python-line"></i></div>
            <div class="tech-name">Python + FastAPI</div>
            <div class="tech-desc">High-performance async backend serving all agent endpoints</div>
          </div>
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#10b981"><i class="ri-shield-check-line"></i></div>
            <div class="tech-name">flake8 / pylint</div>
            <div class="tech-desc">Static analysis linters forming the rules-based review layer</div>
          </div>
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#8b5cf6"><i class="ri-table-2"></i></div>
            <div class="tech-name">Excel Rules Engine</div>
            <div class="tech-desc">Custom rule definitions in .xlsx powering deterministic code review</div>
          </div>
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#0891b2"><i class="ri-bar-chart-grouped-line"></i></div>
            <div class="tech-name">scikit-learn</div>
            <div class="tech-desc">Isolation Forest anomaly detection for API failure prediction</div>
          </div>
          <div class="home-tech-card">
            <div class="tech-icon" style="color:#f59e0b"><i class="ri-share-circle-line"></i></div>
            <div class="tech-name">Cytoscape.js</div>
            <div class="tech-desc">Interactive dependency graph visualization for codebase understanding</div>
          </div>
        </div>
      </div>

      <!-- HOW IT WORKS -->
      <div class="home-section">
        <div class="home-section-header">
          <h2>How It Works</h2>
          <p>Three-layer hybrid AI pipeline for unmatched accuracy</p>
        </div>
        <div class="home-pipeline">
          <div class="pipeline-step">
            <div class="ps-num" style="background:linear-gradient(135deg,#FF6200,#D94F00)">01</div>
            <div class="ps-icon"><i class="ri-folder-open-line"></i></div>
            <h4>Code Ingestion</h4>
            <p>Point to your project folder. The scanner agent reads every file, maps the structure and extracts metadata.</p>
          </div>
          <div class="pipeline-arrow"><i class="ri-arrow-right-line"></i></div>
          <div class="pipeline-step">
            <div class="ps-num" style="background:linear-gradient(135deg,#4D148C,#6E00FF)">02</div>
            <div class="ps-icon"><i class="ri-file-excel-2-line"></i></div>
            <h4>Rules Application</h4>
            <p>Excel-defined rules are applied deterministically via linters — fast, consistent, auditable.</p>
          </div>
          <div class="pipeline-arrow"><i class="ri-arrow-right-line"></i></div>
          <div class="pipeline-step">
            <div class="ps-num" style="background:linear-gradient(135deg,#0891B2,#0E7490)">03</div>
            <div class="ps-icon"><i class="ri-brain-line"></i></div>
            <h4>AI Reasoning</h4>
            <p>Local Ollama LLM adds contextual understanding, suggests fixes, generates docs and tests.</p>
          </div>
          <div class="pipeline-arrow"><i class="ri-arrow-right-line"></i></div>
          <div class="pipeline-step">
            <div class="ps-num" style="background:linear-gradient(135deg,#10B981,#059669)">04</div>
            <div class="ps-icon"><i class="ri-dashboard-3-line"></i></div>
            <h4>Live Dashboard</h4>
            <p>Results stream to a real-time dashboard with pass/fail insights, charts, and export capabilities.</p>
          </div>
        </div>
      </div>

    </div>
    `;
    html = `
    <div class="home-page home-dashboard-page">

      <div class="home-dashboard-grid">
        <section class="home-main-column">
          <div class="home-topbar">
            <div class="home-search">
              <i class="ri-search-line"></i>
              <input type="text" placeholder="Search agents, scans, reports" aria-label="Search home dashboard" />
            </div>
            <div class="home-status-chip">
              <i class="ri-flashlight-line"></i>
              FRIDAY Workspace
            </div>
          </div>

          <div class="home-welcome-card">
            <div class="home-welcome-copy">
              <div class="home-kicker">
                <span></span>
                Agent command center
              </div>
              <h1>Welcome back to your Agentic AI Platform</h1>
              <p>Plan code reviews, documentation, tests, API monitoring and codebase understanding from one colorful workspace.</p>
            </div>
            <div class="home-visual-card" aria-hidden="true">
              <div class="home-avatar">
                <i class="ri-robot-2-line"></i>
              </div>
              <div class="home-code-window">
                <span></span><span></span><span></span>
                <div></div><div></div><div></div>
              </div>
              <div class="home-floating-note note-one"><i class="ri-check-double-line"></i> Rules passed</div>
              <div class="home-floating-note note-two"><i class="ri-brain-line"></i> AI summary</div>
            </div>
          </div>

          <div class="home-work-grid">
            <section class="home-panel home-classes-panel">
              <div class="home-panel-header">
                <div>
                  <h2>Active Agents</h2>
                  <p>Jump back into the modules you use most</p>
                </div>
                <button class="home-icon-button" onclick="document.getElementById('home-modules').scrollIntoView({behavior:'smooth'})" aria-label="View all agents">
                  <i class="ri-arrow-down-line"></i>
                </button>
              </div>

              <div class="home-agent-list">
                <button class="home-agent-row agent-orange" onclick="loadTab('review')">
                  <span class="home-agent-thumb"><i class="ri-shield-check-line"></i></span>
                  <span>
                    <strong>Smart Code Review</strong>
                    <small>Hybrid rules, AI reasoning and fix suggestions</small>
                    <em><span style="width:72%"></span></em>
                  </span>
                  <b>Launch</b>
                </button>
                <button class="home-agent-row agent-purple" onclick="loadTab('understand')">
                  <span class="home-agent-thumb"><i class="ri-node-tree"></i></span>
                  <span>
                    <strong>AI Codebase</strong>
                    <small>Flow maps, dependencies and architecture view</small>
                    <em><span style="width:58%"></span></em>
                  </span>
                  <b>Launch</b>
                </button>
                <button class="home-agent-row agent-green" onclick="loadTab('tests')">
                  <span class="home-agent-thumb"><i class="ri-flask-line"></i></span>
                  <span>
                    <strong>AI Test Case Generator</strong>
                    <small>Unit and integration test planning</small>
                    <em><span style="width:64%"></span></em>
                  </span>
                  <b>Launch</b>
                </button>
              </div>
            </section>

            <section class="home-panel home-task-panel">
              <div class="home-panel-header">
                <div>
                  <h2>To Do Tasks</h2>
                  <p>Focus list for today</p>
                </div>
                <span class="home-panel-pill">4 tasks</span>
              </div>
              <div class="home-task-list">
                <label class="home-task-item done">
                  <input type="checkbox" checked />
                  <span>
                    <strong>Review scanner output</strong>
                    <small>Code Review</small>
                  </span>
                  <em>9:30 AM</em>
                </label>
                <label class="home-task-item">
                  <input type="checkbox" />
                  <span>
                    <strong>Refresh API docs</strong>
                    <small>Documentation</small>
                  </span>
                  <em>11:00 AM</em>
                </label>
                <label class="home-task-item">
                  <input type="checkbox" />
                  <span>
                    <strong>Create edge test cases</strong>
                    <small>Testing</small>
                  </span>
                  <em>2:00 PM</em>
                </label>
                <label class="home-task-item">
                  <input type="checkbox" />
                  <span>
                    <strong>Check API anomaly report</strong>
                    <small>API Intelligence</small>
                  </span>
                  <em>4:30 PM</em>
                </label>
              </div>
            </section>
          </div>

        </section>

        <aside class="home-side-column">
          <section class="home-panel home-calendar-panel">
            <div class="home-panel-header">
              <div>
                <h2>Schedule</h2>
                <p>April 2026</p>
              </div>
              <i class="ri-calendar-line home-panel-icon"></i>
            </div>
            <div class="home-calendar">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
              <button class="muted"></button><button class="muted"></button><button>1</button><button>2</button><button>3</button><button>4</button><button>5</button>
              <button>6</button><button>7</button><button>8</button><button>9</button><button>10</button><button>11</button><button>12</button>
              <button>13</button><button>14</button><button>15</button><button>16</button><button>17</button><button>18</button><button>19</button>
              <button>20</button><button>21</button><button>22</button><button>23</button><button>24</button><button class="today">25</button><button>26</button>
              <button>27</button><button>28</button><button>29</button><button>30</button><button class="muted">1</button><button class="muted">2</button><button class="muted">3</button>
            </div>
          </section>

        </aside>
      </div>

      <div class="home-section home-agents-section" id="home-modules">
        <div class="home-section-header">
          <h2>Intelligent Agents</h2>
          <p>Every card opens the existing module directly</p>
        </div>
        <div class="home-cards">
          <div class="home-card hc-orange" onclick="loadTab('review')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#FF6200,#D94F00)">
                <i class="ri-shield-check-line"></i>
              </div>
              <div class="hc-badge">Agent 01</div>
            </div>
            <h3>Smart Code Review</h3>
            <p>Hybrid Rules + AI scanning with fix suggestions and reports.</p>
            <div class="hc-tags"><span>flake8</span><span>pylint</span><span>AI Patches</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-cyan" onclick="loadTab('docs')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#0891B2,#0E7490)">
                <i class="ri-file-text-line"></i>
              </div>
              <div class="hc-badge">Agent 02</div>
            </div>
            <h3>Auto Documentation</h3>
            <p>Generate API docs, architecture notes and developer guides.</p>
            <div class="hc-tags"><span>API Docs</span><span>Architecture</span><span>Markdown</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-emerald" onclick="loadTab('tests')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#10B981,#059669)">
                <i class="ri-test-tube-line"></i>
              </div>
              <div class="hc-badge">Agent 03</div>
            </div>
            <h3>AI Test Case Generator</h3>
            <p>Plan unit and integration test cases from code context.</p>
            <div class="hc-tags"><span>pytest</span><span>Unit Tests</span><span>CSV Export</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-amber" onclick="loadTab('api')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F59E0B,#D97706)">
                <i class="ri-server-line"></i>
              </div>
              <div class="hc-badge">Agent 04</div>
            </div>
            <h3>API Intelligence</h3>
            <p>Monitor latency, anomalies and failure signals before release.</p>
            <div class="hc-tags"><span>Latency</span><span>Anomaly</span><span>Monitor</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-rose" onclick="loadTab('understand')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F43F5E,#E11D48)">
                <i class="ri-brain-line"></i>
              </div>
              <div class="hc-badge">Agent 05</div>
            </div>
            <h3>AI Codebase</h3>
            <p>Map flows, dependencies and architecture visually.</p>
            <div class="hc-tags"><span>Flow Graph</span><span>Dependencies</span><span>Architecture</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>
        </div>
      </div>

    </div>
    `;
    html = `
    <div class="home-page home-ai-page">

      <section class="ai-hero-home">
        <div class="ai-hero-background" aria-hidden="true">
          <div class="ai-grid-plane"></div>
          <div class="ai-signal-ring ring-one"></div>
          <div class="ai-signal-ring ring-two"></div>
          <div class="ai-neural-card neural-one"><i class="ri-shield-check-line blink"></i><span>Smart Review</span></div>
          <div class="ai-neural-card neural-two"><i class="ri-file-text-line blink"></i><span>Auto Docs</span></div>
          <div class="ai-neural-card neural-three"><i class="ri-test-tube-line blink"></i><span>Gen Tests</span></div>
		     <div class="ai-neural-card neural-four"><i class="ri-alert-line blink"></i><span>Predict API Failures</span></div>
			 <div class="ai-neural-card neural-five"><i class="ri-brain-line blink"></i><span>Understand Code</span></div>
        </div>

        <div class="ai-hero-copy">
          <div class="ai-eyebrow">
            <i class="ri-sparkling-2-line"></i>
            AI-powered development platform
          </div>
          <h1>FRIDAY turns your codebase into an AI-powered engineering workspace.</h1>
          <p class="ai-tagline">
            A modular AI-powered platform for code review, documentation generation, test creation, API failure prediction, and complex workflow analysis — delivering intelligent insights, automation, and end-to-end development efficiency.
          </p>
          <div class="ai-hero-actions">
            <button class="ai-primary-action" onclick="loadTab('review')">
              <i class="ri-scan-2-line"></i>
              Start Code Review
            </button>
            <button class="ai-secondary-action" onclick="document.getElementById('home-modules').scrollIntoView({behavior:'smooth'})">
              <i class="ri-layout-grid-line"></i>
              View AI Agents
            </button>
          </div>
          <div class="ai-feature-tags">
            <span><i class="ri-cpu-line"></i> Local LLM reasoning</span>
            <span><i class="ri-git-branch-line"></i> Flow intelligence</span>
            <span><i class="ri-file-chart-line"></i> Export-ready reports</span>
            <span><i class="ri-lock-line"></i> Private workspace</span>
          </div>
        </div>

        <div class="ai-hero-visual" aria-hidden="true">
          <div class="ai-core-orb">
            <i class="ri-brain-line blink"></i>
            <span>AI Core</span>
          </div>
          <div class="ai-console-card">
            <div class="ai-console-header">
              <span></span><span></span><span></span>
              <b>agent-flow.py</b>
            </div>
            <div class="ai-console-line line-wide"></div>
            <div class="ai-console-line"></div>
            <div class="ai-console-line line-short"></div>
            <div class="ai-console-output">
              <i class="ri-checkbox-circle-fill"></i>
              Analysis ready for review
            </div>
          </div>
          
        </div>
      </section>

      <section class="ai-info-strip">
        <div>
          <i class="ri-shield-check-line"></i>
          <strong>Code quality</strong>
          <span>Rules, linting and AI suggestions in one review flow.</span>
        </div>
        <div>
          <i class="ri-book-open-line"></i>
          <strong>Living knowledge</strong>
          <span>Documentation and architecture notes generated from code context.</span>
        </div>
        <div>
          <i class="ri-radar-line"></i>
          <strong>Predictive insight</strong>
          <span>API risk and anomaly signals before release pressure builds.</span>
        </div>
      </section>

      <section class="ai-home-layout">
        <div class="ai-left-stack">
          <section class="home-panel ai-feature-panel">
            <div class="home-panel-header">
              <div>
                <h2>What FRIDAY Helps You Do</h2>
                <p>A focused AI layer for everyday engineering workflows</p>
              </div>
              <span class="home-panel-pill">5 AI agents</span>
            </div>
            <div class="ai-feature-grid">
              <button class="ai-feature-tile tile-orange" onclick="loadTab('review')">
                <i class="ri-shield-check-line"></i>
                <strong>Find issues faster</strong>
                <span>Scan folders, apply rule engines and get fix-ready explanations.</span>
              </button>
              <button class="ai-feature-tile tile-cyan" onclick="loadTab('docs')">
                <i class="ri-file-text-line"></i>
                <strong>Explain the system</strong>
                <span>Create developer-friendly documentation from real code structure.</span>
              </button>
              <button class="ai-feature-tile tile-green" onclick="loadTab('tests')">
                <i class="ri-flask-line"></i>
                <strong>Strengthen coverage</strong>
                <span>Generate practical unit and integration test ideas.</span>
              </button>
              <button class="ai-feature-tile tile-purple" onclick="loadTab('understand')">
                <i class="ri-node-tree"></i>
                <strong>See dependencies</strong>
                <span>Visualize flow, impact and connected code paths.</span>
              </button>
            </div>
          </section>

          <section class="home-panel ai-task-panel">
            <div class="home-panel-header">
              <div>
                <h2>To Do Task List</h2>
                <p>Simple engineering focus list for the day</p>
              </div>
              <span class="home-panel-pill">Today</span>
            </div>
            <div class="home-task-list ai-task-list">
              <label class="home-task-item done">
                <input type="checkbox" checked />
                <span>
                  <strong>Review scanner output for priority files</strong>
                  <small>Smart Code Review</small>
                </span>
                <em>Done</em>
              </label>
              <label class="home-task-item">
                <input type="checkbox" />
                <span>
                  <strong>Generate architecture notes for the current service</strong>
                  <small>Auto Documentation</small>
                </span>
                <em>Next</em>
              </label>
              <label class="home-task-item">
                <input type="checkbox" />
                <span>
                  <strong>Create edge-case tests for recent logic changes</strong>
                  <small>AI Test Case Generator</small>
                </span>
                <em>Plan</em>
              </label>
              <label class="home-task-item">
                <input type="checkbox" />
                <span>
                  <strong>Open dependency graph and inspect high-impact nodes</strong>
                  <small>AI Codebase</small>
                </span>
                <em>Review</em>
              </label>
            </div>
          </section>
        </div>

        <aside class="ai-right-stack">
          <section class="home-panel home-calendar-panel ai-calendar-panel">
            <div class="home-panel-header">
              <div>
                <h2>Calendar</h2>
                <p>April 2026 planning view</p>
              </div>
              <i class="ri-calendar-line home-panel-icon"></i>
            </div>
            <div class="home-calendar">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
              <button class="muted"></button><button class="muted"></button><button>1</button><button>2</button><button>3</button><button>4</button><button>5</button>
              <button>6</button><button>7</button><button>8</button><button>9</button><button>10</button><button>11</button><button>12</button>
              <button>13</button><button>14</button><button>15</button><button>16</button><button>17</button><button>18</button><button>19</button>
              <button>20</button><button>21</button><button>22</button><button>23</button><button>24</button><button class="today">25</button><button>26</button>
              <button>27</button><button>28</button><button>29</button><button>30</button><button class="muted">1</button><button class="muted">2</button><button class="muted">3</button>
            </div>
          </section>

          <section class="home-panel ai-insight-card">
            <div class="ai-insight-icon"><i class="ri-lightbulb-flash-line"></i></div>
            <h2>Recommended Flow</h2>
            <p>Start with Code Review, convert findings into tests, then refresh documentation after the fixes are accepted.</p>
            <button onclick="loadTab('review')">
              <i class="ri-arrow-right-line"></i>
              Begin Workflow
            </button>
          </section>
        </aside>
      </section>

      <div class="home-section home-agents-section ai-agents-section" id="home-modules">
        <div class="home-section-header ai-section-title">
          <span>Agent library</span>
          <h2>Choose the AI capability you need</h2>
          <p>Every card keeps the existing module behavior and opens the same tools you already use.</p>
        </div>
        <div class="home-cards">
          <div class="home-card hc-orange" onclick="loadTab('review')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#FF6200,#D94F00)">
                <i class="ri-shield-check-line"></i>
              </div>
              <div class="hc-badge">Agent 01</div>
            </div>
            <h3>Smart Code Review</h3>
            <p>Hybrid Rules + AI scanning with fix suggestions and reports.</p>
            <div class="hc-tags"><span>flake8</span><span>pylint</span><span>AI Patches</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-cyan" onclick="loadTab('docs')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#0891B2,#0E7490)">
                <i class="ri-file-text-line"></i>
              </div>
              <div class="hc-badge">Agent 02</div>
            </div>
            <h3>Auto Documentation</h3>
            <p>Generate API docs, architecture notes and developer guides.</p>
            <div class="hc-tags"><span>API Docs</span><span>Architecture</span><span>Markdown</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-emerald" onclick="loadTab('tests')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#10B981,#059669)">
                <i class="ri-test-tube-line"></i>
              </div>
              <div class="hc-badge">Agent 03</div>
            </div>
            <h3>AI Test Case Generator</h3>
            <p>Plan unit and integration test cases from code context.</p>
            <div class="hc-tags"><span>pytest</span><span>Unit Tests</span><span>CSV Export</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-amber" onclick="loadTab('api')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F59E0B,#D97706)">
                <i class="ri-server-line"></i>
              </div>
              <div class="hc-badge">Agent 04</div>
            </div>
            <h3>API Intelligence</h3>
            <p>Monitor latency, anomalies and failure signals before release.</p>
            <div class="hc-tags"><span>Latency</span><span>Anomaly</span><span>Monitor</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>

          <div class="home-card hc-rose" onclick="loadTab('understand')">
            <div class="hc-top">
              <div class="hc-icon-wrap" style="background:linear-gradient(135deg,#F43F5E,#E11D48)">
                <i class="ri-brain-line"></i>
              </div>
              <div class="hc-badge">Agent 05</div>
            </div>
            <h3>AI Codebase</h3>
            <p>Map flows, dependencies and architecture visually.</p>
            <div class="hc-tags"><span>Flow Graph</span><span>Dependencies</span><span>Architecture</span></div>
            <div class="hc-footer"><span><i class="ri-arrow-right-circle-fill"></i> Launch Agent</span></div>
          </div>
        </div>
      </div>

    </div>
    `;
  }
  else if (tab === "review") {
    html = `
      <div class="page-header">
        <div>
          <h2>Smart Code Review</h2>
          <p>Scan your codebase for quality issues, security risks &amp; improvements.</p>
        </div>
        <div class="page-header-badge">
          <i class="ri-shield-check-line"></i> AI Powered
        </div>
      </div>

      <div class="scan-bar">
        <i class="ri-folder-line scan-bar-icon"></i>
        <input id="path" placeholder="Enter folder path  e.g. /src or ./project" />
        <button onclick="run()">
          <i class="ri-scan-2-line"></i> Run Scan
        </button>
      </div>

      <div id="dashboard-area"></div>
      <div id="results"></div>
    `;
  }
else if (tab === "api") {
  html = `
    <div class="page-header">
      <div>
        <h2>API Intelligence</h2>
        <p>AI-powered API log prediction and monitoring</p>
      </div>
      <div class="page-header-badge"><i class="ri-server-line"></i> AI Predictor</div>
    </div>

    <div class="scan-bar">
      <i class="ri-file-code-line scan-bar-icon"></i>
      <input id="apiFilePath" placeholder="Enter file path  e.g. /logs/api.log" />
      <select id="monitorInterval" class="api-monitor-select">
        <option value="0">No Monitoring</option>
        <option value="10">Every 10 sec</option>
        <option value="30">Every 30 sec</option>
        <option value="60">Every 1 min</option>
      </select>
      <button onclick="runAdvancedAnalysis()">
        <i class="ri-radar-line"></i> Run Scan
      </button>
    </div>

    <!-- METRIC CARDS — empty by default -->
    <div id="api-dashboard">
      <div class="api-metric-grid">
        <div class="api-metric-card api-metric-empty">
          <div class="api-metric-icon-wrap amc-blue"><i class="ri-timer-flash-line"></i></div>
          <div class="api-metric-body">
            <div class="api-metric-label">Avg Latency</div>
            <div class="api-metric-value api-metric-placeholder">—</div>
          </div>
          <div class="api-metric-trend api-metric-placeholder-sm">No data yet</div>
        </div>
        <div class="api-metric-card api-metric-empty">
          <div class="api-metric-icon-wrap amc-amber"><i class="ri-speed-up-line"></i></div>
          <div class="api-metric-body">
            <div class="api-metric-label">Max Latency</div>
            <div class="api-metric-value api-metric-placeholder">—</div>
          </div>
          <div class="api-metric-trend api-metric-placeholder-sm">No data yet</div>
        </div>
        <div class="api-metric-card api-metric-empty">
          <div class="api-metric-icon-wrap amc-rose"><i class="ri-error-warning-line"></i></div>
          <div class="api-metric-body">
            <div class="api-metric-label">Errors</div>
            <div class="api-metric-value api-metric-placeholder">—</div>
          </div>
          <div class="api-metric-trend api-metric-placeholder-sm">No data yet</div>
        </div>
        <div class="api-metric-card api-metric-empty">
          <div class="api-metric-icon-wrap amc-emerald"><i class="ri-live-line"></i></div>
          <div class="api-metric-body">
            <div class="api-metric-label">New Errors (Live)</div>
            <div class="api-metric-value api-metric-placeholder">—</div>
          </div>
          <div class="api-metric-trend api-metric-placeholder-sm">Monitoring inactive</div>
        </div>
      </div>
    </div>

    <!-- PROGRESS BAR -->
    <div id="api-results"></div>

    <!-- LATENCY CHART PANEL -->
    <div class="api-chart-panel">
      <div class="api-chart-header">
        <div class="api-chart-title">
          <i class="ri-line-chart-line"></i>
          Latency Timeline
        </div>
        <div class="api-chart-legend" id="api-chart-legend">
          <span class="api-legend-dot" style="background:#2563eb"></span><span class="api-legend-label">Latency</span>
          <span class="api-legend-dot" style="background:#f97316; border: 2px dashed #f97316; background: transparent;"></span><span class="api-legend-label">Prediction</span>
          <span class="api-legend-dot" style="background:#dc2626"></span><span class="api-legend-label">Anomaly</span>
        </div>
      </div>
      <div class="api-chart-body">
        <div class="api-chart-empty-state" id="api-chart-empty">
          <i class="ri-bar-chart-2-line"></i>
          <p>Run a scan to see latency data</p>
        </div>
        <canvas id="latencyChart" style="display:none;"></canvas>
      </div>
    </div>

    <!-- AI INSIGHTS PANEL -->
    <div class="api-insights-panel" id="ai-insights-container">
      <div class="api-insights-header">
        <div class="api-insights-title-group">
          <div class="api-insights-icon"><i class="ri-brain-line"></i></div>
          <div>
            <div class="api-insights-title">AI Insights</div>
            <div id="ai-last-updated" class="api-insights-updated">Last updated: —</div>
          </div>
        </div>
        <button onclick="refreshAIInsights()" class="api-insights-refresh-btn">
          <i class="ri-refresh-line"></i> Refresh
        </button>
      </div>

      <div id="ai-insights-content" class="api-insights-body api-insights-empty">
        <div class="api-insights-empty-inner">
          <div class="api-insights-pulse-ring"></div>
          <i class="ri-robot-2-line"></i>
          <p>Run a scan to generate AI insights</p>
        </div>
      </div>
    </div>
  `;
}

else if (tab === "tests") {
  html = `
    <div class="page-header">
      <div>
        <h2>AI Test Case Generator</h2>
        <p>Generate intelligent pytest cases using local LLM</p>
      </div>
      <div class="page-header-badge"><i class="ri-test-tube-line"></i> AI Powered</div>
    </div>

    <div class="scan-bar">
      <i class="ri-folder-line scan-bar-icon"></i>
      <input id="testPath" placeholder="Enter Python project folder path" />
      <button onclick="runTestGen()">⚡ Generate Tests</button>
    </div>

    <div style="margin-top:15px;">
      <button onclick="exportTestCSV()">Export CSV</button>
      <button onclick="exportTestExcel()">Export Excel</button>
    </div>

    <div id="test-results"></div>
  `;
}

else if (tab === "understand") {
  html = `
    <!-- PAGE HEADER -->
    <div class="page-header">
      <div>
        <h2>AI Codebase</h2>
        <p>Analyze architecture, execution flow and dependencies</p>
      </div>
      <div class="page-header-badge"><i class="ri-brain-line"></i> AI Flow Mapper</div>
    </div>

    <!-- SCAN BAR -->
    <div class="ug-scan-bar">
      <div class="ug-scan-icon"><i class="ri-folder-open-line"></i></div>
      <input id="flowPath" placeholder="Enter project path  e.g.  C:\\project  or  ./src" class="ug-scan-input" />
      <button class="ug-scan-btn" onclick="loadFlow()">
        <i class="ri-git-branch-line"></i>
        Analyze Flow
      </button>
    </div>

    <!-- METRICS ROW -->
    <div id="metricsPanel">
      <div class="ug-metrics-grid">

        <div class="ug-metric-card mc-nodes">
          <div class="ug-metric-top">
            <div class="ug-metric-icon-wrap mcw-nodes"><i class="ri-node-tree"></i></div>
            <div class="ug-metric-trend-badge">NODES</div>
          </div>
          <div class="ug-metric-val" id="mg-nodes">—</div>
          <div class="ug-metric-label">Total Nodes</div>
          <div class="ug-metric-sub">functions / classes</div>
          <div class="ug-metric-bar"><div class="ug-bar-fill mcb-nodes"></div></div>
        </div>

        <div class="ug-metric-card mc-edges">
          <div class="ug-metric-top">
            <div class="ug-metric-icon-wrap mcw-edges"><i class="ri-links-line"></i></div>
            <div class="ug-metric-trend-badge">EDGES</div>
          </div>
          <div class="ug-metric-val" id="mg-edges">—</div>
          <div class="ug-metric-label">Total Edges</div>
          <div class="ug-metric-sub">call dependencies</div>
          <div class="ug-metric-bar"><div class="ug-bar-fill mcb-edges"></div></div>
        </div>

        <div class="ug-metric-card mc-hub">
          <div class="ug-metric-top">
            <div class="ug-metric-icon-wrap mcw-hub"><i class="ri-focus-3-line"></i></div>
            <div class="ug-metric-trend-badge">HUB</div>
          </div>
          <div class="ug-metric-val ug-metric-val-sm" id="mg-hub">—</div>
          <div class="ug-metric-label">Hub Node</div>
          <div class="ug-metric-sub" id="mg-hub-sub">most connected</div>
          <div class="ug-metric-bar"><div class="ug-bar-fill mcb-hub"></div></div>
        </div>

        <div class="ug-metric-card mc-dead">
          <div class="ug-metric-top">
            <div class="ug-metric-icon-wrap mcw-dead"><i class="ri-alert-line"></i></div>
            <div class="ug-metric-trend-badge">DEAD</div>
          </div>
          <div class="ug-metric-val" id="mg-dead">—</div>
          <div class="ug-metric-label">Dead Nodes</div>
          <div class="ug-metric-sub">no connections</div>
          <div class="ug-metric-bar"><div class="ug-bar-fill mcb-dead"></div></div>
        </div>

      </div>
    </div>

    <!-- GRAPH SECTION -->
    <div class="ug-graph-section">

      <!-- GRAPH HEADER ROW -->
      <div class="ug-graph-header">
        <div class="ug-graph-header-left">
          <i class="ri-share-circle-line"></i>
          <span>Dependency Graph</span>
          <div class="ug-legend-pills">
            <span class="ug-leg up"><i class="ri-arrow-up-s-line"></i> Upstream</span>
            <span class="ug-leg focus"><i class="ri-checkbox-blank-circle-fill"></i> Focus</span>
            <span class="ug-leg down"><i class="ri-arrow-down-s-line"></i> Downstream</span>
          </div>
        </div>
        <div class="ug-search-wrap">
          <i class="ri-search-line"></i>
          <input id="nodeSearch" placeholder="Search function or class…" class="ug-node-search" />
        </div>
      </div>

      <!-- BREADCRUMB -->
      <div id="breadcrumb" class="ug-breadcrumb">
        <span class="bc-label"><i class="ri-map-pin-2-line"></i> Flow</span>
        <span class="bc-sep">›</span>
        <span class="bc-node bc-placeholder">Click a node to trace execution path</span>
      </div>

      <!-- CYTOSCAPE -->
      <div id="cy" class="graph-container"></div>

    </div>

    <!-- UNIFIED CODE + AI PANEL (inline, below graph) -->
    <div id="codePanel" class="ug-unified-panel">

      <!-- TOP: CODE VIEWER (80%) -->
      <div class="ug-ucp-code-section">
        <div class="ug-cp-header">
          <div class="ug-cp-title">
            <div class="ug-cp-dot"></div>
            <i class="ri-code-s-slash-line"></i>
            <span>Code Viewer</span>
          </div>
          <button class="ug-cp-close" onclick="document.getElementById('codePanel').style.display='none'">
            <i class="ri-close-line"></i>
          </button>
        </div>
        <pre id="codeContent" class="ug-cp-content">Click a node to inspect its source code…</pre>
      </div>

      <!-- DIVIDER -->
      <div class="ug-ucp-divider">
        <div class="ug-ucp-divider-line"></div>
        <span class="ug-ucp-divider-label"><i class="ri-robot-2-line"></i> AI Explanation</span>
        <div class="ug-ucp-divider-line"></div>
      </div>

      <!-- BOTTOM: AI EXPLANATION (20%) -->
      <div class="ug-ucp-ai-section">
        <!-- Progress bar (shown while streaming) -->
        <div id="aiProgressWrap" class="ug-ai-progress-wrap" style="display:none;">
          <div class="ug-ai-progress-bar">
            <div class="ug-ai-progress-fill" id="aiProgressFill"></div>
          </div>
          <span class="ug-ai-progress-label" id="aiProgressLabel">Analyzing…</span>
        </div>
        <div id="aiContent" class="ug-ai-content">Click a node on the graph to generate an AI explanation…</div>
      </div>

    </div>
	
  <!-- SEMANTIC SEARCH PANEL -->
  <div class="ug-semantic-panel">

    <!-- Panel Header -->
    <div class="usp-header">
      <div class="usp-header-left">
        <div class="usp-header-icon">
          <i class="ri-sparkling-2-line"></i>
        </div>
        <div>
          <div class="usp-header-title">Ask FRIDAY About Your Codebase</div>
          <div class="usp-header-sub">Semantic search powered by local vector embeddings</div>
        </div>
      </div>
      <div class="usp-chunk-badge" id="chunkCountBadge">
        <i class="ri-database-2-line"></i>
        <span>Indexed Chunks:</span>
        <b id="chunkCount">—</b>
      </div>
    </div>

    <!-- Query Box -->
    <div class="usp-query-area">
      <div class="usp-query-wrap">
        <i class="ri-search-eye-line usp-query-icon"></i>
        <textarea id="semanticQuery" class="usp-textarea" placeholder="e.g.  How does authentication work?  ·  Where is the database connection?  ·  Explain the payment flow…" rows="2"></textarea>
        <button class="usp-ask-btn" onclick="runSemanticSearch()">
          <i class="ri-cpu-line"></i>
          <span>Ask AI</span>
        </button>
      </div>
      <div class="usp-query-hints">
        <span class="usp-hint" onclick="document.getElementById('semanticQuery').value=this.innerText">How does authentication work?</span>
        <span class="usp-hint" onclick="document.getElementById('semanticQuery').value=this.innerText">Where is the database connection?</span>
        <span class="usp-hint" onclick="document.getElementById('semanticQuery').value=this.innerText">What does the main entry point do?</span>
        <span class="usp-hint" onclick="document.getElementById('semanticQuery').value=this.innerText">Explain error handling patterns</span>
      </div>
    </div>

    <!-- Results -->
    <div id="semanticResults"></div>

  </div>
  `;

  document.getElementById("content").innerHTML = html;
  return; // 🔥 VERY IMPORTANT
}

  else {
    const tabs = {
      docs:       { icon: "ri-file-text-line",  title: "Auto Documentation",  desc: "Generate documentation automatically for your codebase." },
      tests:      { icon: "ri-test-tube-line",  title: "Test Generator",      desc: "Generate comprehensive unit and integration tests." },
      api:        { icon: "ri-server-line",      title: "API Predictor",       desc: "Predict and analyze API usage patterns and performance." },
      understand: { icon: "ri-brain-line",       title: "Code Understanding",  desc: "Deep dive into code logic, patterns, and architecture." },
    };
    const t = tabs[tab] || { icon: "ri-tools-line", title: "Module", desc: "Coming soon." };
    html = `
      <div class="page-header">
        <div>
          <h2>${t.title}</h2>
          <p>${t.desc}</p>
        </div>
      </div>
      <div class="placeholder">
        <div class="placeholder-icon"><i class="${t.icon}"></i></div>
        <h3>${t.title}</h3>
        <p>This module is coming soon. Powerful AI-driven capabilities on the way.</p>
      </div>
    `;
  }
  
  document.querySelectorAll(".menu-item").forEach(el => el.classList.remove("active"));
const activeItem = document.querySelector(`.menu-item[onclick="loadTab('${tab}')"]`);
if (activeItem) activeItem.classList.add("active");

  document.getElementById("content").innerHTML = html;
}

/* ── RUN SCAN ── */
async function run() {
  const path = document.getElementById("path").value;

  document.getElementById("dashboard-area").innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <span>Scanning <b>${path || "."}</b> — analyzing files…</span>
    </div>`;
  document.getElementById("results").innerHTML = "";

const intervalEl = document.getElementById("monitorInterval");
const interval = intervalEl ? Number(intervalEl.value) : 0;

const res = await fetch("http://localhost:8000/scan", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ 
    path: path,
    interval: interval
  })
});

  const data = await res.json();
  console.log("API RESPONSE:", data);

  globalResults = data.results || [];
  renderDashboard();
  renderResults(globalResults);
}

/* ── CLASSIFY LANGUAGE ── */
function classifyLang(lang) {
  if (!lang) return "other";
  const l = lang.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (l === "py" || l.includes("python"))     return "python";
  if (l === "js" || l.includes("javascript")) return "javascript";
  if (l === "ts" || l.includes("typescript")) return "typescript";
  if (l === "jv" || (l.includes("java") && !l.includes("javascript"))) return "java";
  if (l === "cs" || l.includes("csharp") || l.includes("c#")) return "csharp";
  if (l === "htm" || l.includes("html"))  return "html";
  if (l === "css" || l === "scss")        return "css";
  if (l.includes("sql"))                  return "sql";
  if (l === "yml" || l.includes("yaml"))  return "yaml";
  if (l.includes("xml"))                  return "xml";
  return "other";
}

/* ── RENDER DASHBOARD ── */
/* ── RENDER DASHBOARD ── */
function renderDashboard() {
  let high = 0, medium = 0, low = 0;
  let highPct = 0, mediumPct = 0, lowPct = 0;
  
  const langCount = {};
  let totalScore = 0, scoreCount = 0;

  globalResults.forEach(f => {
    (f.issues || []).forEach(i => {

      // ✅ AI_REVIEW: count each parsed item individually
      if (i.type === "AI_REVIEW") {
        let aiItems = [];
        try {
          let raw = (i.issue || "").trim();
          const jsonMatch = raw.match(/\[[\s\S]*\]/);
          aiItems = jsonMatch ? JSON.parse(jsonMatch[0]) : [{ severity: i.severity || "MEDIUM" }];
        } catch {
          aiItems = [{ severity: i.severity || "MEDIUM" }];
        }
        aiItems.forEach(item => {
          const sev = (item.severity || "MEDIUM").toUpperCase();
          if (sev === "HIGH" || sev === "CRITICAL") high++;
          else if (sev === "MEDIUM") medium++;
          else low++;
        });

      } else {
        // ✅ Normal issue — unchanged
        const sev = (i.severity || "").toUpperCase();
        if (sev === "HIGH" || sev === "CRITICAL") high++;
        else if (sev === "MEDIUM") medium++;
        else low++;
      }

    });

    const lk = classifyLang(f.language);
    langCount[lk] = (langCount[lk] || 0) + 1;
    const sc = f.summary?.score;
    if (sc != null) { totalScore += Number(sc); scoreCount++; }
  });

  const total     = high + medium + low;
  const fileTotal = globalResults.length;
  //const avgScore  = scoreCount ? Math.round(totalScore / scoreCount) : 100;
  
  let avgScore = 100;

if (total > 0) {
  const severityScore =
    (high * 1.0) +
    (medium * 0.6) +
    (low * 0.3);

  const maxScore = total * 1.0;

  avgScore = Math.round(100 - (severityScore / maxScore) * 100);
}

  
	  if (total > 0) 
	  {
	  highPct   = Math.round((high / total) * 100);
	  mediumPct = Math.round((medium / total) * 100);

	  // ✅ force total = 100
	  lowPct = 100 - highPct - mediumPct;
	}

  /* ── RISK CARDS ── */
  const riskHtml = `
    <div class="risk-dashboard">
      <div class="risk-card rc-total">
        <div class="risk-icon"><i class="ri-bug-line"></i></div>
        <div class="risk-num">${total}</div>
        <div class="risk-lbl">Total Issues</div>
        <div class="risk-sub">${fileTotal} file${fileTotal !== 1 ? "s" : ""} scanned</div>
      </div>
      <div class="risk-card rc-high">
        <div class="risk-icon"><i class="ri-error-warning-line"></i></div>
        <div class="risk-num">${high}</div>
        <div class="risk-lbl">High Risk</div>
        <div class="risk-sub">${highPct}% of issues</div>
      </div>
      <div class="risk-card rc-medium">
        <div class="risk-icon"><i class="ri-alert-line"></i></div>
        <div class="risk-num">${medium}</div>
        <div class="risk-lbl">Medium Risk</div>
        <div class="risk-sub">${mediumPct}% of issues</div>
      </div>
      <div class="risk-card rc-low">
        <div class="risk-icon"><i class="ri-information-line"></i></div>
        <div class="risk-num">${low}</div>
        <div class="risk-lbl">Low Risk</div>
        <div class="risk-sub">${lowPct}% of issues</div>
      </div>
    </div>
  `;

  /* ── QUALITY SCORE ── */
  const ringR    = 44;
  const ringC    = 2 * Math.PI * ringR;
  const ringOff  = ringC - (avgScore / 100) * ringC;
  const scoreCol = avgScore >= 80 ? "#10b981" : avgScore >= 60 ? "#f59e0b" : "#f43f5e";
  
  let labelScore = "Good";

	if (avgScore < 40) labelScore = "Poor";
	else if (avgScore < 70) labelScore = "Average";

  const qualityHtml = `
    <div class="quality-panel">
      <div class="panel-title">
        <i class="ri-medal-line"></i>
        Quality Score
        <span class="panel-badge">${labelScore}</span>
      </div>
      <div class="quality-body">
        <div class="score-ring-wrap">
          <svg class="score-ring-svg" width="108" height="108" viewBox="0 0 108 108">
            <circle cx="54" cy="54" r="${ringR}" fill="none" stroke="#f0f0f8" stroke-width="9"/>
            <circle cx="54" cy="54" r="${ringR}" fill="none" stroke="${scoreCol}"
              stroke-width="9" stroke-linecap="round"
              stroke-dasharray="${ringC}" stroke-dashoffset="${ringOff}"
              style="transition:stroke-dashoffset 1s cubic-bezier(.16,1,.3,1)"/>
          </svg>
          <div class="score-ring-center">
            <div class="score-ring-num" style="color:${scoreCol}">${avgScore}</div>
            <div class="score-ring-lbl">Score</div>
          </div>
        </div>
        <div class="score-grid">
          <div class="score-cell">
            <div class="score-cell-num" style="color:#f43f5e">${high}</div>
            <div class="score-cell-lbl">High</div>
          </div>
          <div class="score-cell">
            <div class="score-cell-num" style="color:#f59e0b">${medium}</div>
            <div class="score-cell-lbl">Medium</div>
          </div>
          <div class="score-cell">
            <div class="score-cell-num" style="color:#10b981">${low}</div>
            <div class="score-cell-lbl">Low</div>
          </div>
          <div class="score-cell">
            <div class="score-cell-num" style="color:#6366f1">${fileTotal}</div>
            <div class="score-cell-lbl">Files</div>
          </div>
        </div>
      </div>
    </div>
  `;

  /* ── FILE DISTRIBUTION ── */
  const sorted   = Object.entries(langCount).sort((a, b) => b[1] - a[1]);
  const maxFiles = sorted.length ? sorted[0][1] : 1;

  let ftRows = "";
  sorted.forEach(([lk, count], idx) => {
    const cfg  = LANG_CONFIG[lk] || LANG_CONFIG.other;
    const pct  = fileTotal ? Math.round(count / fileTotal * 100) : 0;
    const barW = Math.max(4, Math.round(count / maxFiles * 100));
    ftRows += `
      <div class="ft-row">
        <div class="ft-left">
          <div class="ft-chip" style="background:${cfg.bg};color:${cfg.color}">${cfg.icon}</div>
          <span class="ft-name">${cfg.label}</span>
        </div>
        <div class="ft-bar-wrap">
          <div class="ft-bar-track">
            <div class="ft-bar-fill" style="width:${barW}%;background:${BAR_COLORS[idx % BAR_COLORS.length]}"></div>
          </div>
        </div>
        <div class="ft-right">
          <span class="ft-count">${count}</span>
          <span class="ft-pct">${pct}%</span>
        </div>
      </div>`;
  });

  if (!ftRows) ftRows = `<div style="text-align:center;color:var(--text-muted);font-size:13px;padding:20px 0;">No files found</div>`;

  const fileDistHtml = `
    <div class="file-dist-panel">
      <div class="panel-title">
        <i class="ri-pie-chart-2-line"></i>
        File Distribution
        <span class="panel-badge">${fileTotal} Files</span>
      </div>
      <div class="ft-list">${ftRows}</div>
    </div>
  `;

  /* ── ASSEMBLE LAYOUT ── */
  document.getElementById("dashboard-area").innerHTML = `
    <div class="main-dashboard">
      <div class="left-col">
        ${riskHtml}
        ${qualityHtml}
      </div>
      ${fileDistHtml}
    </div>
  `;
}

/* ── RENDER RESULTS ── */
function renderResults(results) {
  let html = `<div class="section-heading">Scan Results</div>`;

  if (!results.length) {
    html += `<div class="placeholder">
      <div class="placeholder-icon"><i class="ri-file-search-line"></i></div>
      <h3>No Results</h3>
      <p>No files were returned from this scan.</p>
    </div>`;
    document.getElementById("results").innerHTML = html;
    return;
  }

  results.forEach((f, i) => {
    if (f.error) {
      html += `
        <div class="file-card">
          <div class="file-header" onclick="toggle(${i})">
            <div class="file-name"><i class="ri-file-damage-line" style="color:var(--rose)"></i>${f.file}</div>
            <div class="file-meta"><span class="issue-badge has-issues">Error</span></div>
          </div>
          <div class="file-body" id="b${i}">
            <div style="color:var(--rose);font-size:13px;padding:10px 0">${f.error}</div>
          </div>
        </div>`;
      return;
    }

    const issues     = f.issues || [];
    const issueCount = issues.length;
    const score      = f.summary?.score ?? 100;
    const lk         = classifyLang(f.language);
    const cfg        = LANG_CONFIG[lk] || LANG_CONFIG.other;

    html += `
      <div class="file-card">
        <div class="file-header" onclick="toggle(${i})">
          <div class="file-name">
            <i class="ri-file-code-line"></i>
            ${f.file}
            <span class="lang-tag" style="background:${cfg.bg};color:${cfg.color}">${cfg.label}</span>
          </div>
          <div class="file-meta">
            <span class="score-chip">Score ${score}</span>
            <span class="issue-badge ${issueCount > 0 ? "has-issues" : "no-issues"}">
              ${issueCount > 0
                ? `<i class="ri-error-warning-line"></i> ${issueCount} issue${issueCount > 1 ? "s" : ""}`
                : `<i class="ri-checkbox-circle-line"></i> Clean`}
            </span>
            <i class="ri-arrow-right-s-line file-chevron" id="chev-file-${i}"></i>
          </div>
        </div>

        <div class="file-body" id="b${i}">`;

    if (!issues.length) {
      html += `<div style="padding:13px 0;color:var(--emerald);font-size:13px;display:flex;align-items:center;gap:7px;">
        <i class="ri-checkbox-circle-line"></i> No issues found — looks great!
      </div>`;
    } else {
		
		
		
      issues.forEach(issue => {
		  
  // ✅ Clean AI text
  //if (issue.type === "AI_REVIEW") {
   // issue.issue = cleanAIText(issue.issue);
if (issue.type === "AI_REVIEW") {
  let aiItems = [];

  if (Array.isArray(issue.issue)) {
    aiItems = issue.issue;
  } else if (typeof issue.issue === "string") {
    try {
      let raw = issue.issue.trim();
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        aiItems = JSON.parse(jsonMatch[0]);
      } else {
        aiItems = [{
          issue: raw,
          severity: issue.severity || "MEDIUM",
          fix: issue.fix || "Manual review needed"
        }];
      }
    } catch {
      aiItems = [{
        issue: issue.issue,
        severity: issue.severity || "MEDIUM",
        fix: issue.fix || "Manual review needed"
      }];
    }
  } else {
    aiItems = [issue];
  }

  // ✅ AI Analysis header
html += `
  <div class="issue-group" style="border:1px solid var(--border,#e2e8f0); border-radius:10px; overflow:hidden; margin-bottom:12px;">
    <div style="display:flex; align-items:center; gap:8px; padding:10px 14px; background:var(--issue-header-bg, #f8fafc); border-bottom:1px solid var(--border,#e2e8f0);">
      <i class="ri-robot-line" style="font-size:15px; color:var(--text-muted,#64748b);"></i>
      <span style="font-weight:700; font-size:14px; color:var(--text,#0f172a); letter-spacing:0.3px;">AI Analysis</span>
    </div>
`;

  // ✅ Each issue/fix pair — same look as your existing issues
  aiItems.forEach((item, index) => {
    const severity = normalizeSeverity(item.severity || "MEDIUM");
    let title = (item.issue || "").trim();
    title = title.replace(/^(HIGH|MEDIUM|LOW|CRITICAL)\s*[:\-]\s*/i, "").trim();
    title = title.replace(/\((HIGH|MEDIUM|LOW|CRITICAL)\)/i, "").trim();
    const fixText = (item.fix || "Manual review needed").trim();

    html += `
      <div class="issue issue-${severity}" style="border-radius:0; border-left:none; border-right:none; border-bottom:none; ${index > 0 ? 'border-top:1px solid var(--border,#e2e8f0);' : ''}">
        
        <div class="issue-header">
          <div class="issue-title">${title}</div>
          <div class="severity-chip severity-${severity}">${severity}</div>
        </div>

        <div class="issue-desc">
          <b>Issue:</b> ${title}
        </div>

        <div class="issue-rec">
          <i class="ri-lightbulb-line"></i>
          <b>Fix:</b> ${fixText}
        </div>

        <div class="issue-src">AI_REVIEW</div>
      </div>
    `;
  });

  html += `</div>`;
  return;
}

  // ✅ Normalize severity
  const severity = normalizeSeverity(issue.severity);

  const title = issue.rule || (issue.type === "AI_REVIEW" ? "AI Analysis" : issue.issue);
  const lineInfo = issue.line ? ` (Line ${issue.line})` : "";

  html += `
    <div class="issue issue-${severity}">
      
      <div class="issue-header">
        <div class="issue-title">
          ${title}${lineInfo}
        </div>

        <!-- ✅ ADD THIS (you were missing it) -->
        <div class="severity-chip severity-${severity}">
          ${severity}
        </div>
      </div>

      <!-- ✅ Better AI rendering -->
      <div class="issue-desc">
        ${issue.type === "AI_REVIEW"
          ? issue.issue
          : (issue.description || issue.issue)}
      </div>

      <div class="issue-rec">
        <i class="ri-lightbulb-line"></i>
        ${issue.recommendation || issue.fix}
      </div>

      <div class="issue-src">${issue.type}</div>
    </div>
  `;
});
    }

    html += `</div></div>`;
  });

  document.getElementById("results").innerHTML = html;
}

/* ── TOGGLE FILE ── */
function toggle(i) {
  const el   = document.getElementById("b" + i);
  const chev = document.getElementById("chev-file-" + i);
  const open = el.style.display === "block";
  el.style.display = open ? "none" : "block";
  if (chev) chev.classList.toggle("open", !open);
}


async function runApiScan() {
  const files = document.getElementById("apiFiles").files;
  let formData = new FormData();

  for (let f of files) formData.append("files", f);

  const res = await fetch("http://localhost:8000/api-predict", {
    method: "POST",
    body: formData
  });

  const data = await res.json();

  renderApiDashboard(data.summary);
  renderApiChart(data.results);
  renderApiResults(data.results);
}

function renderApiDashboard(summary) {
  document.getElementById("api-dashboard").innerHTML = `
    <div class="api-grid">
      <div class="api-card">Logs: ${summary.total_logs}</div>
      <div class="api-card">Avg Latency: ${summary.avg_latency}</div>
      <div class="api-card">Max Latency: ${summary.max_latency}</div>
      <div class="api-card">Error Rate: ${summary.error_rate}%</div>
    </div>
  `;
}

function renderApiChart(results) {
  const ctx = document.getElementById("latencyChart");

  new Chart(ctx, {
    type: "line",
    data: {
      labels: results.map((_, i) => i),
		datasets: [
		  {
			label: "Latency",
			data: results.map(r => r.latency),
			borderWidth: 2
		  },
		  {
			label: "Prediction",
			data: results.map(r => r.predicted || null),
			borderDash: [5,5]
		  },
		  {
			label: "Anomalies",
			data: results.map(r => r.is_anomaly ? r.latency : null),
			pointRadius: 5
		  }
		]
    }
  });
}

function renderApiResults(results) {
  let html = "<h3>API Analysis</h3>";

  results.forEach(r => {
    html += `
      <div class="api-result">
        <b>${r.source}</b> | ${r.latency}ms | ${r.status}
        <div>${r.actions.join(", ")}</div>
      </div>
    `;
  });

  document.getElementById("api-results").innerHTML = html;
}

let testResults = [];

async function runTestGen() {
  const path = document.getElementById("testPath").value;

  document.getElementById("test-results").innerHTML = "Generating tests...";

  const res = await fetch("http://localhost:8000/generate-tests", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ path })
  });

  const data = await res.json();
  testResults = data;

  renderTestResults(data);
}

function renderTestResults(data) {
  let html = `
    <table border="1" style="width:100%;margin-top:15px;">
      <tr>
        <th>File</th>
        <th>Test Cases</th>
      </tr>
  `;

  data.forEach(d => {
    html += `
      <tr>
        <td>${d.file}</td>
        <td><pre>${d.test_cases ?? d.error ?? "No output from LLM"}</pre></td>
      </tr>
    `;
  });

  html += "</table>";

  document.getElementById("test-results").innerHTML = html;
}

async function exportTestCSV() {
  const res = await fetch("http://localhost:8000/export-tests/csv", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(testResults)
  });

  downloadFile(await res.blob(), "test_cases.csv");
}

async function exportTestExcel() {
  const res = await fetch("http://localhost:8000/export-tests/excel", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(testResults)
  });

  downloadFile(await res.blob(), "test_cases.xlsx");
}

function downloadFile(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

async function loadFlow() {
  const path = document.getElementById("flowPath").value;

  if (!path) {
    alert("Enter path");
    return;
  }

  try {


  // ✅ STORE PATH (CRITICAL FIX)
  currentFlowPath = path;

  const res = await fetch("http://localhost:8000/code-flow", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path })
  });

  const data = await res.json();

  renderGraph(data);

    // 🔥 NEW: BUILD INDEX (from your project)
    document.getElementById("chunkCount").innerText = "Indexing...";
    if (document.getElementById("chunkCountBadge")) {
      document.getElementById("chunkCountBadge").classList.add("usp-chunk-badge-active");
    }

    const idxRes = await fetch("http://localhost:8000/semantic-index", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({ path })
    });

    const idxData = await idxRes.json();

    document.getElementById("chunkCount").innerText =
      idxData.chunks;
    if (document.getElementById("chunkCountBadge")) {
      document.getElementById("chunkCountBadge").classList.add("usp-chunk-badge-indexed");
    }

  } catch (err) {
    console.error(err);
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function runSemanticSearch() {
  const query = document.getElementById("semanticQuery").value;

  if (!query) {
    alert("Enter query");
    return;
  }

  document.getElementById("semanticResults").innerHTML = `
    <div class="usp-loading">
      <div class="usp-loading-spinner"></div>
      <div class="usp-loading-text">
        <span class="usp-loading-label">FRIDAY is thinking…</span>
        <span class="usp-loading-sub">Searching vector index for: <em>${escapeHtml(query)}</em></span>
      </div>
    </div>`;

  const res = await fetch("http://localhost:8000/semantic-search", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ query })
  });

  const data = await res.json();

  let html = `
    <div class="usp-results-wrap">

      <!-- AI Answer Card -->
      <div class="usp-ai-answer-card">
        <div class="usp-ai-answer-header">
          <div class="usp-ai-answer-icon"><i class="ri-robot-2-line"></i></div>
          <div>
            <div class="usp-ai-answer-title">AI Answer</div>
            <div class="usp-ai-answer-query">"${escapeHtml(query)}"</div>
          </div>
          <div class="usp-ai-answer-badge"><i class="ri-sparkling-line"></i> FRIDAY</div>
        </div>
        <div class="usp-ai-answer-body">${escapeHtml(data.explanation || "No explanation available.")}</div>
      </div>

      <!-- Code Matches -->
      <div class="usp-matches-section">
        <div class="usp-matches-header">
          <i class="ri-code-s-slash-line"></i>
          Top Code Matches
          <span class="usp-matches-count">${(data.results || []).length} chunks</span>
        </div>
        <div class="usp-matches-grid">
  `;

  (data.results || []).forEach((r, idx) => {
    const chunkNum = idx + 1;
    html += `
      <div class="usp-match-card">
        <div class="usp-match-card-header">
          <div class="usp-match-chunk-badge">#${chunkNum}</div>
          <div class="usp-match-file">
            <i class="ri-file-code-line"></i>
            <span>${escapeHtml(r.file)}</span>
          </div>
          ${r.score != null ? `<div class="usp-match-score">${Math.round(r.score * 100)}% match</div>` : ''}
        </div>
        <pre class="usp-match-code">${escapeHtml(r.code)}</pre>
      </div>
    `;
  });

  html += `
        </div>
      </div>
    </div>
  `;

  document.getElementById("semanticResults").innerHTML = html;
}

async function explainNode(node) {
  const res = await fetch("http://localhost:8000/explain", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ text: node })
  });

  const data = await res.json();
  alert(data.response);
}

async function runAdvancedAnalysis() {

  const path = document.getElementById("apiFilePath").value;
  const interval = document.getElementById("monitorInterval").value;
  lastLiveErrorCount = 0;

  if (!path) {
    alert("Enter file path");
    return;
  }

  // ✅ RESET AI PANEL
  const insightsEl = document.getElementById("ai-insights-content");
  if (insightsEl) {
    insightsEl.className = "api-insights-body api-insights-empty";
    insightsEl.innerHTML = `<div class="api-insights-empty-inner"><div class="api-insights-pulse-ring"></div><i class="ri-robot-2-line"></i><p>Run a scan to generate AI insights</p></div>`;
  }

  // STOP OLD MONITOR
  if (currentJobId) {
    await fetch(`http://localhost:8000/api-stop/${currentJobId}`, {
      method: "POST"
    });
  }

  // UI skeleton
  document.getElementById("api-dashboard").innerHTML = `
    <div class="api-metric-grid">
      <div class="api-metric-card api-metric-loading"><div class="api-skeleton-bar"></div><div class="api-skeleton-bar api-skeleton-sm"></div></div>
      <div class="api-metric-card api-metric-loading"><div class="api-skeleton-bar"></div><div class="api-skeleton-bar api-skeleton-sm"></div></div>
      <div class="api-metric-card api-metric-loading"><div class="api-skeleton-bar"></div><div class="api-skeleton-bar api-skeleton-sm"></div></div>
      <div class="api-metric-card api-metric-loading"><div class="api-skeleton-bar"></div><div class="api-skeleton-bar api-skeleton-sm"></div></div>
    </div>
  `;

  const res = await fetch("http://localhost:8000/api-analyze-advanced", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: path,
      interval: Number(interval)
    })
  });

  const data = await res.json();
  console.log("ADVANCED API:", data);

  currentJobId = data.job_id;

  renderMetricsDashboard(data.summary);
  setTimeout(() => renderCharts(data.metrics), 50);

  startLivePolling();
  pollAIResult(currentJobId);
}

function showNotification(message) {
  const div = document.createElement("div");
  div.className = "toast";
  div.innerText = message;

  document.body.appendChild(div);

  setTimeout(() => div.remove(), 4000);
}

function startLivePolling() {
  if (pollingStarted) return;   // ✅ prevent duplicates

  pollingStarted = true;

  setInterval(async () => {
    try {
      if (!currentJobId) return;

      const res = await fetch(
        `http://localhost:8000/api-live-data/${currentJobId}`
      );

      const data = await res.json();

      if (!data || !data.summary || !data.metrics) return;

      // ✅ UPDATE UI
      renderMetricsDashboard(data.summary);
      renderCharts(data.metrics);

      // 🚨 ALERT
	const currentLiveErrors = data.summary.latest_errors || 0;

	// 🔥 Trigger ONLY when new errors increase
	if (currentLiveErrors > lastLiveErrorCount) {
	  showNotification("🚨 Errors detected in new logs!");
	}

	// update tracker
	lastLiveErrorCount = currentLiveErrors;

    } catch (e) {
      console.log("Polling error", e);
    }
  }, 5000);
}
function updateLastUpdatedTime() {
  const el = document.getElementById("ai-last-updated");
  if (!el) return;

  const now = new Date();

  const timeStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  el.innerText = `Last updated: ${timeStr}`;
}
function pollAIResult(job_id) {
  let progress = 0;

  // ✅ USE SINGLE TOP PROGRESS BAR
  showTopProgress("🧠 AI Analysis Running...", "10%");

  const interval = setInterval(async () => {
    progress += Math.random() * 8;

    // ✅ UPDATE EXISTING BAR ONLY
    const bar = document.getElementById("ai-progress-bar");
    if (bar) {
      bar.style.width = Math.min(progress, 95) + "%";
    }

    const res = await fetch(`http://localhost:8000/api-ai-status/${job_id}`);
    const data = await res.json();

    if (data.status === "done") {
      clearInterval(interval);

      // ✅ COMPLETE SAME PROGRESS BAR
      const textEl = document.querySelector(".ai-progress-text");
      const barEl = document.getElementById("ai-progress-bar");

      if (textEl) textEl.innerText = "✅ AI Insights Generated";
      if (barEl) barEl.style.width = "100%";

      // ✅ RENDER AI INSIGHTS
      const el = document.getElementById("ai-insights-content");
      el.className = "api-insights-body";
      el.innerHTML = `<div class="api-insights-text" id="ai-typing"></div>`;

      const cleanText = data.result.ai_insight
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/?[^>]+(>|$)/g, "")
        .replace(/(\d+\.\s*)/g, "\n$1")
        .trim();

      const finalText = cleanText.replace(/\n+/g, "\n");

      typeWriterEffect(finalText, "ai-typing");
	  updateLastUpdatedTime();
    }

    if (progress >= 95) progress = 95;

  }, 1500);
}
function showTopProgress(text = "🧠 AI Analysis Running...", width = "60%") {
  const container = document.getElementById("api-results");

  container.innerHTML = `
    <div class="ai-progress-box">
      <div class="ai-progress-text">${text}</div>
      <div class="ai-progress-bar-bg">
        <div id="ai-progress-bar" class="ai-progress-bar" style="width:${width}"></div>
      </div>
    </div>
  `;
}


function typeWriterEffect(text, elementId) {
  const el = document.getElementById(elementId);

  let i = 0;
  el.innerHTML = "";

  function typing() {
    if (i < text.length) {
      const char = text.charAt(i);

      if (char === "\n") {
        el.innerHTML += "<br>";
      } else {
        el.innerHTML += char;
      }

      i++;
      setTimeout(typing, 12); // smooth speed
    }
  }

  typing();
}

function renderAdvancedResults(data) {
  renderMetricsDashboard(data.summary);
  renderCharts(data.metrics);


}

function renderMetricsDashboard(summary) {
  const liveError = summary.latest_errors ?? 0;

  const latencyStatus = (v) => v < 200 ? "amc-good" : v < 500 ? "amc-warn" : "amc-bad";
  const errorStatus   = (v) => v === 0 ? "amc-good" : v < 5 ? "amc-warn" : "amc-bad";
  const latencyTrend  = (v) => v < 200 ? "🟢 Healthy" : v < 500 ? "🟡 Moderate" : "🔴 High";
  const errorTrend    = (v) => v === 0 ? "🟢 No errors" : v < 5 ? "🟡 Minor errors" : "🔴 Critical";

  // Show canvas and hide empty state once we have data
  const chartEl = document.getElementById("latencyChart");
  const emptyEl = document.getElementById("api-chart-empty");
  if (chartEl) chartEl.style.display = "block";
  if (emptyEl) emptyEl.style.display = "none";

  document.getElementById("api-dashboard").innerHTML = `
    <div class="api-metric-grid">

      <div class="api-metric-card ${latencyStatus(summary.avg_latency)}">
        <div class="api-metric-icon-wrap amc-blue"><i class="ri-timer-flash-line"></i></div>
        <div class="api-metric-body">
          <div class="api-metric-label">Avg Latency</div>
          <div class="api-metric-value">${summary.avg_latency.toFixed(2)} <span class="api-metric-unit">ms</span></div>
        </div>
        <div class="api-metric-trend">${latencyTrend(summary.avg_latency)}</div>
      </div>

      <div class="api-metric-card ${latencyStatus(summary.max_latency)}">
        <div class="api-metric-icon-wrap amc-amber"><i class="ri-speed-up-line"></i></div>
        <div class="api-metric-body">
          <div class="api-metric-label">Max Latency</div>
          <div class="api-metric-value">${summary.max_latency.toFixed(2)} <span class="api-metric-unit">ms</span></div>
        </div>
        <div class="api-metric-trend">${latencyTrend(summary.max_latency)}</div>
      </div>

      <div class="api-metric-card ${errorStatus(summary.total_errors)}">
        <div class="api-metric-icon-wrap amc-rose"><i class="ri-error-warning-line"></i></div>
        <div class="api-metric-body">
          <div class="api-metric-label">Total Errors</div>
          <div class="api-metric-value">${summary.total_errors} <span class="api-metric-unit">errs</span></div>
        </div>
        <div class="api-metric-trend">${errorTrend(summary.total_errors)}</div>
      </div>

      <div class="api-metric-card ${liveError > 0 ? "amc-bad" : "amc-good"}">
        <div class="api-metric-icon-wrap amc-emerald"><i class="ri-live-line"></i></div>
        <div class="api-metric-body">
          <div class="api-metric-label">New Errors (Live)</div>
          <div class="api-metric-value">${liveError} <span class="api-metric-unit">new</span></div>
        </div>
        <div class="api-metric-trend">${liveError > 0 ? "🔴 Alert active" : "🟢 All clear"}</div>
      </div>

    </div>
  `;
}

function renderCharts(metrics) {

  // ✅ Safety check
  if (!metrics || metrics.length === 0) return;

  // ✅ Labels (timestamp → readable time)
  const labels = metrics.map(m => {
    const d = new Date(m.timestamp);
    if (isNaN(d)) return "";
    return d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  });

  // ✅ Core data
  const latency = metrics.map(m => m.latency ?? 0);
  const predicted = metrics.map(m => m.predicted ?? null);

  // ✅ Anomaly points
  const anomalies = metrics.map(m =>
    (m.anomaly === -1 || m.is_anomaly === true) ? m.latency : null
  );

  // ✅ Canvas check
  const ctx = document.getElementById("latencyChart");
  if (!ctx) return;

  // ✅ Destroy previous chart (avoid overlap)
  if (window.latencyChartInstance) {
    window.latencyChartInstance.destroy();
  }

  // ✅ Create chart
  window.latencyChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Latency",
          data: latency,
          borderColor: "#2563eb",
          backgroundColor: "rgba(37,99,235,0.1)",
          borderWidth: 3,
          tension: 0,           // 🔥 no fake curves
          pointRadius: 0
        },
        {
          label: "Prediction",
          data: predicted,
          borderColor: "#f97316",
          borderDash: [6, 6],
          borderWidth: 3,
          tension: 0,
          pointRadius: 0
        },
        {
          label: "Anomalies",
          data: anomalies,
          type: "scatter",
          backgroundColor: "#dc2626",
          borderColor: "#dc2626",
          pointRadius: 6,
          pointHoverRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: "top",
          align: "start",
          labels: {
            color: "#111",
            font: {
              size: 16,
              weight: "bold"
            },
            padding: 12,
            boxWidth: 25
          }
        },
        tooltip: {
          callbacks: {
            label: function(ctx) {
              return `${ctx.dataset.label}: ${ctx.raw} ms`;
            }
          }
        }
      },

      scales: {
        x: {
          ticks: {
            color: "#666",
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 8
          },
          grid: {
            display: false
          }
        },
        y: {
          ticks: {
            color: "#666"
          },
          grid: {
            color: "#eee"
          }
        }
      }
    }
  });
}

async function refreshAIInsights() {
  if (!currentJobId) {
    alert("Run scan first");
    return;
  }

  const el = document.getElementById("ai-insights-content");

  // 🔥 RESET TOP PROGRESS BAR (REUSE SAME)
  showTopProgress("🧠 Refreshing AI Insights...", "40%");

  el.className = "api-insights-body api-insights-loading";
  el.innerHTML = `<div class="api-insights-spinner"><div class="spinner"></div><span>Generating insights…</span></div>`;

  try {
    const res = await fetch(`http://localhost:8000/api-refresh-insights/${currentJobId}`);
    const data = await res.json();

    // ✅ COMPLETE SAME PROGRESS BAR
    const textEl = document.querySelector(".ai-progress-text");
    const barEl = document.getElementById("ai-progress-bar");

    if (textEl) textEl.innerText = "✅ AI Insights Generated";
    if (barEl) barEl.style.width = "100%";

    el.className = "api-insights-body";
    el.innerHTML = `
      <div class="api-insights-text" style="white-space:pre-wrap; line-height:1.7;">
        ${data.ai_insight}
      </div>
    `;
	
	updateLastUpdatedTime();

  } catch {
    el.innerHTML = "Failed to load insights";
  }
}

// 🔥 AI PANEL — now inline in the unified panel, this is a no-op
function createAIPanel() {
  // Panel is already in the DOM as part of the unified code+AI block
}
function renderGraph(graphData) {

  console.log("GRAPH:", graphData);
  
   window.debugGraph = graphData;

  console.log("GRAPH FULL:", graphData);
  console.log("GRAPH NODES:", graphData.nodes);

  const oldCy = document.getElementById("cy");

  if (!oldCy) {
    console.error("❌ #cy not found");
    return;
  }

  const parent = oldCy.parentNode;
  oldCy.remove();

  const container = document.createElement("div");
  container.id = "cy";
  container.style.width = "100%";
  container.style.height = "600px";

  parent.appendChild(container);

  // =========================
  // 🔥 NODES (SMART COLORING)
  // =========================
  const nodes = graphData.nodes.map(n => {

    const id = sanitizeId(n.data.id);
    const name = n.data.id.toLowerCase();

    let color = "#6366f1"; // default

    if (name.includes("controller") || name.includes("view") || name.includes("ui")) {
      color = "#3b82f6"; // UI
    }
    else if (name.includes("api") || name.includes("route") || name.includes("endpoint")) {
      color = "#ef4444"; // API
    }
    else if (name.includes("db") || name.includes("model") || name.includes("repo")) {
      color = "#10b981"; // DB
    }
    else if (name.includes("test")) {
      color = "#f59e0b"; // TEST
    }

    return {
      data: {
        id: id,
        label: n.data.id,
		file: n.data.file || n.data.path || null  
      },
      style: {
        "background-color": color
      }
    };
  });

  // =========================
  // 🔥 EDGES
  // =========================
  const edges = graphData.edges.map(e => ({
    data: {
      source: sanitizeId(e.data.source),
      target: sanitizeId(e.data.target)
    }
  }));

  // =========================
  // 🔥 CYTOSCAPE INIT
  // =========================
  cyInstance = cytoscape({
    container: container,
    elements: [...nodes, ...edges],

    style: [
      {
        selector: "node",
        style: {
          "label": "data(label)",
          "color": "#000",
          "font-size": "10px",
          "text-wrap": "wrap",
          "text-max-width": 100,
          "text-valign": "center",
          "text-halign": "center"
        }
      },
      {
        selector: "edge",
        style: {
          "width": 1,
          "line-color": "#ccc",
          "target-arrow-shape": "triangle",
          "target-arrow-color": "#ccc"
        }
      },
	  {
  selector: ".highlight",
  style: {
    "background-color": "#FF6200",
    "line-color": "#FF6200",
    "target-arrow-color": "#FF6200",
    "z-index": 9999
  }
},
{
  selector: ".dim",
  style: {
    "opacity": 0.4
  }
},

      // 🔥 SELECTED NODE
{
  selector: '.highlighted',
  style: {
    'background-color': '#facc15',
    'border-width': 4,
    'border-color': '#000',
    'width': 30,
    'height': 30
  }
},
{
  selector: '.downstream',
  style: {
    "background-color": "#ef4444",
    "line-color": "#ef4444",
    "target-arrow-color": "#ef4444",
    "width": 3
  }
},
{
  selector: ".dim",
  style: {
    "opacity": 0.4
  }
},
{
  selector: ".focus",
  style: {
    "background-color": "#FFD700",
    "border-width": 3,
    "border-color": "#000",
    "z-index": 9999
  }
},
{
  selector: '.upstream',
  style: {
    "background-color": "#22c55e",
    "line-color": "#22c55e",
    "target-arrow-color": "#22c55e",
    "width": 3
  }
}
    ],

    layout: {
      name: "cose",
      animate: true,
      idealEdgeLength: 120,
      nodeRepulsion: 400000
    }
  });

  // =========================
  // 🔥 CLICK HANDLER (IMPACT)
  // =========================
cyInstance.on('tap', 'node', async function (evt) {

const node = evt.target;
const funcName = node.id();

// 🔥 CREATE AI PANEL
createAIPanel();

const aiContent = document.getElementById("aiContent");
renderAIExplanation(aiContent, "🤖 Thinking...");

// =========================
// 🔗 BREADCRUMB LOGIC
// =========================
function buildBreadcrumb(n) {
  const path = [];
  let current = n;

  const visited = new Set();

  while (current) {
    if (visited.has(current.id())) break;
    visited.add(current.id());

    path.unshift(current.id());

    const parentEdge = current.incomers("edge")[0];
    if (!parentEdge) break;

    current = parentEdge.source();
  }

  return path.join(" → ");
}

const breadcrumbEl = document.getElementById("breadcrumb");
if (breadcrumbEl) {
  const parts = buildBreadcrumb(node).split(" → ");
  breadcrumbEl.innerHTML = `<span class="bc-label">Flow</span>` +
    parts.map((p, i) =>
      `<span class="bc-sep">›</span><span class="bc-node">${p}</span>`
    ).join('');
}



// =========================
// 🔥 GRAPH TRACE (NEW)
// =========================

// RESET
cyInstance.nodes().removeClass("focus upstream downstream dim");
cyInstance.edges().removeClass("upstream downstream dim");

// DIM ALL
cyInstance.nodes().addClass("dim");
cyInstance.edges().addClass("dim");

// FOCUS NODE
node.removeClass("dim").addClass("focus");

// 🔴 DOWNSTREAM
const visitedDown = new Set();

function traverseDown(n) {
  n.outgoers("edge").forEach(edge => {
    edge.removeClass("dim").addClass("downstream");

    const tgt = edge.target();

    if (!visitedDown.has(tgt.id())) {
      visitedDown.add(tgt.id());
      tgt.removeClass("dim").addClass("downstream");
      traverseDown(tgt);
    }
  });
}

//traverseDown(node);

// =========================
// 🎬 ANIMATED DOWNSTREAM
// =========================
let delay = 0;

function animateDown(n) {
  n.outgoers("edge").forEach(edge => {
    const tgt = edge.target();

    setTimeout(() => {
      edge.removeClass("dim").addClass("downstream");
      tgt.removeClass("dim").addClass("downstream");
    }, delay);

    delay += 200;

    animateDown(tgt);
  });
}

animateDown(node);

// 🟢 UPSTREAM
const visitedUp = new Set();

function traverseUp(n) {
  n.incomers("edge").forEach(edge => {
    edge.removeClass("dim").addClass("upstream");

    const src = edge.source();

    if (!visitedUp.has(src.id())) {
      visitedUp.add(src.id());
      src.removeClass("dim").addClass("upstream");
      traverseUp(src);
    }
  });
}

//traverseUp(node);

// =========================
// 🎬 ANIMATED UPSTREAM
// =========================
let delayUp = 0;

function animateUp(n) {
  n.incomers("edge").forEach(edge => {
    const src = edge.source();

    setTimeout(() => {
      edge.removeClass("dim").addClass("upstream");
      src.removeClass("dim").addClass("upstream");
    }, delayUp);

    delayUp += 200;

    animateUp(src);
  });
}

animateUp(node);

// CENTER (no zoom break)
cyInstance.animate({
  center: { eles: node },
  duration: 300
});

// =========================
// 🔥 CODE VIEW (EXISTING)
// =========================

console.log("CLICKED:", funcName);
console.log("PATH:", currentFlowPath);

const panel = document.getElementById("codePanel");
const content = document.getElementById("codeContent");

panel.style.display = "flex";
content.innerText = "Loading code...";

try {

  const res = await fetch(
    `http://localhost:8000/get-code?query=${funcName}&path=${encodeURIComponent(currentFlowPath)}`
  );

  const data = await res.json();

  console.log("CODE RESPONSE:", data);

  if (data.code) {
    content.innerText = data.code;
  // 🔥 AI EXPLANATION — streaming with progress bar
  try {
    const aiContent     = document.getElementById("aiContent");
    const progressWrap  = document.getElementById("aiProgressWrap");
    const progressFill  = document.getElementById("aiProgressFill");
    const progressLabel = document.getElementById("aiProgressLabel");

    // Reset + show progress
    renderAIExplanation(aiContent, "");
    if (progressWrap)  progressWrap.style.display  = "flex";
    if (progressFill)  progressFill.style.width     = "0%";
    if (progressLabel) progressLabel.textContent    = "Connecting to AI…";

    // Animate indeterminate progress
    let fakeProgress = 0;
    const progressLabels = ["Connecting to AI…", "Parsing code…", "Reasoning…", "Generating explanation…", "Almost there…"];
    let labelIdx = 0;
    const progressTimer = setInterval(() => {
      fakeProgress = Math.min(fakeProgress + Math.random() * 8, 90);
      if (progressFill) progressFill.style.width = fakeProgress + "%";
      if (progressFill) progressFill.style.transition = "width 0.4s ease";
      labelIdx = Math.floor(fakeProgress / 22);
      if (progressLabel) progressLabel.textContent = progressLabels[Math.min(labelIdx, progressLabels.length - 1)];
    }, 350);

    let streamedText = "";
    let streamSuccess = false;

    try {
      // Try streaming endpoint first
      const aiRes = await fetch("http://localhost:8000/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ function: funcName, code: (data.code || "").substring(0, 1500) })
      });

      if (aiRes.ok && aiRes.body) {
        const reader = aiRes.body.getReader();
        const decoder = new TextDecoder();
        streamSuccess = true;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          // Handle SSE format: "data: <text>\n\n"
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const piece = line.slice(6);
              if (piece === "[DONE]") break;
              streamedText += piece;
              renderAIExplanation(aiContent, streamedText);
            } else if (!line.startsWith("data:") && line.trim()) {
              // Plain text streaming (non-SSE)
              streamedText += line;
              renderAIExplanation(aiContent, streamedText);
            }
          }
        }
      }
    } catch (_) {
      // streaming endpoint not available, fall through
    }

    // Fallback: regular JSON endpoint
    if (!streamSuccess || !streamedText) {
      const aiRes2 = await fetch("http://localhost:8000/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ function: funcName, code: (data.code || "").substring(0, 1500) })
      });
      const aiData = await aiRes2.json();
      renderAIExplanation(aiContent, aiData.explanation || "No explanation available.");
    }

    // Complete progress bar
    clearInterval(progressTimer);
    if (progressFill) { progressFill.style.width = "100%"; progressFill.style.transition = "width 0.3s ease"; }
    if (progressLabel) progressLabel.textContent = "Done ✓";
    setTimeout(() => { if (progressWrap) progressWrap.style.display = "none"; }, 900);

  } catch (err) {
    const progressWrap = document.getElementById("aiProgressWrap");
    if (progressWrap) progressWrap.style.display = "none";
    renderAIExplanation(document.getElementById("aiContent"), "❌ AI explanation failed.");
  }
  } else {
    content.innerText = "❌ " + (data.error || "No code found");
  }

} catch (err) {
  console.error(err);
  content.innerText = "❌ Failed to fetch code";
}
});


cyInstance.on('tap', 'node', async function (evt) {

  // ... your existing logic (trace + code fetch)

});   // 👈 NODE CLICK HANDLER ENDS HERE


// =========================
// 🔥 ADD THIS BELOW (STEP 2)
// =========================
cyInstance.on('tap', function (evt) {

  if (evt.target === cyInstance) {

    cyInstance.nodes().removeClass("focus upstream downstream dim highlight");
    cyInstance.edges().removeClass("upstream downstream dim highlight");

    const panel = document.getElementById("codePanel");
    if (panel) panel.style.display = "none";
  }
});


// ✅ 🔥 ADD SEARCH LOGIC HERE (PASTE BELOW)

const searchInput = document.getElementById("nodeSearch");

if (searchInput) {
  searchInput.addEventListener("input", function () {

    const query = this.value.toLowerCase();

    // RESET
    cyInstance.nodes().removeClass("highlight dim");
    cyInstance.edges().removeClass("highlight dim");

    if (!query) return;

    const matched = cyInstance.nodes().filter(n =>
      n.data("label").toLowerCase().includes(query)
    );

    // DIM EVERYTHING
    cyInstance.nodes().addClass("dim");
    cyInstance.edges().addClass("dim");

    // HIGHLIGHT MATCH
    matched.removeClass("dim").addClass("highlight");

    // SHOW CONNECTED GRAPH
    matched.connectedEdges().removeClass("dim").addClass("highlight");
    matched.connectedEdges().connectedNodes().removeClass("dim");

    // AUTO FOCUS
    if (matched.length > 0) {
      cyInstance.animate({
        fit: { eles: matched, padding: 100 },
        duration: 500
      });
    }
  });
}
  // =========================
  // 🔥 CYCLE DETECTION
  // =========================
  function detectCycles(cy) {

    const visited = new Set();
    const stack = new Set();
    const cycles = [];

    function dfs(node, path = []) {

      if (stack.has(node.id())) {
        cycles.push([...path, node.id()]);
        return;
      }

      if (visited.has(node.id())) return;

      visited.add(node.id());
      stack.add(node.id());

      node.outgoers('node').forEach(n => {
        dfs(n, [...path, node.id()]);
      });

      stack.delete(node.id());
    }

    cy.nodes().forEach(n => dfs(n));

    return cycles;
  }

  const cycles = detectCycles(cyInstance);

  cycles.forEach(cycle => {
    cycle.forEach(id => {
      cyInstance.getElementById(id).addClass('downstream'); // mark loops
    });
  });

  console.log("Cycles:", cycles);

  // =========================
  // 🔥 METRICS PANEL
  // =========================
  function computeMetrics(data) {

    const nodes = data.nodes.length;
    const edges = data.edges.length;

    const degree = {};

    data.edges.forEach(e => {
      degree[e.data.source] = (degree[e.data.source] || 0) + 1;
      degree[e.data.target] = (degree[e.data.target] || 0) + 1;
    });

    let mostConnected = null;
    let max = 0;

    for (let key in degree) {
      if (degree[key] > max) {
        max = degree[key];
        mostConnected = key;
      }
    }

    const deadNodes = data.nodes.filter(n => !degree[n.data.id]).length;

    return { nodes, edges, mostConnected, deadNodes };
  }

  const metrics = computeMetrics(graphData);

  const panel = document.getElementById("metricsPanel");

  if (panel) {
    const mgNodes = document.getElementById("mg-nodes");
    const mgEdges = document.getElementById("mg-edges");
    const mgHub   = document.getElementById("mg-hub");
    const mgHubSub= document.getElementById("mg-hub-sub");
    const mgDead  = document.getElementById("mg-dead");
    if (mgNodes) {
      if (mgNodes) mgNodes.textContent = metrics.nodes;
      if (mgEdges) mgEdges.textContent = metrics.edges;
      if (mgHub)   mgHub.textContent   = metrics.mostConnected || "N/A";
      if (mgDead)  mgDead.textContent  = metrics.deadNodes;
    } else {
panel.innerHTML = `
<div class="ug-metrics-grid">
  <div class="ug-metric-card mc-nodes">
    <div class="ug-metric-icon"><i class="ri-node-tree"></i></div>
    <div class="ug-metric-label">Total Nodes</div>
    <div class="ug-metric-val">${metrics.nodes}</div>
    <div class="ug-metric-sub">functions / classes</div>
  </div>
  <div class="ug-metric-card mc-edges">
    <div class="ug-metric-icon"><i class="ri-arrow-right-up-line"></i></div>
    <div class="ug-metric-label">Total Edges</div>
    <div class="ug-metric-val">${metrics.edges}</div>
    <div class="ug-metric-sub">call dependencies</div>
  </div>
  <div class="ug-metric-card mc-hub">
    <div class="ug-metric-icon"><i class="ri-focus-3-line"></i></div>
    <div class="ug-metric-label">Hub Node</div>
    <div class="ug-metric-val" style="font-size:16px;margin-top:4px;">${metrics.mostConnected || "N/A"}</div>
    <div class="ug-metric-sub">most connected</div>
  </div>
  <div class="ug-metric-card mc-dead">
    <div class="ug-metric-icon"><i class="ri-skull-line"></i></div>
    <div class="ug-metric-label">Dead Nodes</div>
    <div class="ug-metric-val">${metrics.deadNodes}</div>
    <div class="ug-metric-sub">no connections</div>
  </div>
</div>
`;
    }
  }

  console.log("✅ GRAPH RENDERED");
}

function updateGraphMetrics() {
  if (!cyInstance) return;

  const nodes = cyInstance.nodes();
  const edges = cyInstance.edges();

  const totalNodes = nodes.length;
  const totalEdges = edges.length;

  let maxNode = "N/A";
  let maxDegree = 0;

  nodes.forEach(n => {
    const deg = n.connectedEdges().length;
    if (deg > maxDegree) {
      maxDegree = deg;
      maxNode = n.data("label");
    }
  });

  const deadNodes = nodes.filter(n => n.connectedEdges().length === 0).length;

  const panel = document.getElementById("metricsPanel");

  if (!panel) return;

  // Update premium metric cards if they exist
  const mgNodes = document.getElementById("mg-nodes");
  const mgEdges = document.getElementById("mg-edges");
  const mgHub   = document.getElementById("mg-hub");
  const mgHubSub= document.getElementById("mg-hub-sub");
  const mgDead  = document.getElementById("mg-dead");
  if (mgNodes) mgNodes.textContent = totalNodes;
  if (mgEdges) mgEdges.textContent = totalEdges;
  if (mgHub)   mgHub.textContent   = maxNode;
  if (mgHubSub)mgHubSub.textContent= `${maxDegree} connections`;
  if (mgDead)  mgDead.textContent  = deadNodes;

  // Fallback inline panel update
  if (!mgNodes) {
    panel.innerHTML = `
      <div class="ug-metrics-grid">
        <div class="ug-metric-card mc-nodes">
          <div class="ug-metric-icon"><i class="ri-node-tree"></i></div>
          <div class="ug-metric-label">Total Nodes</div>
          <div class="ug-metric-val">${totalNodes}</div>
          <div class="ug-metric-sub">functions / classes</div>
        </div>
        <div class="ug-metric-card mc-edges">
          <div class="ug-metric-icon"><i class="ri-arrow-right-up-line"></i></div>
          <div class="ug-metric-label">Total Edges</div>
          <div class="ug-metric-val">${totalEdges}</div>
          <div class="ug-metric-sub">call dependencies</div>
        </div>
        <div class="ug-metric-card mc-hub">
          <div class="ug-metric-icon"><i class="ri-focus-3-line"></i></div>
          <div class="ug-metric-label">Hub Node</div>
          <div class="ug-metric-val" style="font-size:16px;margin-top:4px;">${maxNode}</div>
          <div class="ug-metric-sub">${maxDegree} connections</div>
        </div>
        <div class="ug-metric-card mc-dead">
          <div class="ug-metric-icon"><i class="ri-skull-line"></i></div>
          <div class="ug-metric-label">Dead Nodes</div>
          <div class="ug-metric-val">${deadNodes}</div>
          <div class="ug-metric-sub">no connections</div>
        </div>
      </div>
    `;
  }
}

document.addEventListener("input", function(e){

  if (e.target.id !== "nodeSearch") return;
  if (!cyInstance) return;

  const value = e.target.value.toLowerCase();

  cyInstance.elements().removeClass('highlighted');

  cyInstance.nodes().forEach(n => {
    if (n.data('label').toLowerCase().includes(value)) {

      n.addClass('highlighted');

cyInstance.center(node);

    }
  });

});
function searchNode(value) {

  if (!cyInstance) return;

  const node = cyInstance.nodes().filter(n =>
    n.data('label').toLowerCase().includes(value.toLowerCase())
  );

  cyInstance.elements().removeClass('highlighted');

  if (node.length > 0) {

    node.addClass('highlighted');

    cyInstance.animate({
      fit: {
        eles: node,
        padding: 100
      },
      duration: 500
    });
  }
}

/* ── INIT ── */
//window.onload = () => loadTab("review");

window.runAdvancedAnalysis = runAdvancedAnalysis;
window.loadTab = loadTab;
window.loadFlow = loadFlow;
window.renderGraph = renderGraph;
