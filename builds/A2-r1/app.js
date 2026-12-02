(() => {
  "use strict";

  const DAY = 86_400_000;
  const CAPACITY = 32;
  const TABLE_PAGE_SIZE = 8;
  const now = new Date();
  const TODAY = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const MIN_DATE = addDays(TODAY, -179);

  const GPUS = [
    { type: "H100 SXM", short: "H100", rate: 2.89, capacity: 8, base: 80, color: "#7c6cf2" },
    { type: "A100 80GB", short: "A100", rate: 1.89, capacity: 8, base: 75, color: "#38a6a0" },
    { type: "L40S", short: "L40S", rate: 1.14, capacity: 8, base: 70, color: "#e3a34b" },
    { type: "RTX 4090", short: "4090", rate: 0.69, capacity: 8, base: 66, color: "#4b8fe8" },
  ];

  const MODELS = [
    { name: "Llama 3.1 70B", weight: 0.235, requests: 1850, color: "#8375f4", trend: 0.16 },
    { name: "FLUX.1 dev", weight: 0.176, requests: 940, color: "#dc78a5", trend: 0.32 },
    { name: "Stable Diffusion XL", weight: 0.155, requests: 2240, color: "#e3a34b", trend: -0.05 },
    { name: "Whisper large-v3", weight: 0.128, requests: 4380, color: "#39a98b", trend: 0.08 },
    { name: "Qwen2.5 72B", weight: 0.112, requests: 1510, color: "#4b8fe8", trend: 0.24 },
    { name: "Mistral 7B", weight: 0.085, requests: 5260, color: "#6bb6d9", trend: 0.03 },
    { name: "BGE-M3", weight: 0.064, requests: 12800, color: "#9b8b70", trend: 0.12 },
    { name: "Llama 3.1 8B", weight: 0.045, requests: 7350, color: "#a879d1", trend: 0.06 },
  ];

  const REGIONS = [
    { code: "US-EAST-1", city: "N. Virginia", flag: "US" },
    { code: "US-WEST-2", city: "Oregon", flag: "US" },
    { code: "EU-WEST-1", city: "Ireland", flag: "IE" },
    { code: "AP-SOUTH-1", city: "Mumbai", flag: "IN" },
  ];

  const DEPLOYMENT_BLUEPRINTS = [
    ["llama-70b-prod", "Llama 3.1 70B", "H100 SXM", 4],
    ["flux-inference", "FLUX.1 dev", "H100 SXM", 2],
    ["sdxl-api-prod", "Stable Diffusion XL", "L40S", 4],
    ["whisper-batch", "Whisper large-v3", "A100 80GB", 2],
    ["qwen-72b-staging", "Qwen2.5 72B", "A100 80GB", 4],
    ["mistral-edge", "Mistral 7B", "RTX 4090", 2],
    ["embeddings-prod", "BGE-M3", "L40S", 2],
    ["llama-8b-api", "Llama 3.1 8B", "RTX 4090", 1],
    ["flux-finetune", "FLUX.1 dev", "H100 SXM", 8],
    ["whisper-stream", "Whisper large-v3", "L40S", 2],
    ["reranker-prod", "BGE-M3", "RTX 4090", 1],
    ["sdxl-finetune", "Stable Diffusion XL", "A100 80GB", 4],
    ["qwen-vl-demo", "Qwen2.5 72B", "H100 SXM", 2],
    ["llama-guard", "Llama 3.1 8B", "RTX 4090", 1],
    ["mistral-batch", "Mistral 7B", "L40S", 2],
    ["voice-cloning", "Whisper large-v3", "A100 80GB", 2],
    ["image-upscaler", "Stable Diffusion XL", "RTX 4090", 2],
    ["rag-inference", "Llama 3.1 70B", "H100 SXM", 4],
    ["flux-api-staging", "FLUX.1 dev", "L40S", 2],
    ["qwen-coder", "Qwen2.5 72B", "A100 80GB", 4],
    ["semantic-search", "BGE-M3", "RTX 4090", 1],
    ["translation-api", "Mistral 7B", "RTX 4090", 1],
    ["sdxl-turbo", "Stable Diffusion XL", "L40S", 2],
    ["llama-evals", "Llama 3.1 8B", "RTX 4090", 2],
  ];

  const state = {
    start: addDays(TODAY, -29),
    end: TODAY,
    preset: 30,
    gpu: "all",
    modelMetric: "hours",
    status: "all",
    query: "",
    showAll: false,
  };

  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const currencyExact = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
  const longDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function addDays(date, amount) {
    const next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
  }

  function toISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function fromISODate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function dateKey(date) {
    return toISODate(date);
  }

  function mulberry32(seed) {
    return function random() {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const random = mulberry32(481516);

  function generateDailyData() {
    const days = [];

    for (let index = 0; index < 180; index += 1) {
      const date = addDays(MIN_DATE, index);
      const progress = index / 179;
      const day = date.getDay();
      const weekend = day === 0 || day === 6;
      const weeklyEffect = weekend ? -9 : 3;
      const wave = Math.sin(index / 8.5) * 3.7 + Math.cos(index / 21) * 2.1;
      const incident = index === 139 ? -18 : index === 140 ? -8 : 0;

      const gpus = GPUS.map((gpu, gpuIndex) => {
        const utilization = clamp(
          gpu.base + progress * 10 + weeklyEffect + wave + incident + (random() - 0.5) * 7,
          25,
          97,
        );
        const active = clamp(
          Math.round(
            gpu.capacity *
              (0.54 + progress * 0.22 + (weekend ? -0.07 : 0.025) + (random() - 0.5) * 0.15),
          ),
          2,
          gpu.capacity,
        );
        const runFactor = 0.73 + random() * 0.24;
        const hours = active * 24 * runFactor;
        const spend = hours * gpu.rate;
        return { type: gpu.type, active, utilization, hours, spend, gpuIndex };
      });

      const pods = gpus.reduce((sum, gpu) => sum + gpu.active, 0);
      const totalHours = gpus.reduce((sum, gpu) => sum + gpu.hours, 0);
      const totalSpend = gpus.reduce((sum, gpu) => sum + gpu.spend, 0);
      const utilization =
        gpus.reduce((sum, gpu) => sum + gpu.utilization * gpu.active, 0) / Math.max(1, pods);

      const modelUsage = MODELS.map((model, modelIndex) => {
        const trend = 1 + model.trend * progress;
        const launchSpike = modelIndex === 1 && index > 115 ? 1.12 : 1;
        const noise = 0.77 + random() * 0.46;
        const hours = totalHours * model.weight * trend * launchSpike * noise;
        return {
          name: model.name,
          hours,
          requests: Math.round(hours * model.requests * (0.9 + random() * 0.2)),
        };
      });

      days.push({
        date,
        key: dateKey(date),
        gpus,
        pods,
        utilization,
        hours: totalHours,
        spend: totalSpend,
        models: modelUsage,
      });
    }

    return days;
  }

  function generateDeployments() {
    const deployments = [];
    const recentHours = [0.18, 0.7, 2.4, 5.2, 9.5, 16, 27, 41, 63, 89, 126, 168, 224, 292];

    for (let index = 0; index < 86; index += 1) {
      const blueprint = DEPLOYMENT_BLUEPRINTS[index % DEPLOYMENT_BLUEPRINTS.length];
      const cycle = Math.floor(index / DEPLOYMENT_BLUEPRINTS.length);
      const gpu = GPUS.find((item) => item.type === blueprint[2]);
      const ageHours =
        index < recentHours.length
          ? recentHours[index]
          : 3 + Math.pow(random(), 1.36) * (180 * 24 - 3);
      const startedAt = new Date(now.getTime() - ageHours * 3_600_000);
      const statusRoll = random();
      let status = statusRoll < 0.53 ? "Running" : statusRoll < 0.85 ? "Stopped" : "Failed";
      if (index === 0) status = "Deploying";
      if (index === 1 || index === 2) status = "Running";
      if (index === 7) status = "Failed";
      const suffix = cycle > 0 ? `-${cycle + 1}` : "";
      const id = `dep_${Math.floor(random() * 0xffffff).toString(16).padStart(6, "0")}${(index + 10).toString(36)}`;
      const runtimeHours =
        status === "Running" || status === "Deploying"
          ? Math.max(0.2, ageHours) * (0.72 + random() * 0.2)
          : 0.5 + random() * 74;
      const cost = blueprint[3] * gpu.rate * runtimeHours * (status === "Failed" ? 0.18 : 1);

      deployments.push({
        id,
        name: `${blueprint[0]}${suffix}`,
        model: blueprint[1],
        gpu: blueprint[2],
        gpuCount: blueprint[3],
        region: REGIONS[Math.floor(random() * REGIONS.length)],
        status,
        startedAt,
        cost,
      });
    }

    return deployments.sort((a, b) => b.startedAt - a.startedAt);
  }

  const dailyData = generateDailyData();
  const deployments = generateDeployments();
  const charts = {};
  let visibleDeployments = [];

  function cssVariable(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function compactNumber(value) {
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: value >= 1_000_000 ? 1 : 0,
    }).format(value);
  }

  function compactCurrency(value) {
    if (Math.abs(value) >= 1000) return `$${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    return `$${Math.round(value)}`;
  }

  function daysInRange() {
    return Math.round((state.end - state.start) / DAY) + 1;
  }

  function currentRange() {
    const start = dateKey(state.start);
    const end = dateKey(state.end);
    return dailyData.filter((day) => day.key >= start && day.key <= end);
  }

  function previousRange() {
    const length = daysInRange();
    const end = addDays(state.start, -1);
    const start = addDays(end, -(length - 1));
    const startKey = dateKey(start);
    const endKey = dateKey(end);
    return dailyData.filter((day) => day.key >= startKey && day.key <= endKey);
  }

  function average(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  }

  function setDelta(element, current, previous, lowerIsGood = false) {
    if (!previous || !Number.isFinite(previous)) {
      element.className = "kpi-delta neutral";
      element.textContent = "—";
      return;
    }
    const change = ((current - previous) / Math.abs(previous)) * 100;
    const good = lowerIsGood ? change <= 0 : change >= 0;
    element.className = `kpi-delta ${Math.abs(change) < 0.05 ? "neutral" : good ? "good" : "bad"}`;
    const arrow = Math.abs(change) < 0.05 ? "→" : change > 0 ? "↑" : "↓";
    element.textContent = `${arrow} ${Math.abs(change).toFixed(1)}%`;
  }

  function setSoftDelta(element, current, previous, lowerIsGood = false) {
    if (!previous) {
      element.textContent = "No comparison";
      return;
    }
    const change = ((current - previous) / Math.abs(previous)) * 100;
    const good = lowerIsGood ? change <= 0 : change >= 0;
    const arrow = change >= 0 ? "↑" : "↓";
    element.textContent = `${arrow} ${Math.abs(change).toFixed(1)}%`;
    element.style.color = Math.abs(change) < 0.05 ? "" : good ? "#28b786" : "#e16871";
  }

  function renderSparkline(selector, values, color) {
    const svg = $(selector);
    if (!svg) return;
    const series = values.length === 1 ? [values[0], values[0]] : values;
    if (!series.length) {
      svg.innerHTML = "";
      return;
    }
    const width = 100;
    const height = 30;
    const min = Math.min(...series);
    const max = Math.max(...series);
    const spread = max - min || 1;
    const points = series.map((value, index) => {
      const x = (index / Math.max(1, series.length - 1)) * width;
      const y = height - 3 - ((value - min) / spread) * (height - 8);
      return [x, y];
    });
    const line = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
    const area = `0,${height} ${line} ${width},${height}`;
    svg.innerHTML = `<polygon points="${area}" fill="${color}" opacity="0.07"></polygon><polyline points="${line}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"></polyline>`;
  }

  function renderKPIs(current, previous) {
    const latest = current[current.length - 1];
    const previousLatest = previous[previous.length - 1];
    const averageUtilization = average(current.map((day) => day.utilization));
    const previousUtilization = average(previous.map((day) => day.utilization));
    const averageDailySpend = average(current.map((day) => day.spend));
    const previousDailySpend = average(previous.map((day) => day.spend));
    const totalSpend = current.reduce((sum, day) => sum + day.spend, 0);
    const previousTotalSpend = previous.reduce((sum, day) => sum + day.spend, 0);

    $("#activePods").textContent = latest ? latest.pods : "0";
    $("#podCapacity").textContent = `of ${CAPACITY} capacity`;
    $("#gpuUtilization").textContent = `${averageUtilization.toFixed(1)}%`;
    $("#dailySpend").textContent = currency.format(averageDailySpend);
    $("#totalSpend").textContent = currency.format(totalSpend);
    $("#rangeDayCount").textContent = `${daysInRange()} ${daysInRange() === 1 ? "day" : "days"}`;
    $("#utilizationAverage").textContent = `${averageUtilization.toFixed(1)}% avg`;
    $("#spendPanelAverage").textContent = currency.format(averageDailySpend);

    setDelta($("#podsDelta"), latest?.pods || 0, previousLatest?.pods || 0);
    setDelta($("#utilizationDelta"), averageUtilization, previousUtilization);
    setDelta($("#dailySpendDelta"), averageDailySpend, previousDailySpend, true);
    setDelta($("#totalSpendDelta"), totalSpend, previousTotalSpend, true);
    setSoftDelta($("#spendPanelDelta"), averageDailySpend, previousDailySpend, true);

    renderSparkline("#podsSpark", current.map((day) => day.pods), "#8b7ff5");
    renderSparkline("#utilizationSpark", current.map((day) => day.utilization), "#28b786");
    renderSparkline("#spendSpark", current.map((day) => day.spend), "#5b96eb");
    let runningTotal = 0;
    renderSparkline(
      "#totalSpark",
      current.map((day) => {
        runningTotal += day.spend;
        return runningTotal;
      }),
      "#dda14a",
    );
  }

  function baseTooltip() {
    return {
      backgroundColor: cssVariable("--tooltip"),
      titleColor: cssVariable("--text"),
      bodyColor: cssVariable("--text-secondary"),
      footerColor: cssVariable("--text"),
      borderColor: cssVariable("--border-strong"),
      borderWidth: 1,
      padding: 11,
      cornerRadius: 8,
      titleFont: { size: 10, weight: "600" },
      bodyFont: { size: 10 },
      footerFont: { size: 10, weight: "600" },
      usePointStyle: true,
      boxWidth: 7,
      boxHeight: 7,
      boxPadding: 3,
      caretSize: 5,
    };
  }

  function initializeCharts() {
    if (!window.Chart) {
      $$(".chart-container").forEach((container) => {
        container.innerHTML = '<div class="empty-state"><strong>Charts could not be loaded</strong><span>Check your connection and reload the dashboard.</span></div>';
      });
      const donut = $(".donut-wrap");
      if (donut) {
        donut.querySelector("canvas").hidden = true;
        $("#costTotal").textContent = "—";
        $(".donut-center span").textContent = "Chart unavailable";
      }
      return;
    }

    Chart.defaults.font.family = "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    Chart.defaults.color = cssVariable("--muted");
    Chart.defaults.animation.duration = 450;

    charts.utilization = new Chart($("#utilizationChart"), {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            label: "Current period",
            data: [],
            borderColor: cssVariable("--accent"),
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBorderWidth: 2,
            pointHoverBackgroundColor: cssVariable("--accent"),
            pointHoverBorderColor: cssVariable("--surface"),
            tension: 0.34,
            fill: true,
            backgroundColor(context) {
              const { chart } = context;
              if (!chart.chartArea) return "rgba(115,103,240,0.08)";
              const gradient = chart.ctx.createLinearGradient(
                0,
                chart.chartArea.top,
                0,
                chart.chartArea.bottom,
              );
              gradient.addColorStop(0, "rgba(115,103,240,0.22)");
              gradient.addColorStop(0.75, "rgba(115,103,240,0.025)");
              gradient.addColorStop(1, "rgba(115,103,240,0)");
              return gradient;
            },
          },
          {
            label: "Previous period",
            data: [],
            borderColor: cssVariable("--muted"),
            borderWidth: 1.2,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 3,
            tension: 0.34,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip(),
            callbacks: {
              label(context) {
                return ` ${context.dataset.label}: ${Number(context.raw).toFixed(1)}%`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { maxTicksLimit: 7, maxRotation: 0, padding: 8, font: { size: 9 } },
          },
          y: {
            min: 0,
            max: 100,
            grid: { color: cssVariable("--grid"), drawTicks: false },
            border: { display: false },
            ticks: {
              stepSize: 25,
              padding: 10,
              font: { size: 9 },
              callback: (value) => `${value}%`,
            },
          },
        },
      },
    });

    charts.spend = new Chart($("#spendChart"), {
      type: "bar",
      data: {
        labels: [],
        datasets: GPUS.map((gpu) => ({
          label: gpu.short,
          data: [],
          backgroundColor: gpu.color,
          hoverBackgroundColor: gpu.color,
          borderRadius: 3,
          borderSkipped: false,
          maxBarThickness: 18,
          stack: "spend",
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip(),
            callbacks: {
              label(context) {
                return ` ${context.dataset.label}: ${currencyExact.format(Number(context.raw))}`;
              },
              footer(items) {
                const total = items.reduce((sum, item) => sum + Number(item.raw), 0);
                return `Total  ${currencyExact.format(total)}`;
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            border: { display: false },
            ticks: { maxTicksLimit: 7, maxRotation: 0, padding: 7, font: { size: 9 } },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: cssVariable("--grid"), drawTicks: false },
            border: { display: false },
            ticks: {
              maxTicksLimit: 5,
              padding: 9,
              font: { size: 9 },
              callback: (value) => compactCurrency(Number(value)),
            },
          },
        },
      },
    });

    charts.models = new Chart($("#modelsChart"), {
      type: "bar",
      data: {
        labels: [],
        datasets: [
          {
            label: "GPU hours",
            data: [],
            backgroundColor: [],
            borderRadius: 4,
            borderSkipped: false,
            barThickness: 13,
            maxBarThickness: 15,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", intersect: false },
        layout: { padding: { right: 10, top: 4 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip(),
            displayColors: false,
            callbacks: {
              label(context) {
                const suffix = state.modelMetric === "hours" ? " GPU hours" : " requests";
                return `${number.format(Number(context.raw))}${suffix}`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: cssVariable("--grid"), drawTicks: false },
            border: { display: false },
            ticks: {
              maxTicksLimit: 5,
              padding: 7,
              font: { size: 8 },
              callback: (value) => compactNumber(Number(value)),
            },
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: cssVariable("--text-secondary"),
              padding: 9,
              font: { size: 9 },
              crossAlign: "far",
            },
          },
        },
      },
    });

    charts.cost = new Chart($("#costChart"), {
      type: "doughnut",
      data: {
        labels: GPUS.map((gpu) => gpu.short),
        datasets: [
          {
            data: [],
            backgroundColor: GPUS.map((gpu) => gpu.color),
            borderColor: cssVariable("--surface"),
            borderWidth: 3,
            hoverBorderColor: cssVariable("--surface"),
            hoverOffset: 5,
            spacing: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "74%",
        radius: "91%",
        layout: { padding: 5 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip(),
            callbacks: {
              label(context) {
                const total = context.dataset.data.reduce((sum, value) => sum + Number(value), 0);
                const share = total ? (Number(context.raw) / total) * 100 : 0;
                return ` ${currency.format(Number(context.raw))} · ${share.toFixed(1)}%`;
              },
            },
          },
        },
      },
    });
  }

  function updateUtilizationChart(current, previous) {
    $("#utilizationNote").textContent = `Daily average · ${daysInRange()} ${daysInRange() === 1 ? "day" : "days"}`;
    if (!charts.utilization) return;

    const selectedGpu = GPUS.findIndex((gpu) => gpu.type === state.gpu);
    const getValue = (day) =>
      selectedGpu < 0
        ? day.utilization
        : day.gpus[selectedGpu].utilization;

    charts.utilization.data.labels = current.map((day) => shortDate.format(day.date));
    charts.utilization.data.datasets[0].data = current.map(getValue);
    charts.utilization.data.datasets[1].data = previous.map(getValue);
    charts.utilization.data.datasets[0].label = state.gpu === "all" ? "Current period" : `${state.gpu} current`;
    charts.utilization.data.datasets[1].label = state.gpu === "all" ? "Previous period" : `${state.gpu} previous`;
    charts.utilization.update();
  }

  function updateSpendChart(current) {
    $("#spendLegend").innerHTML = GPUS.map(
      (gpu) => `<span><i style="background:${gpu.color}"></i>${gpu.short}</span>`,
    ).join("");
    if (!charts.spend) return;
    charts.spend.data.labels = current.map((day) => shortDate.format(day.date));
    charts.spend.data.datasets.forEach((dataset, index) => {
      dataset.data = current.map((day) => Number(day.gpus[index].spend.toFixed(2)));
    });
    charts.spend.update();
  }

  function updateModelsChart(current) {
    const metric = state.modelMetric;
    const modelData = MODELS.map((model, index) => ({
      ...model,
      value: current.reduce((sum, day) => sum + day.models[index][metric], 0),
    }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    const total = MODELS.reduce(
      (sum, _, index) => sum + current.reduce((daySum, day) => daySum + day.models[index][metric], 0),
      0,
    );

    $("#modelTotal").textContent = metric === "hours" ? `${number.format(total)} hrs` : compactNumber(total);
    $("#modelTotalLabel").textContent = metric === "hours" ? "GPU hours in selected period" : "Requests in selected period";
    if (!charts.models) return;

    charts.models.data.labels = modelData.map((model) => model.name);
    charts.models.data.datasets[0].data = modelData.map((model) => Math.round(model.value));
    charts.models.data.datasets[0].backgroundColor = modelData.map((model) => model.color);
    charts.models.data.datasets[0].label = metric === "hours" ? "GPU hours" : "Requests";
    charts.models.update();
  }

  function updateCostChart(current) {
    const totals = GPUS.map((_, index) =>
      current.reduce((sum, day) => sum + day.gpus[index].spend, 0),
    );
    const total = totals.reduce((sum, value) => sum + value, 0);
    $("#costTotal").textContent = currency.format(total);
    $("#costLegend").innerHTML = GPUS.map((gpu, index) => {
      const share = total ? (totals[index] / total) * 100 : 0;
      return `<div class="cost-legend-row"><div class="cost-legend-name"><i style="background:${gpu.color}"></i><span>${gpu.type}</span></div><div class="cost-legend-value">${currency.format(totals[index])}<small>${share.toFixed(1)}%</small></div></div>`;
    }).join("");

    const largestIndex = totals.indexOf(Math.max(...totals));
    const largestShare = total ? (totals[largestIndex] / total) * 100 : 0;
    $("#costFooterNote").textContent = total
      ? `${GPUS[largestIndex].short} leads at ${largestShare.toFixed(0)}%`
      : "No spend in range";

    if (!charts.cost) return;
    charts.cost.data.datasets[0].data = totals.map((value) => Number(value.toFixed(2)));
    charts.cost.update();
  }

  function filteredDeployments() {
    const start = state.start.getTime();
    const end = state.end.getTime() + DAY - 1;
    const query = state.query.trim().toLowerCase();
    return deployments.filter((deployment) => {
      const timestamp = deployment.startedAt.getTime();
      const inRange = timestamp >= start && timestamp <= end;
      const matchesStatus = state.status === "all" || deployment.status === state.status;
      const haystack = `${deployment.name} ${deployment.id} ${deployment.model} ${deployment.gpu} ${deployment.region.code}`.toLowerCase();
      return inRange && matchesStatus && (!query || haystack.includes(query));
    });
  }

  function relativeTime(date) {
    const minutes = Math.max(0, Math.floor((now - date) / 60000));
    if (minutes < 2) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return shortDate.format(date);
  }

  function renderDeployments() {
    visibleDeployments = filteredDeployments();
    const visibleCount = state.showAll
      ? visibleDeployments.length
      : Math.min(TABLE_PAGE_SIZE, visibleDeployments.length);
    const rows = visibleDeployments.slice(0, visibleCount);

    $("#deploymentCount").textContent = `${visibleDeployments.length} total`;
    $("#deploymentRows").innerHTML = rows
      .map((deployment) => {
        const model = MODELS.find((item) => item.name === deployment.model);
        const statusClass = deployment.status.toLowerCase();
        return `<tr>
          <td><div class="deployment-name"><span class="deployment-glyph">${deployment.name.charAt(0).toUpperCase()}</span><span><strong>${deployment.name}</strong><small>${deployment.id}</small></span></div></td>
          <td><div class="model-cell"><i class="model-dot" style="background:${model?.color || "#7c6cf2"}"></i>${deployment.model}</div></td>
          <td><div class="compute-cell"><strong>${deployment.gpuCount}× ${deployment.gpu}</strong><small>${deployment.gpuCount * 8} vCPU · ${deployment.gpuCount * 32} GB RAM</small></div></td>
          <td><div class="region-cell"><span class="region-flag">${deployment.region.flag}</span>${deployment.region.code}</div></td>
          <td><span class="status-chip ${statusClass}"><i></i>${deployment.status}</span></td>
          <td><span title="${longDate.format(deployment.startedAt)}">${relativeTime(deployment.startedAt)}</span></td>
          <td class="numeric cost-cell">${currencyExact.format(deployment.cost)}</td>
        </tr>`;
      })
      .join("");

    const isEmpty = visibleDeployments.length === 0;
    $("#emptyState").hidden = !isEmpty;
    $("table").hidden = isEmpty;
    $("#tableSummary").textContent = isEmpty
      ? "No matching deployments"
      : `Showing ${visibleCount} of ${visibleDeployments.length} deployments`;

    const viewAll = $("#viewAllButton");
    viewAll.disabled = visibleDeployments.length <= TABLE_PAGE_SIZE;
    viewAll.innerHTML = state.showAll && visibleDeployments.length > TABLE_PAGE_SIZE
      ? 'Show fewer<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>'
      : 'View all deployments<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>';
    $("#exportButton").disabled = isEmpty;
  }

  function renderAll() {
    const current = currentRange();
    const previous = previousRange();
    renderKPIs(current, previous);
    updateUtilizationChart(current, previous);
    updateSpendChart(current);
    updateModelsChart(current);
    updateCostChart(current);
    renderDeployments();
  }

  function updateDateControls() {
    $("#startDate").value = toISODate(state.start);
    $("#endDate").value = toISODate(state.end);
    $$(".preset-group button").forEach((button) => {
      button.classList.toggle("active", Number(button.dataset.days) === state.preset);
    });
  }

  function setPreset(days) {
    state.preset = days;
    state.start = addDays(TODAY, -(days - 1));
    state.end = TODAY;
    state.showAll = false;
    updateDateControls();
    renderAll();
  }

  function setCustomDates() {
    const startValue = $("#startDate").value;
    const endValue = $("#endDate").value;
    if (!startValue || !endValue) return;
    let start = fromISODate(startValue);
    let end = fromISODate(endValue);
    start = new Date(clamp(start.getTime(), MIN_DATE.getTime(), TODAY.getTime()));
    end = new Date(clamp(end.getTime(), MIN_DATE.getTime(), TODAY.getTime()));
    if (start > end) [start, end] = [end, start];
    state.start = start;
    state.end = end;
    state.preset = null;
    state.showAll = false;
    updateDateControls();
    renderAll();
  }

  function applyChartTheme() {
    if (!window.Chart) return;
    Chart.defaults.color = cssVariable("--muted");
    Object.values(charts).forEach((chart) => {
      if (chart.options.plugins?.tooltip) {
        const callbacks = chart.options.plugins.tooltip.callbacks;
        Object.assign(chart.options.plugins.tooltip, baseTooltip(), { callbacks });
      }
      Object.values(chart.options.scales || {}).forEach((scale) => {
        if (scale.ticks) scale.ticks.color = cssVariable("--muted");
        if (scale.grid && scale.grid.display !== false) scale.grid.color = cssVariable("--grid");
      });
      chart.update("none");
    });

    if (charts.utilization) {
      const xTicks = charts.utilization.options.scales.x.ticks;
      const yTicks = charts.utilization.options.scales.y.ticks;
      xTicks.color = cssVariable("--muted");
      yTicks.color = cssVariable("--muted");
      charts.utilization.data.datasets[0].borderColor = cssVariable("--accent");
      charts.utilization.data.datasets[0].pointHoverBackgroundColor = cssVariable("--accent");
      charts.utilization.data.datasets[0].pointHoverBorderColor = cssVariable("--surface");
      charts.utilization.data.datasets[1].borderColor = cssVariable("--muted");
      charts.utilization.update("none");
    }
    if (charts.models) {
      charts.models.options.scales.y.ticks.color = cssVariable("--text-secondary");
      charts.models.update("none");
    }
    if (charts.cost) {
      charts.cost.data.datasets[0].borderColor = cssVariable("--surface");
      charts.cost.data.datasets[0].hoverBorderColor = cssVariable("--surface");
      charts.cost.update("none");
    }
  }

  function updateThemeButton() {
    const isDark = document.documentElement.dataset.theme === "dark";
    $("#themeToggle").setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
    $("#themeToggle").title = `Switch to ${isDark ? "light" : "dark"} mode`;
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timeout);
    showToast.timeout = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function exportDeployments() {
    if (!visibleDeployments.length) return;
    const escape = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ["Deployment ID", "Name", "Model", "GPU Type", "GPU Count", "Region", "Status", "Started At", "Cost USD"],
      ...visibleDeployments.map((deployment) => [
        deployment.id,
        deployment.name,
        deployment.model,
        deployment.gpu,
        deployment.gpuCount,
        deployment.region.code,
        deployment.status,
        deployment.startedAt.toISOString(),
        deployment.cost.toFixed(2),
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `axiom-deployments-${toISODate(state.start)}-to-${toISODate(state.end)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${visibleDeployments.length} sample deployments`);
  }

  function closeNavigation() {
    document.body.classList.remove("nav-open");
    $("#mobileMenu").setAttribute("aria-expanded", "false");
  }

  function setupEvents() {
    $$(".preset-group button").forEach((button) => {
      button.addEventListener("click", () => setPreset(Number(button.dataset.days)));
    });
    $("#startDate").addEventListener("change", setCustomDates);
    $("#endDate").addEventListener("change", setCustomDates);

    $("#gpuFilter").insertAdjacentHTML(
      "beforeend",
      GPUS.map((gpu) => `<option value="${gpu.type}">${gpu.type}</option>`).join(""),
    );
    $("#gpuFilter").addEventListener("change", (event) => {
      state.gpu = event.target.value;
      updateUtilizationChart(currentRange(), previousRange());
    });

    $$(".segmented-control button").forEach((button) => {
      button.addEventListener("click", () => {
        state.modelMetric = button.dataset.metric;
        $$(".segmented-control button").forEach((item) =>
          item.classList.toggle("active", item === button),
        );
        updateModelsChart(currentRange());
      });
    });

    $("#deploymentSearch").addEventListener("input", (event) => {
      state.query = event.target.value;
      state.showAll = false;
      renderDeployments();
    });
    $("#statusFilter").addEventListener("change", (event) => {
      state.status = event.target.value;
      state.showAll = false;
      renderDeployments();
    });
    $("#viewAllButton").addEventListener("click", () => {
      state.showAll = !state.showAll;
      renderDeployments();
    });
    $("#exportButton").addEventListener("click", exportDeployments);

    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("axiom-theme", next);
      } catch (_) {}
      updateThemeButton();
      applyChartTheme();
    });

    $("#mobileMenu").addEventListener("click", () => {
      document.body.classList.add("nav-open");
      $("#mobileMenu").setAttribute("aria-expanded", "true");
    });
    $("#sidebarClose").addEventListener("click", closeNavigation);
    $("#sidebarScrim").addEventListener("click", closeNavigation);
    $$(".nav-link").forEach((link) => link.addEventListener("click", closeNavigation));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeNavigation();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) closeNavigation();
    });

    let scrollTicking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
          const sections = ["overview", "utilization", "spend", "models", "deployments"];
          const position = window.scrollY + 160;
          let active = "overview";
          sections.forEach((id) => {
            const section = document.getElementById(id);
            if (section && section.offsetTop <= position) active = id;
          });
          $$(".nav-link").forEach((link) =>
            link.classList.toggle("active", link.dataset.section === active),
          );
          scrollTicking = false;
        });
      },
      { passive: true },
    );
  }

  function initialize() {
    const hour = now.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    $("#pageTitle").textContent = `${greeting}, Alex`;
    $("#navDeploymentCount").textContent = deployments.filter(
      (deployment) => deployment.status === "Running" || deployment.status === "Deploying",
    ).length;

    ["#startDate", "#endDate"].forEach((selector) => {
      $(selector).min = toISODate(MIN_DATE);
      $(selector).max = toISODate(TODAY);
    });
    updateDateControls();
    updateThemeButton();
    setupEvents();
    initializeCharts();
    renderAll();
  }

  initialize();
})();