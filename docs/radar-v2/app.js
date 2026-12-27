(function () {
  "use strict";

  const DATA = window.RADAR_V2_DATA;
  if (!DATA || !Array.isArray(DATA.participants)) {
    console.error("Capability Radar dataset missing.");
    return;
  }

  const SERIES_COLORS = [
    { stroke: "#a13e22", fill: "rgba(161, 62, 34, 0.16)", name: "terracotta" },
    { stroke: "#1f6075", fill: "rgba(31, 96, 117, 0.16)", name: "slate" },
    { stroke: "#3a6b35", fill: "rgba(58, 107, 53, 0.16)", name: "sage" },
    { stroke: "#7a4458", fill: "rgba(122, 68, 88, 0.16)", name: "maroon" },
    { stroke: "#9a6316", fill: "rgba(154, 99, 22, 0.16)", name: "ochre" },
  ];
  const MAX_SQUAD = 5;

  const ANGLES_DEG = [-67.5, -22.5, 22.5, 67.5, 112.5, 157.5, -157.5, -112.5];

  const SVG_SHORT_EN = {
    perf: "Perf",
    hw_sys: "HW & Sys",
    algo_num: "Algo/Math",
    resilience: "Resilience",
    independence: "Originality",
    efficiency: "Efficiency",
    redteam: "Red-Team",
    harness: "Harness",
  };

  const CONTESTANT_PRESETS = [
    {
      id: "top4",
      label: "Top 4 Hall of Fame",
      subtitle: "Fastest 4 ranked solvers (10.78–14.68 ms) — click any handle chip to focus its polygon",
      handles: ["wylited", "Benson-mk", "Tyrcnex", "nooobkevin"],
    },
    {
      id: "dream5",
      label: "Sample 5-Seat Squad",
      subtitle: "Realistic cross-tier ASC27 squad spanning all 5 roles: Frontier CUDA, Efficiency Sniper, Numerics Oracle, Rising CUDA & PyTorch Pipeline",
      handles: ["Benson-mk", "ngantszhang1008mc-create", "wuallen57730", "mapsilon", "warmaster726"],
    },
    {
      id: "efficiency",
      label: "Efficiency Snipers",
      subtitle: "High speedup per GPU-minute — disciplined cluster teammates across CUDA tiers",
      handles: ["ngantszhang1008mc-create", "huangjerry114514", "Benson-mk", "berkinarisoy"],
    },
    {
      id: "leap_vs_plateau",
      label: "CUDA vs PyTorch Tiers",
      subtitle: "Frontier CUDA (<17 ms) vs mid-tier NVRTC (96 ms) vs PyTorch plateau (~516 ms)",
      handles: ["wylited", "berkinarisoy", "mapsilon", "cuong123-tech"],
    },
  ];

  const byId = new Map(DATA.participants.map((p) => [p.id, p]));

  const state = {
    selectedIds: ["wylited", "Benson-mk", "Tyrcnex", "nooobkevin"],
    focusedId: "wylited",
    activePresetId: "top4",
    showHull: true,
    squadNotice: "",
    filter: "all",
    search: "",
    sortKey: "rank",
    sortDir: "asc",
    pinnedAxis: null,
    menuOpen: false,
  };

  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtMs(ms) {
    if (ms == null) return "—";
    if (ms >= 1000) return `${ms.toLocaleString("en-US", { maximumFractionDigits: 1 })} ms`;
    return `${ms.toFixed(2)} ms`;
  }

  function fmtWrel(val) {
    if (val == null) return "";
    if (val === 0) return "0";
    if (val < 1e-3) return val.toExponential(2);
    return val.toFixed(3);
  }

  function getColorForId(id) {
    const idx = state.selectedIds.indexOf(id);
    return idx >= 0 ? SERIES_COLORS[idx % SERIES_COLORS.length] : null;
  }

  function getSelectedParticipants() {
    return state.selectedIds.map((id) => byId.get(id)).filter(Boolean);
  }

  function getRoleFit(p) {
    const pub = p.public_fields;
    const sc = pub.scores_v2;
    if (pub.status !== "passed") {
      return { label: "Cluster Explorer", cls: "" };
    }
    if (pub.category === "pytorch_plateau" || (pub.median_ms != null && pub.median_ms > 200)) {
      return { label: "Framework & Pipeline", cls: "" };
    }
    if (sc.efficiency >= 8.2 && sc.efficiency >= sc.harness) {
      return { label: "Cluster & Efficiency", cls: "agentic" };
    }
    if (sc.harness >= 8.2 && sc.redteam >= 8.0 && pub.agentic_avg >= pub.tech_avg - 0.5) {
      return { label: "Harness & Red-Team", cls: "agentic" };
    }
    if (sc.perf >= 8.2 && sc.hw_sys >= 8.2) {
      return { label: "Kernel & GPU Lead", cls: "hpc" };
    }
    if (sc.algo_num >= 7.0 && sc.resilience >= 7.0) {
      return { label: "Algo & Numerics", cls: "hpc" };
    }
    if (pub.tech_avg >= 6.0 && pub.agentic_avg >= 5.5) {
      return { label: "Balanced CUDA", cls: "balanced" };
    }
    return { label: "Systems Builder", cls: "balanced" };
  }

  function getAchievementTitles(p) {
    const pub = p.public_fields;
    const sc = pub.scores_v2;
    const tel = pub.cluster_telemetry;
    const titles = [];
    const seen = new Set();

    const add = (icon, en, zh, tier, reason) => {
      if (seen.has(en)) return;
      seen.add(en);
      titles.push({ icon, en, zh, tier, reason });
    };

    // Lead prestige & distinct playstyle titles first so the Hall of Fame stays varied
    if (pub.rank === 1) {
      add("👑", "4,000× Speed Demon", "極速榜首", "crown", `Rank #1 overall at ${fmtMs(pub.median_ms)} (${Math.round(pub.speedup_vs_cpu).toLocaleString()}× vs CPU)`);
    } else if (pub.avg_v2 >= 8.5 && pub.tech_avg >= 8.5 && pub.agentic_avg >= 8.0) {
      add("🌟", "Hexagon Ace", "六邊形戰士", "mythic", `Balanced elite across all 8 axes (${pub.avg_v2.toFixed(2)} avg · HPC ${pub.tech_avg.toFixed(1)} · Agentic ${pub.agentic_avg.toFixed(1)})`);
    } else if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 15) {
      add("⚡", "Sub-15ms Titan", "破壁先鋒", "signature", `Sub-15 ms frontier CUDA solver (${fmtMs(pub.median_ms)})`);
    } else if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 60 && tel.jobs_tot <= 35) {
      add("🎯", "One-Shot Sniper", "一擊狙擊手", "tactical", `${fmtMs(pub.median_ms)} achieved in only ${tel.jobs_tot} Slurm jobs (${tel.gpu_min} GPU-min)`);
    } else if (pub.status === "passed" && sc.redteam >= 9.0 && pub.median_ms != null && pub.median_ms < 100) {
      add("🛡️", "Iron Oracle", "紅隊守門員", "rare", `Red-Team Rigor ${sc.redteam.toFixed(1)}/10 with ${fmtMs(pub.median_ms)} custom CUDA`);
    } else if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 30) {
      add("🔥", "Rising CUDA Ace", "新星鑄核師", "signature", `Sub-30 ms custom CUDA kernel (${fmtMs(pub.median_ms)})`);
    } else if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 100 && tel.jobs_tot >= 20 && tel.short60_pct >= 95) {
      add("⏱️", "Flash Runner", "閃電短跑手", "tactical", `${tel.short60_pct}% of ${tel.jobs_tot} Slurm jobs finished under 60s (${fmtMs(pub.median_ms)})`);
    } else if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 100) {
      add("⚙️", "Kernel Smith", "核心鑄造師", "signature", `Sub-100 ms custom GPU solver (${fmtMs(pub.median_ms)})`);
    } else if (pub.status === "passed" && pub.stack === "PyTorch CUDA" && pub.median_ms != null && pub.median_ms < 400) {
      add("🚀", "Plateau Breaker", "框架破壁手", "tactical", `Broke below the ~540 ms PyTorch shelf at ${fmtMs(pub.median_ms)}`);
    } else if (pub.status === "passed" && pub.stack === "PyTorch CUDA" && pub.median_ms != null && pub.median_ms <= 520) {
      add("🏁", "Plateau Leader", "平台領跑者", "tactical", `Fastest PyTorch plateau entry at ${fmtMs(pub.median_ms)} (${pub.code_lines} LOC)`);
    } else if (pub.status === "passed" && pub.stack === "PyTorch CUDA" && tel.jobs_tot <= 2) {
      add("⚡", "Two-Shot Finisher", "兩發通關", "craft", `Verified ${fmtMs(pub.median_ms)} GPU solution in only ${tel.jobs_tot} Slurm jobs`);
    } else if (pub.status === "passed" && pub.stack === "PyTorch CUDA" && pub.code_lines > 0 && pub.code_lines <= 45) {
      add("✂️", "Code Golfer", "極簡代碼俠", "craft", `Verified ${fmtMs(pub.median_ms)} GPU solver in just ${pub.code_lines} lines of code`);
    } else if (pub.status === "passed" && pub.stack === "PyTorch CUDA") {
      add("🧩", "PyTorch Striker", "張量快打手", "tactical", `Verified GPU PyTorch port at ${fmtMs(pub.median_ms)} (${pub.code_lines} LOC)`);
    } else if (pub.status === "passed" && pub.stack === "CUDA sm_70") {
      add("🔧", "CUDA Pioneer", "CUDA 初探者", "signature", `Verified custom CUDA submission (${pub.code_lines} LOC)`);
    } else if (pub.status === "passed") {
      add("🧭", "Baseline Finisher", "通關先遣隊", "craft", `Verified passing submission (${pub.stack || "CPU"} · ${fmtMs(pub.median_ms)})`);
    }

    // Secondary collectible achievement badges (shown on the player's card)
    if (pub.status === "passed" && pub.median_ms != null && pub.median_ms < 60 && tel.jobs_tot <= 35) {
      add("🎯", "One-Shot Sniper", "一擊狙擊手", "tactical", `${fmtMs(pub.median_ms)} achieved in only ${tel.jobs_tot} Slurm jobs (${tel.gpu_min} GPU-min)`);
    }
    if (sc.efficiency >= 9.2) {
      add("💎", "Zero-Waste Tactician", "省算力之神", "craft", `Efficiency ${sc.efficiency.toFixed(1)}/10 — elite speedup per GPU-minute`);
    }
    if (tel.jobs_tot >= 500 || tel.ssh_tot >= 1000) {
      add("🛰️", "Swarm Commander", "蜂群指揮官", "tactical", `High-tempo automation loop: ${tel.jobs_tot.toLocaleString()} jobs & ${tel.ssh_tot.toLocaleString()} SSH calls`);
    }
    if (sc.redteam >= 9.0) {
      add("🛡️", "Iron Oracle", "紅隊守門員", "rare", `Red-Team Rigor ${sc.redteam.toFixed(1)}/10 — deep adversarial verification`);
    }
    if (pub.code_lines >= 10000) {
      add("📜", "10K-Line Architect", "萬行架構師", "signature", `${pub.code_lines.toLocaleString()} lines of custom GPU/CUDA code`);
    }
    if (sc.resilience >= 7.2) {
      add("📐", "Precision Guardian", "精度守衛", "craft", `Resilience ${sc.resilience.toFixed(1)}/10 — tightest numerical margin`);
    }
    if (sc.independence >= 9.0 && titles.length < 4) {
      add("🧠", "Solo Crafter", "獨立原創派", "rare", `Independence ${sc.independence.toFixed(1)}/10 — original architecture`);
    }
    if (tel.jobs_tot >= 10 && tel.short60_pct >= 85 && titles.length < 4) {
      add("⏱️", "Flash Citizen", "閃電短跑手", "tactical", `${tel.short60_pct}% of ${tel.jobs_tot} Slurm jobs finished under 60s`);
    }
    if (pub.status === "passed" && pub.code_lines > 0 && pub.code_lines <= 65 && pub.median_ms != null && pub.median_ms < 600 && titles.length < 3) {
      add("✂️", "Code Golfer", "極簡代碼俠", "craft", `Clean verified GPU solver in just ${pub.code_lines} lines of code`);
    }

    // Encouraging badges for unranked / exploring contestants
    if (pub.status === "failed") {
      const note = pub.prev_best_ms ? `Previously passed at ${fmtMs(pub.prev_best_ms)} — ready to patch & climb back` : "Submitted PR — debugging for next passing run";
      add("🔧", "Comeback Contender", "蓄力返場中", "signature", note);
    } else if (pub.status === "no_pr" && tel.jobs_tot > 0) {
      add("⚡", "Cluster Warmup", "上機熱身中", "tactical", `Active on GPU nodes (${tel.jobs_tot} jobs · ${tel.ssh_tot} SSH) — PR incoming`);
    } else if (pub.status !== "passed") {
      add("🌱", "New Challenger", "新晉挑戰者", "craft", "Account registered — submit a PR to unlock your full 8-axis card");
    }

    return titles.slice(0, 4);
  }

  function getOrderedSeries(selected) {
    const withMeta = selected.map((p, idx) => ({
      p,
      col: SERIES_COLORS[idx % SERIES_COLORS.length],
      isFocused: p.id === state.focusedId,
    }));
    // Draw focused player on top; if none in selection matches focusedId, treat first selected as visual focus
    if (withMeta.length > 0 && !withMeta.some((m) => m.isFocused)) {
      withMeta[0].isFocused = true;
    }
    withMeta.sort((a, b) => Number(a.isFocused) - Number(b.isFocused));
    return withMeta;
  }

  // ---------- KPI Strip ----------
  function computeSquadCoverage(handles) {
    const members = handles.map((id) => byId.get(id)).filter(Boolean);
    if (members.length === 0) return 0;
    const sum = DATA.axes.reduce((acc, ax) => {
      const best = Math.max(...members.map((p) => Number(p.public_fields.scores_v2[ax.key] || 0)));
      return acc + best;
    }, 0);
    return sum / DATA.axes.length;
  }

  function renderKpis() {
    const s = DATA.summary_stats;
    const fastest = DATA.participants.find((p) => p.public_fields.rank === 1);
    const fastestMs = fastest ? fastest.public_fields.median_ms : 10.78;
    const fastestX = fastest ? fastest.public_fields.speedup_vs_cpu : 4109;
    const sub100 = DATA.participants.filter(
      (p) => p.public_fields.status === "passed" && p.public_fields.median_ms != null && p.public_fields.median_ms < 100
    ).length;
    const otherRanked = Math.max(0, s.passing_latest - sub100);
    const samplePreset = CONTESTANT_PRESETS.find((pr) => pr.id === "dream5");
    const sampleCov = samplePreset ? computeSquadCoverage(samplePreset.handles) : 0;
    const heroSummary = $("hero-pr-summary");
    if (heroSummary) {
      heroSummary.textContent = `${s.open_prs} submitted PRs (${s.total_registered} registered)`;
    }
    $("kpi-strip").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-val accent-emerald">${fastestMs.toFixed(2)} ms Fastest</div>
        <div class="kpi-lbl">${fastestX.toLocaleString("en-US", { maximumFractionDigits: 0 })}× vs 44.3 s CPU on V100</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val accent-cyan">${s.passing_latest} Ranked Solvers</div>
        <div class="kpi-lbl">${s.open_prs} PRs submitted · ${s.total_registered} registered</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val accent-coral">${sub100} Sub-100 ms CUDA</div>
        <div class="kpi-lbl">Custom kernels · ${otherRanked} PyTorch &amp; baseline</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-val accent-amber">${sampleCov.toFixed(2)} / 10 Sample Squad</div>
        <div class="kpi-lbl">Cross-tier 5-role hull · test up to 5 seats</div>
      </div>
    `;
    $("footer-meta").textContent = `Updated ${DATA.source_generated_at_utc.slice(0, 10)} · ${s.open_prs} PRs (${s.total_registered} registered)`;
  }

  // ---------- Presets & Overlay Chips ----------
  function renderPresets() {
    const bar = $("preset-bar");
    bar.innerHTML = CONTESTANT_PRESETS.map(
      (preset) => `
        <button type="button" class="preset-btn ${state.activePresetId === preset.id ? "active" : ""}" data-preset="${esc(preset.id)}" title="${esc(preset.label)}">
          ${esc(preset.label)}
        </button>`
    ).join("");

    const active = CONTESTANT_PRESETS.find((p) => p.id === state.activePresetId);
    const capEl = $("preset-caption");
    if (state.squadNotice) {
      capEl.innerHTML = `<span class="squad-notice">${esc(state.squadNotice)}</span>`;
    } else {
      capEl.textContent = active
        ? active.subtitle
        : `Custom squad — click any handle chip to focus its filled polygon, or add/remove from the 龍虎榜 below (max ${MAX_SQUAD} seats).`;
    }

    const chips = $("overlay-chips");
    const selected = getSelectedParticipants();
    chips.innerHTML = selected
      .map((p, idx) => {
        const col = SERIES_COLORS[idx % SERIES_COLORS.length];
        const pub = p.public_fields;
        const rkTag = pub.rank != null ? `#${pub.rank} ` : "";
        const focusedCls = state.focusedId === p.id ? "focused" : "";
        return `
          <span class="overlay-chip ${focusedCls}" data-focus-id="${esc(p.id)}" title="Click to highlight polygon & inspect card">
            <span class="chip-swatch" style="background:${col.stroke}"></span>
            <span>${esc(rkTag + pub.github_login)}</span>
            <button type="button" class="chip-remove" data-remove-id="${esc(p.id)}" aria-label="Remove ${esc(pub.github_login)}">×</button>
          </span>`;
      })
      .join("");
    $("overlay-count-label").textContent = `${selected.length} / ${MAX_SQUAD} seats`;
  }

  // ---------- Squad Synergy & Complementary Teammate Recommender ----------
  function getTierBand(p) {
    const rk = p.public_fields.rank;
    if (rk != null && rk <= 6) return "frontier";
    if (rk != null && rk <= 14) return "rising";
    return "framework";
  }

  function renderSquadSynergy() {
    const host = $("squad-synergy");
    if (!host) return;
    const selected = getSelectedParticipants();
    if (selected.length === 0) {
      host.innerHTML = `<div class="synergy-gap-note">Select 1–5 contestants from the <strong>龍虎榜</strong> below to inspect strengths, check combined 8-axis squad coverage, and see complementary teammate suggestions.</div>`;
      return;
    }

    const maxPerAxis = {};
    for (const ax of DATA.axes) {
      maxPerAxis[ax.key] = Math.max(...selected.map((p) => Number(p.public_fields.scores_v2[ax.key] || 0)));
    }
    const coverage = DATA.axes.reduce((acc, ax) => acc + maxPerAxis[ax.key], 0) / DATA.axes.length;
    const techPeak =
      DATA.axes.filter((a) => a.hemisphere === "technical").reduce((acc, a) => acc + maxPerAxis[a.key], 0) / 4;
    const agenticPeak =
      DATA.axes.filter((a) => a.hemisphere === "agentic").reduce((acc, a) => acc + maxPerAxis[a.key], 0) / 4;

    const sortedAxes = [...DATA.axes].sort((a, b) => maxPerAxis[a.key] - maxPerAxis[b.key]);
    const weakest = sortedAxes[0];
    const roles = new Set(selected.map((p) => getRoleFit(p).label));
    const tiers = new Set(selected.map((p) => getTierBand(p)));

    let suggestHtml = "";
    if (selected.length < MAX_SQUAD) {
      const selSet = new Set(state.selectedIds);
      const pool = DATA.participants
        .filter((p) => !selSet.has(p.id) && p.public_fields.status === "passed")
        .map((p) => {
          const sc = p.public_fields.scores_v2;
          let totalGain = 0;
          let bestAxis = null;
          let bestDelta = 0;
          for (const ax of DATA.axes) {
            const delta = sc[ax.key] - maxPerAxis[ax.key];
            if (delta > 0.05) {
              totalGain += delta;
              if (delta > bestDelta) {
                bestDelta = delta;
                bestAxis = ax;
              }
            }
          }
          const role = getRoleFit(p);
          const tier = getTierBand(p);
          return {
            p,
            totalGain,
            bestAxis,
            bestDelta,
            role,
            tier,
            newRole: !roles.has(role.label),
            newTier: !tiers.has(tier),
          };
        });

      const picked = [];
      const pickedIds = new Set();
      const take = (item, tag, reason) => {
        if (!item || pickedIds.has(item.p.id) || picked.length >= 3) return;
        pickedIds.add(item.p.id);
        picked.push({ item, tag, reason });
      };

      // Slot 1: Best positive 8-axis radar coverage boost (prefer adding a new role on ties)
      const covBest = [...pool]
        .filter((c) => c.bestDelta > 0.05)
        .sort((a, b) => b.bestDelta - a.bestDelta || b.totalGain - a.totalGain || Number(b.newRole) - Number(a.newRole))[0];
      if (covBest) {
        const axisLabel = SVG_SHORT_EN[covBest.bestAxis.key] || covBest.bestAxis.en;
        take(covBest, `${axisLabel} +${covBest.bestDelta.toFixed(1)}`, `raise ${covBest.bestAxis.en}`);
      }

      // Slot 2: Best complementary role fit not yet in squad (prefer cross-tier teammates when frontier is covered)
      const hasFrontier = tiers.has("frontier");
      const rolePool = pool
        .filter((c) => !pickedIds.has(c.p.id) && c.newRole)
        .sort((a, b) => {
          const aCross = hasFrontier && a.tier !== "frontier" ? 1 : 0;
          const bCross = hasFrontier && b.tier !== "frontier" ? 1 : 0;
          if (bCross !== aCross) return bCross - aCross;
          if (b.newTier !== a.newTier) return Number(b.newTier) - Number(a.newTier);
          return (
            b.p.public_fields.scores_v2.efficiency +
            b.p.public_fields.avg_v2 -
            (a.p.public_fields.scores_v2.efficiency + a.p.public_fields.avg_v2)
          );
        });
      if (rolePool[0]) {
        take(rolePool[0], rolePool[0].role.label, `add ${rolePool[0].role.label} role`);
      }

      // Slot 3: Cross-tier teammate balance (surfaces Rising CUDA & PyTorch/Pipeline builders)
      const targetTier = !tiers.has("framework")
        ? "framework"
        : !tiers.has("rising")
        ? "rising"
        : !tiers.has("frontier")
        ? "frontier"
        : null;
      const tierPool = pool
        .filter((c) => !pickedIds.has(c.p.id) && (targetTier ? c.tier === targetTier : c.tier !== "frontier"))
        .sort((a, b) => {
          if (b.newRole !== a.newRole) return Number(b.newRole) - Number(a.newRole);
          return (
            b.p.public_fields.avg_v2 +
            b.p.public_fields.scores_v2.efficiency * 0.4 -
            (a.p.public_fields.avg_v2 + a.p.public_fields.scores_v2.efficiency * 0.4)
          );
        });
      if (tierPool[0]) {
        const tLabel =
          tierPool[0].tier === "framework"
            ? `PyTorch · ${Math.round(tierPool[0].p.public_fields.median_ms)} ms`
            : tierPool[0].tier === "rising"
            ? `Rising CUDA · ${tierPool[0].p.public_fields.median_ms.toFixed(1)} ms`
            : `Frontier · ${tierPool[0].p.public_fields.median_ms.toFixed(1)} ms`;
        take(tierPool[0], tLabel, `cross-tier balance (${tierPool[0].role.label})`);
      }

      // Fill any remaining slot with highest efficiency/balance unused teammate
      const fallbackPool = pool
        .filter((c) => !pickedIds.has(c.p.id))
        .sort((a, b) => b.totalGain - a.totalGain || b.p.public_fields.avg_v2 - a.p.public_fields.avg_v2);
      for (const fb of fallbackPool) {
        if (picked.length >= 3) break;
        const fbTag = fb.bestAxis && fb.bestDelta > 0.05
          ? `${SVG_SHORT_EN[fb.bestAxis.key] || fb.bestAxis.en} +${fb.bestDelta.toFixed(1)}`
          : fb.role.label;
        take(fb, fbTag, `add ${fb.role.label}`);
      }

      if (picked.length > 0) {
        const btns = picked
          .map(({ item, tag, reason }) => {
            const pub = item.p.public_fields;
            return `<button type="button" class="suggest-btn" data-add-squad="${esc(item.p.id)}" title="Add ${esc(pub.github_login)} (${esc(item.role.label)}) to ${esc(reason)}">+ ${esc(pub.github_login)} <small>${esc(tag)}</small></button>`;
          })
          .join("");
        suggestHtml = `
          <div class="synergy-suggest">
            <span class="synergy-gap-note">Suggested teammates:</span>
            ${btns}
          </div>`;
      } else {
        suggestHtml = `
          <div class="synergy-suggest">
            <span class="synergy-gap-note">Peak coverage reached across all 8 axes · Lowest axis: <strong>${esc(weakest.en)}</strong> (${maxPerAxis[weakest.key].toFixed(1)})</span>
          </div>`;
      }
    } else {
      suggestHtml = `
        <div class="synergy-suggest">
          <span class="synergy-gap-note">Full 5-seat squad · Remove any chip above to swap · Watch: <strong>${esc(weakest.en)}</strong> (${maxPerAxis[weakest.key].toFixed(1)})</span>
        </div>`;
    }

    host.innerHTML = `
      <div class="synergy-metrics">
        <div class="synergy-stat">
          <span class="synergy-val ok">${coverage.toFixed(2)} / 10</span>
          <span class="synergy-lbl">Squad Coverage</span>
        </div>
        <div class="synergy-stat">
          <span class="synergy-val tech">${techPeak.toFixed(1)}</span>
          <span class="synergy-lbl">HPC Peak</span>
        </div>
        <div class="synergy-stat">
          <span class="synergy-val agentic">${agenticPeak.toFixed(1)}</span>
          <span class="synergy-lbl">Agentic Peak</span>
        </div>
        <div class="synergy-stat">
          <span class="synergy-val">${selected.length} / ${MAX_SQUAD}</span>
          <span class="synergy-lbl">${roles.size} Role${roles.size === 1 ? "" : "s"}</span>
        </div>
      </div>
      ${suggestHtml}
    `;
  }

  // ---------- SVG Radar Builder (Tight viewBox + Focused-Only Fill & Vertices for High Readability) ----------
  function polar(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }

  function renderNewRadarSvg() {
    const host = $("new-radar-host");
    const cx = 206;
    const cy = 172;
    const radius = 98;
    const axes = DATA.axes;
    const selected = getSelectedParticipants();

    const bgLeft = `<path d="M ${cx} ${cy - radius} A ${radius} ${radius} 0 0 0 ${cx} ${cy + radius} Z" fill="rgba(31, 96, 117, 0.048)" />`;
    const bgRight = `<path d="M ${cx} ${cy - radius} A ${radius} ${radius} 0 0 1 ${cx} ${cy + radius} Z" fill="rgba(161, 62, 34, 0.048)" />`;

    const rings = [10, 8, 6, 4, 2]
      .map((lvl) => {
        const r = (radius * lvl) / 10;
        const pts = ANGLES_DEG.map((a) => polar(cx, cy, r, a).map((n) => n.toFixed(1)).join(",")).join(" ");
        const stroke = lvl === 10 ? "#c8c2b7" : "#e5e0d7";
        const sw = lvl === 10 ? "1.4" : "1";
        return `<polygon points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}" />`;
      })
      .join("");

    const spokes = ANGLES_DEG.map((a, idx) => {
      const [x2, y2] = polar(cx, cy, radius, a);
      const hemiStroke = axes[idx].hemisphere === "technical" ? "rgba(161,62,34,0.22)" : "rgba(31,96,117,0.22)";
      return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${hemiStroke}" stroke-width="1" />`;
    }).join("");

    const divider = `<line x1="${cx}" y1="${cy - radius - 16}" x2="${cx}" y2="${cy + radius + 16}" stroke="#b5afa4" stroke-width="1.2" stroke-dasharray="3 4" />`;

    const ticks = [4, 6, 8, 10]
      .map((lvl) => {
        const ty = cy - (radius * lvl) / 10 + 3.5;
        return `<text x="${cx + 4}" y="${ty.toFixed(1)}" fill="#8a857b" font-size="10" font-family="var(--mono)">${lvl}</text>`;
      })
      .join("");

    const ordered = getOrderedSeries(selected);
    let hullFill = "";
    let hullStroke = "";
    if (state.showHull && selected.length >= 2) {
      const hullPts = axes
        .map((ax, aIdx) => {
          const bestV = Math.max(
            ...selected.map((p) => Math.max(0, Math.min(10, Number(p.public_fields.scores_v2[ax.key] || 0))))
          );
          return polar(cx, cy, (radius * bestV) / 10, ANGLES_DEG[aIdx])
            .map((n) => n.toFixed(1))
            .join(",");
        })
        .join(" ");
      hullFill = `<polygon points="${hullPts}" fill="rgba(21, 21, 20, 0.03)" stroke="none" pointer-events="none" />`;
      hullStroke = `<polygon points="${hullPts}" fill="none" stroke="#151514" stroke-opacity="0.78" stroke-width="1.9" stroke-dasharray="5 3.5" stroke-linejoin="round" pointer-events="none" />`;
    }

    // Fill ONLY the focused polygon; render others as crisp outlines to keep 4–5 overlays uncluttered
    const polygons = ordered
      .map(({ p, col, isFocused }) => {
        const scores = p.public_fields.scores_v2;
        const pts = axes
          .map((ax, aIdx) => {
            const v = Math.max(0, Math.min(10, Number(scores[ax.key] || 0)));
            return polar(cx, cy, (radius * v) / 10, ANGLES_DEG[aIdx])
              .map((n) => n.toFixed(1))
              .join(",");
          })
          .join(" ");
        const fill = isFocused || selected.length === 1 ? col.fill : "none";
        const sw = isFocused ? "2.8" : "1.8";
        const op = isFocused ? "1" : "0.78";
        return `<polygon class="radar-poly" data-handle="${esc(p.id)}" points="${pts}" fill="${fill}" stroke="${col.stroke}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linejoin="round" />`;
      })
      .join("");

    // Show vertex dots ONLY on the focused polygon so near-ties stay crystal clear
    const focusedSeries = ordered.filter((m) => m.isFocused);
    const dots = focusedSeries
      .map(({ p, col }) => {
        const scores = p.public_fields.scores_v2;
        return axes
          .map((ax, aIdx) => {
            const v = Math.max(0, Math.min(10, Number(scores[ax.key] || 0)));
            const [x, y] = polar(cx, cy, (radius * v) / 10, ANGLES_DEG[aIdx]);
            return `
              <circle class="radar-vertex" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="${col.stroke}" stroke="#ffffff" stroke-width="2" data-axis="${esc(ax.key)}" data-handle="${esc(p.id)}" />
              <circle class="radar-vertex-hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15" fill="transparent" data-axis="${esc(ax.key)}" data-handle="${esc(p.id)}" />`;
          })
          .join("");
      })
      .join("");

    const labels = axes
      .map((ax, idx) => {
        const deg = ANGLES_DEG[idx];
        const lr = radius + 15;
        const [lx, ly] = polar(cx, cy, lr, deg);
        const rad = (deg * Math.PI) / 180;
        const isRight = Math.cos(rad) >= 0;
        const sinVal = Math.sin(rad);
        const anchor = isRight ? "start" : "end";
        const xAdj = isRight ? lx + 4 : lx - 4;
        const yAdj = ly + (sinVal > 0.6 ? 14 : sinVal < -0.6 ? -14 : -2);
        const enColor = ax.hemisphere === "technical" ? "#8c331a" : "#184d5e";
        const isActive = state.pinnedAxis && state.pinnedAxis.axisKey === ax.key;
        const shortLabel = SVG_SHORT_EN[ax.key] || ax.en;
        const hitW = 98;
        const hitX = isRight ? xAdj - 4 : xAdj - hitW + 4;
        const hitY = yAdj - 19;
        const activeCls = isActive ? "active-axis" : "";
        const hemiCls = ax.hemisphere === "technical" ? "tech-axis" : "agentic-axis";
        return `
          <g class="radar-axis-label ${hemiCls} ${activeCls}" data-axis="${esc(ax.key)}" role="button" tabindex="0" aria-label="Inspect ${esc(ax.en)}">
            <rect class="axis-hit-bg" x="${hitX.toFixed(1)}" y="${hitY.toFixed(1)}" width="${hitW}" height="44" rx="8" fill="transparent" stroke="transparent" stroke-width="1" />
            <text x="${xAdj.toFixed(1)}" y="${yAdj.toFixed(1)}" text-anchor="${anchor}" fill="${enColor}" font-size="15" font-weight="700">${esc(shortLabel)}</text>
            <text x="${xAdj.toFixed(1)}" y="${(yAdj + 16).toFixed(1)}" text-anchor="${anchor}" fill="#6e6a61" font-size="12.5">${esc(ax.zh)}</text>
          </g>`;
      })
      .join("");

    const emptyHint =
      selected.length === 0
        ? `<text x="${cx}" y="${cy}" text-anchor="middle" fill="#78746b" font-size="13.5">Select a preset or add contestants below</text>`
        : "";

    host.innerHTML = `
      <svg width="412" height="344" viewBox="0 0 412 344" role="img" aria-label="Operation LegacyFlow 8-Axis Capability Radar">
        ${bgLeft}${bgRight}${rings}${spokes}${divider}${ticks}${hullFill}${polygons}${hullStroke}${dots}${labels}${emptyHint}
      </svg>
    `;
    const legendEl = $("radar-legend");
    if (legendEl) {
      const hullItem =
        state.showHull && selected.length >= 2
          ? `<span class="legend-item"><span class="hull-swatch" aria-hidden="true"></span>Squad Hull (combined max)</span>`
          : "";
      const focusItem =
        selected.length > 0
          ? `<span class="legend-item">Filled polygon = focused handle · Click axis to inspect</span>`
          : `<span class="legend-item">Select up to 5 handles from the 龍虎榜 below</span>`;
      legendEl.innerHTML = `${hullItem}${focusItem}`;
    }
    bindSvgTooltips(host);
  }

  // ---------- Tooltip & Pinned Axis Readout ----------
  const tooltip = $("radar-tooltip");

  function showTooltip(evt, axisKey, handle) {
    const selected = getSelectedParticipants();
    const focusP = (handle && byId.get(handle)) || byId.get(state.focusedId) || selected[0];
    const ax = DATA.axes.find((a) => a.key === axisKey);
    if (!ax) return;
    const rows = selected
      .map((p, idx) => {
        const col = SERIES_COLORS[idx % SERIES_COLORS.length];
        const val = p.public_fields.scores_v2[axisKey];
        return `<div class="tt-row"><span style="color:${col.stroke}">${esc(p.public_fields.github_login)}</span><strong>${val.toFixed(1)} / 10</strong></div>`;
      })
      .join("");
    const ev = focusP ? focusP.public_fields.evidence_v2[axisKey] : "";
    tooltip.innerHTML = `
      <div class="tt-title">${esc(ax.en)} · ${esc(ax.zh)}</div>
      <div class="tt-desc">${esc(ax.description)}</div>
      ${rows}
      ${ev ? `<div class="tt-ev"><strong>${esc(focusP.public_fields.github_login)}:</strong> ${esc(ev)}</div>` : ""}
    `;
    tooltip.hidden = false;
    positionTooltip(evt);
  }

  function positionTooltip(evt) {
    const pad = 14;
    const w = tooltip.offsetWidth || 280;
    const h = tooltip.offsetHeight || 120;
    let left = evt.clientX + pad;
    let top = evt.clientY + pad;
    if (left + w > window.innerWidth - 10) left = evt.clientX - w - pad;
    if (top + h > window.innerHeight - 10) top = evt.clientY - h - pad;
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  function renderAxisReadout() {
    const panel = $("axis-readout");
    const content = $("readout-content");
    if (!panel || !content) return;
    if (!state.pinnedAxis) {
      panel.hidden = true;
      return;
    }

    const { axisKey, handle } = state.pinnedAxis;
    const selected = getSelectedParticipants();
    const focusP = (handle && byId.get(handle)) || byId.get(state.focusedId) || selected[0];
    const ax = DATA.axes.find((a) => a.key === axisKey);
    if (!ax) {
      panel.hidden = true;
      return;
    }

    panel.classList.toggle("tech", ax.hemisphere === "technical");
    const hemiCls = ax.hemisphere === "technical" ? "tech" : "agentic";
    const hemiLbl = ax.hemisphere === "technical" ? "HPC · 0–10" : "Agentic · 0–10";
    const rows =
      selected.length > 0
        ? selected
            .map((p, idx) => {
              const col = SERIES_COLORS[idx % SERIES_COLORS.length];
              const val = Number(p.public_fields.scores_v2[axisKey] || 0);
              const pct = Math.max(0, Math.min(100, val * 10));
              return `
                <div class="readout-row">
                  <span class="readout-handle" title="${esc(p.public_fields.github_login)}">
                    <span class="chip-swatch" style="background:${col.stroke}"></span>
                    <span>${esc(p.public_fields.github_login)}</span>
                  </span>
                  <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col.stroke}"></div></div>
                  <span class="readout-val">${val.toFixed(1)}</span>
                </div>`;
            })
            .join("")
        : `<div class="readout-desc">Select participants below to compare scores on this axis.</div>`;
    const ev = focusP ? focusP.public_fields.evidence_v2[axisKey] : "";
    content.innerHTML = `
      <div class="readout-head">
        <span class="readout-title">${esc(ax.en)} · ${esc(ax.zh)}</span>
        <span class="hemi-pill ${hemiCls}">${hemiLbl}</span>
      </div>
      <p class="readout-desc">${esc(ax.description)}</p>
      <div class="readout-rows">${rows}</div>
      ${ev ? `<div class="readout-ev"><strong>${esc(focusP.public_fields.github_login)}:</strong> ${esc(ev)}</div>` : ""}
    `;
    panel.hidden = false;
  }

  function handleAxisInspect(axisKey, handle) {
    const isSame = !handle && state.pinnedAxis && state.pinnedAxis.axisKey === axisKey;
    if (isSame) {
      state.pinnedAxis = null;
    } else {
      state.pinnedAxis = { axisKey, handle: handle || null };
      if (handle) state.focusedId = handle;
    }
    hideTooltip();
    renderAll();
  }

  function bindSvgTooltips(host) {
    host.querySelectorAll("[data-axis]").forEach((el) => {
      el.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") showTooltip(e, el.dataset.axis, el.dataset.handle);
      });
      el.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse") showTooltip(e, el.dataset.axis, el.dataset.handle);
      });
      el.addEventListener("pointerleave", hideTooltip);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        handleAxisInspect(el.dataset.axis, el.dataset.handle);
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleAxisInspect(el.dataset.axis, el.dataset.handle);
        }
      });
    });
  }

  // ---------- Overlay Axis Matrix ----------
  function renderOverlayMatrix() {
    const box = $("overlay-matrix");
    const selected = getSelectedParticipants();
    if (selected.length === 0) {
      box.innerHTML = `<div class="preset-caption">No squad seats filled yet. Click any row below or pick a preset above.</div>`;
      return;
    }
    box.innerHTML = DATA.axes.map((ax) => {
      const hemiCls = ax.hemisphere === "technical" ? "tech" : "agentic";
      const hemiLbl = ax.hemisphere === "technical" ? "HPC" : "Agentic";
      const bars = selected
        .map((p, idx) => {
          const col = SERIES_COLORS[idx % SERIES_COLORS.length];
          const v = p.public_fields.scores_v2[ax.key];
          const pct = Math.max(0, Math.min(100, v * 10));
          return `
            <div class="matrix-bar-item">
              <span class="matrix-handle" title="${esc(p.public_fields.github_login)}">${esc(p.public_fields.github_login)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col.stroke}"></div></div>
              <span class="bar-val">${v.toFixed(1)}</span>
            </div>`;
        })
        .join("");
      return `
        <div class="matrix-axis-row">
          <div class="matrix-axis-head">
            <span class="matrix-axis-name">${esc(ax.en)} · ${esc(ax.zh)}</span>
            <span class="matrix-axis-tag ${hemiCls}">${hemiLbl}</span>
          </div>
          <div class="matrix-bars">${bars}</div>
        </div>`;
    }).join("");
  }

  // ---------- Focused Player Card ----------
  function renderDetailCard() {
    const section = $("detail-section");
    const p = byId.get(state.focusedId) || getSelectedParticipants()[0] || DATA.participants[0];
    if (!p) {
      section.innerHTML = "";
      return;
    }
    const pub = p.public_fields;
    const tel = pub.cluster_telemetry;
    const statusCls = pub.status === "passed" ? "badge-pass" : pub.status === "failed" ? "badge-fail" : "badge-nopr";
    const prHtml = pub.pr_number
      ? `<a class="pr-link" href="${esc(pub.pr_url)}" target="_blank" rel="noopener noreferrer">PR #${pub.pr_number} ↗</a>`
      : "";
    const regHtml = pub.regimes_ms
      ? `Attn ${pub.regimes_ms.attention} / Diff ${pub.regimes_ms.diffusion} / Hot ${pub.regimes_ms.hotspot} ms`
      : pub.prev_best_ms
      ? `Prior verified pass: ${pub.prev_best_ms.toFixed(2)} ms (patching latest commit)`
      : "No official timing yet";

    const metaParts = [esc(pub.stack || "No PR stack"), esc(regHtml)];
    const wrelStr = fmtWrel(pub.worst_rel);
    if (wrelStr) metaParts.push(`worst_rel: <code>${esc(wrelStr)}</code>`);
    if (pub.code_lines > 0) metaParts.push(`${pub.code_lines.toLocaleString()} LOC`);

    const evCards = DATA.axes.map((ax) => {
      const v = pub.scores_v2[ax.key];
      const hemiCls = ax.hemisphere === "technical" ? "tech" : "agentic";
      const barCol = ax.hemisphere === "technical" ? "var(--tech)" : "var(--agentic)";
      return `
        <div class="ev-card ${hemiCls}">
          <div class="ev-top">
            <span class="ev-name">${esc(ax.en)} · ${esc(ax.zh)}</span>
            <span class="ev-score">${v.toFixed(1)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${v * 10}%;background:${barCol}"></div></div>
          <p class="ev-text">${esc(pub.evidence_v2[ax.key])}</p>
        </div>`;
    }).join("");

    const inOverlay = state.selectedIds.includes(p.id);
    const squadFull = !inOverlay && state.selectedIds.length >= MAX_SQUAD;
    const roleFit = getRoleFit(p);
    const titles = getAchievementTitles(p);
    const titleRackHtml = titles
      .map(
        (t) =>
          `<span class="title-pill tier-${t.tier}" title="${esc(t.reason)}">${t.icon} ${esc(t.en)} <span class="t-zh">${esc(t.zh)}</span></span>`
      )
      .join("");

    section.innerHTML = `
      <div class="detail-header">
        <div>
          <div class="detail-title-row">
            <h2 class="detail-handle">${esc(pub.github_login)}</h2>
            ${prHtml}
            <span class="badge ${statusCls}">${esc(pub.status_badge)}</span>
            <span class="role-tag ${roleFit.cls}">Best Fit · ${esc(roleFit.label)}</span>
            <button type="button" class="btn-ghost btn-sm" id="btn-detail-toggle-overlay" ${squadFull ? 'disabled title="Squad full (5/5) — remove a seat chip above first"' : ""}>
              ${inOverlay ? "Remove from Squad" : squadFull ? "Squad Full (5/5)" : "+ Add to Squad"}
            </button>
          </div>
          <div class="title-rack" aria-label="Earned achievement titles">${titleRackHtml}</div>
          <div class="preset-caption" style="margin-top:7px">${metaParts.join(" · ")}</div>
        </div>
        <div class="detail-metrics">
          <div class="mini-stat"><div class="mini-stat-val">${pub.avg_v2.toFixed(2)}</div><div class="mini-stat-lbl">8-Axis Avg</div></div>
          <div class="mini-stat"><div class="mini-stat-val" style="color:var(--tech)">${pub.tech_avg.toFixed(2)}</div><div class="mini-stat-lbl">HPC Avg</div></div>
          <div class="mini-stat"><div class="mini-stat-val" style="color:var(--agentic)">${pub.agentic_avg.toFixed(2)}</div><div class="mini-stat-lbl">Agentic Avg</div></div>
          <div class="mini-stat"><div class="mini-stat-val">${tel.jobs_tot} / ${tel.ssh_tot}</div><div class="mini-stat-lbl">Jobs / SSH (${tel.short60_pct}% &lt;60s)</div></div>
        </div>
      </div>
      <div class="evidence-grid">${evCards}</div>
    `;

    const toggleBtn = $("btn-detail-toggle-overlay");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => toggleOverlay(p.id));
    }
  }

  // ---------- Hall of Fame Table & Mobile Cards ----------
  const FILTERS = [
    { id: "all", label: "All", fn: () => true },
    { id: "graded", label: "Ranked", fn: (p) => p.public_fields.status === "passed" },
    {
      id: "top_cuda",
      label: "CUDA <100ms",
      fn: (p) => p.public_fields.status === "passed" && p.public_fields.median_ms != null && p.public_fields.median_ms < 100,
    },
    { id: "hpc_strong", label: "HPC ≥7", fn: (p) => p.public_fields.tech_avg >= 7.0 },
    { id: "agentic_strong", label: "Agentic ≥7", fn: (p) => p.public_fields.agentic_avg >= 7.0 },
    { id: "eff_strong", label: "Efficiency ≥7", fn: (p) => p.public_fields.scores_v2.efficiency >= 7.0 },
    {
      id: "plateau",
      label: "PyTorch & Rising",
      fn: (p) => p.public_fields.status === "passed" && (p.public_fields.median_ms == null || p.public_fields.median_ms >= 100),
    },
    { id: "patching", label: "Patching PR", fn: (p) => p.public_fields.status === "failed" },
    {
      id: "exploring",
      label: "Exploring / No PR",
      fn: (p) => p.public_fields.status !== "passed" && p.public_fields.status !== "failed",
    },
  ];

  function getFilteredSortedParticipants() {
    const fObj = FILTERS.find((f) => f.id === state.filter) || FILTERS[0];
    const q = state.search.trim().toLowerCase();

    const list = DATA.participants.filter((p) => {
      if (!fObj.fn(p)) return false;
      if (!q) return true;
      const pub = p.public_fields;
      const hay = [
        pub.github_login,
        pub.pr_number ? `#${pub.pr_number}` : "",
        pub.stack || "",
        pub.archetype,
        pub.archetype_zh,
        getRoleFit(p).label,
        ...getAchievementTitles(p).map((t) => `${t.en} ${t.zh}`),
        pub.status_badge,
      ];
      return hay.join(" ").toLowerCase().includes(q);
    });

    const dir = state.sortDir === "asc" ? 1 : -1;
    const valOf = (p, key) => {
      const pub = p.public_fields;
      if (key === "rank") return pub.rank != null ? pub.rank : 999;
      if (key === "handle") return pub.github_login.toLowerCase();
      if (key === "ms") return pub.median_ms != null ? pub.median_ms : 1e9;
      if (key === "avg_v2") return pub.avg_v2;
      if (key === "tech_avg") return pub.tech_avg;
      if (key === "agentic_avg") return pub.agentic_avg;
      if (key === "jobs") return pub.cluster_telemetry.jobs_tot;
      if (pub.scores_v2[key] != null) return pub.scores_v2[key];
      return 0;
    };

    list.sort((a, b) => {
      const va = valOf(a, state.sortKey);
      const vb = valOf(b, state.sortKey);
      if (typeof va === "string") return va.localeCompare(vb) * dir;
      if (va !== vb) return (va - vb) * dir;
      return a.public_fields.github_login.localeCompare(b.public_fields.github_login);
    });
    return list;
  }

  function renderFilterChips() {
    $("filter-chips").innerHTML = FILTERS.map((f) => {
      const cnt = DATA.participants.filter(f.fn).length;
      if (f.id !== "all" && cnt === 0) return "";
      return `<button type="button" class="filter-chip ${state.filter === f.id ? "active" : ""}" data-filter="${esc(f.id)}">${esc(f.label)} (${cnt})</button>`;
    }).join("");
  }

  function renderTable() {
    renderFilterChips();
    const rows = getFilteredSortedParticipants();
    $("table-count").textContent = `${rows.length} / ${DATA.participants.length}`;

    const sortSelect = $("sort-select");
    if (sortSelect && Array.from(sortSelect.options).some((opt) => opt.value === state.sortKey)) {
      sortSelect.value = state.sortKey;
    }

    const cols = [
      { key: "rank", label: "Rk", align: "right" },
      { key: "handle", label: "Contestant & Role", align: "left" },
      { key: "ms", label: "Official ms", align: "right" },
      { key: "avg_v2", label: "8-Avg", align: "right" },
      { key: "tech_avg", label: "HPC", align: "right" },
      { key: "agentic_avg", label: "Agentic", align: "right" },
      { key: "jobs", label: "Jobs · SSH", align: "right" },
      { key: "title", label: "Lead Title", align: "left", nosort: true },
      { key: "actions", label: "Squad", align: "right", nosort: true },
    ];

    $("roster-thead").innerHTML = `<tr>${cols
      .map((c) => {
        const arrow = state.sortKey === c.key ? (state.sortDir === "asc" ? " ▲" : " ▼") : "";
        const cls = `${c.align === "left" ? "left" : ""} ${state.sortKey === c.key ? "sorted" : ""}`;
        return `<th class="${cls}" ${c.nosort ? "" : `data-sort="${esc(c.key)}"`}>${esc(c.label)}${arrow}</th>`;
      })
      .join("")}</tr>`;

    const squadFull = state.selectedIds.length >= MAX_SQUAD;

    $("roster-tbody").innerHTML = rows
      .map((p) => {
        const pub = p.public_fields;
        const tel = pub.cluster_telemetry;
        const col = getColorForId(p.id);
        const selCls = col ? "selected" : "";
        const focCls = state.focusedId === p.id ? "focused" : "";
        const dotStyle = col ? `background:${col.stroke};border-color:${col.stroke}` : "";
        const prBit = pub.pr_number ? `<span style="color:var(--ink-3);font-family:var(--mono);font-size:11px">#${pub.pr_number}</span>` : "";
        const msCell =
          pub.status === "passed"
            ? `<strong>${esc(fmtMs(pub.median_ms))}</strong>`
            : pub.prev_best_ms != null
            ? `<span class="prev-best-tag" title="Prior verified run passed at ${esc(fmtMs(pub.prev_best_ms))}; latest commit needs a patch">Prev ${esc(fmtMs(pub.prev_best_ms))}</span>`
            : `<span style="color:var(--ink-3)">${esc(pub.status_badge)}</span>`;
        const roleFit = getRoleFit(p);
        const leadTitle = getAchievementTitles(p)[0];
        const disabledAttr = !col && squadFull ? 'disabled title="Squad full (5/5) — remove a seat chip above first"' : "";
        const btnLabel = col ? "✓ In Squad" : squadFull ? "Full" : "+ Squad";

        return `
          <tr class="${selCls} ${focCls}" data-row-id="${esc(p.id)}">
            <td>${pub.rank != null ? pub.rank : "—"}</td>
            <td class="left">
              <div class="cell-id-stack">
                <span class="cell-handle"><span class="row-dot" style="${dotStyle}"></span>${esc(pub.github_login)} ${prBit}</span>
                <span class="handle-sub">${esc(roleFit.label)}</span>
              </div>
            </td>
            <td>${msCell}</td>
            <td><strong>${pub.avg_v2.toFixed(2)}</strong></td>
            <td><span class="score-pill score-hpc">${pub.tech_avg.toFixed(1)}</span></td>
            <td><span class="score-pill score-ag">${pub.agentic_avg.toFixed(1)}</span></td>
            <td style="font-family:var(--mono);font-size:11.5px;color:var(--ink-2)">${tel.jobs_tot} · ${tel.ssh_tot}</td>
            <td class="left"><span class="title-pill compact tier-${leadTitle.tier}" title="${esc(leadTitle.reason)}">${leadTitle.icon} ${esc(leadTitle.en)}</span></td>
            <td>
              <div class="tbl-actions">
                <button type="button" class="tbl-btn ${col ? "in-squad" : ""}" data-row-squad="${esc(p.id)}" ${disabledAttr}>${btnLabel}</button>
                <button type="button" class="tbl-btn inspect" data-row-inspect="${esc(p.id)}">Inspect</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");

    renderRosterCards(rows);
  }

  function renderRosterCards(rows) {
    const host = $("roster-cards");
    if (!host) return;
    if (rows.length === 0) {
      host.innerHTML = `<div class="preset-caption" style="padding:12px 4px">No participants match the current filter and search query.</div>`;
      return;
    }
    const squadFull = state.selectedIds.length >= MAX_SQUAD;
    host.innerHTML = rows
      .map((p) => {
        const pub = p.public_fields;
        const tel = pub.cluster_telemetry;
        const col = getColorForId(p.id);
        const selCls = col ? "selected" : "";
        const focCls = state.focusedId === p.id ? "focused" : "";
        const dotHtml = col ? `<span class="chip-swatch" style="background:${col.stroke}"></span>` : "";
        const rankTxt = pub.rank != null ? `#${pub.rank}` : "—";
        const prHtml = pub.pr_number ? `<span class="rc-pr">#${pub.pr_number}</span>` : "";
        const msHtml =
          pub.status === "passed"
            ? `<div class="rc-ms">${esc(fmtMs(pub.median_ms))}</div>`
            : pub.prev_best_ms != null
            ? `<div class="rc-ms prev-best">Prev ${esc(fmtMs(pub.prev_best_ms))}<small>Patching latest</small></div>`
            : `<div class="rc-ms muted">${esc(pub.status_badge)}</div>`;

        const hpcPct = Math.max(0, Math.min(100, pub.tech_avg * 10));
        const agPct = Math.max(0, Math.min(100, pub.agentic_avg * 10));
        const roleFit = getRoleFit(p);
        const leadTitle = getAchievementTitles(p)[0];
        const disabledAttr = !col && squadFull ? "disabled" : "";
        const compareBtnContent = col
          ? `<span class="chip-swatch" style="background:${col.stroke}"></span><span>✓ In Squad</span>`
          : squadFull
          ? `<span>Squad Full (5/5)</span>`
          : `<span>+ Add to Squad</span>`;

        return `
          <article class="roster-card ${selCls} ${focCls}" data-card-id="${esc(p.id)}">
            <div class="rc-row1">
              <div class="rc-id-block">
                <div class="rc-id-top">
                  <span class="rc-rank">${rankTxt}</span>
                  ${dotHtml}
                  <span class="rc-handle">${esc(pub.github_login)}</span>
                </div>
                <div class="rc-badges">
                  ${prHtml}
                  <span class="title-pill compact tier-${leadTitle.tier}">${leadTitle.icon} ${esc(leadTitle.en)}</span>
                  <span class="role-tag ${roleFit.cls}">${esc(roleFit.label)}</span>
                </div>
              </div>
              ${msHtml}
            </div>
            <div class="rc-row2">
              <div class="rc-avg-box">
                <span class="rc-avg-val">${pub.avg_v2.toFixed(2)}</span>
                <span class="rc-avg-lbl">8-Axis Avg</span>
              </div>
              <div class="rc-bars">
                <div class="rc-bar-line">
                  <span class="lbl-hpc">HPC</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${hpcPct}%;background:var(--tech)"></div></div>
                  <span class="rc-bar-num">${pub.tech_avg.toFixed(1)}</span>
                </div>
                <div class="rc-bar-line">
                  <span class="lbl-ag">Agentic</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${agPct}%;background:var(--agentic)"></div></div>
                  <span class="rc-bar-num">${pub.agentic_avg.toFixed(1)}</span>
                </div>
              </div>
              <div class="rc-tel">
                <span>${tel.jobs_tot} · ${tel.ssh_tot}</span>
                <span class="rc-tel-lbl">Jobs · SSH</span>
              </div>
            </div>
            <div class="rc-actions">
              <button type="button" class="rc-btn ${col ? "in-radar" : ""}" data-card-compare="${esc(p.id)}" ${disabledAttr}>
                ${compareBtnContent}
              </button>
              <button type="button" class="rc-btn inspect-btn" data-card-inspect="${esc(p.id)}">
                Inspect
              </button>
            </div>
          </article>`;
      })
      .join("");
  }

  // ---------- State Mutations ----------
  function toggleOverlay(id) {
    state.activePresetId = null;
    state.squadNotice = "";
    const idx = state.selectedIds.indexOf(id);
    if (idx >= 0) {
      state.selectedIds.splice(idx, 1);
      if (state.focusedId === id) {
        state.focusedId = state.selectedIds[0] || id;
      }
    } else {
      if (state.selectedIds.length >= MAX_SQUAD) {
        state.squadNotice = `Squad is full (${MAX_SQUAD}/${MAX_SQUAD} seats) — remove a handle chip above to swap someone in.`;
        state.focusedId = id;
        renderAll();
        return;
      }
      state.selectedIds.push(id);
      state.focusedId = id;
    }
    renderAll();
  }

  function applyPreset(presetId) {
    const preset = CONTESTANT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    state.activePresetId = preset.id;
    state.squadNotice = "";
    state.selectedIds = preset.handles.filter((h) => byId.has(h)).slice(0, MAX_SQUAD);
    state.focusedId = state.selectedIds[0] || state.focusedId;
    renderAll();
  }

  function setMenuOpen(open) {
    state.menuOpen = Boolean(open);
    const menu = $("site-menu");
    const toggle = $("menu-toggle");
    if (!menu || !toggle) return;
    menu.classList.toggle("open", state.menuOpen);
    toggle.setAttribute("aria-expanded", String(state.menuOpen));
    toggle.textContent = state.menuOpen ? "✕" : "≡";
    toggle.setAttribute("aria-label", state.menuOpen ? "Close menu" : "Open menu");
  }

  // ---------- Allowlisted Public Exports ----------
  function buildExportPayload() {
    return {
      updated_at_utc: DATA.source_generated_at_utc,
      privacy_mode: "public",
      axes: DATA.axes.map(({ key, en, zh, short, hemisphere, description }) => ({
        key, en, zh, short, hemisphere, description,
      })),
      summary_stats: {
        total_registered: DATA.summary_stats.total_registered,
        open_prs: DATA.summary_stats.open_prs,
        passing_latest: DATA.summary_stats.passing_latest,
        failed_latest: DATA.summary_stats.failed_latest,
        active_no_pr: DATA.summary_stats.active_no_pr,
        unprovisioned: DATA.summary_stats.unprovisioned,
        baselines_ms: DATA.summary_stats.baselines_ms,
      },
      participants: DATA.participants.map((p) => {
        const pub = p.public_fields;
        return {
          github_login: pub.github_login,
          rank: pub.rank,
          pr_number: pub.pr_number,
          status: pub.status,
          stack: pub.stack,
          median_ms: pub.median_ms,
          speedup_vs_cpu: pub.speedup_vs_cpu,
          avg_8axis: pub.avg_v2,
          hpc_avg: pub.tech_avg,
          agentic_avg: pub.agentic_avg,
          role_fit: getRoleFit(p).label,
          lead_title: getAchievementTitles(p)[0].en,
          scores: pub.scores_v2,
          cluster_telemetry: pub.cluster_telemetry,
        };
      }),
    };
  }

  function csvEscape(v) {
    const s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportCsv() {
    const rows = getFilteredSortedParticipants();
    const headers = [
      "rank",
      "github_login",
      "pr_number",
      "status",
      "stack",
      "median_ms",
      "avg_8axis",
      "hpc_avg",
      "agentic_avg",
      "role_fit",
      "lead_title",
      ...DATA.axes.map((a) => a.key),
      "jobs_tot",
      "ssh_tot",
      "gpu_min",
      "short60_pct",
    ];
    const lines = [headers.join(",")];
    for (const p of rows) {
      const pub = p.public_fields;
      const tel = pub.cluster_telemetry;
      const vals = [
        pub.rank ?? "",
        pub.github_login,
        pub.pr_number ?? "",
        pub.status,
        pub.stack ?? "",
        pub.median_ms ?? "",
        pub.avg_v2,
        pub.tech_avg,
        pub.agentic_avg,
        getRoleFit(p).label,
        getAchievementTitles(p)[0].en,
        ...DATA.axes.map((a) => pub.scores_v2[a.key]),
        tel.jobs_tot,
        tel.ssh_tot,
        tel.gpu_min,
        tel.short60_pct,
      ];
      lines.push(vals.map(csvEscape).join(","));
    }
    downloadFile("legacyflow-capability-radar.csv", lines.join("\n") + "\n", "text/csv;charset=utf-8");
  }

  function exportJson() {
    downloadFile(
      "legacyflow-capability-radar.json",
      JSON.stringify(buildExportPayload(), null, 2) + "\n",
      "application/json;charset=utf-8"
    );
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Master Render ----------
  function renderViewModeControls() {
    const hullBtn = $("btn-hull-toggle");
    if (hullBtn) {
      hullBtn.classList.toggle("active", state.showHull);
      hullBtn.setAttribute("aria-pressed", String(state.showHull));
    }
  }

  function renderAll() {
    renderViewModeControls();
    renderPresets();
    renderSquadSynergy();
    renderNewRadarSvg();
    renderAxisReadout();
    renderOverlayMatrix();
    renderDetailCard();
    renderTable();
  }

  function scrollToDetail() {
    const detail = $("detail-section");
    if (detail) {
      detail.scrollIntoView({ behavior: "smooth", block: "start" });
      detail.focus({ preventScroll: true });
    }
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    $("menu-toggle").addEventListener("click", (e) => {
      e.stopPropagation();
      setMenuOpen(!state.menuOpen);
    });

    $("site-menu").addEventListener("click", (e) => {
      if (e.target.closest("a, button")) setMenuOpen(false);
    });

    document.addEventListener("click", (e) => {
      if (state.menuOpen && !e.target.closest(".topbar")) setMenuOpen(false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.menuOpen) setMenuOpen(false);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 860 && state.menuOpen) setMenuOpen(false);
    });

    $("dismiss-readout").addEventListener("click", () => {
      state.pinnedAxis = null;
      renderAll();
    });

    $("preset-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (btn) applyPreset(btn.dataset.preset);
    });

    $("overlay-chips").addEventListener("click", (e) => {
      const rm = e.target.closest("[data-remove-id]");
      if (rm) {
        e.stopPropagation();
        toggleOverlay(rm.dataset.removeId);
        return;
      }
      const chip = e.target.closest("[data-focus-id]");
      if (chip) {
        state.focusedId = chip.dataset.focusId;
        state.squadNotice = "";
        renderAll();
      }
    });

    const hullBtn = $("btn-hull-toggle");
    if (hullBtn) {
      hullBtn.addEventListener("click", () => {
        state.showHull = !state.showHull;
        renderAll();
      });
    }

    const synHost = $("squad-synergy");
    if (synHost) {
      synHost.addEventListener("click", (e) => {
        const addBtn = e.target.closest("[data-add-squad]");
        if (addBtn) toggleOverlay(addBtn.dataset.addSquad);
      });
    }

    $("btn-clear-overlay").addEventListener("click", () => {
      state.activePresetId = null;
      state.squadNotice = "";
      state.selectedIds = [];
      renderAll();
    });

    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-json").addEventListener("click", exportJson);

    $("filter-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter]");
      if (chip) {
        state.filter = chip.dataset.filter;
        renderTable();
      }
    });

    $("search-input").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderTable();
    });

    $("sort-select").addEventListener("change", (e) => {
      const key = e.target.value;
      state.sortKey = key;
      state.sortDir = key === "rank" || key === "ms" || key === "handle" ? "asc" : "desc";
      renderTable();
    });

    $("roster-cards").addEventListener("click", (e) => {
      const cmp = e.target.closest("[data-card-compare]");
      if (cmp) {
        toggleOverlay(cmp.dataset.cardCompare);
        return;
      }
      const insp = e.target.closest("[data-card-inspect]");
      if (insp) {
        state.focusedId = insp.dataset.cardInspect;
        renderAll();
        scrollToDetail();
      }
    });

    $("roster-thead").addEventListener("click", (e) => {
      const th = e.target.closest("[data-sort]");
      if (!th) return;
      const key = th.dataset.sort;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = key;
        state.sortDir = key === "rank" || key === "ms" || key === "handle" ? "asc" : "desc";
      }
      renderTable();
    });

    $("roster-tbody").addEventListener("click", (e) => {
      const sq = e.target.closest("[data-row-squad]");
      if (sq) {
        e.stopPropagation();
        toggleOverlay(sq.dataset.rowSquad);
        return;
      }
      const insp = e.target.closest("[data-row-inspect]");
      if (insp) {
        e.stopPropagation();
        state.focusedId = insp.dataset.rowInspect;
        renderAll();
        scrollToDetail();
        return;
      }
      const tr = e.target.closest("[data-row-id]");
      if (tr) {
        state.focusedId = tr.dataset.rowId;
        renderAll();
      }
    });
  }

  if (window.innerWidth > 960) {
    $("overlay-matrix-col").open = true;
  }

  renderKpis();
  bindEvents();
  renderAll();
})();
