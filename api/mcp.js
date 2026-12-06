// src/mcp/handler.ts
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

// src/mcp/server.ts
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// src/core/textPlaceholders.ts
var chartTextPlaceholders = {
  title: "\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A \u0433\u0440\u0430\u0444\u0438\u043A\u0430",
  subtitle: "\u041F\u043E\u0434\u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A \u0433\u0440\u0430\u0444\u0438\u043A\u0430",
  note: "\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439 \u043A \u0433\u0440\u0430\u0444\u0438\u043A\u0443",
  source: "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A: \u0434\u0430\u043D\u043D\u044B\u0435 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F",
  xAxisTitle: "\u041F\u043E\u0434\u043F\u0438\u0441\u044C \u043E\u0441\u0438 X",
  yAxisTitle: "\u041F\u043E\u0434\u043F\u0438\u0441\u044C \u043E\u0441\u0438 Y"
};

// src/core/colorPalettes.ts
var mixColor = (first, second, amount) => {
  const channels = (color) => [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16));
  const left = channels(first), right = channels(second);
  return `#${left.map((value, index) => Math.round(value + (right[index] - value) * amount).toString(16).padStart(2, "0")).join("")}`;
};
var DEFAULT_GRADIENT_COLORS = ["#3b4cc0", "#b40426"];
var gradientPalette = (anchors, count = 7) => {
  const steps = Number.isFinite(count) ? Math.max(2, Math.round(count)) : 7;
  if (count === 1) return [anchors.length === 3 ? anchors[1] : mixColor(anchors[0], anchors[1], 0.5)];
  return Array.from({ length: steps }, (_, index) => {
    const position = index / (steps - 1);
    if (anchors.length === 2) return mixColor(anchors[0], anchors[1], position);
    return position <= 0.5 ? mixColor(anchors[0], anchors[1], position * 2) : mixColor(anchors[1], anchors[2], (position - 0.5) * 2);
  });
};
var chartPalettes = [
  { id: "rose-purple", label: "\u0421\u0438\u0440\u0435\u043D\u044C", colors: ["#59358b", "#884aa0", "#a85ca4", "#cb7faf", "#df97b5", "#f3b9c4", "#f9ddd9"] },
  { id: "yellow-red", label: "\u041F\u043B\u0430\u043C\u044F", colors: ["#870529", "#bc2300", "#e95d00", "#f39700", "#fac64a", "#ffe79b", "#ffffb2"] },
  { id: "sunset", label: "\u0417\u0430\u043A\u0430\u0442", colors: ["#4c1d91", "#8e0e9c", "#c31a96", "#e73d87", "#f37c67", "#f2a75e", "#e5d49a"] },
  { id: "yellow-blue", label: "\u041E\u043A\u0435\u0430\u043D", colors: ["#29175c", "#08639d", "#0094ad", "#16b7ae", "#99dbbf", "#d8f3cd", "#ffffdf"] },
  // ColorBrewer Spectral, eleven classes: github.com/axismaps/colorbrewer.
  { id: "spectral-11", label: "Spectral 11", colors: ["#9e0142", "#d53e4f", "#f46d43", "#fdae61", "#fee08b", "#ffffbf", "#e6f598", "#abdda4", "#66c2a5", "#3288bd", "#5e4fa2"] },
  { id: "sequential", label: "Viridis", colors: ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"] },
  { id: "diverging", label: "\u0413\u0440\u0430\u0434\u0438\u0435\u043D\u0442", colors: gradientPalette(DEFAULT_GRADIENT_COLORS) },
  { id: "mono", label: "\u041C\u043E\u043D\u043E\u0445\u0440\u043E\u043C\u043D\u0430\u044F", colors: ["#202027", "#4c4b53", "#74727c", "#9d9ba3", "#c2c0c6", "#dedde1"] }
];

// src/entities/chart/model/defaults.ts
var DEFAULT_CANVAS = {
  width: 1e3,
  height: 750,
  background: "#ffffff"
};
var DEFAULT_COMPOSITION_SPACING = {
  canvasInsets: { top: 24, right: 24, bottom: 24, left: 32 },
  titleSubtitle: 12,
  headerPlot: 28,
  headerLegend: 20,
  legendPlot: 24,
  plotFooter: 24,
  noteSource: 10,
  axisTickLabel: 8,
  xAxisLabelTitle: 14,
  yAxisLabelTitle: 14,
  directLabelPlot: 16,
  tickLength: 6
};
var DEFAULT_CHART_PALETTE = chartPalettes.find((palette) => palette.id === "spectral-11").colors;
var defaultChartTextStyle = (size, weight = 400, color = "#2b2b2b") => ({
  fontFamily: "Onest, sans-serif",
  size,
  color,
  weight,
  italic: false,
  lineHeight: 120,
  align: "left"
});

// src/entities/chart/model/defaultChartConfig.ts
function createDefaultChartConfig() {
  const spacing = DEFAULT_COMPOSITION_SPACING;
  const defaultPalette = [...DEFAULT_CHART_PALETTE];
  return {
    canvasPreset: "presentation-standard",
    canvasWidth: DEFAULT_CANVAS.width,
    canvasHeight: DEFAULT_CANVAS.height,
    canvasBackground: DEFAULT_CANVAS.background,
    autoFitCanvas: true,
    canvasMarginTop: spacing.canvasInsets.top,
    canvasMarginRight: spacing.canvasInsets.right,
    canvasMarginBottom: spacing.canvasInsets.bottom,
    canvasMarginLeft: spacing.canvasInsets.left,
    titleSubtitleGap: spacing.titleSubtitle,
    headerPlotGap: spacing.headerPlot,
    headerLegendGap: spacing.headerLegend,
    legendPlotGap: spacing.legendPlot,
    plotFooterGap: spacing.plotFooter,
    noteSourceGap: spacing.noteSource,
    kind: "bar",
    connectIrregularPoints: true,
    preferredDataSelection: { xField: "month", yFields: ["revenue"], seriesField: "" },
    xField: "month",
    yField: "revenue",
    yFields: ["revenue"],
    seriesField: "",
    aggregation: "none",
    valueMode: "absolute",
    missingMode: "gap",
    title: chartTextPlaceholders.title,
    showTitle: true,
    showSubtitle: true,
    showNote: true,
    showSource: true,
    subtitle: chartTextPlaceholders.subtitle,
    note: chartTextPlaceholders.note,
    source: chartTextPlaceholders.source,
    titleText: defaultChartTextStyle(42, 700),
    subtitleText: defaultChartTextStyle(25, 400, "#666666"),
    axisTitleText: defaultChartTextStyle(20, 600),
    axisLabelText: defaultChartTextStyle(18, 400, "#555555"),
    xAxisTitleText: defaultChartTextStyle(20, 600),
    yAxisTitleText: defaultChartTextStyle(20, 600),
    xAxisLabelText: defaultChartTextStyle(18, 400, "#555555"),
    yAxisLabelText: defaultChartTextStyle(18, 400, "#555555"),
    legendText: defaultChartTextStyle(19),
    valueText: defaultChartTextStyle(17, 600),
    noteText: defaultChartTextStyle(18, 400, "#666666"),
    sourceText: defaultChartTextStyle(18, 400, "#666666"),
    showValues: false,
    numberLocale: "ru-RU",
    numberDecimals: null,
    numberOperation: "none",
    numberFactor: 1,
    numberPrefix: "",
    numberSuffix: "",
    yAxisAffixScope: "all",
    xAxisNumberPrefix: "",
    xAxisNumberSuffix: "",
    xAxisAffixScope: "all",
    valueLabelAffixesLinked: true,
    numberGrouping: true,
    valueLabelPosition: "auto",
    valueLabelAutoContrast: true,
    valueLabelHideOverlap: true,
    barValueLabelAbsorption: false,
    barValueLabelInsidePosition: "end",
    barValueLabelOutsidePosition: "end",
    barValueLabelAbsorptionPadding: 10,
    xAxisTitle: chartTextPlaceholders.xAxisTitle,
    yAxisTitle: chartTextPlaceholders.yAxisTitle,
    xAxisTitleGap: spacing.xAxisLabelTitle,
    yAxisTitleGap: spacing.yAxisLabelTitle,
    xAxisLabelGap: spacing.axisTickLabel,
    yAxisLabelGap: spacing.axisTickLabel,
    xAxisPosition: "bottom",
    yAxisPosition: "left",
    showXAxisTitle: false,
    showYAxisTitle: false,
    showXAxisLabels: true,
    showYAxisLabels: true,
    showXAxisLine: true,
    showYAxisLine: false,
    axisLineColor: "#55515e",
    axisLineWidth: 1,
    axisLineType: "solid",
    showXTicks: true,
    showYTicks: false,
    tickLength: spacing.tickLength,
    yAxisScaleType: "linear",
    showZeroLine: false,
    zeroLineColor: "#8a8791",
    zeroLineWidth: 1,
    zeroLineType: "solid",
    xAxisLabelRotate: "auto",
    xAxisLabelOverflow: "auto",
    elementStyles: {},
    seriesStyles: {},
    annotations: [],
    color: defaultPalette[0],
    paletteName: "spectral-11",
    palette: defaultPalette,
    paletteGradientColors: [...DEFAULT_GRADIENT_COLORS],
    barWidth: 68,
    barFillOpacity: 1,
    barBorderColor: void 0,
    barBorderWidth: 0,
    barBorderRadius: 0,
    barSeriesGap: 30,
    barOrientation: "vertical",
    barCategorySort: "none",
    barCategorySortSeries: "",
    areaFillOpacity: 1,
    stepPosition: "end",
    intervalFillOpacity: 0.18,
    showLegend: false,
    legendPosition: "top",
    showDirectLabels: false,
    directLabelText: defaultChartTextStyle(19, 600),
    directLabelGap: spacing.directLabelPlot,
    showDirectLabelLines: false,
    directLabelLineWidth: 1,
    directLabelLineType: "solid",
    scatterPointSize: 10,
    scatterSizeMin: 6,
    scatterSizeMax: 42,
    scatterSizeLegend: true,
    scatterSizeLegendTitle: "\u0420\u0430\u0437\u043C\u0435\u0440",
    scatterSizeLegendPosition: "top-left",
    scatterOpacity: 0.78,
    scatterBorderWidth: 1,
    scatterHollow: false,
    scatterShowLabels: false,
    scatterLabelPosition: "auto",
    scatterTrendline: false,
    scatterTrendWidth: 2,
    scatterTrendType: "dashed",
    scatterTrendBand: false,
    scatterTrendBandOpacity: 0.12,
    scatterXReference: null,
    scatterYReference: null,
    scatterReferenceColor: "#8a8791",
    scatterReferenceWidth: 1.5,
    scatterReferenceType: "dashed",
    scatterQuadrants: false,
    scatterQuadrantColors: ["#dfeee8", "#e7eef8", "#f8e5e3", "#f2eadb"],
    scatterQuadrantLabels: ["", "", "", ""],
    scatterDiagonal: false,
    scatterDiagonalColor: "#8a8791",
    scatterDiagonalWidth: 1.5,
    scatterDiagonalType: "dashed",
    axisTitleMode: "standard",
    showHorizontalGrid: true,
    showVerticalGrid: false,
    gridColor: "#d9d7df",
    gridWidth: 1,
    gridType: "solid",
    categoryAxisLabelAlignment: "plot",
    categoryLabelOverrides: {},
    legendMarker: "auto",
    xAxisMin: "",
    xAxisMax: "",
    xAxisStep: null,
    dateAxisStepUnit: "auto",
    yAxisMin: null,
    yAxisMax: null,
    yAxisStep: null,
    dateLabelFormat: "auto",
    distributionLayoutMode: "measures",
    distributionCategoryOrder: [],
    distributionCategoryStyles: {},
    distributionOrientation: "horizontal",
    distributionPointSize: 8,
    distributionPointOpacity: 0.4,
    distributionTickWidth: 2,
    distributionJitter: 0.32,
    distributionWidth: 72,
    distributionBandwidth: 0.14,
    distributionViolinMode: "full",
    distributionViolinSummaryMode: "box",
    distributionViolinShowWhiskers: true,
    distributionViolinHalfSide: "second",
    distributionRaincloudPointMode: "overlay",
    distributionShowPoints: true,
    distributionShowAllPoints: false,
    distributionSummaryStatistic: "median",
    distributionSummaryWidth: 3,
    distributionSummaryLength: 100,
    distributionShowOutliers: true,
    distributionBinCount: 12,
    distributionHistogramMin: null,
    distributionHistogramMax: null,
    distributionHistogramLabels: "none",
    distributionHistogramRangeDecimals: 1,
    distributionDensityFillOpacity: 0.2,
    distributionRidgelineOverlap: 35,
    distributionShowLabels: false,
    distributionLabelPosition: "right",
    slopeShowValues: true,
    slopeShowSeriesNames: true,
    slopeShowChange: false,
    slopeChangeFormat: "absolute",
    slopeChangePosition: "middle",
    slopeChangePercentDecimals: 0,
    slopeColorByChange: false,
    slopeIncreaseColor: "#168a72",
    slopeDecreaseColor: "#db5a5a",
    slopeNeutralColor: "#777580",
    movingAverageWindow: 12,
    movingAverageRawOpacity: 0.22,
    heatmapScaleMode: "diverging",
    heatmapLowColor: "#2c6aa8",
    heatmapMidColor: "#f5f5f2",
    heatmapHighColor: "#c83e4d",
    heatmapMidpoint: 0,
    heatmapShowScale: true,
    heatmapScalePosition: "right",
    heatmapCellGap: 1,
    heatmapRowSort: "none",
    heatmapRowSortDirection: "descending",
    heatmapMissingColor: "#e8e7eb",
    heatmapMissingLabel: "\u2014",
    treemapGap: 2,
    treemapGroupGap: 5,
    treemapShowGroupLabels: true,
    treemapShowLeafLabels: true,
    treemapShowGroupValues: true,
    treemapShowLeafValues: false,
    treemapGroupLabelPosition: "top-left",
    treemapLabelPosition: "bottom-right",
    treemapGroupText: defaultChartTextStyle(16, 700),
    treemapLeafText: defaultChartTextStyle(14, 400),
    treemapHiddenCategories: [],
    treemapValueFormat: "absolute"
  };
}

// src/core/timeFrequency.ts
var LABELS = {
  daily: "\u0414\u043D\u0435\u0432\u043D\u044B\u0435",
  weekly: "\u041D\u0435\u0434\u0435\u043B\u044C\u043D\u044B\u0435",
  monthly: "\u041C\u0435\u0441\u044F\u0447\u043D\u044B\u0435",
  quarterly: "\u041A\u0432\u0430\u0440\u0442\u0430\u043B\u044C\u043D\u044B\u0435",
  semiannual: "\u041F\u043E\u043B\u0443\u0433\u043E\u0434\u043E\u0432\u044B\u0435",
  annual: "\u0413\u043E\u0434\u043E\u0432\u044B\u0435",
  irregular: "\u041D\u0435\u0440\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435"
};
function notationFrequency(value) {
  if (typeof value !== "string") return null;
  const text3 = value.trim();
  if (/^(?:YR)?\d{4}$/i.test(text3)) return "annual";
  if (/^(?:\d{4}[- ]?Q[1-4]|Q[1-4][ -]?\d{4})$/i.test(text3)) return "quarterly";
  if (/^\d{4}[- ]?(?:S|H)[12]$/i.test(text3)) return "semiannual";
  if (/^(?:\d{4}[- ]?M(?:0?[1-9]|1[0-2])|\d{4}-(?:0[1-9]|1[0-2]))$/i.test(text3)) return "monthly";
  if (/^\d{4}-?W\d{2}$/i.test(text3)) return "weekly";
  if (/^\d{4}[/]\d{2,4}$/.test(text3)) return "annual";
  return null;
}
var isEndOfMonth = (date) => date.getDate() === new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
var monthDistance = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
function isoWeekParts(value) {
  const timestamp = Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  const date = new Date(timestamp);
  const isoDay = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() + 3 - isoDay);
  const year = date.getUTCFullYear();
  const januaryFourth = new Date(Date.UTC(year, 0, 4));
  const firstThursday = new Date(januaryFourth);
  firstThursday.setUTCDate(januaryFourth.getUTCDate() + 3 - (januaryFourth.getUTCDay() + 6) % 7);
  return { year, week: 1 + Math.round((date.getTime() - firstThursday.getTime()) / 6048e5) };
}
function dateFromIsoWeek(year, week) {
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return null;
  const januaryFourth = new Date(year, 0, 4);
  const monday = new Date(year, 0, 4 - (januaryFourth.getDay() + 6) % 7 + (week - 1) * 7);
  const actual = isoWeekParts(monday);
  return actual.year === year && actual.week === week ? monday : null;
}
function intervalFrequency(dates) {
  const sorted = [...new Map(dates.map((date) => [date.getTime(), date])).values()].sort((a, b) => a.getTime() - b.getTime());
  if (sorted.length < 2) return { frequency: "irregular", confidence: 40 };
  const pairs = sorted.slice(1).map((date, index) => ({ a: sorted[index], b: date }));
  const monthSteps = pairs.map(({ a, b }) => ({
    months: monthDistance(a, b),
    aligned: a.getDate() === b.getDate() || isEndOfMonth(a) && isEndOfMonth(b)
  }));
  const aligned = monthSteps.filter((step) => step.aligned && step.months > 0);
  if (aligned.length / pairs.length >= 0.7) {
    const steps = aligned.map((step) => step.months);
    const candidates = [["annual", 12], ["semiannual", 6], ["quarterly", 3], ["monthly", 1]];
    for (const [frequency, base] of candidates) {
      const matches = steps.filter((step) => step % base === 0 && step <= base * 3).length;
      if (matches / pairs.length >= 0.7 && !steps.some((step) => step < base)) return { frequency, confidence: Math.round(matches / pairs.length * 100) };
    }
  }
  const daySteps = pairs.map(({ a, b }) => (b.getTime() - a.getTime()) / 864e5);
  const weekly = daySteps.filter((days2) => days2 >= 5 && days2 <= 10 || days2 % 7 === 0 && days2 <= 21).length;
  if (weekly / pairs.length >= 0.7) return { frequency: "weekly", confidence: Math.round(weekly / pairs.length * 100) };
  const daily = daySteps.filter((days2) => days2 >= 1 && days2 <= 4).length;
  if (daily / pairs.length >= 0.7) return { frequency: "daily", confidence: Math.round(daily / pairs.length * 100) };
  return { frequency: "irregular", confidence: 60 };
}
function inferTimeProfile(rawValues, values) {
  const notation = rawValues.map(notationFrequency).filter((value) => value != null);
  if (notation.length) {
    const counts = notation.reduce((result2, value) => ({ ...result2, [value]: (result2[value] ?? 0) + 1 }), {});
    const frequency = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const confidence = Math.round(counts[frequency] / notation.length * 100);
    if (confidence >= 70) return { frequency, label: LABELS[frequency], confidence, source: "notation" };
  }
  const dates = values.filter((value) => value instanceof Date && !Number.isNaN(value.getTime()));
  if (dates.length < 2) return null;
  const result = intervalFrequency(dates);
  return { ...result, label: LABELS[result.frequency], source: "intervals" };
}
var dateFormats = {
  longMonth: new Intl.DateTimeFormat("ru-RU", { month: "long" }),
  dayMonth: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" }),
  fullDate: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }),
  longMonthYear: new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }),
  shortMonthShortYear: new Intl.DateTimeFormat("ru-RU", { month: "short", year: "2-digit" }),
  shortMonthYear: new Intl.DateTimeFormat("ru-RU", { month: "short", year: "numeric" }),
  dayShortMonthYear: new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", year: "numeric" })
};

// src/core/normalization.ts
var MISSING = /* @__PURE__ */ new Set([
  "",
  "na",
  "n/a",
  "n.a.",
  "n.a",
  "n.d.",
  "n.d",
  "nd",
  "#n/a",
  "#na",
  "null",
  "none",
  "nan",
  "nil",
  "missing",
  "not available",
  "not applicable",
  "\u043D\u0435\u0442",
  "\u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445",
  "\u043D/\u0434",
  "\u043F\u0440\u043E\u043F\u0443\u0441\u043A"
]);
var CONTEXT_MISSING = {
  ".": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0442",
  "..": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0442 \u0437\u0430 \u043F\u0435\u0440\u0438\u043E\u0434",
  "...": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u043C\u044B",
  "\u2026": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0442",
  ":": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0442",
  "-": "\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442",
  "\u2013": "\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442",
  "\u2014": "\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442",
  x: "\u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u043C\u043E \u0438\u043B\u0438 \u0441\u043A\u0440\u044B\u0442\u043E",
  "\u0445": "\u0441\u043E\u043F\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435\u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E",
  "(x)": "\u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u043C\u043E",
  "(\u0445)": "\u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u043C\u043E",
  "(na)": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B",
  "(n/a)": "\u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B",
  np: "\u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u043D\u0435 \u0443\u0447\u0430\u0441\u0442\u0432\u043E\u0432\u0430\u043B",
  f: "\u0441\u043B\u0438\u0448\u043A\u043E\u043C \u043D\u0435\u043D\u0430\u0434\u0451\u0436\u043D\u043E \u0434\u043B\u044F \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u0438",
  d: "\u0441\u043A\u0440\u044B\u0442\u043E \u0434\u043B\u044F \u0437\u0430\u0449\u0438\u0442\u044B \u0434\u0430\u043D\u043D\u044B\u0445",
  s: "\u043D\u0435 \u0441\u043E\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u0441\u0442\u0430\u043D\u0434\u0430\u0440\u0442\u0443 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u0438",
  z: "\u043C\u0435\u043D\u044C\u0448\u0435 \u043F\u043E\u043B\u043E\u0432\u0438\u043D\u044B \u0435\u0434\u0438\u043D\u0438\u0446\u044B \u0438\u0437\u043C\u0435\u0440\u0435\u043D\u0438\u044F",
  c: "\u043A\u043E\u043D\u0444\u0438\u0434\u0435\u043D\u0446\u0438\u0430\u043B\u044C\u043D\u043E"
};
var FLAG_CODES = /* @__PURE__ */ new Set(["p", "r", "e", "b", "i", "u", "c", "s", "x", "f", "d", "z"]);
var YEAR_NAME_HINT = /(^|[\s_-])(years?|год|годы|года)([\s_-]|$)/i;
var isPeriodColumnName = (name) => /^(?:time[\s_-]+)?period(?:\s*\[[^\]]+\])?$|^период(?:\s*\[[^\]]+\])?$/i.test(name.trim()) || YEAR_NAME_HINT.test(name);
var fourDigitYear = /^(?:YR)?[1-9]\d{3}$/i;
function resemblesAnnualColumn(values) {
  let years2 = 0, present = 0;
  for (const value of values) {
    if (value == null) continue;
    const text3 = cleanText(value).toLowerCase();
    if (MISSING.has(text3) || CONTEXT_MISSING[text3]) continue;
    present++;
    if (fourDigitYear.test(text3)) years2++;
  }
  return present > 0 && years2 / present >= 0.85;
}
var MONTHS = {
  january: 1,
  jan: 1,
  \u044F\u043D\u0432\u0430\u0440\u044C: 1,
  \u044F\u043D\u0432\u0430\u0440\u044F: 1,
  \u044F\u043D\u0432: 1,
  february: 2,
  feb: 2,
  \u0444\u0435\u0432\u0440\u0430\u043B\u044C: 2,
  \u0444\u0435\u0432\u0440\u0430\u043B\u044F: 2,
  \u0444\u0435\u0432: 2,
  march: 3,
  mar: 3,
  \u043C\u0430\u0440\u0442: 3,
  \u043C\u0430\u0440\u0442\u0430: 3,
  \u043C\u0430\u0440: 3,
  april: 4,
  apr: 4,
  \u0430\u043F\u0440\u0435\u043B\u044C: 4,
  \u0430\u043F\u0440\u0435\u043B\u044F: 4,
  \u0430\u043F\u0440: 4,
  may: 5,
  \u043C\u0430\u0439: 5,
  \u043C\u0430\u044F: 5,
  june: 6,
  jun: 6,
  \u0438\u044E\u043D\u044C: 6,
  \u0438\u044E\u043D\u044F: 6,
  \u0438\u044E\u043D: 6,
  july: 7,
  jul: 7,
  \u0438\u044E\u043B\u044C: 7,
  \u0438\u044E\u043B\u044F: 7,
  \u0438\u044E\u043B: 7,
  august: 8,
  aug: 8,
  \u0430\u0432\u0433\u0443\u0441\u0442: 8,
  \u0430\u0432\u0433\u0443\u0441\u0442\u0430: 8,
  \u0430\u0432\u0433: 8,
  september: 9,
  sep: 9,
  sept: 9,
  \u0441\u0435\u043D\u0442\u044F\u0431\u0440\u044C: 9,
  \u0441\u0435\u043D\u0442\u044F\u0431\u0440\u044F: 9,
  \u0441\u0435\u043D: 9,
  \u0441\u0435\u043D\u0442: 9,
  october: 10,
  oct: 10,
  \u043E\u043A\u0442\u044F\u0431\u0440\u044C: 10,
  \u043E\u043A\u0442\u044F\u0431\u0440\u044F: 10,
  \u043E\u043A\u0442: 10,
  november: 11,
  nov: 11,
  \u043D\u043E\u044F\u0431\u0440\u044C: 11,
  \u043D\u043E\u044F\u0431\u0440\u044F: 11,
  \u043D\u043E\u044F: 11,
  december: 12,
  dec: 12,
  \u0434\u0435\u043A\u0430\u0431\u0440\u044C: 12,
  \u0434\u0435\u043A\u0430\u0431\u0440\u044F: 12,
  \u0434\u0435\u043A: 12
};
var cleanText = (value) => String(value).trim().replace(/[\u00A0\u202F]/g, " ");
var expandYear = (year, digits, pivot = 50) => digits === 2 ? year < pivot ? 2e3 + year : 1900 + year : year;
var validDate = (year, month, day) => {
  if (year < 1e3 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
};
function parseDateValue(input, order = "dmy", pivot = 50, allowYearOnly = false) {
  if (input instanceof Date && !Number.isNaN(input.getTime())) return { value: new Date(input), format: "\u0414\u0430\u0442\u0430 Excel/ISO", ambiguous: false };
  if (allowYearOnly && typeof input === "number" && Number.isInteger(input)) {
    const year = input <= 99 && input >= 0 ? expandYear(input, 2, pivot) : input;
    const date = validDate(year, 1, 1);
    return date ? { value: date, format: input <= 99 ? "YY" : "YYYY", ambiguous: false } : null;
  }
  if (typeof input !== "string") return null;
  const text3 = cleanText(input).replace(/\s+/g, " ");
  if (!text3) return null;
  if (allowYearOnly && /^(\d{2}|\d{4})$/.test(text3)) {
    const year = expandYear(Number(text3), text3.length, pivot);
    const date = validDate(year, 1, 1);
    return date ? { value: date, format: text3.length === 2 ? "YY" : "YYYY", ambiguous: false } : null;
  }
  if (allowYearOnly && /^YR\d{4}$/i.test(text3)) {
    const year = Number(text3.slice(2));
    return { value: new Date(year, 0, 1), format: "YRYYYY", ambiguous: false };
  }
  const quarter = text3.match(/^(?:(\d{4})[- ]?Q([1-4])|Q([1-4])[ -]?(\d{4}))$/i);
  if (quarter) {
    const year = Number(quarter[1] ?? quarter[4]), value = Number(quarter[2] ?? quarter[3]);
    return { value: new Date(year, (value - 1) * 3, 1), format: "YYYY-QN", ambiguous: false };
  }
  const semester = text3.match(/^(\d{4})[- ]?(?:S|H)([12])$/i);
  if (semester) return { value: new Date(Number(semester[1]), (Number(semester[2]) - 1) * 6, 1), format: "YYYY-SN", ambiguous: false };
  const sdmxMonth = text3.match(/^(\d{4})[- ]?M(0?[1-9]|1[0-2])$/i);
  if (sdmxMonth) return { value: new Date(Number(sdmxMonth[1]), Number(sdmxMonth[2]) - 1, 1), format: "YYYY-MNN", ambiguous: false };
  const isoMonth = text3.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (isoMonth) return { value: new Date(Number(isoMonth[1]), Number(isoMonth[2]) - 1, 1), format: "YYYY-MM", ambiguous: false };
  const week = text3.match(/^(\d{4})-?W(\d{2})$/i);
  if (week && Number(week[2]) >= 1 && Number(week[2]) <= 53) {
    const year = Number(week[1]), weekNumber = Number(week[2]);
    const monday = dateFromIsoWeek(year, weekNumber);
    return monday ? { value: monday, format: "YYYY-WNN", ambiguous: false } : null;
  }
  const fiscal = text3.match(/^(?:FY\s*)?(\d{4})[/-](\d{2}|\d{4})$/i);
  if (fiscal) {
    const endYear = expandYear(Number(fiscal[2]), fiscal[2].length, pivot);
    if (endYear === Number(fiscal[1]) + 1) return { value: new Date(Number(fiscal[1]), 0, 1), format: "YYYY/YY", ambiguous: false };
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text3)) {
    const value = new Date(text3);
    return Number.isNaN(value.getTime()) ? null : { value, format: "ISO 8601", ambiguous: false };
  }
  const named = text3.toLowerCase().replace(/[,г.]$/g, "").match(/^(\d{1,2})[\s-]+([a-zа-яё]+)[\s,-]+(\d{2}|\d{4})(?:\s+.*)?$/i) ?? text3.toLowerCase().replace(/,$/, "").match(/^([a-zа-яё]+)[\s-]+(\d{1,2}),?[\s-]+(\d{2}|\d{4})(?:\s+.*)?$/i);
  if (named) {
    const firstIsMonth = MONTHS[named[1]] != null;
    const month = MONTHS[firstIsMonth ? named[1] : named[2]];
    const day = Number(firstIsMonth ? named[2] : named[1]);
    const yearText = named[3];
    const date = validDate(expandYear(Number(yearText), yearText.length, pivot), month, day);
    return date ? { value: date, format: firstIsMonth ? "MMMM D, YYYY" : "D MMMM YYYY", ambiguous: false } : null;
  }
  const numeric2 = text3.match(/^(\d{1,4})([./_-])(\d{1,2})\2(\d{1,4})(?:[ T].*)?$/);
  if (numeric2) {
    const [, a, delimiter, b, c] = numeric2;
    let day, month, yearText;
    if (a.length === 4 || order === "ymd") {
      yearText = a;
      month = Number(b);
      day = Number(c);
    } else if (order === "mdy") {
      month = Number(a);
      day = Number(b);
      yearText = c;
    } else {
      day = Number(a);
      month = Number(b);
      yearText = c;
    }
    const date = validDate(expandYear(Number(yearText), yearText.length, pivot), month, day);
    const ambiguous = a.length !== 4 && Number(a) <= 12 && Number(b) <= 12;
    const yearToken = yearText.length === 2 ? "YY" : "YYYY";
    const format = a.length === 4 || order === "ymd" ? `YYYY${delimiter}MM${delimiter}DD` : order === "mdy" ? `MM${delimiter}DD${delimiter}${yearToken}` : `DD${delimiter}MM${delimiter}${yearToken}`;
    return date ? { value: date, format, ambiguous } : null;
  }
  const compact = text3.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    const date = validDate(Number(compact[1]), Number(compact[2]), Number(compact[3]));
    return date ? { value: date, format: "YYYYMMDD", ambiguous: false } : null;
  }
  const monthYear = text3.match(/^(\d{1,2})[./_-](\d{4})$/);
  if (monthYear) {
    const date = validDate(Number(monthYear[2]), Number(monthYear[1]), 1);
    return date ? { value: date, format: "MM.YYYY", ambiguous: false } : null;
  }
  return null;
}
function parseLocalizedNumber(input, decimalHint) {
  if (typeof input === "number" && Number.isFinite(input)) return { value: input, format: "\u0427\u0438\u0441\u043B\u043E", ambiguous: false, flags: [] };
  if (typeof input !== "string") return null;
  let text3 = cleanText(input);
  if (!text3 || !/[0-9]/.test(text3)) return null;
  const flags = [];
  const spacedSuffix = text3.match(/^(.*?)\s+([a-z](?:[ ,]+[a-z])*)$/i);
  if (spacedSuffix) {
    const candidates = spacedSuffix[2].toLowerCase().split(/[ ,]+/);
    if (candidates.every((code) => FLAG_CODES.has(code))) {
      text3 = spacedSuffix[1];
      flags.push(...candidates);
    }
  }
  const compactSuffix = text3.match(/^(.*\d)([prE])$/);
  if (compactSuffix) {
    text3 = compactSuffix[1];
    flags.push(compactSuffix[2].toLowerCase());
  }
  text3 = text3.replace(/(?:\[(\d+)]|[*†‡]+)$/g, "");
  const percent = /%\s*$/.test(text3);
  const accounting = /^\(.*\)$/.test(text3);
  text3 = text3.replace(/[−–—]/g, "-").replace(/[()]/g, "").replace(/[%‰]/g, "");
  text3 = text3.replace(/[₽$€£¥₸₹]|(?:rub|usd|eur|gbp|руб(?:лей|ля)?|р\.)/gi, "").trim();
  text3 = text3.replace(/[ '\u00A0\u202F]/g, "");
  if (!/^-?[\d.,]+$/.test(text3)) return null;
  const comma = text3.lastIndexOf(","), dot = text3.lastIndexOf(".");
  let decimal = decimalHint;
  let ambiguous = false;
  const singleSeparator = /^-?(\d+)([.,])(\d+)$/.exec(text3);
  if (singleSeparator && (Number(singleSeparator[1]) === 0 || singleSeparator[3].length !== 3)) {
    decimal = singleSeparator[2];
  } else if (comma >= 0 && dot >= 0) decimal = comma > dot ? "," : ".";
  else if (!decimal) {
    const separator = comma >= 0 ? "," : dot >= 0 ? "." : void 0;
    if (separator) {
      const parts = text3.split(separator);
      const finalLength = parts.at(-1)?.length ?? 0;
      if (parts.length > 2) decimal = finalLength <= 2 ? separator : void 0;
      else if (finalLength <= 2) decimal = separator;
      else if (finalLength === 3) ambiguous = true;
    }
  }
  const thousands = decimal === "," ? "." : ",";
  let normalized = text3.split(thousands).join("");
  if (decimal) normalized = normalized.replace(decimal, ".");
  else normalized = normalized.replace(/[.,]/g, "");
  let value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  if (accounting) value = -Math.abs(value);
  if (percent) value /= 100;
  return { value, format: percent ? "\u041F\u0440\u043E\u0446\u0435\u043D\u0442" : decimal === "," ? "\u0414\u0435\u0441\u044F\u0442\u0438\u0447\u043D\u0430\u044F \u0437\u0430\u043F\u044F\u0442\u0430\u044F" : decimal === "." ? "\u0414\u0435\u0441\u044F\u0442\u0438\u0447\u043D\u0430\u044F \u0442\u043E\u0447\u043A\u0430" : "\u0426\u0435\u043B\u043E\u0435 \u0447\u0438\u0441\u043B\u043E", ambiguous, flags };
}

// src/core/dataProfile.ts
var missing = (value) => value == null || value === "";
function convertColumn(table, column, type) {
  const format = table.normalizations?.[column]?.format ?? "";
  const dateOrder = format.startsWith("MM") ? "mdy" : format.startsWith("YYYY") ? "ymd" : "dmy";
  const decimalHint = format === "\u0414\u0435\u0441\u044F\u0442\u0438\u0447\u043D\u0430\u044F \u0437\u0430\u043F\u044F\u0442\u0430\u044F" ? "," : format === "\u0414\u0435\u0441\u044F\u0442\u0438\u0447\u043D\u0430\u044F \u0442\u043E\u0447\u043A\u0430" ? "." : void 0;
  const rawRows = table.rawRows ?? table.rows.map((row) => ({ ...row }));
  const rows = table.rows.map((row, index) => {
    const source = rawRows[index]?.[column] ?? null;
    if (missing(row[column]) || missing(source)) return { ...row, [column]: null };
    let converted = source;
    if (type === "number") converted = parseLocalizedNumber(source, decimalHint)?.value ?? source;
    if (type === "text") converted = source instanceof Date ? source.toISOString() : String(source);
    if (type === "boolean") {
      const normalized = String(source).trim().toLowerCase();
      if (["true", "yes", "y", "\u0434\u0430", "\u0434", "\u0438\u0441\u0442\u0438\u043D\u0430", "1"].includes(normalized)) converted = true;
      else if (["false", "no", "n", "\u043D\u0435\u0442", "\u043D", "\u043B\u043E\u0436\u044C", "0"].includes(normalized)) converted = false;
    }
    if (type === "date") converted = parseDateValue(source, dateOrder, 50, true)?.value ?? source;
    return { ...row, [column]: converted };
  });
  const timeProfiles = { ...table.timeProfiles ?? {} };
  if (type === "date") {
    const profile = inferTimeProfile(rawRows.map((row) => row[column]), rows.map((row) => row[column]));
    if (profile) timeProfiles[column] = profile;
    else delete timeProfiles[column];
  } else delete timeProfiles[column];
  return {
    ...table,
    rows,
    rawRows,
    timeProfiles,
    textColumns: type === "text" ? [.../* @__PURE__ */ new Set([...table.textColumns ?? [], column])] : table.textColumns?.filter((field) => field !== column)
  };
}

// src/core/axisDateFormats.ts
var years = [["year-full", "\u0422\u043E\u043B\u044C\u043A\u043E \u0433\u043E\u0434\u044B: 2015, 2016"], ["year-first-full", "\u0422\u043E\u043B\u044C\u043A\u043E \u0433\u043E\u0434\u044B: 2015, '16"], ["year-short", "\u0422\u043E\u043B\u044C\u043A\u043E \u0433\u043E\u0434\u044B: '15, '16"]];
var halves = [["half-only-ru", "\u041F1, \u041F2"], ["half-year-ru", "\u041F1 2015"], ["year-half-ru", "2015 \xB7 \u041F1"], ["half-only", "H1, H2"], ["half-year-en", "H1 2015"], ["year-half-en", "2015 H1"]];
var quarters = [["quarter-context-ru", "\u041A\u0432\u0430\u0440\u0442\u0430\u043B\u044B, \u0433\u043E\u0434 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u044B\u043C"], ["quarter-only-ru", "\u041A1, \u041A2"], ["quarter-year", "\u041A1 2015"], ["year-quarter", "2015 \xB7 \u041A1"], ["quarter-context-en", "Q1\u2013Q4, \u0433\u043E\u0434 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u044B\u043C"], ["quarter-only", "Q1, Q2"], ["quarter-year-en", "Q1 2015"], ["year-quarter-en", "2015 Q1"]];
var months = [["month-context-ru", "\u041C\u0435\u0441\u044F\u0446\u044B, \u0433\u043E\u0434 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u044B\u043C"], ["month-full-ru", "\u044F\u043D\u0432\u0430\u0440\u044C, \u0444\u0435\u0432\u0440\u0430\u043B\u044C"], ["month-only-ru", "\u044F\u043D\u0432., \u0444\u0435\u0432\u0440."], ["month-year", "\u044F\u043D\u0432\u0430\u0440\u044C 2015"], ["month-short-year", "\u044F\u043D\u0432. '15"], ["year-month-ru", "2015 \u044F\u043D\u0432."], ["month-number", "01, 02"], ["month-number-year", "01.2015"], ["year-month", "2015-01"], ["month-context-en", "Months, year under first"], ["month-only-en", "Jan, Feb"], ["month-en-year", "Jan 2015"], ["year-month-en", "2015 Jan"]];
var weeks = [["week-context-ru", "\u041D\u0435\u0434\u0435\u043B\u0438, \u0433\u043E\u0434 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u043E\u0439"], ["week-only-ru", "\u041D\u0435\u0434. 1, \u041D\u0435\u0434. 2"], ["week-year", "\u041D\u0435\u0434. 1 \xB7 2015"], ["year-week-ru", "2015 \xB7 \u043D\u0435\u0434. 1"], ["week-context-en", "W01\u2013W53, \u0433\u043E\u0434 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u043E\u0439"], ["week-only", "W01, W02"], ["week-year-en", "W01 2015"], ["year-week-en", "2015-W01"]];
var days = [["day-context-month-ru", "\u0414\u043D\u0438, \u043C\u0435\u0441\u044F\u0446 \u043F\u043E\u0434 \u043F\u0435\u0440\u0432\u043E\u0439 \u0434\u0430\u0442\u043E\u0439"], ["day-month-year", "01.01.2015"], ["date-dmy-ru", "01 \u0430\u043F\u0440. 2015"], ["day-month", "01.04"], ["day-context-month-en", "Days, month under first date"], ["date-dmy-slash", "01/04/2015"], ["date-mdy-slash", "04/01/2015"], ["iso", "2015-04-01"], ["date-dmy-en", "01 Apr 2015"], ["date-mdy-en", "Apr 01, 2015"]];
var axisDateFormatsByFrequency = {
  annual: years,
  semiannual: [...halves, ...years],
  quarterly: [...quarters, ...halves, ...years],
  monthly: [...months, ...quarters, ...halves, ...years],
  weekly: [...days, ...weeks, ...months, ...quarters, ...halves, ...years],
  daily: [...days, ...weeks, ...months, ...quarters, ...halves, ...years],
  irregular: [...days, ...weeks, ...months, ...quarters, ...halves, ...years]
};
var axisDateFormats = [...new Map(Object.values(axisDateFormatsByFrequency).flat().map(([value, label]) => [value, [value, label]])).values()];

// src/features/chart-types/map/data/catalog.json
var catalog_default = { russia: [{ id: "RU-AL", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0410\u043B\u0442\u0430\u0439", aliases: ["Gorno-Altay", "Altai Republic"], disputed: false }, { id: "RU-PSK", name: "\u041F\u0441\u043A\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Pskov"], disputed: false }, { id: "RU-KDA", name: "\u041A\u0440\u0430\u0441\u043D\u043E\u0434\u0430\u0440\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Krasnodar", "Krasnodar Krai"], disputed: false }, { id: "RU-KC", name: "\u041A\u0430\u0440\u0430\u0447\u0430\u0435\u0432\u043E-\u0427\u0435\u0440\u043A\u0435\u0441\u0438\u044F", aliases: ["Karachay-Cherkess", "Karachay-Cherkess Republic"], disputed: false }, { id: "RU-KB", name: "\u041A\u0430\u0431\u0430\u0440\u0434\u0438\u043D\u043E-\u0411\u0430\u043B\u043A\u0430\u0440\u0438\u044F", aliases: ["Kabardin-Balkar", "Kabardino-Balkaria"], disputed: false }, { id: "RU-SE", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041E\u0441\u0435\u0442\u0438\u044F-\u0410\u043B\u0430\u043D\u0438\u044F", aliases: ["North Ossetia", "Republic of North Ossetia-Alania"], disputed: false }, { id: "RU-IN", name: "\u0418\u043D\u0433\u0443\u0448\u0435\u0442\u0438\u044F", aliases: ["Ingush", "Republic of Ingushetia"], disputed: false }, { id: "RU-CE", name: "\u0427\u0435\u0447\u043D\u044F", aliases: ["Chechnya", "Chechen Republic"], disputed: false }, { id: "RU-DA", name: "\u0414\u0430\u0433\u0435\u0441\u0442\u0430\u043D", aliases: ["Dagestan", "Republic of Dagestan"], disputed: false }, { id: "RU-MUR", name: "\u041C\u0443\u0440\u043C\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Murmansk"], disputed: false }, { id: "RU-KR", name: "\u041A\u0430\u0440\u0435\u043B\u0438\u044F", aliases: ["Karelia"], disputed: false }, { id: "RU-LEN", name: "\u041B\u0435\u043D\u0438\u043D\u0433\u0440\u0430\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Leningrad"], disputed: false }, { id: "RU-KGD", name: "\u041A\u0430\u043B\u0438\u043D\u0438\u043D\u0433\u0440\u0430\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kaliningrad"], disputed: false }, { id: "RU-SMO", name: "\u0421\u043C\u043E\u043B\u0435\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Smolensk"], disputed: false }, { id: "RU-BRY", name: "\u0411\u0440\u044F\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Bryansk"], disputed: false }, { id: "RU-KRS", name: "\u041A\u0443\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kursk"], disputed: false }, { id: "RU-BEL", name: "\u0411\u0435\u043B\u0433\u043E\u0440\u043E\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Belgorod"], disputed: false }, { id: "UA-09", name: "\u041B\u0443\u0433\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Luhans'k", "Luhansk", "\u041B\u041D\u0420", "\u041B\u0443\u0433\u0430\u043D\u0441\u043A\u0430\u044F \u041D\u0430\u0440\u043E\u0434\u043D\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", "Lugansk"], disputed: true }, { id: "RU-VOR", name: "\u0412\u043E\u0440\u043E\u043D\u0435\u0436\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Voronezh"], disputed: false }, { id: "RU-ROS", name: "\u0420\u043E\u0441\u0442\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Rostov"], disputed: false }, { id: "UA-14", name: "\u0414\u043E\u043D\u0435\u0446\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Donets'k", "Donetsk", "\u0414\u041D\u0420", "\u0414\u043E\u043D\u0435\u0446\u043A\u0430\u044F \u041D\u0430\u0440\u043E\u0434\u043D\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430"], disputed: true }, { id: "RU-BU", name: "\u0411\u0443\u0440\u044F\u0442\u0438\u044F", aliases: ["Buryat", "Republic of Buryatia"], disputed: false }, { id: "RU-TY", name: "\u0422\u044B\u0432\u0430", aliases: ["Tuva", "Tuva Republic"], disputed: false }, { id: "RU-ZAB", name: "\u0417\u0430\u0431\u0430\u0439\u043A\u0430\u043B\u044C\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Chita", "Zabaykalsky Krai"], disputed: false }, { id: "RU-AMU", name: "\u0410\u043C\u0443\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Amur"], disputed: false }, { id: "RU-YEV", name: "\u0415\u0432\u0440\u0435\u0439\u0441\u043A\u0430\u044F \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Yevrey", "Jewish"], disputed: false }, { id: "RU-KHA", name: "\u0425\u0430\u0431\u0430\u0440\u043E\u0432\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Khabarovsk", "Khabarovsk Krai"], disputed: false }, { id: "RU-PRI", name: "\u041F\u0440\u0438\u043C\u043E\u0440\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Primor'ye", "Primorsky Krai"], disputed: false }, { id: "RU-TYU", name: "\u0422\u044E\u043C\u0435\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Tyumen'", "Tyumen"], disputed: false }, { id: "RU-KGN", name: "\u041A\u0443\u0440\u0433\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kurgan"], disputed: false }, { id: "RU-OMS", name: "\u041E\u043C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Omsk"], disputed: false }, { id: "RU-NVS", name: "\u041D\u043E\u0432\u043E\u0441\u0438\u0431\u0438\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Novosibirsk"], disputed: false }, { id: "RU-CHE", name: "\u0427\u0435\u043B\u044F\u0431\u0438\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Chelyabinsk"], disputed: false }, { id: "RU-ALT", name: "\u0410\u043B\u0442\u0430\u0439\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Altay"], disputed: false }, { id: "RU-ORE", name: "\u041E\u0440\u0435\u043D\u0431\u0443\u0440\u0433\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Orenburg"], disputed: false }, { id: "RU-SAR", name: "\u0421\u0430\u0440\u0430\u0442\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Saratov"], disputed: false }, { id: "RU-AST", name: "\u0410\u0441\u0442\u0440\u0430\u0445\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Astrakhan'", "Astrakhan"], disputed: false }, { id: "RU-VGG", name: "\u0412\u043E\u043B\u0433\u043E\u0433\u0440\u0430\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Volgograd"], disputed: false }, { id: "UA-43", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u0440\u044B\u043C", aliases: ["Crimea", "\u0410\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u0440\u044B\u043C", "Autonomous Republic of Crimea", "\u041A\u0440\u044B\u043C", "RU-CR"], disputed: true }, { id: "UA-65", name: "\u0425\u0435\u0440\u0441\u043E\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kherson"], disputed: true }, { id: "RU-MAG", name: "\u041C\u0430\u0433\u0430\u0434\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Maga Buryatdan", "Magadan"], disputed: false }, { id: "RU-SAK", name: "\u0421\u0430\u0445\u0430\u043B\u0438\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Sakhalin"], disputed: false }, { id: "UA-23", name: "\u0417\u0430\u043F\u043E\u0440\u043E\u0436\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Zaporizhzhya", "Zaporizhzhia", "Zaporozhye"], disputed: true }, { id: "UA-40", name: "\u0421\u0435\u0432\u0430\u0441\u0442\u043E\u043F\u043E\u043B\u044C", aliases: ["Sevastopol", "RU-SEV"], disputed: true }, { id: "RU-CHU", name: "\u0427\u0443\u043A\u043E\u0442\u0441\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", aliases: ["Chukchi Autonomous Okrug", "Chukotka Autonomous Okrug"], disputed: false }, { id: "RU-YAN", name: "\u042F\u043C\u0430\u043B\u043E-\u041D\u0435\u043D\u0435\u0446\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", aliases: ["Yamal-Nenets", "Yamalo-Nenets Autonomous Okrug"], disputed: false }, { id: "RU-NEN", name: "\u041D\u0435\u043D\u0435\u0446\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", aliases: ["Nenets", "Nenets Autonomous Okrug"], disputed: false }, { id: "RU-SA", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0421\u0430\u0445\u0430 (\u042F\u043A\u0443\u0442\u0438\u044F)", aliases: ["Sakha (Yakutia)", "\u042F\u043A\u0443\u0442\u0438\u044F", "Sakha Republic", "\u042F\u043A\u0443\u0442\u0438\u044F", "\u0421\u0430\u0445\u0430"], disputed: false }, { id: "RU-SPE", name: "\u0421\u0430\u043D\u043A\u0442-\u041F\u0435\u0442\u0435\u0440\u0431\u0443\u0440\u0433", aliases: ["City of St. Petersburg", "Saint Petersburg", "78", "\u0421\u041F\u0431", "\u041F\u0435\u0442\u0435\u0440\u0431\u0443\u0440\u0433"], disputed: false }, { id: "RU-ARK", name: "\u0410\u0440\u0445\u0430\u043D\u0433\u0435\u043B\u044C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Arkhangel'sk", "Arkhangelsk"], disputed: false }, { id: "RU-KYA", name: "\u041A\u0440\u0430\u0441\u043D\u043E\u044F\u0440\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Krasnoyarsk", "Krasnoyarsk Krai"], disputed: false }, { id: "RU-KL", name: "\u041A\u0430\u043B\u043C\u044B\u043A\u0438\u044F", aliases: ["Kalmyk", "Republic of Kalmykia"], disputed: false }, { id: "RU-KAM", name: "\u041A\u0430\u043C\u0447\u0430\u0442\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Kamchatka", "Kamchatka Krai"], disputed: false }, { id: "RU-BA", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0411\u0430\u0448\u043A\u043E\u0440\u0442\u043E\u0441\u0442\u0430\u043D", aliases: ["Bashkortostan"], disputed: false }, { id: "RU-SVE", name: "\u0421\u0432\u0435\u0440\u0434\u043B\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Sverdlovsk"], disputed: false }, { id: "RU-KHM", name: "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433 \u2014 \u042E\u0433\u0440\u0430", aliases: ["Khanty-Mansiy", "Khanty-Mansi Autonomous Okrug"], disputed: false }, { id: "RU-LIP", name: "\u041B\u0438\u043F\u0435\u0446\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Lipetsk"], disputed: false }, { id: "RU-TAM", name: "\u0422\u0430\u043C\u0431\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Tambov"], disputed: false }, { id: "RU-TOM", name: "\u0422\u043E\u043C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Tomsk"], disputed: false }, { id: "RU-TA", name: "\u0422\u0430\u0442\u0430\u0440\u0441\u0442\u0430\u043D", aliases: ["Tatarstan", "Republic of Tatarstan"], disputed: false }, { id: "RU-ULY", name: "\u0423\u043B\u044C\u044F\u043D\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Ul'yanovsk", "Ulyanovsk"], disputed: false }, { id: "RU-PNZ", name: "\u041F\u0435\u043D\u0437\u0435\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Penza"], disputed: false }, { id: "RU-KEM", name: "\u041A\u0435\u043C\u0435\u0440\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u2014 \u041A\u0443\u0437\u0431\u0430\u0441\u0441", aliases: ["Kemerovo", "\u041A\u0435\u043C\u0435\u0440\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", "\u041A\u0443\u0437\u0431\u0430\u0441\u0441", "\u041A\u0435\u043C\u0435\u0440\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C"], disputed: false }, { id: "RU-ORL", name: "\u041E\u0440\u043B\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Orel", "Oryol"], disputed: false }, { id: "RU-IRK", name: "\u0418\u0440\u043A\u0443\u0442\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Irkutsk"], disputed: false }, { id: "RU-KK", name: "\u0425\u0430\u043A\u0430\u0441\u0438\u044F", aliases: ["Khakass", "Republic of Khakassia"], disputed: false }, { id: "RU-MO", name: "\u041C\u043E\u0440\u0434\u043E\u0432\u0438\u044F", aliases: ["Mordovia", "Republic of Mordovia"], disputed: false }, { id: "RU-KLU", name: "\u041A\u0430\u043B\u0443\u0436\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kaluga"], disputed: false }, { id: "RU-KOS", name: "\u041A\u043E\u0441\u0442\u0440\u043E\u043C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kostroma"], disputed: false }, { id: "RU-YAR", name: "\u042F\u0440\u043E\u0441\u043B\u0430\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Yaroslavl'", "Yaroslavl"], disputed: false }, { id: "RU-VLA", name: "\u0412\u043B\u0430\u0434\u0438\u043C\u0438\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Vladimir"], disputed: false }, { id: "RU-RYA", name: "\u0420\u044F\u0437\u0430\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Ryazan'", "Ryazan"], disputed: false }, { id: "RU-IVA", name: "\u0418\u0432\u0430\u043D\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Ivanovo"], disputed: false }, { id: "RU-NIZ", name: "\u041D\u0438\u0436\u0435\u0433\u043E\u0440\u043E\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Nizhegorod", "Nizhny Novgorod"], disputed: false }, { id: "RU-TUL", name: "\u0422\u0443\u043B\u044C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Tula"], disputed: false }, { id: "RU-CU", name: "\u0427\u0443\u0432\u0430\u0448\u0438\u044F", aliases: ["Chuvash", "Chuvash Republic"], disputed: false }, { id: "RU-VLG", name: "\u0412\u043E\u043B\u043E\u0433\u043E\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Vologda"], disputed: false }, { id: "RU-NGR", name: "\u041D\u043E\u0432\u0433\u043E\u0440\u043E\u0434\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Novgorod"], disputed: false }, { id: "RU-TVE", name: "\u0422\u0432\u0435\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Tver'", "Tver"], disputed: false }, { id: "RU-MOS", name: "\u041C\u043E\u0441\u043A\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Moskovskaya", "Moscow Oblast", "Moscow Region"], disputed: false }, { id: "RU-MOW", name: "\u041C\u043E\u0441\u043A\u0432\u0430", aliases: ["Moskva", "Moscow", "77", "\u0433. \u041C\u043E\u0441\u043A\u0432\u0430"], disputed: false }, { id: "RU-ME", name: "\u041C\u0430\u0440\u0438\u0439 \u042D\u043B", aliases: ["Mariy-El", "Mari El Republic"], disputed: false }, { id: "RU-KIR", name: "\u041A\u0438\u0440\u043E\u0432\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Kirov"], disputed: false }, { id: "RU-UD", name: "\u0423\u0434\u043C\u0443\u0440\u0442\u0438\u044F", aliases: ["Udmurt", "Udmurt Republic"], disputed: false }, { id: "RU-KO", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u043C\u0438", aliases: ["Komi", "Komi Republic"], disputed: false }, { id: "RU-PER", name: "\u041F\u0435\u0440\u043C\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Perm'", "Perm Krai"], disputed: false }, { id: "RU-SAM", name: "\u0421\u0430\u043C\u0430\u0440\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C", aliases: ["Samara"], disputed: false }, { id: "RU-STA", name: "\u0421\u0442\u0430\u0432\u0440\u043E\u043F\u043E\u043B\u044C\u0441\u043A\u0438\u0439 \u043A\u0440\u0430\u0439", aliases: ["Stavropol'", "Stavropol Krai"], disputed: false }, { id: "RU-AD", name: "\u0410\u0434\u044B\u0433\u0435\u044F", aliases: ["Adygey", "Republic of Adygea"], disputed: false }], usa: [{ id: "US-WA", name: "Washington", aliases: ["\u0412\u0430\u0448\u0438\u043D\u0433\u0442\u043E\u043D", "WA"], disputed: false }, { id: "US-ID", name: "Idaho", aliases: ["\u0410\u0439\u0434\u0430\u0445\u043E", "ID"], disputed: false }, { id: "US-MT", name: "Montana", aliases: ["\u041C\u043E\u043D\u0442\u0430\u043D\u0430", "MT"], disputed: false }, { id: "US-ND", name: "North Dakota", aliases: ["\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0414\u0430\u043A\u043E\u0442\u0430", "ND"], disputed: false }, { id: "US-MN", name: "Minnesota", aliases: ["\u041C\u0438\u043D\u043D\u0435\u0441\u043E\u0442\u0430", "MN"], disputed: false }, { id: "US-MI", name: "Michigan", aliases: ["\u041C\u0438\u0447\u0438\u0433\u0430\u043D", "MI"], disputed: false }, { id: "US-OH", name: "Ohio", aliases: ["\u041E\u0433\u0430\u0439\u043E", "OH"], disputed: false }, { id: "US-PA", name: "Pennsylvania", aliases: ["\u041F\u0435\u043D\u0441\u0438\u043B\u044C\u0432\u0430\u043D\u0438\u044F", "PA"], disputed: false }, { id: "US-NY", name: "New York", aliases: ["\u041D\u044C\u044E-\u0419\u043E\u0440\u043A", "NY"], disputed: false }, { id: "US-VT", name: "Vermont", aliases: ["\u0412\u0435\u0440\u043C\u043E\u043D\u0442", "VT"], disputed: false }, { id: "US-NH", name: "New Hampshire", aliases: ["\u041D\u044C\u044E-\u0413\u044D\u043C\u043F\u0448\u0438\u0440", "NH"], disputed: false }, { id: "US-ME", name: "Maine", aliases: ["\u041C\u044D\u043D", "ME"], disputed: false }, { id: "US-AZ", name: "Arizona", aliases: ["\u0410\u0440\u0438\u0437\u043E\u043D\u0430", "AZ"], disputed: false }, { id: "US-CA", name: "California", aliases: ["\u041A\u0430\u043B\u0438\u0444\u043E\u0440\u043D\u0438\u044F", "CA"], disputed: false }, { id: "US-NM", name: "New Mexico", aliases: ["\u041D\u044C\u044E-\u041C\u0435\u043A\u0441\u0438\u043A\u043E", "NM"], disputed: false }, { id: "US-TX", name: "Texas", aliases: ["\u0422\u0435\u0445\u0430\u0441", "TX"], disputed: false }, { id: "US-AK", name: "Alaska", aliases: ["\u0410\u043B\u044F\u0441\u043A\u0430", "AK"], disputed: false }, { id: "US-LA", name: "Louisiana", aliases: ["\u041B\u0443\u0438\u0437\u0438\u0430\u043D\u0430", "LA"], disputed: false }, { id: "US-MS", name: "Mississippi", aliases: ["\u041C\u0438\u0441\u0441\u0438\u0441\u0438\u043F\u0438", "MS"], disputed: false }, { id: "US-AL", name: "Alabama", aliases: ["\u0410\u043B\u0430\u0431\u0430\u043C\u0430", "AL"], disputed: false }, { id: "US-FL", name: "Florida", aliases: ["\u0424\u043B\u043E\u0440\u0438\u0434\u0430", "FL"], disputed: false }, { id: "US-GA", name: "Georgia", aliases: ["\u0414\u0436\u043E\u0440\u0434\u0436\u0438\u044F", "GA"], disputed: false }, { id: "US-SC", name: "South Carolina", aliases: ["\u042E\u0436\u043D\u0430\u044F \u041A\u0430\u0440\u043E\u043B\u0438\u043D\u0430", "SC"], disputed: false }, { id: "US-NC", name: "North Carolina", aliases: ["\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041A\u0430\u0440\u043E\u043B\u0438\u043D\u0430", "NC"], disputed: false }, { id: "US-VA", name: "Virginia", aliases: ["\u0412\u0438\u0440\u0433\u0438\u043D\u0438\u044F", "VA"], disputed: false }, { id: "US-DC", name: "District of Columbia", aliases: ["\u0412\u0430\u0448\u0438\u043D\u0433\u0442\u043E\u043D", "DC", "Washington"], disputed: false }, { id: "US-MD", name: "Maryland", aliases: ["\u041C\u044D\u0440\u0438\u043B\u0435\u043D\u0434", "MD"], disputed: false }, { id: "US-DE", name: "Delaware", aliases: ["\u0414\u0435\u043B\u0430\u0432\u044D\u0440", "DE"], disputed: false }, { id: "US-NJ", name: "New Jersey", aliases: ["\u041D\u044C\u044E-\u0414\u0436\u0435\u0440\u0441\u0438", "NJ"], disputed: false }, { id: "US-CT", name: "Connecticut", aliases: ["\u041A\u043E\u043D\u043D\u0435\u043A\u0442\u0438\u043A\u0443\u0442", "CT"], disputed: false }, { id: "US-RI", name: "Rhode Island", aliases: ["\u0420\u043E\u0434-\u0410\u0439\u043B\u0435\u043D\u0434", "RI"], disputed: false }, { id: "US-MA", name: "Massachusetts", aliases: ["\u041C\u0430\u0441\u0441\u0430\u0447\u0443\u0441\u0435\u0442\u0441", "MA"], disputed: false }, { id: "US-OR", name: "Oregon", aliases: ["\u041E\u0440\u0435\u0433\u043E\u043D", "OR"], disputed: false }, { id: "US-HI", name: "Hawaii", aliases: ["\u0413\u0430\u0432\u0430\u0439\u0438", "HI"], disputed: false }, { id: "US-UT", name: "Utah", aliases: ["\u042E\u0442\u0430", "UT"], disputed: false }, { id: "US-WY", name: "Wyoming", aliases: ["\u0412\u0430\u0439\u043E\u043C\u0438\u043D\u0433", "WY"], disputed: false }, { id: "US-NV", name: "Nevada", aliases: ["\u041D\u0435\u0432\u0430\u0434\u0430", "NV"], disputed: false }, { id: "US-CO", name: "Colorado", aliases: ["\u041A\u043E\u043B\u043E\u0440\u0430\u0434\u043E", "CO"], disputed: false }, { id: "US-SD", name: "South Dakota", aliases: ["\u042E\u0436\u043D\u0430\u044F \u0414\u0430\u043A\u043E\u0442\u0430", "SD"], disputed: false }, { id: "US-NE", name: "Nebraska", aliases: ["\u041D\u0435\u0431\u0440\u0430\u0441\u043A\u0430", "NE"], disputed: false }, { id: "US-KS", name: "Kansas", aliases: ["\u041A\u0430\u043D\u0437\u0430\u0441", "KS"], disputed: false }, { id: "US-OK", name: "Oklahoma", aliases: ["\u041E\u043A\u043B\u0430\u0445\u043E\u043C\u0430", "OK"], disputed: false }, { id: "US-IA", name: "Iowa", aliases: ["\u0410\u0439\u043E\u0432\u0430", "IA"], disputed: false }, { id: "US-MO", name: "Missouri", aliases: ["\u041C\u0438\u0441\u0441\u0443\u0440\u0438", "MO"], disputed: false }, { id: "US-WI", name: "Wisconsin", aliases: ["\u0412\u0438\u0441\u043A\u043E\u043D\u0441\u0438\u043D", "WI"], disputed: false }, { id: "US-IL", name: "Illinois", aliases: ["\u0418\u043B\u043B\u0438\u043D\u043E\u0439\u0441", "IL"], disputed: false }, { id: "US-KY", name: "Kentucky", aliases: ["\u041A\u0435\u043D\u0442\u0443\u043A\u043A\u0438", "KY"], disputed: false }, { id: "US-AR", name: "Arkansas", aliases: ["\u0410\u0440\u043A\u0430\u043D\u0437\u0430\u0441", "AR"], disputed: false }, { id: "US-TN", name: "Tennessee", aliases: ["\u0422\u0435\u043D\u043D\u0435\u0441\u0441\u0438", "TN"], disputed: false }, { id: "US-WV", name: "West Virginia", aliases: ["\u0417\u0430\u043F\u0430\u0434\u043D\u0430\u044F \u0412\u0438\u0440\u0433\u0438\u043D\u0438\u044F", "WV"], disputed: false }, { id: "US-IN", name: "Indiana", aliases: ["\u0418\u043D\u0434\u0438\u0430\u043D\u0430", "IN"], disputed: false }], europe: [{ id: "VA", name: "\u0412\u0430\u0442\u0438\u043A\u0430\u043D", aliases: ["Vatican", "Vatican City", "VAT"], disputed: false }, { id: "GB", name: "\u0412\u0435\u043B\u0438\u043A\u043E\u0431\u0440\u0438\u0442\u0430\u043D\u0438\u044F", aliases: ["United Kingdom", "GBR", "UK", "\u0412\u0435\u043B\u0438\u043A\u043E\u0431\u0440\u0438\u0442\u0430\u043D\u0438\u044F", "United Kingdom", "Great Britain", "\u0411\u0440\u0438\u0442\u0430\u043D\u0438\u044F"], disputed: false }, { id: "UA", name: "\u0423\u043A\u0440\u0430\u0438\u043D\u0430", aliases: ["Ukraine", "UKR"], disputed: false }, { id: "TR", name: "\u0422\u0443\u0440\u0446\u0438\u044F", aliases: ["Turkey", "TUR"], disputed: false }, { id: "CH", name: "\u0428\u0432\u0435\u0439\u0446\u0430\u0440\u0438\u044F", aliases: ["Switzerland", "CHE"], disputed: false }, { id: "SE", name: "\u0428\u0432\u0435\u0446\u0438\u044F", aliases: ["Sweden", "SWE"], disputed: false }, { id: "ES", name: "\u0418\u0441\u043F\u0430\u043D\u0438\u044F", aliases: ["Spain", "ESP"], disputed: false }, { id: "SK", name: "\u0421\u043B\u043E\u0432\u0430\u043A\u0438\u044F", aliases: ["Slovakia", "SVK"], disputed: false }, { id: "SI", name: "\u0421\u043B\u043E\u0432\u0435\u043D\u0438\u044F", aliases: ["Slovenia", "SVN"], disputed: false }, { id: "RS", name: "\u0421\u0435\u0440\u0431\u0438\u044F", aliases: ["Serbia", "SRB"], disputed: false }, { id: "SM", name: "\u0421\u0430\u043D-\u041C\u0430\u0440\u0438\u043D\u043E", aliases: ["San Marino", "SMR"], disputed: false }, { id: "RU", name: "\u0420\u043E\u0441\u0441\u0438\u044F", aliases: ["Russia", "Russian Federation", "RUS"], disputed: false }, { id: "RO", name: "\u0420\u0443\u043C\u044B\u043D\u0438\u044F", aliases: ["Romania", "ROU"], disputed: false }, { id: "PT", name: "\u041F\u043E\u0440\u0442\u0443\u0433\u0430\u043B\u0438\u044F", aliases: ["Portugal", "PRT"], disputed: false }, { id: "PL", name: "\u041F\u043E\u043B\u044C\u0448\u0430", aliases: ["Poland", "POL"], disputed: false }, { id: "NO", name: "\u041D\u043E\u0440\u0432\u0435\u0433\u0438\u044F", aliases: ["Norway", "NOR"], disputed: false }, { id: "NL", name: "\u041D\u0438\u0434\u0435\u0440\u043B\u0430\u043D\u0434\u044B", aliases: ["Netherlands", "NLD"], disputed: false }, { id: "ME", name: "\u0427\u0435\u0440\u043D\u043E\u0433\u043E\u0440\u0438\u044F", aliases: ["Montenegro", "MNE"], disputed: false }, { id: "MD", name: "\u041C\u043E\u043B\u0434\u043E\u0432\u0430", aliases: ["Moldova", "\u041C\u043E\u043B\u0434\u0430\u0432\u0438\u044F", "MDA"], disputed: false }, { id: "MC", name: "\u041C\u043E\u043D\u0430\u043A\u043E", aliases: ["Monaco", "MCO"], disputed: false }, { id: "MT", name: "\u041C\u0430\u043B\u044C\u0442\u0430", aliases: ["Malta", "MLT"], disputed: false }, { id: "MK", name: "\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041C\u0430\u043A\u0435\u0434\u043E\u043D\u0438\u044F", aliases: ["North Macedonia", "MKD"], disputed: false }, { id: "LU", name: "\u041B\u044E\u043A\u0441\u0435\u043C\u0431\u0443\u0440\u0433", aliases: ["Luxembourg", "LUX"], disputed: false }, { id: "LT", name: "\u041B\u0438\u0442\u0432\u0430", aliases: ["Lithuania", "LTU"], disputed: false }, { id: "LI", name: "\u041B\u0438\u0445\u0442\u0435\u043D\u0448\u0442\u0435\u0439\u043D", aliases: ["Liechtenstein", "LIE"], disputed: false }, { id: "LV", name: "\u041B\u0430\u0442\u0432\u0438\u044F", aliases: ["Latvia", "LVA"], disputed: false }, { id: "XK", name: "\u041A\u043E\u0441\u043E\u0432\u043E", aliases: ["Kosovo", "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u0441\u043E\u0432\u043E", "KOS"], disputed: true }, { id: "IT", name: "\u0418\u0442\u0430\u043B\u0438\u044F", aliases: ["Italy", "ITA"], disputed: false }, { id: "IE", name: "\u0418\u0440\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["Ireland", "IRL"], disputed: false }, { id: "IS", name: "\u0418\u0441\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["Iceland", "ISL"], disputed: false }, { id: "HU", name: "\u0412\u0435\u043D\u0433\u0440\u0438\u044F", aliases: ["Hungary", "HUN"], disputed: false }, { id: "GR", name: "\u0413\u0440\u0435\u0446\u0438\u044F", aliases: ["Greece", "GRC"], disputed: false }, { id: "DE", name: "\u0413\u0435\u0440\u043C\u0430\u043D\u0438\u044F", aliases: ["Germany", "DEU"], disputed: false }, { id: "GE", name: "\u0413\u0440\u0443\u0437\u0438\u044F", aliases: ["Georgia", "GEO"], disputed: false }, { id: "FR", name: "\u0424\u0440\u0430\u043D\u0446\u0438\u044F", aliases: ["France", "FRA"], disputed: false }, { id: "FI", name: "\u0424\u0438\u043D\u043B\u044F\u043D\u0434\u0438\u044F", aliases: ["Finland", "FIN"], disputed: false }, { id: "EE", name: "\u042D\u0441\u0442\u043E\u043D\u0438\u044F", aliases: ["Estonia", "EST"], disputed: false }, { id: "DK", name: "\u0414\u0430\u043D\u0438\u044F", aliases: ["Denmark", "DNK"], disputed: false }, { id: "CZ", name: "\u0427\u0435\u0445\u0438\u044F", aliases: ["Czechia", "Czech Republic", "CZE", "Czech Republic"], disputed: false }, { id: "CY", name: "\u041A\u0438\u043F\u0440", aliases: ["Cyprus", "CYP"], disputed: false }, { id: "HR", name: "\u0425\u043E\u0440\u0432\u0430\u0442\u0438\u044F", aliases: ["Croatia", "HRV"], disputed: false }, { id: "BG", name: "\u0411\u043E\u043B\u0433\u0430\u0440\u0438\u044F", aliases: ["Bulgaria", "BGR"], disputed: false }, { id: "BA", name: "\u0411\u043E\u0441\u043D\u0438\u044F \u0438 \u0413\u0435\u0440\u0446\u0435\u0433\u043E\u0432\u0438\u043D\u0430", aliases: ["Bosnia and Herz.", "Bosnia and Herzegovina", "BIH"], disputed: false }, { id: "BE", name: "\u0411\u0435\u043B\u044C\u0433\u0438\u044F", aliases: ["Belgium", "BEL"], disputed: false }, { id: "BY", name: "\u0411\u0435\u043B\u0430\u0440\u0443\u0441\u044C", aliases: ["Belarus", "\u0411\u0435\u043B\u043E\u0440\u0443\u0441\u0441\u0438\u044F", "BLR"], disputed: false }, { id: "AZ", name: "\u0410\u0437\u0435\u0440\u0431\u0430\u0439\u0434\u0436\u0430\u043D", aliases: ["Azerbaijan", "AZE"], disputed: false }, { id: "AT", name: "\u0410\u0432\u0441\u0442\u0440\u0438\u044F", aliases: ["Austria", "AUT"], disputed: false }, { id: "AM", name: "\u0410\u0440\u043C\u0435\u043D\u0438\u044F", aliases: ["Armenia", "ARM"], disputed: false }, { id: "AD", name: "\u0410\u043D\u0434\u043E\u0440\u0440\u0430", aliases: ["Andorra", "AND"], disputed: false }, { id: "AL", name: "\u0410\u043B\u0431\u0430\u043D\u0438\u044F", aliases: ["Albania", "ALB"], disputed: false }], world: [{ id: "ZW", name: "\u0417\u0438\u043C\u0431\u0430\u0431\u0432\u0435", aliases: ["Zimbabwe", "ZWE"], disputed: false }, { id: "ZM", name: "\u0417\u0430\u043C\u0431\u0438\u044F", aliases: ["Zambia", "ZMB"], disputed: false }, { id: "YE", name: "\u0419\u0435\u043C\u0435\u043D", aliases: ["Yemen", "YEM"], disputed: false }, { id: "VN", name: "\u0412\u044C\u0435\u0442\u043D\u0430\u043C", aliases: ["Vietnam", "VNM"], disputed: false }, { id: "VE", name: "\u0412\u0435\u043D\u0435\u0441\u0443\u044D\u043B\u0430", aliases: ["Venezuela", "VEN"], disputed: false }, { id: "VA", name: "\u0412\u0430\u0442\u0438\u043A\u0430\u043D", aliases: ["Vatican", "Vatican City", "VAT"], disputed: false }, { id: "VU", name: "\u0412\u0430\u043D\u0443\u0430\u0442\u0443", aliases: ["Vanuatu", "VUT"], disputed: false }, { id: "UZ", name: "\u0423\u0437\u0431\u0435\u043A\u0438\u0441\u0442\u0430\u043D", aliases: ["Uzbekistan", "UZB"], disputed: false }, { id: "UY", name: "\u0423\u0440\u0443\u0433\u0432\u0430\u0439", aliases: ["Uruguay", "URY"], disputed: false }, { id: "FM", name: "\u041C\u0438\u043A\u0440\u043E\u043D\u0435\u0437\u0438\u044F", aliases: ["Micronesia", "Federated States of Micronesia", "FSM"], disputed: false }, { id: "MH", name: "\u041C\u0430\u0440\u0448\u0430\u043B\u043B\u043E\u0432\u044B \u041E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Marshall Is.", "Marshall Islands", "MHL"], disputed: false }, { id: "MP", name: "\u0421\u0435\u0432\u0435\u0440\u043D\u044B\u0435 \u041C\u0430\u0440\u0438\u0430\u043D\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["N. Mariana Is.", "Northern Mariana Islands", "MNP"], disputed: false }, { id: "VI", name: "\u0410\u043C\u0435\u0440\u0438\u043A\u0430\u043D\u0441\u043A\u0438\u0435 \u0412\u0438\u0440\u0433\u0438\u043D\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["U.S. Virgin Is.", "United States Virgin Islands", "VIR"], disputed: false }, { id: "GU", name: "\u0413\u0443\u0430\u043C", aliases: ["Guam", "GUM"], disputed: false }, { id: "AS", name: "\u0410\u043C\u0435\u0440\u0438\u043A\u0430\u043D\u0441\u043A\u043E\u0435 \u0421\u0430\u043C\u043E\u0430", aliases: ["American Samoa", "ASM"], disputed: false }, { id: "PR", name: "\u041F\u0443\u044D\u0440\u0442\u043E-\u0420\u0438\u043A\u043E", aliases: ["Puerto Rico", "PRI"], disputed: false }, { id: "US", name: "\u0421\u0428\u0410", aliases: ["United States of America", "United States", "USA", "\u0421\u0428\u0410", "\u0421\u043E\u0435\u0434\u0438\u043D\u0451\u043D\u043D\u044B\u0435 \u0428\u0442\u0430\u0442\u044B", "\u0421\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u043D\u044B\u0435 \u0428\u0442\u0430\u0442\u044B \u0410\u043C\u0435\u0440\u0438\u043A\u0438", "United States", "US"], disputed: false }, { id: "GS", name: "\u042E\u0436\u043D\u0430\u044F \u0413\u0435\u043E\u0440\u0433\u0438\u044F \u0438 \u042E\u0436\u043D\u044B\u0435 \u0421\u0430\u043D\u0434\u0432\u0438\u0447\u0435\u0432\u044B \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["S. Geo. and the Is.", "South Georgia and the Islands", "South Georgia and the South Sandwich Islands", "SGS"], disputed: false }, { id: "IO", name: "\u0411\u0440\u0438\u0442\u0430\u043D\u0441\u043A\u0430\u044F \u0442\u0435\u0440\u0440\u0438\u0442\u043E\u0440\u0438\u044F \u0432 \u0418\u043D\u0434\u0438\u0439\u0441\u043A\u043E\u043C \u043E\u043A\u0435\u0430\u043D\u0435", aliases: ["Br. Indian Ocean Ter.", "British Indian Ocean Territory", "IOT"], disputed: false }, { id: "SH", name: "\u041E\u0441\u0442\u0440\u043E\u0432 \u0421\u0432\u044F\u0442\u043E\u0439 \u0415\u043B\u0435\u043D\u044B", aliases: ["Saint Helena", "SHN"], disputed: false }, { id: "PN", name: "\u041E\u0441\u0442\u0440\u043E\u0432\u0430 \u041F\u0438\u0442\u043A\u044D\u0440\u043D", aliases: ["Pitcairn Is.", "Pitcairn Islands", "PCN"], disputed: false }, { id: "AI", name: "\u0410\u043D\u0433\u0438\u043B\u044C\u044F", aliases: ["Anguilla", "AIA"], disputed: false }, { id: "FK", name: "\u0424\u043E\u043B\u043A\u043B\u0435\u043D\u0434\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Falkland Is.", "Falkland Islands / Malvinas", "Falkland Islands", "FLK"], disputed: false }, { id: "KY", name: "\u043E\u0441\u0442\u0440\u043E\u0432\u0430 \u041A\u0430\u0439\u043C\u0430\u043D", aliases: ["Cayman Is.", "Cayman Islands", "CYM"], disputed: false }, { id: "BM", name: "\u0411\u0435\u0440\u043C\u0443\u0434\u0441\u043A\u0438\u0435 \u041E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Bermuda", "BMU"], disputed: false }, { id: "VG", name: "\u0411\u0440\u0438\u0442\u0430\u043D\u0441\u043A\u0438\u0435 \u0412\u0438\u0440\u0433\u0438\u043D\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["British Virgin Is.", "British Virgin Islands", "VGB"], disputed: false }, { id: "TC", name: "\u0422\u0451\u0440\u043A\u0441 \u0438 \u041A\u0430\u0439\u043A\u043E\u0441", aliases: ["Turks and Caicos Is.", "Turks and Caicos Islands", "TCA"], disputed: false }, { id: "MS", name: "\u041C\u043E\u043D\u0442\u0441\u0435\u0440\u0440\u0430\u0442", aliases: ["Montserrat", "MSR"], disputed: false }, { id: "JE", name: "\u0414\u0436\u0435\u0440\u0441\u0438", aliases: ["Jersey", "JEY"], disputed: false }, { id: "GG", name: "\u0413\u0435\u0440\u043D\u0441\u0438", aliases: ["Guernsey", "GGY"], disputed: false }, { id: "IM", name: "\u043E\u0441\u0442\u0440\u043E\u0432 \u041C\u044D\u043D", aliases: ["Isle of Man", "IMN"], disputed: false }, { id: "GB", name: "\u0412\u0435\u043B\u0438\u043A\u043E\u0431\u0440\u0438\u0442\u0430\u043D\u0438\u044F", aliases: ["United Kingdom", "GBR", "UK", "\u0412\u0435\u043B\u0438\u043A\u043E\u0431\u0440\u0438\u0442\u0430\u043D\u0438\u044F", "United Kingdom", "Great Britain", "\u0411\u0440\u0438\u0442\u0430\u043D\u0438\u044F"], disputed: false }, { id: "AE", name: "\u041E\u0431\u044A\u0435\u0434\u0438\u043D\u0451\u043D\u043D\u044B\u0435 \u0410\u0440\u0430\u0431\u0441\u043A\u0438\u0435 \u042D\u043C\u0438\u0440\u0430\u0442\u044B", aliases: ["United Arab Emirates", "ARE"], disputed: false }, { id: "UA", name: "\u0423\u043A\u0440\u0430\u0438\u043D\u0430", aliases: ["Ukraine", "UKR"], disputed: false }, { id: "UG", name: "\u0423\u0433\u0430\u043D\u0434\u0430", aliases: ["Uganda", "UGA"], disputed: false }, { id: "TM", name: "\u0422\u0443\u0440\u043A\u043C\u0435\u043D\u0438\u044F", aliases: ["Turkmenistan", "TKM"], disputed: false }, { id: "TR", name: "\u0422\u0443\u0440\u0446\u0438\u044F", aliases: ["Turkey", "TUR"], disputed: false }, { id: "TN", name: "\u0422\u0443\u043D\u0438\u0441", aliases: ["Tunisia", "TUN"], disputed: false }, { id: "TT", name: "\u0422\u0440\u0438\u043D\u0438\u0434\u0430\u0434 \u0438 \u0422\u043E\u0431\u0430\u0433\u043E", aliases: ["Trinidad and Tobago", "TTO"], disputed: false }, { id: "TO", name: "\u0422\u043E\u043D\u0433\u0430", aliases: ["Tonga", "TON"], disputed: false }, { id: "TG", name: "\u0422\u043E\u0433\u043E", aliases: ["Togo", "TGO"], disputed: false }, { id: "TL", name: "\u0412\u043E\u0441\u0442\u043E\u0447\u043D\u044B\u0439 \u0422\u0438\u043C\u043E\u0440", aliases: ["Timor-Leste", "East Timor", "TLS"], disputed: false }, { id: "TH", name: "\u0422\u0430\u0438\u043B\u0430\u043D\u0434", aliases: ["Thailand", "THA"], disputed: false }, { id: "TZ", name: "\u0422\u0430\u043D\u0437\u0430\u043D\u0438\u044F", aliases: ["Tanzania", "TZA"], disputed: false }, { id: "TJ", name: "\u0422\u0430\u0434\u0436\u0438\u043A\u0438\u0441\u0442\u0430\u043D", aliases: ["Tajikistan", "TJK"], disputed: false }, { id: "CN-TW", name: "\u0422\u0430\u0439\u0432\u0430\u043D\u044C", aliases: ["Taiwan", "TWN"], disputed: false }, { id: "SY", name: "\u0421\u0438\u0440\u0438\u044F", aliases: ["Syria", "SYR"], disputed: false }, { id: "CH", name: "\u0428\u0432\u0435\u0439\u0446\u0430\u0440\u0438\u044F", aliases: ["Switzerland", "CHE"], disputed: false }, { id: "SE", name: "\u0428\u0432\u0435\u0446\u0438\u044F", aliases: ["Sweden", "SWE"], disputed: false }, { id: "SZ", name: "\u042D\u0441\u0432\u0430\u0442\u0438\u043D\u0438", aliases: ["eSwatini", "Kingdom of eSwatini", "Eswatini", "SWZ"], disputed: false }, { id: "SR", name: "\u0421\u0443\u0440\u0438\u043D\u0430\u043C", aliases: ["Suriname", "SUR"], disputed: false }, { id: "SS", name: "\u042E\u0436\u043D\u044B\u0439 \u0421\u0443\u0434\u0430\u043D", aliases: ["S. Sudan", "South Sudan", "SDS", "SSD"], disputed: false }, { id: "SD", name: "\u0421\u0443\u0434\u0430\u043D", aliases: ["Sudan", "SDN"], disputed: false }, { id: "LK", name: "\u0428\u0440\u0438-\u041B\u0430\u043D\u043A\u0430", aliases: ["Sri Lanka", "LKA"], disputed: false }, { id: "ES", name: "\u0418\u0441\u043F\u0430\u043D\u0438\u044F", aliases: ["Spain", "ESP"], disputed: false }, { id: "KR", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u0440\u0435\u044F", aliases: ["South Korea", "Republic of Korea", "KOR", "\u042E\u0436\u043D\u0430\u044F \u041A\u043E\u0440\u0435\u044F", "South Korea"], disputed: false }, { id: "ZA", name: "\u042E\u0410\u0420", aliases: ["South Africa", "ZAF"], disputed: false }, { id: "SO", name: "\u0421\u043E\u043C\u0430\u043B\u0438", aliases: ["Somalia", "SOM"], disputed: false }, { id: "SOL", name: "\u0421\u043E\u043C\u0430\u043B\u0438\u043B\u0435\u043D\u0434", aliases: ["Somaliland", "SOL"], disputed: true }, { id: "SB", name: "\u0421\u043E\u043B\u043E\u043C\u043E\u043D\u043E\u0432\u044B \u041E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Solomon Is.", "Solomon Islands", "SLB"], disputed: false }, { id: "SK", name: "\u0421\u043B\u043E\u0432\u0430\u043A\u0438\u044F", aliases: ["Slovakia", "SVK"], disputed: false }, { id: "SI", name: "\u0421\u043B\u043E\u0432\u0435\u043D\u0438\u044F", aliases: ["Slovenia", "SVN"], disputed: false }, { id: "SG", name: "\u0421\u0438\u043D\u0433\u0430\u043F\u0443\u0440", aliases: ["Singapore", "SGP"], disputed: false }, { id: "SL", name: "\u0421\u044C\u0435\u0440\u0440\u0430-\u041B\u0435\u043E\u043D\u0435", aliases: ["Sierra Leone", "SLE"], disputed: false }, { id: "SC", name: "\u0421\u0435\u0439\u0448\u0435\u043B\u044C\u0441\u043A\u0438\u0435 \u041E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Seychelles", "SYC"], disputed: false }, { id: "RS", name: "\u0421\u0435\u0440\u0431\u0438\u044F", aliases: ["Serbia", "SRB"], disputed: false }, { id: "SN", name: "\u0421\u0435\u043D\u0435\u0433\u0430\u043B", aliases: ["Senegal", "SEN"], disputed: false }, { id: "SA", name: "\u0421\u0430\u0443\u0434\u043E\u0432\u0441\u043A\u0430\u044F \u0410\u0440\u0430\u0432\u0438\u044F", aliases: ["Saudi Arabia", "SAU"], disputed: false }, { id: "ST", name: "\u0421\u0430\u043D-\u0422\u043E\u043C\u0435 \u0438 \u041F\u0440\u0438\u043D\u0441\u0438\u043F\u0438", aliases: ["S\xE3o Tom\xE9 and Principe", "S\xE3o Tom\xE9 and Pr\xEDncipe", "STP"], disputed: false }, { id: "SM", name: "\u0421\u0430\u043D-\u041C\u0430\u0440\u0438\u043D\u043E", aliases: ["San Marino", "SMR"], disputed: false }, { id: "WS", name: "\u0421\u0430\u043C\u043E\u0430", aliases: ["Samoa", "WSM"], disputed: false }, { id: "VC", name: "\u0421\u0435\u043D\u0442-\u0412\u0438\u043D\u0441\u0435\u043D\u0442 \u0438 \u0413\u0440\u0435\u043D\u0430\u0434\u0438\u043D\u044B", aliases: ["St. Vin. and Gren.", "Saint Vincent and the Grenadines", "VCT"], disputed: false }, { id: "LC", name: "\u0421\u0435\u043D\u0442-\u041B\u044E\u0441\u0438\u044F", aliases: ["Saint Lucia", "LCA"], disputed: false }, { id: "KN", name: "\u0421\u0435\u043D\u0442-\u041A\u0438\u0442\u0441 \u0438 \u041D\u0435\u0432\u0438\u0441", aliases: ["St. Kitts and Nevis", "Saint Kitts and Nevis", "KNA"], disputed: false }, { id: "RW", name: "\u0420\u0443\u0430\u043D\u0434\u0430", aliases: ["Rwanda", "RWA"], disputed: false }, { id: "RU", name: "\u0420\u043E\u0441\u0441\u0438\u044F", aliases: ["Russia", "Russian Federation", "RUS"], disputed: false }, { id: "RO", name: "\u0420\u0443\u043C\u044B\u043D\u0438\u044F", aliases: ["Romania", "ROU"], disputed: false }, { id: "QA", name: "\u041A\u0430\u0442\u0430\u0440", aliases: ["Qatar", "QAT"], disputed: false }, { id: "PT", name: "\u041F\u043E\u0440\u0442\u0443\u0433\u0430\u043B\u0438\u044F", aliases: ["Portugal", "PRT"], disputed: false }, { id: "PL", name: "\u041F\u043E\u043B\u044C\u0448\u0430", aliases: ["Poland", "POL"], disputed: false }, { id: "PH", name: "\u0424\u0438\u043B\u0438\u043F\u043F\u0438\u043D\u044B", aliases: ["Philippines", "PHL"], disputed: false }, { id: "PE", name: "\u041F\u0435\u0440\u0443", aliases: ["Peru", "PER"], disputed: false }, { id: "PY", name: "\u041F\u0430\u0440\u0430\u0433\u0432\u0430\u0439", aliases: ["Paraguay", "PRY"], disputed: false }, { id: "PG", name: "\u041F\u0430\u043F\u0443\u0430 \u2014 \u041D\u043E\u0432\u0430\u044F \u0413\u0432\u0438\u043D\u0435\u044F", aliases: ["Papua New Guinea", "PNG"], disputed: false }, { id: "PA", name: "\u041F\u0430\u043D\u0430\u043C\u0430", aliases: ["Panama", "PAN"], disputed: false }, { id: "PW", name: "\u041F\u0430\u043B\u0430\u0443", aliases: ["Palau", "PLW"], disputed: false }, { id: "PK", name: "\u041F\u0430\u043A\u0438\u0441\u0442\u0430\u043D", aliases: ["Pakistan", "PAK"], disputed: false }, { id: "OM", name: "\u041E\u043C\u0430\u043D", aliases: ["Oman", "OMN"], disputed: false }, { id: "NO", name: "\u041D\u043E\u0440\u0432\u0435\u0433\u0438\u044F", aliases: ["Norway", "NOR"], disputed: false }, { id: "KP", name: "\u041A\u041D\u0414\u0420", aliases: ["North Korea", "Dem. Rep. Korea", "PRK", "\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041A\u043E\u0440\u0435\u044F", "North Korea"], disputed: false }, { id: "NG", name: "\u041D\u0438\u0433\u0435\u0440\u0438\u044F", aliases: ["Nigeria", "NGA"], disputed: false }, { id: "NE", name: "\u041D\u0438\u0433\u0435\u0440", aliases: ["Niger", "NER"], disputed: false }, { id: "NI", name: "\u041D\u0438\u043A\u0430\u0440\u0430\u0433\u0443\u0430", aliases: ["Nicaragua", "NIC"], disputed: false }, { id: "NZ", name: "\u041D\u043E\u0432\u0430\u044F \u0417\u0435\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["New Zealand", "NZL"], disputed: false }, { id: "NU", name: "\u041D\u0438\u0443\u044D", aliases: ["Niue", "NIU"], disputed: false }, { id: "CK", name: "\u041E\u0441\u0442\u0440\u043E\u0432\u0430 \u041A\u0443\u043A\u0430", aliases: ["Cook Is.", "Cook Islands", "COK"], disputed: false }, { id: "NL", name: "\u041D\u0438\u0434\u0435\u0440\u043B\u0430\u043D\u0434\u044B", aliases: ["Netherlands", "NLD"], disputed: false }, { id: "AW", name: "\u0410\u0440\u0443\u0431\u0430", aliases: ["Aruba", "ABW"], disputed: false }, { id: "CW", name: "\u041A\u044E\u0440\u0430\u0441\u0430\u043E", aliases: ["Cura\xE7ao", "CUW"], disputed: false }, { id: "NP", name: "\u041D\u0435\u043F\u0430\u043B", aliases: ["Nepal", "NPL"], disputed: false }, { id: "NR", name: "\u041D\u0430\u0443\u0440\u0443", aliases: ["Nauru", "NRU"], disputed: false }, { id: "NA", name: "\u041D\u0430\u043C\u0438\u0431\u0438\u044F", aliases: ["Namibia", "NAM"], disputed: false }, { id: "MZ", name: "\u041C\u043E\u0437\u0430\u043C\u0431\u0438\u043A", aliases: ["Mozambique", "MOZ"], disputed: false }, { id: "MA", name: "\u041C\u0430\u0440\u043E\u043A\u043A\u043E", aliases: ["Morocco", "MAR"], disputed: false }, { id: "EH", name: "\u0417\u0430\u043F\u0430\u0434\u043D\u0430\u044F \u0421\u0430\u0445\u0430\u0440\u0430", aliases: ["W. Sahara", "Western Sahara", "SAH", "ESH"], disputed: false }, { id: "ME", name: "\u0427\u0435\u0440\u043D\u043E\u0433\u043E\u0440\u0438\u044F", aliases: ["Montenegro", "MNE"], disputed: false }, { id: "MN", name: "\u041C\u043E\u043D\u0433\u043E\u043B\u0438\u044F", aliases: ["Mongolia", "MNG"], disputed: false }, { id: "MD", name: "\u041C\u043E\u043B\u0434\u043E\u0432\u0430", aliases: ["Moldova", "\u041C\u043E\u043B\u0434\u0430\u0432\u0438\u044F", "MDA"], disputed: false }, { id: "MC", name: "\u041C\u043E\u043D\u0430\u043A\u043E", aliases: ["Monaco", "MCO"], disputed: false }, { id: "MX", name: "\u041C\u0435\u043A\u0441\u0438\u043A\u0430", aliases: ["Mexico", "MEX"], disputed: false }, { id: "MU", name: "\u041C\u0430\u0432\u0440\u0438\u043A\u0438\u0439", aliases: ["Mauritius", "MUS"], disputed: false }, { id: "MR", name: "\u041C\u0430\u0432\u0440\u0438\u0442\u0430\u043D\u0438\u044F", aliases: ["Mauritania", "MRT"], disputed: false }, { id: "MT", name: "\u041C\u0430\u043B\u044C\u0442\u0430", aliases: ["Malta", "MLT"], disputed: false }, { id: "ML", name: "\u041C\u0430\u043B\u0438", aliases: ["Mali", "MLI"], disputed: false }, { id: "MV", name: "\u041C\u0430\u043B\u044C\u0434\u0438\u0432\u044B", aliases: ["Maldives", "MDV"], disputed: false }, { id: "MY", name: "\u041C\u0430\u043B\u0430\u0439\u0437\u0438\u044F", aliases: ["Malaysia", "MYS"], disputed: false }, { id: "MW", name: "\u041C\u0430\u043B\u0430\u0432\u0438", aliases: ["Malawi", "MWI"], disputed: false }, { id: "MG", name: "\u041C\u0430\u0434\u0430\u0433\u0430\u0441\u043A\u0430\u0440", aliases: ["Madagascar", "MDG"], disputed: false }, { id: "MK", name: "\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041C\u0430\u043A\u0435\u0434\u043E\u043D\u0438\u044F", aliases: ["North Macedonia", "MKD"], disputed: false }, { id: "LU", name: "\u041B\u044E\u043A\u0441\u0435\u043C\u0431\u0443\u0440\u0433", aliases: ["Luxembourg", "LUX"], disputed: false }, { id: "LT", name: "\u041B\u0438\u0442\u0432\u0430", aliases: ["Lithuania", "LTU"], disputed: false }, { id: "LI", name: "\u041B\u0438\u0445\u0442\u0435\u043D\u0448\u0442\u0435\u0439\u043D", aliases: ["Liechtenstein", "LIE"], disputed: false }, { id: "LY", name: "\u041B\u0438\u0432\u0438\u044F", aliases: ["Libya", "LBY"], disputed: false }, { id: "LR", name: "\u041B\u0438\u0431\u0435\u0440\u0438\u044F", aliases: ["Liberia", "LBR"], disputed: false }, { id: "LS", name: "\u041B\u0435\u0441\u043E\u0442\u043E", aliases: ["Lesotho", "LSO"], disputed: false }, { id: "LB", name: "\u041B\u0438\u0432\u0430\u043D", aliases: ["Lebanon", "LBN"], disputed: false }, { id: "LV", name: "\u041B\u0430\u0442\u0432\u0438\u044F", aliases: ["Latvia", "LVA"], disputed: false }, { id: "LA", name: "\u041B\u0430\u043E\u0441", aliases: ["Laos", "Lao PDR", "LAO"], disputed: false }, { id: "KG", name: "\u041A\u0438\u0440\u0433\u0438\u0437\u0438\u044F", aliases: ["Kyrgyzstan", "KGZ"], disputed: false }, { id: "KW", name: "\u041A\u0443\u0432\u0435\u0439\u0442", aliases: ["Kuwait", "KWT"], disputed: false }, { id: "XK", name: "\u041A\u043E\u0441\u043E\u0432\u043E", aliases: ["Kosovo", "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u0441\u043E\u0432\u043E", "KOS"], disputed: true }, { id: "KI", name: "\u041A\u0438\u0440\u0438\u0431\u0430\u0442\u0438", aliases: ["Kiribati", "KIR"], disputed: false }, { id: "KE", name: "\u041A\u0435\u043D\u0438\u044F", aliases: ["Kenya", "KEN"], disputed: false }, { id: "KZ", name: "\u041A\u0430\u0437\u0430\u0445\u0441\u0442\u0430\u043D", aliases: ["Kazakhstan", "KAZ"], disputed: false }, { id: "JO", name: "\u0418\u043E\u0440\u0434\u0430\u043D\u0438\u044F", aliases: ["Jordan", "JOR"], disputed: false }, { id: "JP", name: "\u042F\u043F\u043E\u043D\u0438\u044F", aliases: ["Japan", "JPN"], disputed: false }, { id: "JM", name: "\u042F\u043C\u0430\u0439\u043A\u0430", aliases: ["Jamaica", "JAM"], disputed: false }, { id: "IT", name: "\u0418\u0442\u0430\u043B\u0438\u044F", aliases: ["Italy", "ITA"], disputed: false }, { id: "IL", name: "\u0418\u0437\u0440\u0430\u0438\u043B\u044C", aliases: ["Israel", "ISR"], disputed: false }, { id: "PS", name: "\u041F\u0430\u043B\u0435\u0441\u0442\u0438\u043D\u0430", aliases: ["Palestine", "PSX", "PSE"], disputed: false }, { id: "IE", name: "\u0418\u0440\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["Ireland", "IRL"], disputed: false }, { id: "IQ", name: "\u0418\u0440\u0430\u043A", aliases: ["Iraq", "IRQ"], disputed: false }, { id: "IR", name: "\u0418\u0440\u0430\u043D", aliases: ["Iran", "IRN"], disputed: false }, { id: "ID", name: "\u0418\u043D\u0434\u043E\u043D\u0435\u0437\u0438\u044F", aliases: ["Indonesia", "IDN"], disputed: false }, { id: "IN", name: "\u0418\u043D\u0434\u0438\u044F", aliases: ["India", "IND"], disputed: false }, { id: "IS", name: "\u0418\u0441\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["Iceland", "ISL"], disputed: false }, { id: "HU", name: "\u0412\u0435\u043D\u0433\u0440\u0438\u044F", aliases: ["Hungary", "HUN"], disputed: false }, { id: "HN", name: "\u0413\u043E\u043D\u0434\u0443\u0440\u0430\u0441", aliases: ["Honduras", "HND"], disputed: false }, { id: "HT", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0413\u0430\u0438\u0442\u0438", aliases: ["Haiti", "HTI"], disputed: false }, { id: "GY", name: "\u0413\u0430\u0439\u0430\u043D\u0430", aliases: ["Guyana", "GUY"], disputed: false }, { id: "GW", name: "\u0413\u0432\u0438\u043D\u0435\u044F-\u0411\u0438\u0441\u0430\u0443", aliases: ["Guinea-Bissau", "GNB"], disputed: false }, { id: "GN", name: "\u0413\u0432\u0438\u043D\u0435\u044F", aliases: ["Guinea", "GIN"], disputed: false }, { id: "GT", name: "\u0413\u0432\u0430\u0442\u0435\u043C\u0430\u043B\u0430", aliases: ["Guatemala", "GTM"], disputed: false }, { id: "GD", name: "\u0413\u0440\u0435\u043D\u0430\u0434\u0430", aliases: ["Grenada", "GRD"], disputed: false }, { id: "GR", name: "\u0413\u0440\u0435\u0446\u0438\u044F", aliases: ["Greece", "GRC"], disputed: false }, { id: "GH", name: "\u0413\u0430\u043D\u0430", aliases: ["Ghana", "GHA"], disputed: false }, { id: "DE", name: "\u0413\u0435\u0440\u043C\u0430\u043D\u0438\u044F", aliases: ["Germany", "DEU"], disputed: false }, { id: "GE", name: "\u0413\u0440\u0443\u0437\u0438\u044F", aliases: ["Georgia", "GEO"], disputed: false }, { id: "GM", name: "\u0413\u0430\u043C\u0431\u0438\u044F", aliases: ["Gambia", "The Gambia", "GMB"], disputed: false }, { id: "GA", name: "\u0413\u0430\u0431\u043E\u043D", aliases: ["Gabon", "GAB"], disputed: false }, { id: "FR", name: "\u0424\u0440\u0430\u043D\u0446\u0438\u044F", aliases: ["France", "FRA"], disputed: false }, { id: "PM", name: "\u0421\u0435\u043D-\u041F\u044C\u0435\u0440 \u0438 \u041C\u0438\u043A\u0435\u043B\u043E\u043D", aliases: ["St. Pierre and Miquelon", "Saint Pierre and Miquelon", "SPM"], disputed: false }, { id: "WF", name: "\u0423\u043E\u043B\u043B\u0438\u0441 \u0438 \u0424\u0443\u0442\u0443\u043D\u0430", aliases: ["Wallis and Futuna Is.", "Wallis and Futuna Islands", "Wallis and Futuna", "WLF"], disputed: false }, { id: "MF", name: "\u0421\u0435\u043D-\u041C\u0430\u0440\u0442\u0435\u043D", aliases: ["St-Martin", "Saint-Martin", "Saint Martin", "MAF"], disputed: false }, { id: "BL", name: "\u0421\u0435\u043D-\u0411\u0430\u0440\u0442\u0435\u043B\u0435\u043C\u0438", aliases: ["St-Barth\xE9lemy", "Saint-Barth\xE9lemy", "Saint Barth\xE9lemy", "BLM"], disputed: false }, { id: "PF", name: "\u0424\u0440\u0430\u043D\u0446\u0443\u0437\u0441\u043A\u0430\u044F \u041F\u043E\u043B\u0438\u043D\u0435\u0437\u0438\u044F", aliases: ["Fr. Polynesia", "French Polynesia", "PYF"], disputed: false }, { id: "NC", name: "\u041D\u043E\u0432\u0430\u044F \u041A\u0430\u043B\u0435\u0434\u043E\u043D\u0438\u044F", aliases: ["New Caledonia", "NCL"], disputed: false }, { id: "TF", name: "\u0424\u0440\u0430\u043D\u0446\u0443\u0437\u0441\u043A\u0438\u0435 \u042E\u0436\u043D\u044B\u0435 \u0438 \u0410\u043D\u0442\u0430\u0440\u043A\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0435 \u0442\u0435\u0440\u0440\u0438\u0442\u043E\u0440\u0438\u0438", aliases: ["Fr. S. Antarctic Lands", "French Southern and Antarctic Lands", "ATF"], disputed: false }, { id: "AX", name: "\u0410\u043B\u0430\u043D\u0434\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["\xC5land", "\xC5land Islands", "ALD", "ALA"], disputed: false }, { id: "FI", name: "\u0424\u0438\u043D\u043B\u044F\u043D\u0434\u0438\u044F", aliases: ["Finland", "FIN"], disputed: false }, { id: "FJ", name: "\u0424\u0438\u0434\u0436\u0438", aliases: ["Fiji", "FJI"], disputed: false }, { id: "ET", name: "\u042D\u0444\u0438\u043E\u043F\u0438\u044F", aliases: ["Ethiopia", "ETH"], disputed: false }, { id: "EE", name: "\u042D\u0441\u0442\u043E\u043D\u0438\u044F", aliases: ["Estonia", "EST"], disputed: false }, { id: "ER", name: "\u042D\u0440\u0438\u0442\u0440\u0435\u044F", aliases: ["Eritrea", "ERI"], disputed: false }, { id: "GQ", name: "\u042D\u043A\u0432\u0430\u0442\u043E\u0440\u0438\u0430\u043B\u044C\u043D\u0430\u044F \u0413\u0432\u0438\u043D\u0435\u044F", aliases: ["Eq. Guinea", "Equatorial Guinea", "GNQ"], disputed: false }, { id: "SV", name: "\u0421\u0430\u043B\u044C\u0432\u0430\u0434\u043E\u0440", aliases: ["El Salvador", "SLV"], disputed: false }, { id: "EG", name: "\u0415\u0433\u0438\u043F\u0435\u0442", aliases: ["Egypt", "EGY"], disputed: false }, { id: "EC", name: "\u042D\u043A\u0432\u0430\u0434\u043E\u0440", aliases: ["Ecuador", "ECU"], disputed: false }, { id: "DO", name: "\u0414\u043E\u043C\u0438\u043D\u0438\u043A\u0430\u043D\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", aliases: ["Dominican Rep.", "Dominican Republic", "DOM"], disputed: false }, { id: "DM", name: "\u0414\u043E\u043C\u0438\u043D\u0438\u043A\u0430", aliases: ["Dominica", "DMA"], disputed: false }, { id: "DJ", name: "\u0414\u0436\u0438\u0431\u0443\u0442\u0438", aliases: ["Djibouti", "DJI"], disputed: false }, { id: "GL", name: "\u0413\u0440\u0435\u043D\u043B\u0430\u043D\u0434\u0438\u044F", aliases: ["Greenland", "GRL"], disputed: false }, { id: "FO", name: "\u0424\u0430\u0440\u0435\u0440\u0441\u043A\u0438\u0435 \u043E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Faeroe Is.", "Faeroe Islands", "Faroe Islands", "FRO"], disputed: false }, { id: "DK", name: "\u0414\u0430\u043D\u0438\u044F", aliases: ["Denmark", "DNK"], disputed: false }, { id: "CZ", name: "\u0427\u0435\u0445\u0438\u044F", aliases: ["Czechia", "Czech Republic", "CZE", "Czech Republic"], disputed: false }, { id: "CYN", name: "\u0422\u0443\u0440\u0435\u0446\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0421\u0435\u0432\u0435\u0440\u043D\u043E\u0433\u043E \u041A\u0438\u043F\u0440\u0430", aliases: ["N. Cyprus", "Northern Cyprus", "Turkish Republic of Northern Cyprus", "CYN"], disputed: true }, { id: "CY", name: "\u041A\u0438\u043F\u0440", aliases: ["Cyprus", "CYP"], disputed: false }, { id: "CU", name: "\u041A\u0443\u0431\u0430", aliases: ["Cuba", "CUB"], disputed: false }, { id: "HR", name: "\u0425\u043E\u0440\u0432\u0430\u0442\u0438\u044F", aliases: ["Croatia", "HRV"], disputed: false }, { id: "CI", name: "\u041A\u043E\u0442-\u0434\u2019\u0418\u0432\u0443\u0430\u0440", aliases: ["C\xF4te d'Ivoire", "Ivory Coast", "CIV"], disputed: false }, { id: "CR", name: "\u041A\u043E\u0441\u0442\u0430-\u0420\u0438\u043A\u0430", aliases: ["Costa Rica", "CRI"], disputed: false }, { id: "CD", name: "\u0414\u0435\u043C\u043E\u043A\u0440\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u043D\u0433\u043E", aliases: ["Dem. Rep. Congo", "Democratic Republic of the Congo", "COD", "\u0414\u0420 \u041A\u043E\u043D\u0433\u043E", "\u0414\u0435\u043C\u043E\u043A\u0440\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u043D\u0433\u043E"], disputed: false }, { id: "CG", name: "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u041A\u043E\u043D\u0433\u043E", aliases: ["Congo", "Republic of the Congo", "COG"], disputed: false }, { id: "KM", name: "\u041A\u043E\u043C\u043E\u0440\u044B", aliases: ["Comoros", "COM"], disputed: false }, { id: "CO", name: "\u041A\u043E\u043B\u0443\u043C\u0431\u0438\u044F", aliases: ["Colombia", "COL"], disputed: false }, { id: "CN", name: "\u041A\u0438\u0442\u0430\u0439\u0441\u043A\u0430\u044F \u041D\u0430\u0440\u043E\u0434\u043D\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", aliases: ["China", "People's Republic of China", "CHN"], disputed: false }, { id: "MO", name: "\u041C\u0430\u043A\u0430\u043E", aliases: ["Macao", "Macau", "MAC"], disputed: false }, { id: "HK", name: "\u0413\u043E\u043D\u043A\u043E\u043D\u0433", aliases: ["Hong Kong", "HKG"], disputed: false }, { id: "CL", name: "\u0427\u0438\u043B\u0438", aliases: ["Chile", "CHL"], disputed: false }, { id: "TD", name: "\u0427\u0430\u0434", aliases: ["Chad", "TCD"], disputed: false }, { id: "CF", name: "\u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u043E\u0430\u0444\u0440\u0438\u043A\u0430\u043D\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", aliases: ["Central African Rep.", "Central African Republic", "CAF"], disputed: false }, { id: "CV", name: "\u041A\u0430\u0431\u043E-\u0412\u0435\u0440\u0434\u0435", aliases: ["Cabo Verde", "Republic of Cabo Verde", "Cape Verde", "CPV"], disputed: false }, { id: "CA", name: "\u041A\u0430\u043D\u0430\u0434\u0430", aliases: ["Canada", "CAN"], disputed: false }, { id: "CM", name: "\u041A\u0430\u043C\u0435\u0440\u0443\u043D", aliases: ["Cameroon", "CMR"], disputed: false }, { id: "KH", name: "\u041A\u0430\u043C\u0431\u043E\u0434\u0436\u0430", aliases: ["Cambodia", "KHM"], disputed: false }, { id: "MM", name: "\u041C\u044C\u044F\u043D\u043C\u0430", aliases: ["Myanmar", "MMR"], disputed: false }, { id: "BI", name: "\u0411\u0443\u0440\u0443\u043D\u0434\u0438", aliases: ["Burundi", "BDI"], disputed: false }, { id: "BF", name: "\u0411\u0443\u0440\u043A\u0438\u043D\u0430-\u0424\u0430\u0441\u043E", aliases: ["Burkina Faso", "BFA"], disputed: false }, { id: "BG", name: "\u0411\u043E\u043B\u0433\u0430\u0440\u0438\u044F", aliases: ["Bulgaria", "BGR"], disputed: false }, { id: "BN", name: "\u0411\u0440\u0443\u043D\u0435\u0439", aliases: ["Brunei", "Brunei Darussalam", "BRN"], disputed: false }, { id: "BR", name: "\u0411\u0440\u0430\u0437\u0438\u043B\u0438\u044F", aliases: ["Brazil", "BRA"], disputed: false }, { id: "BW", name: "\u0411\u043E\u0442\u0441\u0432\u0430\u043D\u0430", aliases: ["Botswana", "BWA"], disputed: false }, { id: "BA", name: "\u0411\u043E\u0441\u043D\u0438\u044F \u0438 \u0413\u0435\u0440\u0446\u0435\u0433\u043E\u0432\u0438\u043D\u0430", aliases: ["Bosnia and Herz.", "Bosnia and Herzegovina", "BIH"], disputed: false }, { id: "BO", name: "\u0411\u043E\u043B\u0438\u0432\u0438\u044F", aliases: ["Bolivia", "BOL"], disputed: false }, { id: "BT", name: "\u0411\u0443\u0442\u0430\u043D", aliases: ["Bhutan", "BTN"], disputed: false }, { id: "BJ", name: "\u0411\u0435\u043D\u0438\u043D", aliases: ["Benin", "BEN"], disputed: false }, { id: "BZ", name: "\u0411\u0435\u043B\u0438\u0437", aliases: ["Belize", "BLZ"], disputed: false }, { id: "BE", name: "\u0411\u0435\u043B\u044C\u0433\u0438\u044F", aliases: ["Belgium", "BEL"], disputed: false }, { id: "BY", name: "\u0411\u0435\u043B\u0430\u0440\u0443\u0441\u044C", aliases: ["Belarus", "\u0411\u0435\u043B\u043E\u0440\u0443\u0441\u0441\u0438\u044F", "BLR"], disputed: false }, { id: "BB", name: "\u0411\u0430\u0440\u0431\u0430\u0434\u043E\u0441", aliases: ["Barbados", "BRB"], disputed: false }, { id: "BD", name: "\u0411\u0430\u043D\u0433\u043B\u0430\u0434\u0435\u0448", aliases: ["Bangladesh", "BGD"], disputed: false }, { id: "BH", name: "\u0411\u0430\u0445\u0440\u0435\u0439\u043D", aliases: ["Bahrain", "BHR"], disputed: false }, { id: "BS", name: "\u0411\u0430\u0433\u0430\u043C\u0441\u043A\u0438\u0435 \u041E\u0441\u0442\u0440\u043E\u0432\u0430", aliases: ["Bahamas", "The Bahamas", "BHS"], disputed: false }, { id: "AZ", name: "\u0410\u0437\u0435\u0440\u0431\u0430\u0439\u0434\u0436\u0430\u043D", aliases: ["Azerbaijan", "AZE"], disputed: false }, { id: "AT", name: "\u0410\u0432\u0441\u0442\u0440\u0438\u044F", aliases: ["Austria", "AUT"], disputed: false }, { id: "AU", name: "\u0410\u0432\u0441\u0442\u0440\u0430\u043B\u0438\u044F", aliases: ["Australia", "AUS"], disputed: false }, { id: "IOA", name: "\u0410\u0432\u0441\u0442\u0440\u0430\u043B\u0438\u0439\u0441\u043A\u0438\u0435 \u0442\u0435\u0440\u0440\u0438\u0442\u043E\u0440\u0438\u0438 \u0432 \u0418\u043D\u0434\u0438\u0439\u0441\u043A\u043E\u043C \u043E\u043A\u0435\u0430\u043D\u0435", aliases: ["Indian Ocean Ter.", "Indian Ocean Territories", "Australian Indian Ocean Territories", "IOA"], disputed: false }, { id: "HM", name: "\u041E\u0441\u0442\u0440\u043E\u0432 \u0425\u0435\u0440\u0434 \u0438 \u043E\u0441\u0442\u0440\u043E\u0432\u0430 \u041C\u0430\u043A\u0434\u043E\u043D\u0430\u043B\u044C\u0434", aliases: ["Heard I. and McDonald Is.", "Heard I. and McDonald Islands", "Heard Island and McDonald Islands", "HMD"], disputed: false }, { id: "NF", name: "\u041D\u043E\u0440\u0444\u043E\u043B\u043A", aliases: ["Norfolk Island", "NFK"], disputed: false }, { id: "ATC", name: "\u041E\u0441\u0442\u0440\u043E\u0432\u0430 \u0410\u0448\u043C\u043E\u0440 \u0438 \u041A\u0430\u0440\u0442\u044C\u0435", aliases: ["Ashmore and Cartier Is.", "Ashmore and Cartier Islands", "ATC"], disputed: false }, { id: "AM", name: "\u0410\u0440\u043C\u0435\u043D\u0438\u044F", aliases: ["Armenia", "ARM"], disputed: false }, { id: "AR", name: "\u0410\u0440\u0433\u0435\u043D\u0442\u0438\u043D\u0430", aliases: ["Argentina", "ARG"], disputed: false }, { id: "AG", name: "\u0410\u043D\u0442\u0438\u0433\u0443\u0430 \u0438 \u0411\u0430\u0440\u0431\u0443\u0434\u0430", aliases: ["Antigua and Barb.", "Antigua and Barbuda", "ATG"], disputed: false }, { id: "AO", name: "\u0410\u043D\u0433\u043E\u043B\u0430", aliases: ["Angola", "AGO"], disputed: false }, { id: "AD", name: "\u0410\u043D\u0434\u043E\u0440\u0440\u0430", aliases: ["Andorra", "AND"], disputed: false }, { id: "DZ", name: "\u0410\u043B\u0436\u0438\u0440", aliases: ["Algeria", "DZA"], disputed: false }, { id: "AL", name: "\u0410\u043B\u0431\u0430\u043D\u0438\u044F", aliases: ["Albania", "ALB"], disputed: false }, { id: "AF", name: "\u0410\u0444\u0433\u0430\u043D\u0438\u0441\u0442\u0430\u043D", aliases: ["Afghanistan", "AFG"], disputed: false }, { id: "KAS", name: "\u0421\u0438\u0430\u0447\u0435\u043D", aliases: ["Siachen Glacier", "KAS"], disputed: true }, { id: "SX", name: "\u0421\u0438\u043D\u0442-\u041C\u0430\u0440\u0442\u0435\u043D", aliases: ["Sint Maarten", "SXM"], disputed: false }, { id: "TV", name: "\u0422\u0443\u0432\u0430\u043B\u0443", aliases: ["Tuvalu", "TUV"], disputed: false }] };

// src/features/chart-types/map/data/provider-aliases.json
var provider_aliases_default = { countries: { AD: ["AD", "AND", "Andorra"], AE: ["AE", "ARE", "U.Arab Emirates", "UAE", "United Arab Em", "United Arab Emirates"], AF: ["AF", "AFG", "Afghanistan"], AG: ["AG", "ATG", "Antigua & Barb.", "Antigua and Barbuda"], AI: ["AIA", "Anguilla"], AL: ["AL", "ALB", "Albania"], AM: ["AM", "ARM", "Armenia"], AO: ["AGO", "AO", "Angola"], AR: ["AR", "ARG", "Argentina"], AS: ["AS", "ASM", "American Samoa"], AT: ["AT", "AUT", "Austria"], AU: ["AU", "AUS", "Australia", "Autralia"], AW: ["ABW", "AW", "Aruba"], AX: ["ALA", "Aland Islands", "\xC3\x81EEland Islands", "\xC5land", "\xC5land Islands"], AZ: ["AZ", "AZE", "Azerbaijan"], BA: ["BA", "BIH", "Bosnia & Herzegovina", "Bosnia Herzegovina", "Bosnia and Herz.", "Bosnia and Herzegovina", "Bsnia.&Hrzgvna."], BB: ["BB", "BRB", "Barbados"], BD: ["BD", "BGD", "Bangladesh"], BE: ["BE", "BEL", "Belgium"], BF: ["BF", "BFA", "Burkina Faso"], BG: ["BG", "BGR", "Bulgaria"], BH: ["BH", "BHR", "Bahrain"], BI: ["BDI", "BI", "Burundi"], BJ: ["BEN", "BJ", "Benin"], BL: ["BLM", "Saint Barthelemy", "Saint Barth\xE9lemy", "St Barth", "St. Barthelemy (Norvegian Colonies)"], BM: ["BM", "BMU", "Bermuda"], BN: ["BN", "BRN", "Brunei", "Brunei Darussalam"], BO: ["BO", "BOL", "Bolivia", "Bolivia (Plurinational State of)", "Bolivia, Plurinational State Of"], BR: ["BR", "BRA", "Brazil"], BS: ["BHS", "BS", "Bahamas", "Bahamas (the)", "Bahamas, The", "The Bahamas"], BT: ["BT", "BTN", "Bhutan"], BW: ["BW", "BWA", "Botswana"], BY: ["BLR", "BY", "Belarus"], BZ: ["BLZ", "BZ", "Belize"], CA: ["CA", "CAN", "Canada"], CD: ["CD", "COD", "Congo (Kinshasa)", "Congo (the Democratic Republic of the)", "Congo, Dem. Rep.", "Congo, Democratic Republic", "Congo, The Democratic Republic Of The", "Congo-Kinshasa", "D.R. of the Congo", "DR Congo", "Democratic Congo", "Democratic Republic of Congo", "Democratic Republic of the Congo", "Zaire/ Congo , Dem. Rep."], CF: ["CAF", "CAR", "CF", "Central African Rep.", "Central African Republic", "Central African Republic (the)"], CG: ["CG", "COG", "Congo", "Congo (Brazzaville)", "Congo (the)", "Congo Brazzaville", "Congo, Rep.", "Congo-Brazzaville", "Republic of Congo"], CH: ["CH", "CHE", "Switzerland"], CI: ["C<U+00F4>te d<U+2019>Ivoire", "CI", "CIV", "Cote d'Ivoire", "C\xC3\xB4te D'Ivoire", "C\xF4te d'Ivoire", "C\xF4te d\u2019Ivoire", "Ivory Coast"], CK: ["COK", "Cook Islands", "Cook Islands (the)"], CL: ["CHL", "CL", "Chile"], CM: ["CM", "CMR", "Cameroon"], CN: ["CHN", "CN", "China", "China (People\u2019s Republic of)", "China, mainland"], "CN-TW": ["China, Taiwan Province of", "Chinese Taipei", "TWN", "Taiwan", "Taiwan (Province of China)", "Taiwan, China", "Taiwan, Province Of China"], CO: ["CO", "COL", "Colombia"], CR: ["CR", "CRI", "Costa Rica"], CU: ["CU", "CUB", "Cuba"], CV: ["CPV", "CV", "Cabo Verde", "Cape Verde"], CW: ["CUW", "CW", "Curacao", "Cura\xC3\xA7ao", "Cura\xE7ao"], CY: ["CY", "CYP", "Cyprus"], CYN: ["Northern Cyprus", "OWID_CYN"], CZ: ["CZ", "CZE", "Czech Rep.", "Czech Republic", "Czechia"], DE: ["DE", "DEU", "Germany"], DJ: ["DJ", "DJI", "Djibouti", "French Somalia"], DK: ["DK", "DNK", "Denmark"], DM: ["DM", "DMA", "Dominica"], DO: ["DO", "DOM", "Dominican Rep.", "Dominican Republic", "Dominican Republic (the)"], DZ: ["Algeria", "DZ", "DZA"], EC: ["EC", "ECU", "Ecuador"], EE: ["EE", "EST", "Estonia"], EG: ["EG", "EGY", "Egypt", "Egypt, Arab Rep."], EH: ["ESH", "Spanish Sahara", "Western Sahara"], ER: ["ER", "ERI", "Eritrea"], ES: ["ES", "ESP", "Spain"], ET: ["ET", "ETH", "Ethiopia"], FI: ["FI", "FIN", "Finland"], FJ: ["FJ", "FJI", "Fiji"], FK: ["FLK", "Falkland Is.", "Falkland Islands", "Falkland Islands (Malvinas)", "Falkland Islands (the) [Malvinas]"], FM: ["FM", "FSM", "Micronesia", "Micronesia (Fed. States of)", "Micronesia (Federated States of)", "Micronesia (country)", "Micronesia, Fed. Sts."], FO: ["FO", "FRO", "Faeroe Islands", "Faroe Islands", "Faroe Islands (the)"], FR: ["FR", "FRA", "France"], GA: ["GA", "GAB", "Gabon"], GB: ["GB", "GBR", "UK", "United Kingdom", "United Kingdom of Great Britain and Northern Ireland"], GD: ["GD", "GRD", "Granada (Winward Island)", "Grenada"], GE: ["GE", "GEO", "Georgia"], GG: ["GGY", "Guernsey"], GH: ["GH", "GHA", "Ghana"], GL: ["GL", "GRL", "Greenland"], GM: ["GM", "GMB", "Gambia", "Gambia (the)", "Gambia, The"], GN: ["GIN", "GN", "Guinea"], GQ: ["Eq. Guinea", "Equatorial Guinea", "GNQ", "GQ"], GR: ["GR", "GRC", "Greece"], GS: ["SGS", "South Georgia and the South Sandwich Islands"], GT: ["GT", "GTM", "Guatemala"], GU: ["GU", "GUM", "Guam"], GW: ["GNB", "GW", "Guinea-Bissau"], GY: ["GUY", "GY", "Guyana"], HK: ["China Hong Kong SAR", "China, Hong Kong SAR", "HK", "HKG", "Hong Kong", "Hong Kong S.A.R. of China", "Hong Kong SAR", "Hong Kong SAR, China", "Hong Kong Special Administrative Region (China)", "Hong Kong, China"], HM: ["HMD", "Heard Island and McDonald Islands", "Heard and McDonald Isl.", "Heard and McDonald Islands"], HN: ["HN", "HND", "Honduras"], HR: ["Croatia", "HR", "HRV"], HT: ["HT", "HTI", "Haiti"], HU: ["HU", "HUN", "Hungary"], ID: ["ID", "IDN", "Indonesia"], IE: ["IE", "IRL", "Ireland", "Ireland, Republic of"], IL: ["IL", "ISR", "Israel"], IM: ["IM", "IMN", "Isle of Man"], IN: ["IN", "IND", "India"], IO: ["British Indian Ocean Territory", "IOT"], IQ: ["IQ", "IRQ", "Iraq"], IR: ["IR", "IRN", "Iran", "Iran (Islamic Republic of)", "Iran, Isl.Rep.of", "Iran, Islamic Rep.", "Iran, Islamic Republic Of"], IS: ["IS", "ISL", "Iceland"], IT: ["IT", "ITA", "Italy"], JE: ["JEY", "Jersey"], JM: ["JAM", "JM", "Jamaica"], JO: ["JO", "JOR", "Jordan"], JP: ["JP", "JPN", "Japan"], KE: ["KE", "KEN", "Kenya"], KG: ["KG", "KGZ", "Kyrgyz Republic", "Kyrgyzstan"], KH: ["Cambodia", "KH", "KHM"], KI: ["KI", "KIR", "Kiribati"], KM: ["COM", "Comoros", "Comoros (the)", "KM"], KN: ["KN", "KNA", "Saint Kitts and Nevis", "St. Kitts - Nevis", "St. Kitts and Nevis", "St.Kitts & Nevis"], KP: ["D.P.R. of Korea", "Dem.Rep.,Korea", "Democratic People's Republic of Korea", "KP", "Korea (the Democratic People's Republic of)", "Korea, Dem. P.R. of", "Korea, Dem. People's Rep.", "Korea, North", "North Korea", "PRK"], KR: ["KOR", "KR", "Korea (Rep. of)", "Korea, Rep.", "Korea, Republic Of", "Korea, South", "Republic of Korea", "South Korea"], KW: ["KW", "KWT", "Kuwait"], KY: ["CYM", "Cayman Islands", "Cayman Islands (the)", "KY"], KZ: ["KAZ", "KZ", "Kazakhstan"], LA: ["LA", "LAO", "Lao", "Lao PDR", "Lao People's DR", "Lao People's Democratic Republic", "Lao People's Democratic Republic (the)", "Laos"], LB: ["LB", "LBN", "Lebanon"], LC: ["LC", "LCA", "Saint Lucia", "St. Lucia"], LI: ["LI", "LIE", "Liechtenstein"], LK: ["LK", "LKA", "Sri Lanka"], LR: ["LBR", "LR", "Liberia"], LS: ["LS", "LSO", "Lesotho"], LT: ["LT", "LTU", "Lithuania"], LU: ["LU", "LUX", "Luxembourg"], LV: ["LV", "LVA", "Latvia"], LY: ["LBY", "LY", "Libya", "Libyan A.J."], MA: ["MA", "MAR", "Morocco"], MC: ["MC", "MCO", "Monaco"], MD: ["MD", "MDA", "Moldova", "Moldova, Republic of", "Rep. of Moldova", "Republic of Moldova"], ME: ["ME", "MNE", "Montenegro"], MF: ["MAF", "MF", "Saint Martin (French part)", "Saint-Martin (French part)", "St. Martin (French part)"], MG: ["MDG", "MG", "Madagascar"], MH: ["MH", "MHL", "Marshall Islands"], MK: ["MK", "MKD", "Macedonia", "Macedonia, FYR", "Macedonia, The Former Yugoslav Republic Of", "North Macedonia", "TFYR Macedonia", "TFYR of Macedonia"], ML: ["ML", "MLI", "Mali"], MM: ["Burma", "MM", "MMR", "Myanmar"], MN: ["MN", "MNG", "Mongolia"], MO: ["China, Macao SAR", "MAC", "MO", "Macao", "Macao SAR, China", "Macao Special Administrative Region (China)", "Macau"], MP: ["MNP", "MP", "Northern Mariana", "Northern Mariana Islands"], MR: ["MR", "MRT", "Mauritania"], MS: ["MSR", "Montserrat"], MT: ["MLT", "MT", "Malta"], MU: ["MU", "MUS", "Mauritius"], MV: ["MDV", "MV", "Maldives"], MW: ["MW", "MWI", "Malawi"], MX: ["MEX", "MX", "Mexico", "M\xE9xico"], MY: ["MY", "MYS", "Malaysia"], MZ: ["MOZ", "MZ", "Mozambique"], NA: ["German South West Africa", "NA", "NAM", "Namibia"], NC: ["NC", "NCL", "New Caledonia"], NE: ["NE", "NER", "Niger", "Niger (the)"], NF: ["NFK", "Norfolk Isl.", "Norfolk Island"], NG: ["NG", "NGA", "Nigeria"], NI: ["NI", "NIC", "Nicaragua"], NL: ["NL", "NLD", "Netherlands", "Netherlands (Kingdom of the)"], NO: ["NO", "NOR", "Norway"], NP: ["NP", "NPL", "Nepal"], NR: ["NR", "NRU", "Naoero", "Nauru"], NU: ["NIU", "Niue"], NZ: ["NZ", "NZL", "New Zealand"], OM: ["OM", "OMN", "Oman"], PA: ["PA", "PAN", "Panama"], PE: ["PE", "PER", "Peru"], PF: ["French Polynesia", "PF", "PYF"], PG: ["PG", "PNG", "Papua New Guinea"], PH: ["PH", "PHL", "Philippines", "Philippines (the)"], PK: ["PAK", "PK", "Pakistan"], PL: ["PL", "POL", "Poland"], PM: ["SPM", "Saint Pierre and Miquelon", "St. Pierre & Miquelon", "St.Pierre & Miq.", "St.Pierre e Michelon"], PN: ["PCN", "Pitcairn"], PR: ["PR", "PRI", "Puerto Rico", "Puerto Rico (US)"], PS: ["Occupied Palestinian Terr.", "Occupied Palestinian Territory", "PS", "PSE", "Palestine", "Palestine, State of", "Palestinian Territories", "State of Palestine", "WBG", "West Bank and Gaza"], PT: ["PRT", "PT", "Portugal"], PW: ["PLW", "PW", "Pacific Islands (Palau)", "Palau"], PY: ["PRY", "PY", "Paraguay"], QA: ["QA", "QAT", "Qatar"], RO: ["RO", "ROM", "ROU", "Romania"], RS: ["RS", "SRB", "Serbia"], RU: ["RU", "RUS", "Russia", "Russian Fed.", "Russian Federation", "Russian Federation (the)"], RW: ["RW", "RWA", "Rwanda"], SA: ["SA", "SAU", "Saudi Arabia"], SB: ["SB", "SLB", "Solomon Islands"], SC: ["SC", "SYC", "Seychelles"], SD: ["SD", "SDN", "Sudan", "Sudan (the)"], SE: ["SE", "SWE", "Sweden"], SG: ["SG", "SGP", "Singapore"], SH: ["SHN", "Saint Helena", "Saint Helena, Ascension and Tristan da Cunha", "St. Helena"], SI: ["SI", "SVN", "Slovenia"], SK: ["SK", "SVK", "Slovak Republic", "Slovakia"], SL: ["SL", "SLE", "Sierra Leone"], SM: ["SM", "SMR", "San Marino"], SN: ["SEN", "SN", "Senegal"], SO: ["SO", "SOM", "Somalia", "Somalia, Fed. Rep."], SOL: ["OWID_SML", "Somaliland", "Somaliland region"], SR: ["SR", "SUR", "Suriname"], SS: ["S. Sudan", "SS", "SSD", "South Sudan"], ST: ["S.Tome e Principe (Portuguess Africa)", "ST", "STP", "Sao Tome & Pr.", "Sao Tome and Principe"], SV: ["El Salvador", "SLV", "SV"], SX: ["SX", "SXM", "Sint Maarten (Dutch part)"], SY: ["SY", "SYR", "Syria", "Syrian Arab Rep.", "Syrian Arab Republic", "Syrian Arab Republic (the)"], SZ: ["Eswatini", "Eswatini (Swaziland)", "SWZ", "SZ", "Swaziland"], TC: ["TC", "TCA", "Turk Island", "Turks & Caicos", "Turks and Caicos", "Turks and Caicos Islands", "Turks and Caicos Islands (the)"], TD: ["Chad", "TCD", "TD"], TF: ["ATF", "French Southern Territories"], TG: ["TG", "TGO", "Togo"], TH: ["TH", "THA", "Thailand"], TJ: ["TJ", "TJK", "Tajikistan"], TL: ["East Timor", "TL", "TLS", "Timor-Leste"], TM: ["TKM", "TM", "Turkmenistan"], TN: ["TN", "TUN", "Tunisia"], TO: ["TO", "TON", "Tonga"], TR: ["TR", "TUR", "The Republic of T\xFCrkiye", "Turkey", "Turkiye", "T\xFCrkiye"], TT: ["TT", "TTO", "Trin. & Tobago", "Trinidad & Tobago", "Trinidad and Tobago"], TV: ["TUV", "TV", "Tuvalu"], TZ: ["TZ", "TZA", "Tanganyka (German East Africa)", "Tanzania", "Tanzania, United Republic Of", "Tanzania, the United Republic of", "U.R. Tanzania", "U.R. of Tanzania: Mainland", "United Republic of Tanzania"], UA: ["UA", "UKR", "Ukraine"], UG: ["UG", "UGA", "Uganda"], US: ["US", "USA", "United States", "United States of America"], UY: ["URY", "UY", "Uruguay"], UZ: ["UZ", "UZB", "Uzbekistan"], VA: ["Holy See", "Papal States", "VAT", "Vatican"], VC: ["Saint Vincent and the Grenadines", "Saint Vincent/Grenadines", "St. Vincent & Grenadines", "St. Vincent and the Grenadines", "St.Vin. & Gren.", "VC", "VCT"], VE: ["VE", "VEN", "Venezuela", "Venezuela (Bolivarian Republic of)", "Venezuela, Bolivarian Republic Of", "Venezuela, RB"], VG: ["Br.Virgin Is.", "British Virgin Islands", "VG", "VGB", "Virgin Islands (British)", "Virgin Islands, British"], VI: ["U.S. Virgin Is.", "U.S. Virgin Islands", "United States Virgin Islands", "VI", "VIR", "Virgin Islands (U.S.)", "Virgin Islands, U.S."], VN: ["VN", "VNM", "Viet Nam", "Vietnam"], VU: ["VU", "VUT", "Vanuatu"], WF: ["WLF", "Wallis & Futuna", "Wallis and Futuna", "Wallis and Futuna Islands"], WS: ["Samoa", "WS", "WSM", "Western Samoa"], XK: ["Kosovo", "Kosovo (under United Nations Security Council Resolution 1244/99)", "OWID_KOS", "XK", "XKX"], YE: ["YE", "YEM", "Yemen", "Yemen, Rep."], ZA: ["South Africa", "ZA", "ZAF"], ZM: ["ZM", "ZMB", "Zambia"], ZW: ["ZW", "ZWE", "Zimbabwe"] }, countryTotals: ["1A", "1W", "4E", "6F", "6N", "6X", "7E", "8S", "A4", "A5", "A9", "AFE", "AFR", "AFW", "ARB", "Africa", "Africa (EI)", "Africa (Ember)", "Africa (FAO)", "Africa (IEA)", "Africa (ILO)", "Africa (UN M49)", "Africa (UN)", "Africa (WHO)", "Africa Eastern and Southern", "Africa Western and Central", "Americas (FAO)", "Americas (ILO)", "Americas (UN M49)", "Americas (WHO)", "Andean Latin America (IHME GBD)", "Arab States (ILO)", "Arab World", "Asia", "Asia (Ember)", "Asia (FAO)", "Asia (UN M49)", "Asia (UN)", "Asia Pacific (EI)", "Asia Pacific (IEA)", "Asia and the Pacific (ILO)", "Asia-Pacific (Pew)", "Australasia (IHME GBD)", "Australia and New Zealand (FAO)", "Australia and New Zealand (UN M49)", "Australia and New Zealand (UN SDG)", "B1", "B2", "B3", "B4", "B6", "B7", "B8", "BEA", "BEC", "BHI", "BLA", "BMN", "BSS", "C4", "C5", "C6", "C7", "C8", "C9", "CAA", "CEA", "CEB", "CEU", "CHI", "CIS (EI)", "CLA", "CME", "CSA", "CSS", "Caribbean (FAO)", "Caribbean (IHME GBD)", "Caribbean (UN M49)", "Caribbean small states", "Central America (FAO)", "Central America (UN M49)", "Central Asia (FAO)", "Central Asia (IHME GBD)", "Central Asia (UN M49)", "Central Asia and Southern Asia (FAO)", "Central Europe (IHME GBD)", "Central Europe and the Baltics", "Central Europe, Eastern Europe, and Central Asia (IHME GBD)", "Central Latin America (IHME GBD)", "Central Sub-Saharan Africa (IHME GBD)", "Central and South America (IEA)", "Central and Southern Asia (UN SDG)", "Central and Western Asia (ILO)", "Channel Islands", "D2", "D3", "D4", "D5", "D6", "D7", "DEA", "DEC", "DLA", "DMN", "DNS", "DSA", "DSF", "DSS", "EAP", "EAR", "EAS", "ECA", "ECS", "EI_AFR", "EI_APAC", "EI_CIS", "EI_EUR", "EI_MEA", "EI_NAM", "EI_SCA", "EMBER_AFR", "EMBER_ASIA", "EMBER_EUR", "EMBER_LAC", "EMBER_MEA", "EMBER_NAM", "EMBER_OCE", "EMU", "EU", "EU-27", "EU27", "EUU", "Early-demographic dividend", "East Asia & Pacific", "East Asia & Pacific (IBRD-only countries)", "East Asia & Pacific (IDA & IBRD countries)", "East Asia & Pacific (IDA-eligible countries)", "East Asia & Pacific (excluding high income)", "East Asia (IHME GBD)", "East Asia (Maddison)", "East Asia (WID)", "East Asia and Pacific (WB)", "East Asia and the Pacific (IFC classification)", "Eastern Africa (FAO)", "Eastern Africa (UN M49)", "Eastern Asia (FAO)", "Eastern Asia (ILO)", "Eastern Asia (UN M49)", "Eastern Asia and South-eastern Asia (FAO)", "Eastern Europe (FAO)", "Eastern Europe (IHME GBD)", "Eastern Europe (ILO)", "Eastern Europe (Maddison)", "Eastern Europe (UN M49)", "Eastern Mediterranean (WHO)", "Eastern Sub-Saharan Africa (IHME GBD)", "Eastern and South-Eastern Asia (UN SDG)", "Eurasia (IEA)", "Euro area", "Europe", "Europe & Central Asia", "Europe & Central Asia (IBRD-only countries)", "Europe & Central Asia (IDA & IBRD countries)", "Europe & Central Asia (IDA-eligible countries)", "Europe & Central Asia (excluding high income)", "Europe (EI)", "Europe (Ember)", "Europe (FAO)", "Europe (IEA)", "Europe (Pew)", "Europe (UN M49)", "Europe (UN)", "Europe (WHO)", "Europe (WID)", "Europe and Central Asia (IFC classification)", "Europe and Central Asia (ILO)", "Europe and Central Asia (WB)", "Europe and Northern America (UN SDG)", "European Union", "European Union (27)", "F6", "FAO_AFR", "FAO_AME", "FAO_ANZ", "FAO_ASI", "FAO_CAM", "FAO_CAR", "FAO_CAS", "FAO_CSA", "FAO_EAF", "FAO_EAS", "FAO_EEU", "FAO_ESEA", "FAO_EUR", "FAO_LAC", "FAO_MAF", "FAO_MEL", "FAO_MIC", "FAO_NAE", "FAO_NAF", "FAO_NAM", "FAO_NEU", "FAO_OCE", "FAO_OCX", "FAO_POL", "FAO_SAF", "FAO_SAM", "FAO_SAS", "FAO_SEA", "FAO_SEU", "FAO_SSA", "FAO_WAF", "FAO_WANA", "FAO_WAS", "FAO_WEU", "FXS", "Global", "HIC", "HPC", "Heavily indebted poor countries (HIPC)", "High income", "High-income (IHME GBD)", "High-income Asia Pacific (IHME GBD)", "High-income North America (IHME GBD)", "IBB", "IBD", "IBRD countries classified as high income", "IBRD only", "IBRD, including blend", "IBT", "IDA", "IDA & IBRD total", "IDA blend", "IDA countries classified as fragile situations, excluding Sub-Saharan Africa", "IDA countries in Sub-Saharan Africa classified as fragile situations ", "IDA countries in Sub-Saharan Africa not classified as fragile situations ", "IDA countries not classified as fragile situations, excluding Sub-Saharan Africa", "IDA only", "IDA total", "IDB", "IDX", "IEA_AFR", "IEA_ASP", "IEA_CSA", "IEA_EUR", "IEA_EUR_ASIA", "IEA_MEA", "IEA_NAM", "IHME_ALA", "IHME_ANZ", "IHME_CAR", "IHME_CAS", "IHME_CEECA", "IHME_CEU", "IHME_CLA", "IHME_CSSA", "IHME_EAS", "IHME_EEU", "IHME_ESSA", "IHME_HI", "IHME_HIAP", "IHME_HINA", "IHME_LAC", "IHME_NAFME", "IHME_OCE", "IHME_SAS", "IHME_SEA", "IHME_SEAEAO", "IHME_SLA", "IHME_SSA", "IHME_SSSA", "IHME_TLA", "IHME_WEU", "IHME_WSSA", "ILO_AFR", "ILO_AMR", "ILO_ARB", "ILO_ASP", "ILO_CWA", "ILO_EAS", "ILO_ECA", "ILO_EEU", "ILO_LAC", "ILO_NAF", "ILO_NAM", "ILO_NSWE", "ILO_SAS", "ILO_SEAP", "ILO_SSA", "INX", "LAC", "LCN", "LDC", "LIC", "LMC", "LMY", "LTE", "Late-demographic dividend", "Latin America & Caribbean ", "Latin America & Caribbean (excluding high income)", "Latin America & the Caribbean (IBRD-only countries)", "Latin America & the Caribbean (IDA & IBRD countries)", "Latin America & the Caribbean (IDA-eligible countries)", "Latin America (Maddison)", "Latin America (WID)", "Latin America and Caribbean (Ember)", "Latin America and Caribbean (IHME GBD)", "Latin America and Caribbean (WB)", "Latin America and the Caribbean (FAO)", "Latin America and the Caribbean (IFC classification)", "Latin America and the Caribbean (ILO)", "Latin America and the Caribbean (UN M49)", "Latin America and the Caribbean (UN SDG)", "Latin America and the Caribbean (UN)", "Latin America-Caribbean (Pew)", "Least developed countries: UN classification", "Low & middle income", "Low income", "Lower middle income", "M1", "M2", "MADDISON_EA", "MADDISON_EE", "MADDISON_LA", "MADDISON_MENA", "MADDISON_SSA", "MADDISON_SSEA", "MADDISON_WE", "MADDISON_WO", "MDE", "MEA", "MENA (WID)", "MENA, Afghanistan and Pakistan (WB)", "MIC", "MNA", "Melanesia", "Melanesia (FAO)", "Melanesia (UN M49)", "Micronesia (FAO)", "Micronesia (UN M49)", "Middle Africa (FAO)", "Middle Africa (UN M49)", "Middle East (EI)", "Middle East (Ember)", "Middle East (IEA)", "Middle East (developing only)", "Middle East and North Africa (IFC classification)", "Middle East and North Africa (Maddison)", "Middle East and North Africa (WID)", "Middle East, North Africa, Afghanistan & Pakistan", "Middle East, North Africa, Afghanistan & Pakistan (IBRD only)", "Middle East, North Africa, Afghanistan & Pakistan (IDA & IBRD)", "Middle East, North Africa, Afghanistan & Pakistan (IDA total)", "Middle East, North Africa, Afghanistan & Pakistan (excluding high income)", "Middle East, North Africa, Afghanistan and Pakistan (WB)", "Middle East-North Africa (Pew)", "Middle income", "N6", "NAC", "NAF", "NRS", "NXS", "Non-resource rich Sub-Saharan Africa countries", "North Africa", "North Africa and Middle East (IHME GBD)", "North America", "North America (EI)", "North America (Ember)", "North America (IEA)", "North America (Pew)", "North America (WB)", "North America (WID)", "Northern Africa (FAO)", "Northern Africa (ILO)", "Northern Africa (UN M49)", "Northern Africa and Western Asia (UN SDG)", "Northern America (FAO)", "Northern America (ILO)", "Northern America (UN M49)", "Northern America (UN)", "Northern America and Europe (FAO)", "Northern Europe (FAO)", "Northern Europe (UN M49)", "Northern Hemisphere", "Northern, Southern and Western Europe (ILO)", "Not classified", "OE", "OECD members", "OED", "OSS", "OWID_AFR", "OWID_ASI", "OWID_CIS", "OWID_EU27", "OWID_EUR", "OWID_MNS", "OWID_NAM", "OWID_NH", "OWID_OCE", "OWID_PYA", "OWID_SAM", "OWID_SH", "OWID_WRL", "Oceania", "Oceania (Ember)", "Oceania (FAO)", "Oceania (IHME GBD)", "Oceania (UN M49)", "Oceania (UN SDG)", "Oceania (UN)", "Oceania (WID)", "Oceania excluding Australia and New Zealand (FAO)", "Other small states", "PEW_APA", "PEW_EUR", "PEW_LAC", "PEW_MENA", "PEW_NAM", "PEW_SSA", "PRE", "PSS", "PST", "Pacific island small states", "Polynesia", "Polynesia (FAO)", "Polynesia (UN M49)", "Post-demographic dividend", "Pre-demographic dividend", "R6", "RRS", "Resource rich Sub-Saharan Africa countries", "Russia and Central Asia (WID)", "S1", "S2", "S3", "S4", "SAS", "SSA", "SSF", "SST", "SXZ", "Small states", "South America", "South America (FAO)", "South America (UN M49)", "South Asia", "South Asia (IDA & IBRD)", "South Asia (IDA-eligible countries)", "South Asia (IFC classification)", "South Asia (IHME GBD)", "South Asia (WB)", "South and Central America (EI)", "South and South East Asia (Maddison)", "South and South-East Asia (WID)", "South-East Asia (WHO)", "South-Eastern Asia and the Pacific (ILO)", "South-eastern Asia (FAO)", "South-eastern Asia (UN M49)", "Southeast Asia (IHME GBD)", "Southeast Asia, East Asia, and Oceania (IHME GBD)", "Southern Africa (FAO)", "Southern Africa (UN M49)", "Southern Asia (FAO)", "Southern Asia (ILO)", "Southern Asia (UN M49)", "Southern Europe (FAO)", "Southern Europe (UN M49)", "Southern Hemisphere", "Southern Latin America (IHME GBD)", "Southern Sub-Saharan Africa (IHME GBD)", "Sub Saharan Africa (Maddison)", "Sub-Saharan Africa ", "Sub-Saharan Africa (FAO)", "Sub-Saharan Africa (IBRD-only countries)", "Sub-Saharan Africa (IDA & IBRD countries)", "Sub-Saharan Africa (IDA-eligible countries)", "Sub-Saharan Africa (IFC classification)", "Sub-Saharan Africa (IHME GBD)", "Sub-Saharan Africa (ILO)", "Sub-Saharan Africa (Pew)", "Sub-Saharan Africa (UN M49)", "Sub-Saharan Africa (UN SDG)", "Sub-Saharan Africa (WB)", "Sub-Saharan Africa (WID)", "Sub-Saharan Africa (excluding high income)", "Sub-Saharan Africa excluding South Africa", "Sub-Saharan Africa excluding South Africa and Nigeria", "T2", "T3", "T4", "T5", "T6", "T7", "TEA", "TEC", "TLA", "TMN", "TSA", "TSS", "Tropical Latin America (IHME GBD)", "UMC", "UNM49_AFR", "UNM49_AMR", "UNM49_ANZ", "UNM49_ASI", "UNM49_CAM", "UNM49_CAR", "UNM49_CAS", "UNM49_EAF", "UNM49_EAS", "UNM49_EEU", "UNM49_EUR", "UNM49_LAC", "UNM49_MAF", "UNM49_MEL", "UNM49_MIC", "UNM49_NAF", "UNM49_NAM", "UNM49_NEU", "UNM49_OCE", "UNM49_POL", "UNM49_SAF", "UNM49_SAM", "UNM49_SAS", "UNM49_SEA", "UNM49_SEU", "UNM49_SSA", "UNM49_WAF", "UNM49_WAS", "UNM49_WEU", "UNSDG_ANZ", "UNSDG_CSA", "UNSDG_ENA", "UNSDG_ESEA", "UNSDG_LAC", "UNSDG_NAWA", "UNSDG_OC", "UNSDG_SSA", "UN_AFR", "UN_ASI", "UN_EUR", "UN_LAC", "UN_NAM", "UN_OCE", "Upper middle income", "V1", "V2", "V3", "V4", "WB_EAP", "WB_ECA", "WB_LAC", "WB_MENAP", "WB_NA", "WB_SA", "WB_SSA", "WHO_AFR", "WHO_AMR", "WHO_EMR", "WHO_EUR", "WHO_SEAR", "WHO_WPAC", "WID_EA", "WID_EUR", "WID_LA", "WID_MENA", "WID_NA", "WID_OC", "WID_RCA", "WID_SSA", "WID_SSEA", "WLD", "WPRO", "Western Africa (FAO)", "Western Africa (UN M49)", "Western Asia (FAO)", "Western Asia (UN M49)", "Western Asia and Northern Africa (FAO)", "Western Europe (FAO)", "Western Europe (IHME GBD)", "Western Europe (Maddison)", "Western Europe (UN M49)", "Western Pacific (WHO)", "Western Sub-Saharan Africa (IHME GBD)", "Western offshoots (Maddison)", "World", "XC", "XD", "XE", "XF", "XG", "XH", "XI", "XJ", "XL", "XM", "XN", "XO", "XP", "XQ", "XT", "XU", "XY", "XZN", "Z4", "Z7", "ZB", "ZF", "ZG", "ZH", "ZI", "ZJ", "ZQ", "ZT"], countryOutside: ["ATA", "Abkhazia", "Akrotiri and Dhekelia", "Antarctica", "BES", "BES Islands", "BVT", "Bonaire Sint Eustatius and Saba", "Bonaire, Saint Eustatius And Saba", "Bonaire, Sint Eustatius and Saba", "Bouvet Island", "CCK", "CHI", "CXR", "Caribbean Netherlands", "Channel Islands", "Christmas Isl.", "Christmas Island", "Cocos (Keeling) Isl.", "Cocos (Keeling) Islands", "Cocos Islands", "France (French Guiana)", "French Guiana", "French Guyana", "GI", "GIB", "GLP", "GUF", "Gaza Strip", "Gibraltar", "Guadaloupe", "Guadeloupe", "JG", "MTQ", "MYT", "Martinique", "Mayotte", "Nagorno-Karabakh", "Nagorno-Karabakh Region", "OWID_ABK", "OWID_AKD", "OWID_NAG", "OWID_SEK", "OWID_SOS", "OWID_TRS", "OWID_ZAN", "PS_GZA", "REU", "Reunion", "R\xE9union", "SJM", "Serbia excluding Kosovo", "South Ossetia", "Svalbard & Jan Mayen Isl.", "Svalbard and Jan Mayen", "Svalbard and Jan Mayen Islands", "TKL", "Tokelau", "Transnistria", "UMI", "United States Minor Outlying Islands", "Zanzibar"], historical: ["ANT", "Austria-Hungary", "Baden", "Bavaria", "Central American Union", "Czechoslovakia", "Democratic Republic of Vietnam", "Duchy of Modena and Reggio", "Duchy of Parma and Piacenza", "East Germany", "Eritrea and Ethiopia", "Ethiopia (former)", "Ethiopia PDR", "Federal Republic of Central America", "Former Czechoslovakia", "Former Serbia and Montenegro", "Former U.S.S.R.", "Former USSR", "Former Yugoslavia", "German Democratic Rep", "German Democratic Republic", "German Federal Republic", "Germany, East", "Germany, West", "Grand Duchy of Baden", "Grand Duchy of Tuscany", "Great Colombia", "Kingdom of Bavaria", "Kingdom of Sardinia", "Kingdom of Saxony", "Kingdom of Wurttemberg", "Kingdom of the Two Sicilies", "Korea (former)", "Modena", "Neth.Antilles", "Netherlands Antilles", "Netherlands Antilles (former)", "North Vietnam", "North Yemen", "OWID_AUH", "OWID_BAD", "OWID_BAV", "OWID_CZS", "OWID_DRV", "OWID_DSI", "OWID_ERE", "OWID_FPK", "OWID_GCL", "OWID_GDR", "OWID_GFR", "OWID_KRU", "OWID_MOD", "OWID_OFS", "OWID_PAR", "OWID_RCA", "OWID_RVN", "OWID_SAR", "OWID_SAX", "OWID_SDN", "OWID_SRM", "OWID_TSC", "OWID_USS", "OWID_WTB", "OWID_YAR", "OWID_YGS", "OWID_YPR", "Orange Free State", "Pakistan (former)", "Parma", "Piedmont-Sardinia", "Regno delle Due Sicilie", "Republic of Vietnam", "Sardinia", "Saxony", "Serbia and Montenegro", "Sicily", "South Vietnam", "South Yemen", "Soviet Union", "Sudan (former)", "Tuscany", "Two Sicilies", "USSR", "Union of Soviet Socialist Repu", "United Korea", "Vietnam, S.", "West Germany", "Wuerttemberg", "Wurttemberg", "Yemen Arab Republic", "Yemen People's Republic", "Yugoslav SFR", "Yugoslavia"], states: { "US-AK": ["01785533", "02", "02000", "0400000US02", "1785533", "2", "2000", "AK", "Alaska"], "US-AL": ["01", "01000", "01779775", "0400000US01", "1", "1000", "1779775", "AL", "Alabama"], "US-AR": ["00068085", "0400000US05", "05", "05000", "5", "5000", "68085", "AR", "Arkansas"], "US-AZ": ["01779777", "04", "04000", "0400000US04", "1779777", "4", "4000", "AZ", "Arizona"], "US-CA": ["01779778", "0400000US06", "06", "06000", "1779778", "6", "6000", "CA", "California"], "US-CO": ["01779779", "0400000US08", "08", "08000", "1779779", "8", "8000", "CO", "Colorado"], "US-CT": ["01779780", "0400000US09", "09", "09000", "1779780", "9", "9000", "CT", "Connecticut"], "US-DC": ["01702382", "0400000US11", "11", "11000", "1702382", "DC", "District of Columbia"], "US-DE": ["01779781", "0400000US10", "10", "10000", "1779781", "DE", "Delaware"], "US-FL": ["00294478", "0400000US12", "12", "12000", "294478", "FL", "Florida"], "US-GA": ["01705317", "0400000US13", "13", "13000", "1705317", "GA", "Georgia"], "US-HI": ["01779782", "0400000US15", "15", "15000", "1779782", "HI", "Hawaii"], "US-IA": ["01779785", "0400000US19", "1779785", "19", "19000", "IA", "Iowa"], "US-ID": ["01779783", "0400000US16", "16", "16000", "1779783", "ID", "Idaho"], "US-IL": ["01779784", "0400000US17", "17", "17000", "1779784", "IL", "Illinois"], "US-IN": ["00448508", "0400000US18", "18", "18000", "448508", "IN", "Indiana"], "US-KS": ["00481813", "0400000US20", "20", "20000", "481813", "KS", "Kansas"], "US-KY": ["01779786", "0400000US21", "1779786", "21", "21000", "KY", "Kentucky"], "US-LA": ["01629543", "0400000US22", "1629543", "22", "22000", "LA", "Louisiana"], "US-MA": ["00606926", "0400000US25", "25", "25000", "606926", "MA", "Massachusetts"], "US-MD": ["01714934", "0400000US24", "1714934", "24", "24000", "MD", "Maryland"], "US-ME": ["01779787", "0400000US23", "1779787", "23", "23000", "ME", "Maine"], "US-MI": ["01779789", "0400000US26", "1779789", "26", "26000", "MI", "Michigan"], "US-MN": ["00662849", "0400000US27", "27", "27000", "662849", "MN", "Minnesota"], "US-MO": ["01779791", "0400000US29", "1779791", "29", "29000", "MO", "Missouri"], "US-MS": ["01779790", "0400000US28", "1779790", "28", "28000", "MS", "Mississippi"], "US-MT": ["00767982", "0400000US30", "30", "30000", "767982", "MT", "Montana"], "US-NC": ["01027616", "0400000US37", "1027616", "37", "37000", "NC", "North Carolina"], "US-ND": ["01779797", "0400000US38", "1779797", "38", "38000", "ND", "North Dakota"], "US-NE": ["01779792", "0400000US31", "1779792", "31", "31000", "NE", "Nebraska"], "US-NH": ["01779794", "0400000US33", "1779794", "33", "33000", "NH", "New Hampshire"], "US-NJ": ["01779795", "0400000US34", "1779795", "34", "34000", "NJ", "New Jersey"], "US-NM": ["00897535", "0400000US35", "35", "35000", "897535", "NM", "New Mexico"], "US-NV": ["01779793", "0400000US32", "1779793", "32", "32000", "NV", "Nevada"], "US-NY": ["01779796", "0400000US36", "1779796", "36", "36000", "NY", "New York"], "US-OH": ["01085497", "0400000US39", "1085497", "39", "39000", "OH", "Ohio"], "US-OK": ["01102857", "0400000US40", "1102857", "40", "40000", "OK", "Oklahoma"], "US-OR": ["01155107", "0400000US41", "1155107", "41", "41000", "OR", "Oregon"], "US-PA": ["01779798", "0400000US42", "1779798", "42", "42000", "PA", "Pennsylvania"], "US-RI": ["01219835", "0400000US44", "1219835", "44", "44000", "RI", "Rhode Island"], "US-SC": ["01779799", "0400000US45", "1779799", "45", "45000", "SC", "South Carolina"], "US-SD": ["01785534", "0400000US46", "1785534", "46", "46000", "SD", "South Dakota"], "US-TN": ["01325873", "0400000US47", "1325873", "47", "47000", "TN", "Tennessee"], "US-TX": ["01779801", "0400000US48", "1779801", "48", "48000", "TX", "Texas"], "US-UT": ["01455989", "0400000US49", "1455989", "49", "49000", "UT", "Utah"], "US-VA": ["01779803", "0400000US51", "1779803", "51", "51000", "VA", "Virginia"], "US-VT": ["01779802", "0400000US50", "1779802", "50", "50000", "VT", "Vermont"], "US-WA": ["01779804", "0400000US53", "1779804", "53", "53000", "WA", "Washington"], "US-WI": ["01779806", "0400000US55", "1779806", "55", "55000", "WI", "Wisconsin"], "US-WV": ["01779805", "0400000US54", "1779805", "54", "54000", "WV", "West Virginia"], "US-WY": ["01779807", "0400000US56", "1779807", "56", "56000", "WY", "Wyoming"] }, stateOutside: ["01779808", "01779809", "01802701", "01802705", "01802710", "01878752", "0400000US60", "0400000US66", "0400000US69", "0400000US72", "0400000US74", "0400000US78", "1779808", "1779809", "1802701", "1802705", "1802710", "1878752", "60", "60000", "66", "66000", "69", "69000", "72", "72000", "74", "74000", "78", "78000", "AS", "American Samoa", "GU", "Guam", "MP", "Northern Mariana Islands", "PR", "Puerto Rico", "U.S. Minor Outlying Islands", "U.S. Virgin Islands", "UM", "VI"] };

// src/features/chart-types/map/russiaRegions.ts
var russiaOkato = {
  "RU-BEL": "14000000000",
  "RU-BRY": "15000000000",
  "RU-VLA": "17000000000",
  "RU-VOR": "20000000000",
  "RU-IVA": "24000000000",
  "RU-KLU": "29000000000",
  "RU-KOS": "34000000000",
  "RU-KRS": "38000000000",
  "RU-LIP": "42000000000",
  "RU-MOS": "46000000000",
  "RU-ORL": "54000000000",
  "RU-RYA": "61000000000",
  "RU-SMO": "66000000000",
  "RU-TAM": "68000000000",
  "RU-TVE": "28000000000",
  "RU-TUL": "70000000000",
  "RU-YAR": "78000000000",
  "RU-MOW": "45000000000",
  "RU-KR": "86000000000",
  "RU-KO": "87000000000",
  "RU-NEN": "11100000000",
  "RU-ARK": "11001000000",
  "RU-VLG": "19000000000",
  "RU-KGD": "27000000000",
  "RU-LEN": "41000000000",
  "RU-MUR": "47000000000",
  "RU-NGR": "49000000000",
  "RU-PSK": "58000000000",
  "RU-SPE": "40000000000",
  "RU-AD": "79000000000",
  "RU-KL": "85000000000",
  "RU-KDA": "03000000000",
  "RU-AST": "12000000000",
  "RU-VGG": "18000000000",
  "RU-ROS": "60000000000",
  "RU-DA": "82000000000",
  "RU-IN": "26000000000",
  "RU-KB": "83000000000",
  "RU-KC": "91000000000",
  "RU-SE": "90000000000",
  "RU-CE": "96000000000",
  "RU-STA": "07000000000",
  "RU-BA": "80000000000",
  "RU-ME": "88000000000",
  "RU-MO": "89000000000",
  "RU-TA": "92000000000",
  "RU-UD": "94000000000",
  "RU-CU": "97000000000",
  "RU-PER": "57000000000",
  "RU-KIR": "33000000000",
  "RU-NIZ": "22000000000",
  "RU-ORE": "53000000000",
  "RU-PNZ": "56000000000",
  "RU-SAM": "36000000000",
  "RU-SAR": "63000000000",
  "RU-ULY": "73000000000",
  "RU-KGN": "37000000000",
  "RU-SVE": "65000000000",
  "RU-KHM": "71100000000",
  "RU-YAN": "71140000000",
  "RU-TYU": "71001000000",
  "RU-CHE": "75000000000",
  "RU-AL": "84000000000",
  "RU-BU": "81000000000",
  "RU-TY": "93000000000",
  "RU-KK": "95000000000",
  "RU-ALT": "01000000000",
  "RU-ZAB": "76000000000",
  "RU-KYA": "04000000000",
  "RU-IRK": "25000000000",
  "RU-KEM": "32000000000",
  "RU-NVS": "50000000000",
  "RU-OMS": "52000000000",
  "RU-TOM": "69000000000",
  "RU-SA": "98000000000",
  "RU-KAM": "30000000000",
  "RU-PRI": "05000000000",
  "RU-KHA": "08000000000",
  "RU-AMU": "10000000000",
  "RU-MAG": "44000000000",
  "RU-SAK": "64000000000",
  "RU-YEV": "99000000000",
  "RU-CHU": "77000000000",
  "UA-43": "35000000000",
  "UA-40": "67000000000",
  "UA-14": "21000000000",
  "UA-09": "43000000000",
  "UA-23": "23000000000",
  "UA-65": "74000000000"
};
var extraNames = {
  "RU-AD": ["\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0410\u0434\u044B\u0433\u0435\u044F (\u0410\u0434\u044B\u0433\u0435\u044F)"],
  "RU-TA": ["\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0422\u0430\u0442\u0430\u0440\u0441\u0442\u0430\u043D (\u0422\u0430\u0442\u0430\u0440\u0441\u0442\u0430\u043D)"],
  "RU-UD": ["\u0423\u0434\u043C\u0443\u0440\u0442\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430"],
  "RU-CU": ["\u0427\u0443\u0432\u0430\u0448\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", "\u0427\u0443\u0432\u0430\u0448\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u2014 \u0427\u0443\u0432\u0430\u0448\u0438\u044F"],
  "RU-KB": ["\u041A\u0430\u0431\u0430\u0440\u0434\u0438\u043D\u043E-\u0411\u0430\u043B\u043A\u0430\u0440\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", "\u041A\u0411\u0420"],
  "RU-KC": ["\u041A\u0430\u0440\u0430\u0447\u0430\u0435\u0432\u043E-\u0427\u0435\u0440\u043A\u0435\u0441\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430", "\u041A\u0427\u0420"],
  "RU-SE": ["\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041E\u0441\u0435\u0442\u0438\u044F", "\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041E\u0441\u0435\u0442\u0438\u044F \u2014 \u0410\u043B\u0430\u043D\u0438\u044F", "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u041E\u0441\u0435\u0442\u0438\u044F", "\u0420\u0421\u041E \u2014 \u0410\u043B\u0430\u043D\u0438\u044F"],
  "RU-CE": ["\u0427\u0435\u0447\u0435\u043D\u0441\u043A\u0430\u044F \u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430"],
  "RU-IN": ["\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0418\u043D\u0433\u0443\u0448\u0435\u0442\u0438\u044F"],
  "RU-BA": ["\u0411\u0430\u0448\u043A\u0438\u0440\u0438\u044F"],
  "RU-TY": ["\u0422\u0443\u0432\u0430", "\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0422\u0443\u0432\u0430"],
  "RU-SA": ["\u0420\u0435\u0441\u043F\u0443\u0431\u043B\u0438\u043A\u0430 \u0421\u0430\u0445\u0430", "\u0421\u0430\u0445\u0430 (\u042F\u043A\u0443\u0442\u0438\u044F)"],
  "RU-KHM": ["\u0425\u041C\u0410\u041E", "\u0425\u041C\u0410\u041E \u2014 \u042E\u0433\u0440\u0430", "\u042E\u0433\u0440\u0430", "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u0438\u0439 \u043E\u043A\u0440\u0443\u0433"],
  "RU-YAN": ["\u042F\u041D\u0410\u041E", "\u042F\u043C\u0430\u043B\u043E-\u041D\u0435\u043D\u0435\u0446\u043A\u0438\u0439 \u043E\u043A\u0440\u0443\u0433"],
  "RU-NEN": ["\u041D\u0410\u041E", "\u041D\u0435\u043D\u0435\u0446\u043A\u0438\u0439 \u043E\u043A\u0440\u0443\u0433"],
  "RU-YEV": ["\u0415\u0410\u041E", "\u0415\u0432\u0440\u0435\u0439\u0441\u043A\u0430\u044F \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u0438\u044F"],
  "RU-CHU": ["\u0427\u0443\u043A\u043E\u0442\u0441\u043A\u0438\u0439 \u0410\u041E", "\u0427\u0443\u043A\u043E\u0442\u043A\u0430"],
  "RU-MOS": ["\u041F\u043E\u0434\u043C\u043E\u0441\u043A\u043E\u0432\u044C\u0435"],
  "RU-MOW": ["\u0433\u043E\u0440\u043E\u0434 \u0444\u0435\u0434\u0435\u0440\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u041C\u043E\u0441\u043A\u0432\u0430"],
  "RU-SPE": ["\u0433\u043E\u0440\u043E\u0434 \u0444\u0435\u0434\u0435\u0440\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0421\u0430\u043D\u043A\u0442-\u041F\u0435\u0442\u0435\u0440\u0431\u0443\u0440\u0433"],
  "UA-40": ["\u0433\u043E\u0440\u043E\u0434 \u0444\u0435\u0434\u0435\u0440\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0421\u0435\u0432\u0430\u0441\u0442\u043E\u043F\u043E\u043B\u044C"]
};
function russiaRegionKey(value) {
  return String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/ё/g, "\u0435").replace(/\*+$/, "").replace(/(?<=[а-я.])\s*\(?\d+\)?\s*$/u, "").replace(/^(?:г\.\s*|г\s+|город\s+)/u, "").replace(/республика|респ\.?(?=\s|$|\))/gu, "").replace(/область|обл\.?(?=\s|$|\))/gu, "").replace(/автономн(?:ый|ая|ого|ой|ые|ых|ыми)|авт\.(?=\s)/gu, "\u0430\u0432\u0442").replace(/[^\p{L}\p{N}]/gu, "");
}
function russiaRegionAliases(id, name) {
  const names = [name, ...extraNames[id] ?? []];
  const aliases2 = [...names, russiaOkato[id]];
  for (const full of names) {
    const abbreviated = full.replace(/автономный округ/g, "\u0410\u041E").replace(/автономная область/g, "\u0410\u041E");
    aliases2.push(abbreviated);
    for (const name2 of [full, abbreviated]) {
      if (id === "RU-KHM" || id === "RU-YAN") aliases2.push(`${name2} (\u0422\u044E\u043C\u0435\u043D\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C)`);
      if (id === "RU-NEN") aliases2.push(`${name2} (\u0410\u0440\u0445\u0430\u043D\u0433\u0435\u043B\u044C\u0441\u043A\u0430\u044F \u043E\u0431\u043B\u0430\u0441\u0442\u044C)`);
    }
  }
  return aliases2;
}
var exclusions = {
  "RU-ARK": ["\u041D\u0435\u043D\u0435\u0446\u043A\u043E\u0433\u043E \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430", "\u041D\u0410\u041E", "\u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430"],
  "RU-TYU": ["\u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0445 \u043E\u043A\u0440\u0443\u0433\u043E\u0432", "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u043E\u0433\u043E \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430 \u2014 \u042E\u0433\u0440\u044B \u0438 \u042F\u043C\u0430\u043B\u043E-\u041D\u0435\u043D\u0435\u0446\u043A\u043E\u0433\u043E \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430", "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u043E\u0433\u043E \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430 \u0438 \u042F\u043C\u0430\u043B\u043E-\u041D\u0435\u043D\u0435\u0446\u043A\u043E\u0433\u043E \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430", "\u0425\u041C\u0410\u041E \u2014 \u042E\u0433\u0440\u044B \u0438 \u042F\u041D\u0410\u041E", "\u0425\u041C\u0410\u041E \u0438 \u042F\u041D\u0410\u041E", "\u0425\u0430\u043D\u0442\u044B-\u041C\u0430\u043D\u0441\u0438\u0439\u0441\u043A\u043E\u0433\u043E \u0410\u041E \u0438 \u042F\u043C\u0430\u043B\u043E-\u041D\u0435\u043D\u0435\u0446\u043A\u043E\u0433\u043E \u0410\u041E"]
};
var exclusiveRegionNames = new Map(Object.entries(exclusions).flatMap(([id, districts]) => districts.flatMap((districts2) => ["\u0431\u0435\u0437", "\u043A\u0440\u043E\u043C\u0435", "\u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0430\u044F"].map((prefix) => [russiaRegionKey(`${id === "RU-ARK" ? "\u0410\u0440\u0445\u0430\u043D\u0433\u0435\u043B\u044C\u0441\u043A\u0430\u044F" : "\u0422\u044E\u043C\u0435\u043D\u0441\u043A\u0430\u044F"} \u043E\u0431\u043B\u0430\u0441\u0442\u044C (${prefix} ${districts2})`), id]))));
var inclusiveNames = new Map(Object.entries({
  "RU-ARK": ["\u0441 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u043C \u043E\u043A\u0440\u0443\u0433\u043E\u043C", "\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", "\u0441 \u0443\u0447\u0435\u0442\u043E\u043C \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u043E\u0433\u043E \u043E\u043A\u0440\u0443\u0433\u0430", "\u0441 \u041D\u0435\u043D\u0435\u0446\u043A\u0438\u043C \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u043C \u043E\u043A\u0440\u0443\u0433\u043E\u043C", "\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u041D\u0435\u043D\u0435\u0446\u043A\u0438\u0439 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0439 \u043E\u043A\u0440\u0443\u0433", "\u0441 \u0443\u0447\u0435\u0442\u043E\u043C \u041D\u0410\u041E"],
  "RU-TYU": ["\u0441 \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u043C\u0438 \u043E\u043A\u0440\u0443\u0433\u0430\u043C\u0438", "\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0435 \u043E\u043A\u0440\u0443\u0433\u0430", "\u0441 \u0443\u0447\u0435\u0442\u043E\u043C \u0430\u0432\u0442\u043E\u043D\u043E\u043C\u043D\u044B\u0445 \u043E\u043A\u0440\u0443\u0433\u043E\u0432", "\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u0425\u041C\u0410\u041E \u0438 \u042F\u041D\u0410\u041E", "\u0441 \u0425\u041C\u0410\u041E \u0438 \u042F\u041D\u0410\u041E", "\u0441 \u0443\u0447\u0435\u0442\u043E\u043C \u0425\u041C\u0410\u041E \u0438 \u042F\u041D\u0410\u041E"]
}).flatMap(([id, suffixes]) => suffixes.map((suffix) => [russiaRegionKey(`${id === "RU-ARK" ? "\u0410\u0440\u0445\u0430\u043D\u0433\u0435\u043B\u044C\u0441\u043A\u0430\u044F" : "\u0422\u044E\u043C\u0435\u043D\u0441\u043A\u0430\u044F"} \u043E\u0431\u043B\u0430\u0441\u0442\u044C (${suffix})`), id])));

// src/features/chart-types/map/data/tile-grids.json
var tile_grids_default = { russia: { "RU-MUR": { column: 4, row: 0, label: "\u041C\u0443\u0440" }, "RU-SPE": { column: 2, row: 1, label: "\u0421\u041F\u0431" }, "RU-KR": { column: 3, row: 1, label: "\u041A\u0430\u0440" }, "RU-NEN": { column: 9, row: 1, label: "\u041D\u0410\u041E" }, "RU-CHU": { column: 16, row: 1, label: "\u0427\u0443\u043A" }, "RU-KGD": { column: 0, row: 2, label: "\u041A\u0430\u043B\u0438" }, "RU-LEN": { column: 2, row: 2, label: "\u041B\u0435\u043D" }, "RU-NGR": { column: 3, row: 2, label: "\u041D\u043E\u0432\u0433" }, "RU-VLG": { column: 4, row: 2, label: "\u0412\u043E\u043B\u043E\u0433" }, "RU-ARK": { column: 8, row: 2, label: "\u0410\u0440\u0445" }, "RU-KO": { column: 9, row: 2, label: "\u041A\u043E\u043C\u0438" }, "RU-YAN": { column: 10, row: 2, label: "\u042F\u041D\u0410\u041E" }, "RU-KYA": { column: 13, row: 2, label: "\u041A\u0440\u0430\u0441" }, "RU-SA": { column: 15, row: 2, label: "\u042F\u043A\u0443\u0442" }, "RU-MAG": { column: 16, row: 2, label: "\u041C\u0430\u0433" }, "RU-KAM": { column: 17, row: 2, label: "\u041A\u0430\u043C" }, "RU-PSK": { column: 2, row: 3, label: "\u041F\u0441\u043A" }, "RU-TVE": { column: 3, row: 3, label: "\u0422\u0432\u0435" }, "RU-YAR": { column: 4, row: 3, label: "\u042F\u0440\u043E" }, "RU-IVA": { column: 5, row: 3, label: "\u0418\u0432\u0430" }, "RU-KOS": { column: 6, row: 3, label: "\u041A\u043E\u0441\u0442" }, "RU-ME": { column: 7, row: 3, label: "\u041C\u0430\u0440\u0438" }, "RU-KIR": { column: 8, row: 3, label: "\u041A\u0438\u0440" }, "RU-PER": { column: 9, row: 3, label: "\u041F\u0435\u0440\u043C" }, "RU-KHM": { column: 10, row: 3, label: "\u0425\u041C\u0410\u041E" }, "RU-TYU": { column: 11, row: 3, label: "\u0422\u044E\u043C" }, "RU-TOM": { column: 12, row: 3, label: "\u0422\u043E\u043C" }, "RU-KEM": { column: 13, row: 3, label: "\u041A\u0435\u043C" }, "RU-IRK": { column: 14, row: 3, label: "\u0418\u0440\u043A" }, "RU-AMU": { column: 15, row: 3, label: "\u0410\u043C\u0443" }, "RU-KHA": { column: 16, row: 3, label: "\u0425\u0430\u0431" }, "RU-SMO": { column: 1, row: 4, label: "\u0421\u043C\u043E" }, "RU-KLU": { column: 2, row: 4, label: "\u041A\u0430\u043B\u0443" }, "RU-MOW": { column: 3, row: 4, label: "\u041C\u0441\u043A" }, "RU-MOS": { column: 4, row: 4, label: "\u041C\u043E\u0441" }, "RU-VLA": { column: 5, row: 4, label: "\u0412\u043B\u0430" }, "RU-NIZ": { column: 6, row: 4, label: "\u041D\u0438\u0436" }, "RU-CU": { column: 7, row: 4, label: "\u0427\u0443\u0432" }, "RU-TA": { column: 8, row: 4, label: "\u0422\u0430\u0442" }, "RU-UD": { column: 9, row: 4, label: "\u0423\u0434\u043C" }, "RU-SVE": { column: 10, row: 4, label: "\u0421\u0432\u0435\u0440" }, "RU-KGN": { column: 11, row: 4, label: "\u041A\u0443\u0440\u0433" }, "RU-NVS": { column: 12, row: 4, label: "\u041D\u043E\u0432\u043E" }, "RU-KK": { column: 13, row: 4, label: "\u0425\u0430\u043A" }, "RU-BU": { column: 14, row: 4, label: "\u0411\u0443\u0440" }, "RU-YEV": { column: 15, row: 4, label: "\u0415\u0410\u041E" }, "RU-PRI": { column: 16, row: 4, label: "\u041F\u0440\u0438" }, "RU-BRY": { column: 2, row: 5, label: "\u0411\u0440\u044F" }, "RU-ORL": { column: 3, row: 5, label: "\u041E\u0440\u043B" }, "RU-TUL": { column: 4, row: 5, label: "\u0422\u0443\u043B" }, "RU-RYA": { column: 5, row: 5, label: "\u0420\u044F\u0437" }, "RU-MO": { column: 6, row: 5, label: "\u041C\u043E\u0440\u0434" }, "RU-ULY": { column: 7, row: 5, label: "\u0423\u043B\u044C" }, "RU-SAM": { column: 8, row: 5, label: "\u0421\u0430\u043C" }, "RU-BA": { column: 9, row: 5, label: "\u0411\u0448\u043A\u0440" }, "RU-CHE": { column: 10, row: 5, label: "\u0427\u0435\u043B" }, "RU-OMS": { column: 11, row: 5, label: "\u041E\u043C\u0441" }, "RU-ALT": { column: 12, row: 5, label: "\u0410\u043B\u0442. \u043A" }, "RU-TY": { column: 13, row: 5, label: "\u0422\u044B\u0432\u0430" }, "RU-ZAB": { column: 14, row: 5, label: "\u0417\u0430\u0431" }, "RU-KRS": { column: 3, row: 6, label: "\u041A\u0443\u0440" }, "RU-LIP": { column: 4, row: 6, label: "\u041B\u0438\u043F" }, "RU-TAM": { column: 5, row: 6, label: "\u0422\u0430\u043C\u0431" }, "RU-PNZ": { column: 6, row: 6, label: "\u041F\u0435\u043D" }, "RU-SAR": { column: 7, row: 6, label: "\u0421\u0430\u0440\u0430\u0442" }, "RU-ORE": { column: 8, row: 6, label: "\u041E\u0440\u0435\u043D" }, "RU-AL": { column: 12, row: 6, label: "\u0420. \u0410\u043B\u0442" }, "RU-SAK": { column: 17, row: 6, label: "\u0421\u0430\u0445" }, "UA-14": { column: 2, row: 7, label: "\u0414\u041D\u0420" }, "UA-09": { column: 3, row: 7, label: "\u041B\u041D\u0420" }, "RU-BEL": { column: 4, row: 7, label: "\u0411\u0435\u043B" }, "RU-VOR": { column: 5, row: 7, label: "\u0412\u043E\u0440" }, "RU-VGG": { column: 6, row: 7, label: "\u0412\u043E\u043B\u0433" }, "UA-23": { column: 1, row: 8, label: "\u0417\u0430\u043F" }, "UA-43": { column: 2, row: 8, label: "\u041A\u0440\u044B\u043C" }, "RU-AD": { column: 3, row: 8, label: "\u0410\u0434\u044B" }, "RU-KDA": { column: 4, row: 8, label: "\u041A\u0440\u0434" }, "RU-ROS": { column: 5, row: 8, label: "\u0420\u043E\u0441" }, "RU-KL": { column: 6, row: 8, label: "\u041A\u0430\u043B\u043C" }, "RU-AST": { column: 7, row: 8, label: "\u0410\u0441\u0442" }, "UA-65": { column: 1, row: 9, label: "\u0425\u0435\u0440" }, "UA-40": { column: 2, row: 9, label: "\u0421\u0435\u0432" }, "RU-KC": { column: 4, row: 9, label: "\u041A\u0447\u0440" }, "RU-STA": { column: 5, row: 9, label: "\u0421\u0442\u0430\u0432" }, "RU-CE": { column: 6, row: 9, label: "\u0427\u0435\u0447" }, "RU-DA": { column: 7, row: 9, label: "\u0414\u0430\u0433" }, "RU-KB": { column: 4, row: 10, label: "\u041A\u0431\u0440" }, "RU-SE": { column: 5, row: 10, label: "\u041E\u0441\u0435\u0442" }, "RU-IN": { column: 6, row: 10, label: "\u0418\u043D\u0433" } }, usa: { "US-ME": { column: 10, row: 0, label: "ME" }, "US-WI": { column: 5, row: 1, label: "WI" }, "US-VT": { column: 9, row: 1, label: "VT" }, "US-NH": { column: 10, row: 1, label: "NH" }, "US-WA": { column: 0, row: 2, label: "WA" }, "US-ID": { column: 1, row: 2, label: "ID" }, "US-MT": { column: 2, row: 2, label: "MT" }, "US-ND": { column: 3, row: 2, label: "ND" }, "US-MN": { column: 4, row: 2, label: "MN" }, "US-IL": { column: 5, row: 2, label: "IL" }, "US-MI": { column: 6, row: 2, label: "MI" }, "US-NY": { column: 8, row: 2, label: "NY" }, "US-MA": { column: 9, row: 2, label: "MA" }, "US-OR": { column: 0, row: 3, label: "OR" }, "US-NV": { column: 1, row: 3, label: "NV" }, "US-WY": { column: 2, row: 3, label: "WY" }, "US-SD": { column: 3, row: 3, label: "SD" }, "US-IA": { column: 4, row: 3, label: "IA" }, "US-IN": { column: 5, row: 3, label: "IN" }, "US-OH": { column: 6, row: 3, label: "OH" }, "US-PA": { column: 7, row: 3, label: "PA" }, "US-NJ": { column: 8, row: 3, label: "NJ" }, "US-CT": { column: 9, row: 3, label: "CT" }, "US-RI": { column: 10, row: 3, label: "RI" }, "US-CA": { column: 0, row: 4, label: "CA" }, "US-UT": { column: 1, row: 4, label: "UT" }, "US-CO": { column: 2, row: 4, label: "CO" }, "US-NE": { column: 3, row: 4, label: "NE" }, "US-MO": { column: 4, row: 4, label: "MO" }, "US-KY": { column: 5, row: 4, label: "KY" }, "US-WV": { column: 6, row: 4, label: "WV" }, "US-VA": { column: 7, row: 4, label: "VA" }, "US-MD": { column: 8, row: 4, label: "MD" }, "US-DE": { column: 9, row: 4, label: "DE" }, "US-AZ": { column: 1, row: 5, label: "AZ" }, "US-NM": { column: 2, row: 5, label: "NM" }, "US-KS": { column: 3, row: 5, label: "KS" }, "US-AR": { column: 4, row: 5, label: "AR" }, "US-TN": { column: 5, row: 5, label: "TN" }, "US-NC": { column: 6, row: 5, label: "NC" }, "US-SC": { column: 7, row: 5, label: "SC" }, "US-DC": { column: 8, row: 5, label: "DC" }, "US-OK": { column: 3, row: 6, label: "OK" }, "US-LA": { column: 4, row: 6, label: "LA" }, "US-MS": { column: 5, row: 6, label: "MS" }, "US-AL": { column: 6, row: 6, label: "AL" }, "US-GA": { column: 7, row: 6, label: "GA" }, "US-HI": { column: 0, row: 7, label: "HI" }, "US-AK": { column: 1, row: 7, label: "AK" }, "US-TX": { column: 3, row: 7, label: "TX" }, "US-FL": { column: 8, row: 7, label: "FL" } }, europe: { IS: { column: 0, row: 0, label: "ISL" }, NO: { column: 4, row: 0, label: "NOR" }, SE: { column: 5, row: 0, label: "SWE" }, FI: { column: 6, row: 0, label: "FIN" }, EE: { column: 6, row: 1, label: "EST" }, IE: { column: 0, row: 2, label: "IRL" }, GB: { column: 1, row: 2, label: "GBR" }, DK: { column: 4, row: 2, label: "DNK" }, LT: { column: 6, row: 2, label: "LTU" }, LV: { column: 7, row: 2, label: "LVA" }, BE: { column: 2, row: 3, label: "BEL" }, NL: { column: 3, row: 3, label: "NLD" }, DE: { column: 4, row: 3, label: "DEU" }, PL: { column: 5, row: 3, label: "POL" }, BY: { column: 6, row: 3, label: "BLR" }, RU: { column: 7, row: 3, label: "RUS" }, FR: { column: 1, row: 4, label: "FRA" }, LU: { column: 2, row: 4, label: "LUX" }, CH: { column: 3, row: 4, label: "CHE" }, CZ: { column: 4, row: 4, label: "CZE" }, SK: { column: 5, row: 4, label: "SVK" }, UA: { column: 6, row: 4, label: "UKR" }, PT: { column: 0, row: 5, label: "PRT" }, ES: { column: 1, row: 5, label: "ESP" }, AD: { column: 2, row: 5, label: "AND" }, IT: { column: 3, row: 5, label: "ITA" }, AT: { column: 4, row: 5, label: "AUT" }, HU: { column: 5, row: 5, label: "HUN" }, RO: { column: 6, row: 5, label: "ROU" }, MD: { column: 7, row: 5, label: "MDA" }, GE: { column: 8, row: 5, label: "GEO" }, MC: { column: 2, row: 6, label: "MCO" }, SI: { column: 3, row: 6, label: "SVN" }, HR: { column: 4, row: 6, label: "HRV" }, BA: { column: 5, row: 6, label: "BIH" }, RS: { column: 6, row: 6, label: "SRB" }, BG: { column: 7, row: 6, label: "BGR" }, TR: { column: 8, row: 6, label: "TUR" }, AZ: { column: 9, row: 6, label: "AZE" }, MT: { column: 1, row: 7, label: "MLT" }, SM: { column: 2, row: 7, label: "SMR" }, VA: { column: 4, row: 7, label: "VAT" }, ME: { column: 5, row: 7, label: "MNE" }, XK: { column: 6, row: 7, label: "KOS" }, MK: { column: 7, row: 7, label: "MKD" }, CY: { column: 8, row: 7, label: "CYP" }, AM: { column: 9, row: 7, label: "ARM" }, AL: { column: 5, row: 8, label: "ALB" }, GR: { column: 6, row: 8, label: "GRC" }, LI: { column: 3, row: 7, label: "LIE" } }, world: { AF: { column: 22, row: 8, label: "AF" }, AL: { column: 15, row: 9, label: "AL" }, DZ: { column: 13, row: 11, label: "DZ" }, AO: { column: 13, row: 17, label: "AO" }, AG: { column: 7, row: 4, label: "AG" }, AR: { column: 6, row: 14, label: "AR" }, AM: { column: 20, row: 6, label: "AM" }, AU: { column: 24, row: 19, label: "AU" }, AT: { column: 15, row: 6, label: "AT" }, AZ: { column: 21, row: 7, label: "AZ" }, BS: { column: 4, row: 2, label: "BS" }, BH: { column: 20, row: 9, label: "BH" }, BD: { column: 23, row: 8, label: "BD" }, BB: { column: 8, row: 6, label: "BB" }, BY: { column: 17, row: 4, label: "BY" }, BE: { column: 13, row: 5, label: "BE" }, BZ: { column: 2, row: 3, label: "BZ" }, BJ: { column: 15, row: 14, label: "BJ" }, BT: { column: 24, row: 7, label: "BT" }, BO: { column: 6, row: 11, label: "BO" }, BA: { column: 15, row: 7, label: "BA" }, BW: { column: 15, row: 18, label: "BW" }, BR: { column: 8, row: 11, label: "BR" }, BN: { column: 25, row: 12, label: "BN" }, BG: { column: 17, row: 7, label: "BG" }, BF: { column: 13, row: 13, label: "BF" }, BI: { column: 15, row: 16, label: "BI" }, KH: { column: 25, row: 10, label: "KH" }, CM: { column: 14, row: 15, label: "CM" }, CA: { column: 1, row: 1, label: "CA" }, CV: { column: 10, row: 15, label: "CV" }, CF: { column: 16, row: 14, label: "CF" }, TD: { column: 14, row: 13, label: "TD" }, CL: { column: 6, row: 13, label: "CL" }, CN: { column: 24, row: 6, label: "CN" }, CO: { column: 5, row: 9, label: "CO" }, KM: { column: 18, row: 18, label: "KM" }, CG: { column: 14, row: 16, label: "CG" }, CD: { column: 15, row: 15, label: "CD" }, CR: { column: 3, row: 7, label: "CR" }, CI: { column: 12, row: 15, label: "CI" }, HR: { column: 14, row: 7, label: "HR" }, CU: { column: 4, row: 3, label: "CU" }, CY: { column: 17, row: 10, label: "CY" }, CZ: { column: 15, row: 5, label: "CZ" }, DK: { column: 14, row: 3, label: "DK" }, DJ: { column: 17, row: 13, label: "DJ" }, DM: { column: 7, row: 7, label: "DM" }, DO: { column: 6, row: 4, label: "DO" }, EC: { column: 5, row: 10, label: "EC" }, EG: { column: 16, row: 11, label: "EG" }, SV: { column: 1, row: 5, label: "SV" }, GQ: { column: 13, row: 16, label: "GQ" }, ER: { column: 16, row: 13, label: "ER" }, EE: { column: 17, row: 2, label: "EE" }, ET: { column: 17, row: 14, label: "ET" }, FJ: { column: 27, row: 19, label: "FJ" }, FI: { column: 17, row: 1, label: "FI" }, FR: { column: 12, row: 5, label: "FR" }, GA: { column: 14, row: 17, label: "GA" }, GM: { column: 12, row: 12, label: "GM" }, GE: { column: 21, row: 6, label: "GE" }, DE: { column: 14, row: 4, label: "DE" }, GH: { column: 13, row: 14, label: "GH" }, GR: { column: 16, row: 9, label: "GR" }, GL: { column: 8, row: 1, label: "GL" }, GD: { column: 7, row: 8, label: "GD" }, GT: { column: 1, row: 4, label: "GT" }, GN: { column: 11, row: 14, label: "GN" }, GW: { column: 11, row: 13, label: "GW" }, GY: { column: 6, row: 10, label: "GY" }, HT: { column: 5, row: 4, label: "HT" }, HN: { column: 2, row: 5, label: "HN" }, HU: { column: 16, row: 6, label: "HU" }, IS: { column: 10, row: 1, label: "IS" }, IN: { column: 22, row: 9, label: "IN" }, ID: { column: 25, row: 13, label: "ID" }, IR: { column: 20, row: 8, label: "IR" }, IQ: { column: 20, row: 7, label: "IQ" }, IE: { column: 10, row: 4, label: "IE" }, IL: { column: 18, row: 10, label: "IL" }, IT: { column: 13, row: 7, label: "IT" }, JM: { column: 4, row: 4, label: "JM" }, JP: { column: 27, row: 6, label: "JP" }, JO: { column: 18, row: 8, label: "JO" }, KZ: { column: 24, row: 5, label: "KZ" }, KE: { column: 17, row: 15, label: "KE" }, KI: { column: 27, row: 17, label: "KI" }, KP: { column: 25, row: 6, label: "KP" }, KR: { column: 25, row: 7, label: "KR" }, XK: { column: 16, row: 8, label: "XK" }, KW: { column: 19, row: 8, label: "KW" }, KG: { column: 23, row: 6, label: "KG" }, LA: { column: 25, row: 9, label: "LA" }, LV: { column: 17, row: 3, label: "LV" }, LB: { column: 18, row: 9, label: "LB" }, LS: { column: 17, row: 19, label: "LS" }, LR: { column: 12, row: 14, label: "LR" }, LY: { column: 15, row: 11, label: "LY" }, LT: { column: 16, row: 4, label: "LT" }, LU: { column: 13, row: 6, label: "LU" }, MK: { column: 17, row: 8, label: "MK" }, MG: { column: 19, row: 19, label: "MG" }, MW: { column: 15, row: 17, label: "MW" }, MY: { column: 24, row: 11, label: "MY" }, MV: { column: 21, row: 12, label: "MV" }, ML: { column: 14, row: 12, label: "ML" }, MT: { column: 11, row: 8, label: "MT" }, MH: { column: 26, row: 15, label: "MH" }, MR: { column: 11, row: 12, label: "MR" }, MU: { column: 19, row: 20, label: "MU" }, MX: { column: 1, row: 3, label: "MX" }, FM: { column: 26, row: 16, label: "FM" }, MD: { column: 18, row: 5, label: "MD" }, MN: { column: 25, row: 5, label: "MN" }, ME: { column: 15, row: 8, label: "ME" }, MA: { column: 12, row: 11, label: "MA" }, MZ: { column: 16, row: 17, label: "MZ" }, MM: { column: 24, row: 8, label: "MM" }, NA: { column: 15, row: 19, label: "NA" }, NR: { column: 26, row: 17, label: "NR" }, NP: { column: 23, row: 9, label: "NP" }, NL: { column: 13, row: 4, label: "NL" }, NZ: { column: 26, row: 21, label: "NZ" }, NI: { column: 2, row: 6, label: "NI" }, NE: { column: 15, row: 12, label: "NE" }, NG: { column: 13, row: 15, label: "NG" }, NO: { column: 15, row: 1, label: "NO" }, OM: { column: 19, row: 11, label: "OM" }, PK: { column: 21, row: 8, label: "PK" }, PW: { column: 25, row: 16, label: "PW" }, PA: { column: 4, row: 8, label: "PA" }, PG: { column: 25, row: 17, label: "PG" }, PY: { column: 6, row: 12, label: "PY" }, PE: { column: 5, row: 11, label: "PE" }, PH: { column: 26, row: 11, label: "PH" }, PL: { column: 15, row: 4, label: "PL" }, PT: { column: 11, row: 6, label: "PT" }, QA: { column: 19, row: 10, label: "QA" }, RO: { column: 17, row: 6, label: "RO" }, RU: { column: 25, row: 4, label: "RU" }, RW: { column: 16, row: 16, label: "RW" }, KN: { column: 6, row: 5, label: "KN" }, LC: { column: 7, row: 5, label: "LC" }, VC: { column: 7, row: 6, label: "VC" }, WS: { column: 28, row: 18, label: "WS" }, ST: { column: 11, row: 16, label: "ST" }, SA: { column: 19, row: 9, label: "SA" }, SN: { column: 13, row: 12, label: "SN" }, RS: { column: 16, row: 7, label: "RS" }, SC: { column: 18, row: 17, label: "SC" }, SL: { column: 12, row: 13, label: "SL" }, SG: { column: 24, row: 13, label: "SG" }, SK: { column: 16, row: 5, label: "SK" }, SI: { column: 14, row: 6, label: "SI" }, SB: { column: 26, row: 18, label: "SB" }, SO: { column: 18, row: 14, label: "SO" }, ZA: { column: 16, row: 20, label: "ZA" }, SS: { column: 15, row: 13, label: "SS" }, ES: { column: 12, row: 6, label: "ES" }, LK: { column: 22, row: 11, label: "LK" }, SD: { column: 16, row: 12, label: "SD" }, SR: { column: 7, row: 11, label: "SR" }, SZ: { column: 16, row: 19, label: "SZ" }, SE: { column: 16, row: 1, label: "SE" }, CH: { column: 14, row: 5, label: "CH" }, SY: { column: 19, row: 7, label: "SY" }, TJ: { column: 23, row: 7, label: "TJ" }, TZ: { column: 17, row: 16, label: "TZ" }, TH: { column: 24, row: 10, label: "TH" }, TL: { column: 25, row: 14, label: "TL" }, TG: { column: 14, row: 14, label: "TG" }, TO: { column: 28, row: 19, label: "TO" }, TT: { column: 7, row: 9, label: "TT" }, TN: { column: 14, row: 11, label: "TN" }, TR: { column: 18, row: 7, label: "TR" }, TM: { column: 22, row: 7, label: "TM" }, TV: { column: 27, row: 18, label: "TV" }, UG: { column: 16, row: 15, label: "UG" }, UA: { column: 17, row: 5, label: "UA" }, AE: { column: 20, row: 10, label: "AE" }, GB: { column: 11, row: 4, label: "GB" }, US: { column: 1, row: 2, label: "US" }, UY: { column: 7, row: 12, label: "UY" }, UZ: { column: 22, row: 6, label: "UZ" }, VU: { column: 26, row: 19, label: "VU" }, VE: { column: 6, row: 9, label: "VE" }, VN: { column: 26, row: 9, label: "VN" }, YE: { column: 18, row: 11, label: "YE" }, ZM: { column: 14, row: 18, label: "ZM" }, ZW: { column: 16, row: 18, label: "ZW" }, AD: { column: 12, row: 7, label: "AD" }, AI: { column: 7, row: 3, label: "AI" }, AS: { column: 28, row: 17, label: "AS" }, ATC: { column: 24, row: 18, label: "ATC" }, AW: { column: 6, row: 8, label: "AW" }, AX: { column: 17, row: 0, label: "AX" }, BL: { column: 8, row: 4, label: "BL" }, BM: { column: 0, row: 2, label: "BM" }, CK: { column: 29, row: 18, label: "CK" }, "CN-TW": { column: 27, row: 5, label: "TW" }, CW: { column: 5, row: 8, label: "CW" }, CYN: { column: 17, row: 9, label: "CYN" }, EH: { column: 12, row: 10, label: "EH" }, FK: { column: 5, row: 14, label: "FK" }, FO: { column: 10, row: 0, label: "FO" }, GG: { column: 11, row: 3, label: "GG" }, GS: { column: 7, row: 14, label: "GS" }, GU: { column: 26, row: 10, label: "GU" }, HK: { column: 23, row: 5, label: "HK" }, HM: { column: 23, row: 19, label: "HM" }, IM: { column: 12, row: 4, label: "IM" }, IO: { column: 21, row: 11, label: "IO" }, IOA: { column: 25, row: 19, label: "IOA" }, JE: { column: 11, row: 5, label: "JE" }, KAS: { column: 21, row: 9, label: "KAS" }, KY: { column: 3, row: 3, label: "KY" }, LI: { column: 13, row: 3, label: "LI" }, MC: { column: 12, row: 3, label: "MC" }, MF: { column: 6, row: 3, label: "MF" }, MO: { column: 24, row: 4, label: "MO" }, MP: { column: 25, row: 11, label: "MP" }, MS: { column: 8, row: 3, label: "MS" }, NC: { column: 26, row: 20, label: "NC" }, NF: { column: 24, row: 20, label: "NF" }, NU: { column: 29, row: 17, label: "NU" }, PF: { column: 29, row: 19, label: "PF" }, PM: { column: 1, row: 0, label: "PM" }, PN: { column: 25, row: 21, label: "PN" }, PR: { column: 5, row: 3, label: "PR" }, PS: { column: 17, row: 11, label: "PS" }, SH: { column: 12, row: 17, label: "SH" }, SM: { column: 13, row: 8, label: "SM" }, SOL: { column: 18, row: 13, label: "SOL" }, SX: { column: 8, row: 5, label: "SX" }, TC: { column: 4, row: 1, label: "TC" }, TF: { column: 19, row: 18, label: "TF" }, VA: { column: 12, row: 8, label: "VA" }, VG: { column: 5, row: 5, label: "VG" }, VI: { column: 6, row: 2, label: "VI" }, WF: { column: 27, row: 20, label: "WF" } } };

// src/features/chart-types/map/tiles.ts
var tileGrid = (preset) => tile_grids_default[preset];

// src/features/chart-types/map/catalog.ts
var mapPresets = [
  { id: "russia", kind: "map-russia", label: "\u041A\u0430\u0440\u0442\u0430 \u0420\u043E\u0441\u0441\u0438\u0438" },
  { id: "usa", kind: "map-usa", label: "\u041A\u0430\u0440\u0442\u0430 \u0421\u0428\u0410" },
  { id: "europe", kind: "map-europe", label: "\u041A\u0430\u0440\u0442\u0430 \u0415\u0432\u0440\u043E\u043F\u044B" },
  { id: "world", kind: "map-world", label: "\u041A\u0430\u0440\u0442\u0430 \u043C\u0438\u0440\u0430" }
];
var tileMapPresets = [
  { id: "russia", kind: "tilemap-russia", label: "\u041F\u043B\u0438\u0442\u043E\u0447\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u0430 \u0420\u043E\u0441\u0441\u0438\u0438" },
  { id: "usa", kind: "tilemap-usa", label: "\u041F\u043B\u0438\u0442\u043E\u0447\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u0430 \u0421\u0428\u0410" },
  { id: "europe", kind: "tilemap-europe", label: "\u041F\u043B\u0438\u0442\u043E\u0447\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u0430 \u0415\u0432\u0440\u043E\u043F\u044B" },
  { id: "world", kind: "tilemap-world", label: "\u041F\u043B\u0438\u0442\u043E\u0447\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u0430 \u043C\u0438\u0440\u0430" }
];
var mapChartPresets = [...mapPresets, ...tileMapPresets];
var mapRegions = (preset) => catalog_default[preset];
var normalize = (value) => String(value ?? "").normalize("NFKC").toLowerCase().replace(/ё/g, "\u0435").replace(/республика/g, "").replace(/[^\p{L}\p{N}]/gu, "");
var countryTotals = new Set(provider_aliases_default.countryTotals.map(normalize));
var countryOutside = new Set(provider_aliases_default.countryOutside.map(normalize));
var historical = new Set(provider_aliases_default.historical.map(normalize));
var stateOutside = new Set(provider_aliases_default.stateOutside.map(normalize));
var stateTotals = new Set(["US", "USA", "United States", "United States of America", "United States total", "\u0421\u0428\u0410", "0100000US", "00000", "0", "Northeast", "Midwest", "South", "West", "New England", "Mideast", "Great Lakes", "Plains", "Southeast", "Southwest", "Rocky Mountain", "Far West", ...Array.from({ length: 8 }, (_, index) => String(91e3 + index * 1e3))].map(normalize));
function providerNames(preset, id) {
  const index = preset === "usa" ? provider_aliases_default.states : provider_aliases_default.countries;
  return preset === "russia" ? [] : index[id] ?? [];
}
var aliases = new Map(mapPresets.map(({ id }) => {
  const index = /* @__PURE__ */ new Map();
  const key = id === "russia" ? russiaRegionKey : normalize;
  mapRegions(id).forEach((region) => [region.id, ...region.aliases, ...providerNames(id, region.id), tileGrid(id)[region.id].label, ...id === "russia" ? russiaRegionAliases(region.id, region.name) : []].forEach((name) => {
    if (!index.has(key(name))) index.set(key(name), region);
  }));
  mapRegions(id).forEach((region) => [region.id, region.name].forEach((name) => index.set(key(name), region)));
  return [id, index];
}));

// src/core/chartKinds.ts
var distributionKinds = ["boxplot", "violinplot", "raincloud", "histogram", "kde-plot", "ridgeline", "beeswarm", "strip-plot", "jitter-plot", "counts-plot", "barcode-plot"];
var isDistributionChart = (kind) => distributionKinds.includes(kind);
var isScatterChart = (kind) => kind === "scatter" || kind === "bubble" || kind === "connected-scatter";
var isMarimekkoChart = (kind) => kind === "marimekko" || kind === "marimekko-absolute";
var isHorizontalBarChart = (kind) => kind === "horizontal-bar" || kind === "butterfly" || kind === "horizontal-stacked-bar" || kind === "horizontal-normalized-stacked-bar" || kind === "horizontal-lollipop";
var isPairedComparisonChart = (kind) => kind === "dumbbell" || kind === "arrow-plot";
var isPointComparisonChart = (kind) => kind === "dot-plot" || isPairedComparisonChart(kind);
var isHorizontalChart = (kind) => isPointComparisonChart(kind) || isHorizontalBarChart(kind);
var usesHorizontalAxes = (config) => isPointComparisonChart(config.kind) ? (config.dumbbellOrientation ?? "horizontal") === "horizontal" : isDistributionChart(config.kind) ? (config.distributionOrientation ?? "horizontal") === "horizontal" : isHorizontalChart(config.kind) || isBarChart(config.kind) && config.barOrientation === "horizontal";
var isBarChart = (kind) => isMarimekkoChart(kind) || kind === "bar" || kind === "stacked-bar" || kind === "normalized-stacked-bar" || kind === "waterfall" || kind === "lollipop" || isHorizontalBarChart(kind);
var isAreaChart = (kind) => kind === "area" || kind === "stacked-area" || kind === "normalized-stacked-area" || kind === "stream-graph";
var isLineLikeChart = (kind) => kind === "bump" || kind === "indexed-line" || kind === "seasonal-line" || kind === "line" || kind === "spline" || kind === "step-line" || kind === "moving-average-line" || kind === "moving-average-scatter" || kind === "slope" || kind === "range-line" || kind === "step-range-line" || kind === "confidence-line" || isAreaChart(kind);
var supportsValueLabelsAboveGrid = (config) => config.kind === "dual-axis" || isScatterChart(config.kind) || (config.kind === "slope" ? config.yAxisScaleType !== "log" : isLineLikeChart(config.kind)) || config.kind === "waterfall" || (isBarChart(config.kind) || isPointComparisonChart(config.kind)) && !usesHorizontalAxes(config) || config.kind === "histogram" || config.kind === "kde-plot" || isDistributionChart(config.kind) && !usesHorizontalAxes(config);

// src/core/chartData.ts
var chartDataValueKey = (value) => value instanceof Date ? `date:${value.toISOString()}` : `${typeof value}:${String(value)}`;

// src/core/types.ts
var LINE_INSET_RIGHT_WIDTH = { min: 25, max: 65, default: 42 };

// src/features/chart-types/dual-axis/config.ts
function dualAxisSettings(config) {
  const stored = config.dualAxis;
  return stored ? { ...stored, axisTitlePosition: stored.axisTitlePosition ?? "top", legendLayout: stored.legendLayout ?? "split", legendLabels: stored.legendLabels ?? (stored.legendSideLabels ? "groups" : "none") } : {
    left: { type: "bar", stacking: "none", interpolation: "linear" },
    right: { type: "line", stacking: "none", interpolation: "linear" },
    axisTitlePosition: "top",
    tickAlignment: "independent",
    gridSide: "left",
    matchColors: false,
    legendSideLabels: true,
    legendLayout: "split",
    legendLabels: "groups"
  };
}

// src/features/chart-layout/guides/colorScale.ts
var colorScaleLength = { min: 10, max: 100, defaultValue: 75 };
var colorScaleThickness = { min: 2, max: 48, defaultValue: 12 };

// src/features/chart-types/dual-axis/schema.ts
import { z } from "zod";
var text = z.string().max(1e4);
var numeric = z.number().finite();
var textStyle = z.object({ fontFamily: text, size: numeric.min(1).max(500), color: text, weight: numeric.min(1).max(1e3), italic: z.boolean(), lineHeight: numeric.min(1).max(500), align: z.enum(["left", "center", "right"]) });
var axis = z.object({
  valueAxisLabelPlacement: z.enum(["outside", "above-grid"]).optional(),
  yAxisScaleType: z.enum(["linear", "log"]).optional(),
  yAxisMin: numeric.nullable().optional(),
  yAxisMax: numeric.nullable().optional(),
  yAxisStep: numeric.positive().nullable().optional(),
  yAxisTitle: text.optional(),
  showYAxisTitle: z.boolean().optional(),
  showYAxisLabels: z.boolean().optional(),
  showYAxisLine: z.boolean().optional(),
  showYTicks: z.boolean().optional(),
  yAxisTitleText: textStyle.optional(),
  yAxisLabelText: textStyle.optional(),
  yAxisTitleGap: numeric.min(0).optional(),
  yAxisLabelGap: numeric.min(0).optional(),
  numberLocale: z.enum(["ru-RU", "en-US"]).optional(),
  numberDecimals: numeric.int().min(0).max(20).nullable().optional(),
  numberOperation: z.enum(["none", "divide", "multiply"]).optional(),
  numberFactor: numeric.positive().optional(),
  numberGrouping: z.boolean().optional(),
  numberZeroLabel: text.optional(),
  numberPrefix: text.optional(),
  numberSuffix: text.optional(),
  yAxisAffixScope: z.enum(["all", "first", "last", "edges"]).optional(),
  valueLabelAffixesLinked: z.boolean().optional(),
  valueLabelPrefix: text.optional(),
  valueLabelSuffix: text.optional()
});
var group = z.object({ type: z.enum(["line", "bar", "area"]), stacking: z.enum(["none", "stacked", "normalized"]), interpolation: z.enum(["linear", "spline", "step"]), stepPosition: z.enum(["start", "end"]).optional(), axis: axis.optional() });
var dualAxisSchema = z.object({ left: group, right: group, tickAlignment: z.enum(["independent", "aligned"]), gridSide: z.enum(["left", "right"]), matchColors: z.boolean(), legendSideLabels: z.boolean(), axisTitlePosition: z.enum(["top", "side"]).optional(), legendLayout: z.enum(["split", "combined"]).optional(), legendLabels: z.enum(["none", "series", "groups"]).optional() });

// src/features/projects/project.ts
import { z as z2 } from "zod";
var MAX_PROJECT_BYTES = 64e6;
var text2 = z2.string().max(1e6);
var number = z2.number().finite();
var strings = z2.array(text2).max(1e4);
var point = z2.object({ x: number, y: number });
var record = (value) => z2.record(z2.string(), value);
var dataValue = z2.union([text2, number, z2.boolean(), z2.date(), z2.null()]);
var dataRows = z2.array(record(dataValue)).max(1e6);
var baseTableSchema = z2.object({
  name: z2.string().min(1).max(1e3),
  columns: strings.min(1),
  rows: dataRows,
  headerRow: record(z2.union([text2, z2.null()])).optional(),
  headerEdits: record(z2.union([text2, z2.null()])).optional(),
  cellEdits: record(record(z2.object({ value: dataValue, raw: dataValue }))).optional(),
  textColumns: strings.optional(),
  importWarnings: strings.optional(),
  rawRows: dataRows.optional(),
  normalizations: record(z2.object({ kind: z2.enum(["number", "date", "boolean", "missing"]), format: text2, confidence: number, converted: number, ambiguous: number })).optional(),
  observationFlags: record(record(strings)).optional(),
  timeProfiles: record(z2.object({ frequency: z2.enum(["daily", "weekly", "monthly", "quarterly", "semiannual", "annual", "irregular"]), label: text2, confidence: number, source: z2.enum(["notation", "intervals"]) })).optional(),
  dateRules: record(z2.object({ format: text2, twoDigitYearPivot: number, invalid: z2.enum(["keep", "null"]) })).optional(),
  imputedCells: record(record(z2.object({ method: z2.enum(["linear", "forward", "seasonal", "empty"]), generatedPeriod: z2.boolean() }))).optional()
}).refine((table) => new Set(table.columns).size === table.columns.length, "\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u044E\u0449\u0438\u0435\u0441\u044F \u0441\u0442\u043E\u043B\u0431\u0446\u044B");
var tableSchema = baseTableSchema.safeExtend({ sources: z2.array(z2.object({
  id: z2.string().min(1).max(1e3).refine((value) => value !== "primary"),
  name: z2.string().min(1).max(1e3),
  table: baseTableSchema,
  types: record(z2.enum(["text", "number", "date", "boolean"])),
  fields: record(text2),
  selection: z2.object({ rows: z2.array(number.int().nonnegative()).max(1e6), columns: z2.array(number.int().nonnegative()).max(1e4) }).optional()
}).refine((source) => source.table.columns.every((field) => Object.hasOwn(source.types, field) && Object.hasOwn(source.fields, field)) && new Set(Object.values(source.fields)).size === source.table.columns.length, "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 \u0441\u0442\u043E\u043B\u0431\u0446\u044B \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430").refine((source) => !source.selection || source.selection.rows.every((index) => index < source.table.rows.length) && source.selection.columns.every((index) => index < source.table.columns.length), "\u0412\u044B\u0431\u043E\u0440 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430")).max(64).optional() }).refine((table) => new Set(table.sources?.map((source) => source.id)).size === (table.sources?.length ?? 0), "\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u044E\u0449\u0438\u0435\u0441\u044F \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0438").refine((table) => {
  const fields = [...table.columns, ...(table.sources ?? []).flatMap((source) => Object.values(source.fields))];
  return fields.length === new Set(fields).size;
}, "\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u044E\u0449\u0438\u0435\u0441\u044F \u043F\u043E\u043B\u044F \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u043E\u0432");
function settingsSchema(value) {
  if (typeof value === "string") return text2;
  if (typeof value === "number") return number;
  if (typeof value === "boolean") return z2.boolean();
  if (value === null) return z2.union([number, text2, z2.null()]);
  if (Array.isArray(value)) return z2.array(value.length ? settingsSchema(value[0]) : z2.unknown()).max(1e4);
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    return entries.length ? z2.looseObject(Object.fromEntries(entries.map(([key, child]) => [key, settingsSchema(child)]))) : record(z2.unknown());
  }
  return z2.unknown();
}
var defaults = createDefaultChartConfig();
var defaultSettings = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, settingsSchema(value).optional()]));
var styleSchema = z2.looseObject({
  repeatInPanels: z2.boolean().optional(),
  connectIrregularPoints: z2.boolean().optional(),
  missingMode: z2.enum(["gap", "zero", "connect"]).optional(),
  valueLabelMode: z2.enum(["auto", "all", "ends", "none"]).optional(),
  valueLabelCount: number.int().min(1).max(50).optional(),
  dualAxisSide: z2.enum(["left", "right"]).optional(),
  color: text2.optional(),
  fillOpacity: number.min(0).max(1).optional(),
  paletteColorIndex: number.int().nonnegative().optional(),
  automaticColorIndex: number.int().nonnegative().optional(),
  linkedPaletteColor: z2.literal(true).optional(),
  lineWidth: number.min(0).optional(),
  borderWidth: number.min(0).optional(),
  barLabelPosition: z2.enum(["auto", "top", "inside-top", "inside-center", "inside-bottom", "bottom"]).optional(),
  valueText: settingsSchema(defaults.valueText).optional()
});
var annotationSchema = z2.looseObject({
  repeatInPanels: z2.boolean().optional(),
  id: text2,
  x: number,
  y: number,
  width: number.min(0),
  height: number.min(0).optional(),
  fontFamily: text2,
  fontSize: number.positive(),
  backgroundColor: text2,
  borderColor: text2,
  textAlign: z2.enum(["left", "center", "right"]),
  fragments: z2.array(z2.looseObject({ id: text2, text: text2, color: text2, bold: z2.boolean(), italic: z2.boolean() })).max(1e4),
  html: text2.optional()
});
var anchorSchema = z2.looseObject({ annotationId: text2.optional(), elementKey: text2.optional(), position: point.optional(), side: z2.enum(["auto", "left", "right", "top", "bottom"]).optional() });
var decorationSchema = z2.looseObject({
  repeatInPanels: z2.boolean().optional(),
  id: text2,
  type: z2.enum(["area", "line", "horizontal-line", "vertical-line", "arrow", "curved-line"]),
  x: number,
  y: number,
  width: number,
  height: number,
  color: text2,
  opacity: number.min(0).max(1),
  lineWidth: number.min(0),
  lineType: z2.enum(["solid", "dashed", "dotted"]),
  startAnchor: anchorSchema.optional(),
  endAnchor: anchorSchema.optional(),
  controlPoints: z2.object({ first: point, second: point }).optional()
});
var kinds = ["dual-axis", "bar", "stacked-bar", "normalized-stacked-bar", "waterfall", "horizontal-bar", "butterfly", "horizontal-stacked-bar", "horizontal-normalized-stacked-bar", "lollipop", "horizontal-lollipop", "dumbbell", "dot-plot", "arrow-plot", "bump", "line", "spline", "step-line", "indexed-line", "seasonal-line", "slope", "range-line", "step-range-line", "confidence-line", "map-russia", "map-usa", "map-europe", "map-world", "tilemap-russia", "tilemap-usa", "tilemap-europe", "tilemap-world", "moving-average-line", "moving-average-scatter", "heatmap", "calendar-heatmap", "treemap", "sankey", "pie", "donut", "waffle", "marimekko", "marimekko-absolute", "area", "stacked-area", "normalized-stacked-area", "stream-graph", "scatter", "bubble", "connected-scatter", "boxplot", "violinplot", "raincloud", "histogram", "kde-plot", "ridgeline", "beeswarm", "strip-plot", "jitter-plot", "counts-plot", "barcode-plot"];
var colorScaleSizeSchema = {
  colorScaleLengthPercent: number.min(colorScaleLength.min).max(colorScaleLength.max).optional(),
  colorScaleThickness: number.min(colorScaleThickness.min).max(colorScaleThickness.max).optional()
};
var numericColorScaleSchema = z2.object({ mode: z2.enum(["linear", "log", "symlog"]), min: number.nullable().optional(), max: number.nullable().optional(), count: number.int().min(2).max(13).optional(), legacy: z2.enum(["sequential", "diverging", "logarithmic"]).optional() }).optional();
var configSchema = z2.lazy(() => z2.looseObject({
  panelReferenceLines: z2.array(z2.object({ id: text2, name: text2, source: configSchema, style: styleSchema })).max(256).optional(),
  valueLabelMode: z2.enum(["auto", "all", "ends", "none"]).optional(),
  valueLabelCount: number.int().min(1).max(50).optional(),
  valueLabelEnds: z2.enum(["both", "first", "last", "none"]).optional(),
  showValueLabelMarkers: z2.boolean().optional(),
  showStackTotals: z2.boolean().optional(),
  waterfallStartColor: text2.optional(),
  waterfallShowConnectors: z2.boolean().optional(),
  waterfallConnectorWidth: number.min(0.5).max(12).optional(),
  waterfallConnectorType: z2.enum(["solid", "dashed", "dotted"]).optional(),
  waterfallConnectorOpacity: number.min(0).max(1).optional(),
  waterfallInput: z2.enum(["changes", "totals"]).optional(),
  waterfallGroupField: text2.optional(),
  waterfallSubtotals: z2.boolean().optional(),
  waterfallFocusChanges: z2.boolean().optional(),
  waterfallTotalStyle: z2.preprocess((value) => value === "point" ? "faded" : value, z2.enum(["bar", "faded"]).optional()),
  sankeyOrientation: z2.enum(["horizontal", "vertical"]).optional(),
  movingAverageMinObservations: number.int().positive().optional(),
  movingAverageDayOfYear: z2.boolean().optional(),
  dualAxis: dualAxisSchema.optional(),
  dataSourceIds: strings.optional(),
  seriesMappings: record(z2.object({ xField: text2, aggregation: z2.enum(["none", "sum", "average", "min", "max", "count"]).optional() })).optional(),
  paletteMonoSteps: number.int().positive().optional(),
  paletteOriginal: z2.object({
    colors: strings.min(1),
    name: text2.optional(),
    reversed: z2.boolean().optional(),
    baseColor: text2.optional(),
    monoSteps: number.int().positive().optional(),
    gradientSteps: number.int().positive().optional(),
    gradientColors: z2.union([z2.tuple([text2, text2]), z2.tuple([text2, text2, text2])]).optional()
  }).optional(),
  lineColorDistribution: z2.enum(["first", "last", "direction", "change"]).optional(),
  timeAlignment: z2.enum(["original", "daily", "weekly", "monthly", "quarterly", "annual"]).optional(),
  ...defaultSettings,
  sourceMappings: record(z2.object({ xField: text2, aggregation: z2.enum(["none", "sum", "average", "min", "max", "count"]).optional() })).optional(),
  kind: z2.enum(kinds),
  xField: text2,
  yField: text2,
  yFields: strings,
  seriesField: text2,
  facetFilters: z2.array(z2.object({ field: text2, key: text2 })).max(2).optional(),
  distributionHistogramUnit: z2.enum(["count", "percent"]).optional(),
  ...colorScaleSizeSchema,
  calendarHeatmapLayout: z2.enum(["weeks", "month-days", "month-years"]).optional(),
  butterflyLeftBarWidth: number.min(10).max(100).optional(),
  butterflyRightBarWidth: number.min(10).max(100).optional(),
  marimekkoMode: z2.enum(["normalized", "absolute"]).optional(),
  marimekkoWidthField: text2.optional(),
  marimekkoColumnWidth: number.min(10).max(100).optional(),
  slopeShowStartValue: z2.boolean().optional(),
  slopeShowEndValue: z2.boolean().optional(),
  valueAxisLabelPlacement: z2.enum(["outside", "above-grid"]).optional(),
  xAxisLabelRotate: z2.union([z2.literal("auto"), number]).optional(),
  canvasWidth: number.positive().max(1e4).optional(),
  canvasHeight: number.positive().max(1e4).optional(),
  sankeyUniformLinkColor: text2.optional(),
  palette: strings.min(1).optional(),
  elementStyles: record(styleSchema),
  seriesStyles: record(styleSchema),
  annotationLayout: z2.object({ width: number.positive(), height: number.positive(), plot: z2.object({ x: number, y: number, width: number.positive(), height: number.positive() }) }).optional(),
  annotations: z2.array(annotationSchema).max(1e4),
  decorations: z2.array(decorationSchema).max(1e4).optional(),
  lineInset: z2.object({
    xField: text2,
    from: number.min(-864e13).max(864e13),
    to: number.min(-864e13).max(864e13),
    frame: z2.object({ x: number.min(0).max(1), y: number.min(0).max(1), width: number.positive().max(1), height: number.positive().max(1) }),
    placement: z2.enum(["overlay", "right"]).optional(),
    rightWidthPercent: number.min(LINE_INSET_RIGHT_WIDTH.min).max(LINE_INSET_RIGHT_WIDTH.max).optional(),
    snapToObservations: z2.boolean().optional(),
    valueRange: z2.object({ min: number, max: number }).refine(({ min, max }) => min < max).optional(),
    valueScale: z2.enum(["shared", "local", "manual"]).optional(),
    yAxis: z2.object({ min: number.optional(), max: number.optional(), step: number.positive().optional() }).optional(),
    dateLabelFormat: z2.enum(["auto", ...axisDateFormats.map(([value]) => value)]).optional(),
    backgroundColor: text2.optional(),
    connector: z2.boolean().optional()
  }).refine(({ from, to }) => from < to).optional(),
  customFonts: z2.array(z2.object({ name: text2, dataUrl: z2.string().max(12e6).regex(/^data:(font\/|application\/)[\w.+-]+;base64,[A-Za-z0-9+/=]+$/), fileName: text2.optional(), weight: number.optional(), style: z2.enum(["normal", "italic"]).optional() })).max(20).optional(),
  directLabelPositions: record(point).optional(),
  treemapLeafOrder: record(strings).optional(),
  pieStartAngle: number.min(0).max(359).optional(),
  intervalShowMainValues: z2.boolean().optional(),
  intervalShowBoundValues: z2.boolean().optional(),
  intervalGroups: z2.array(z2.object({ main: text2, lower: text2, upper: text2, showBounds: z2.boolean().optional(), showBoundNames: z2.boolean().optional() })).max(1e3).optional(),
  legendItemOverrides: record(z2.object({ label: text2.optional(), visible: z2.boolean().optional() })).optional(),
  categoryLabelOverrides: z2.object({ x: record(text2).optional(), y: record(text2).optional() }).optional(),
  canvasTextOverrides: record(z2.object({ text: text2.optional(), style: z2.object({ fontFamily: text2.optional(), size: number.min(6).max(72).optional(), color: text2.optional(), weight: number.min(100).max(1e3).optional(), italic: z2.boolean().optional(), lineHeight: number.min(80).max(250).optional(), align: z2.enum(["left", "center", "right"]).optional() }).optional() })).optional(),
  colorEncoding: z2.object({
    mode: z2.enum(["single", "categories", "bins"]),
    field: text2.optional(),
    categories: z2.array(z2.object({ value: text2, label: text2.optional(), color: text2, customColor: z2.boolean().optional() })).optional(),
    thresholds: z2.array(number).optional(),
    binColors: strings.optional(),
    binLabels: strings.optional(),
    lineTransition: z2.enum(["smooth", "hard"]).optional(),
    barTransition: z2.enum(["smooth", "hard"]).optional(),
    mapTransition: z2.enum(["smooth", "hard"]).optional(),
    scatterTransition: z2.enum(["smooth", "hard"]).optional(),
    numericScale: numericColorScaleSchema,
    mapScale: numericColorScaleSchema,
    missingColor: text2.optional(),
    missingLabel: text2.optional(),
    missingPattern: z2.enum(["none", "diagonal"]).optional()
  }).optional(),
  multiples: z2.looseObject({ columns: number.int().min(1).max(16), rows: number.int().min(1).max(16), gap: number.min(0), columnWeights: z2.array(number.positive().max(1e6)).max(256).optional(), rowWeights: z2.array(number.positive().max(1e6)).max(256).optional(), trackHeadings: z2.object({ rows: strings.max(16), columns: strings.max(16), hidden: z2.boolean().optional() }).optional(), panels: z2.array(z2.object({ id: text2, config: configSchema, matrixCell: z2.object({ index: number.int().min(0).max(255), title: text2 }).optional() }).nullable()).max(256), usePanelMargins: z2.boolean().optional(), alignPlots: z2.boolean().optional(), sharedScaleLabels: z2.enum(["all", "left", "bottom", "outer"]).optional(), sharedLegend: z2.boolean().optional(), sharedHeatmapAppearance: z2.object({ ...colorScaleSizeSchema, heatmapScaleMode: z2.enum(["sequential", "diverging", "logarithmic"]).optional(), heatmapScaleMin: number.nullable().optional(), heatmapScaleMax: number.nullable().optional(), heatmapMidpoint: number.optional(), heatmapLowColor: text2.optional(), heatmapMidColor: text2.optional(), heatmapHighColor: text2.optional(), heatmapMissingColor: text2.optional(), heatmapMissingLabel: text2.optional() }).optional(), sharedLegendPosition: z2.enum(["top", "bottom", "left", "right"]).optional(), sharedLegendMarker: z2.enum(["auto", "circle", "square", "line", "diamond", "triangle"]).optional(), sharedLegendColorByCategory: z2.boolean().optional(), sharedLegendItemOverrides: record(z2.object({ label: text2.optional(), visible: z2.boolean().optional() })).optional(), sharedValueScale: z2.boolean().optional(), sharedXScale: z2.boolean().optional(), valueAxisLabelsAboveGrid: z2.boolean().optional(), sharedCategoryLabels: z2.boolean().optional(), equalCategorySpacing: z2.boolean().optional() }).optional()
}));
var chartConfigSettingKeys = Object.keys(configSchema.unwrap().shape);
var projectSchema = z2.object({
  format: z2.literal("viiiz-project"),
  version: z2.literal(1),
  updatedAt: z2.string().datetime(),
  name: z2.string().trim().min(1).max(120).optional(),
  table: tableSchema,
  types: record(z2.enum(["text", "number", "date", "boolean"])),
  config: configSchema,
  dataSelection: z2.object({ rows: z2.array(number.int().nonnegative()).max(1e6), columns: z2.array(number.int().nonnegative()).max(1e4) }).optional(),
  dataRange: z2.object({ firstRow: number.int().nonnegative(), lastRow: number.int().nonnegative(), firstColumn: number.int().nonnegative(), lastColumn: number.int().nonnegative() }).optional(),
  step: z2.enum(["source", "data", "chart", "design"]),
  multiplesMode: z2.boolean()
}).refine((project) => project.table.columns.every((column) => Object.hasOwn(project.types, column)), "\u041D\u0435 \u0437\u0430\u0434\u0430\u043D\u044B \u0442\u0438\u043F\u044B \u0441\u0442\u043E\u043B\u0431\u0446\u043E\u0432").refine(({ table, dataRange: range }) => !range || range.firstRow <= range.lastRow && range.lastRow < table.rows.length && range.firstColumn <= range.lastColumn && range.lastColumn < table.columns.length, "\u0414\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0442\u0430\u0431\u043B\u0438\u0446\u044B").refine(({ table, dataSelection: selection }) => !selection || selection.rows.every((index) => index < table.rows.length) && selection.columns.every((index) => index < table.columns.length), "\u0412\u044B\u0431\u043E\u0440 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0442\u0430\u0431\u043B\u0438\u0446\u044B").refine((project) => !project.multiplesMode || Boolean(project.config.multiples), "\u041D\u0435\u0442 \u043A\u043E\u043C\u043F\u043E\u0437\u0438\u0446\u0438\u0438");
function validateTree(value, depth = 0) {
  if (depth > 32) throw new Error("\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u0441\u043B\u043E\u0436\u043D\u0430\u044F \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u043F\u0440\u043E\u0435\u043A\u0442\u0430");
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0447\u0438\u0441\u043B\u043E \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435");
  if (!value || typeof value !== "object" || value instanceof Date) return;
  for (const [key, child] of Object.entries(value)) {
    if (key === "__proto__" || (key === "constructor" || key === "prototype") && child && typeof child === "object") throw new Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u043F\u043E\u043B\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430");
    validateTree(child, depth + 1);
  }
}
function withDefaults(config, legacyLabelsAboveGrid = false) {
  const next = { ...createDefaultChartConfig(), ...config, preferredDataSelection: config.preferredDataSelection };
  if (legacyLabelsAboveGrid && supportsValueLabelsAboveGrid(next)) {
    next.valueAxisLabelPlacement = "above-grid";
    if (next.kind === "dual-axis") {
      const dual = dualAxisSettings(next);
      next.dualAxis = {
        ...dual,
        left: { ...dual.left, axis: { ...dual.left.axis, valueAxisLabelPlacement: "above-grid" } },
        right: { ...dual.right, axis: { ...dual.right.axis, valueAxisLabelPlacement: "above-grid" } }
      };
    }
  }
  if (config.multiples) {
    const { valueAxisLabelsAboveGrid, ...grid } = config.multiples;
    next.multiples = { ...grid, panels: grid.panels.map((panel) => panel ? { ...panel, config: withDefaults(panel.config, valueAxisLabelsAboveGrid) } : null) };
  }
  return next;
}
function recoverAnnualPeriods(project) {
  const changed = /* @__PURE__ */ new Map();
  const recover = (table, types, fields) => {
    let next = table;
    const nextTypes = { ...types };
    for (const column of table.columns) {
      if (!isPeriodColumnName(column) || table.textColumns?.includes(column) || table.dateRules?.[column]) continue;
      const type = types[column];
      if (type !== "text" && (type !== "number" || table.normalizations?.[column]?.kind !== "number")) continue;
      const currentValues = table.rows.map((row) => row[column]);
      if (table.normalizations?.[column]?.kind === "date" && !currentValues.some((value) => value instanceof Date)) continue;
      const sourceValues = table.rawRows?.map((row) => row[column]) ?? currentValues;
      if (!resemblesAnnualColumn(sourceValues)) continue;
      next = convertColumn(next, column, "date");
      const dateKeys = /* @__PURE__ */ new Map();
      next.rows.forEach((row, index) => {
        const key = chartDataValueKey(currentValues[index]);
        if (row[column] instanceof Date) dateKeys.set(key, chartDataValueKey(row[column]));
      });
      nextTypes[column] = "date";
      changed.set(fields?.[column] ?? column, (key) => dateKeys.get(key) ?? key);
    }
    return { table: next, types: nextTypes };
  };
  const primary = recover(project.table, project.types);
  const sources = project.table.sources?.map((source) => ({ ...source, ...recover(source.table, source.types, source.fields) }));
  if (!changed.size) return project;
  for (const source of sources ?? []) for (const [column, type] of Object.entries(source.types)) primary.types[source.fields[column]] = type;
  const remapPeriods = (config) => {
    const remap = changed.get(config.xField);
    return {
      ...config,
      ...remap && config.categoryOrder && { categoryOrder: config.categoryOrder.map(remap) },
      ...remap && config.slopeXValues && { slopeXValues: config.slopeXValues.map(remap) },
      ...remap && config.indexBaseXValue && { indexBaseXValue: remap(config.indexBaseXValue) },
      ...config.facetFilters && { facetFilters: config.facetFilters.map((filter) => ({ ...filter, key: changed.get(filter.field)?.(filter.key) ?? filter.key })) },
      ...config.multiples && { multiples: {
        ...config.multiples,
        panels: config.multiples.panels.map((panel) => panel && { ...panel, config: remapPeriods(panel.config) })
      } }
    };
  };
  return { ...project, ...primary, table: { ...primary.table, ...sources && { sources } }, config: remapPeriods(project.config) };
}
function validateProject(value) {
  validateTree(value);
  const result = projectSchema.safeParse(value);
  if (!result.success) throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442: \u043D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u0438\u043B\u0438 \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435");
  const { dataRange, ...data } = result.data;
  const project = data;
  const indices = (first, last) => Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
  const savedSelection = project.dataSelection ?? (dataRange && {
    rows: indices(dataRange.firstRow, dataRange.lastRow),
    columns: indices(dataRange.firstColumn, dataRange.lastColumn)
  });
  const sorted = (values) => [...new Set(values)].sort((a, b) => a - b);
  const dataSelection = savedSelection && (savedSelection.rows.length || savedSelection.columns.length) ? { rows: sorted(savedSelection.rows), columns: sorted(savedSelection.columns) } : void 0;
  return recoverAnnualPeriods({ ...project, dataSelection, config: withDefaults(project.config) });
}
function serializeProject(project) {
  validateTree(project);
  const text3 = JSON.stringify(project, function(key, value) {
    const original = this[key];
    return original instanceof Date ? { $viiizDate: original.toISOString() } : value;
  });
  if (new TextEncoder().encode(text3).byteLength > MAX_PROJECT_BYTES) throw new Error("\u041F\u0440\u043E\u0435\u043A\u0442 \u0431\u043E\u043B\u044C\u0448\u0435 64 \u041C\u0411. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u043E\u0431\u044A\u0451\u043C \u0434\u0430\u043D\u043D\u044B\u0445 \u043F\u0435\u0440\u0435\u0434 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u043C.");
  return text3;
}

// src/mcp/chart.ts
import { z as z3 } from "zod";
var chartInput = {
  title: z3.string().trim().min(1).max(120).describe("Chart title and project name"),
  kind: z3.enum(["bar", "horizontal-bar", "line", "area", "scatter"]).describe("Chart type"),
  xLabel: z3.string().trim().min(1).max(100).describe("Name of the category or horizontal axis column"),
  yLabel: z3.string().trim().min(1).max(100).optional().describe("Single-series column name; use only with row.y"),
  yLabels: z3.array(z3.string().trim().min(1).max(100)).min(1).max(20).optional().describe("Multi-series column names in the same order as each row.values array"),
  source: z3.string().trim().min(1).max(2e3).optional().describe("Short visible source attribution; do not include a long URL unless explicitly requested"),
  xFormat: z3.enum(["auto", "year", "date", "number", "text"]).optional().describe("Data format for X: year for annual observations, date for dates, number for quantitative data, text for categories; defaults to auto"),
  xStep: z3.number().int().min(1).max(1e3).optional().describe("Show every Nth X label; for annual data this is every Nth observation"),
  ySuffix: z3.string().max(30).optional().describe("Suffix displayed on Y-axis labels, e.g. % for values already expressed as percentages"),
  colors: z3.array(z3.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(20).optional().describe("Distinct series colors as hex codes"),
  settings: z3.record(z3.string(), z3.unknown()).optional().describe("Optional editor chart setting keys and values from get_chart_settings; cannot change data bindings or chart type"),
  rows: z3.array(z3.object({ x: z3.union([z3.string().max(200), z3.number().finite()]), y: z3.number().finite().nullable().optional(), values: z3.array(z3.number().finite().nullable()).max(20).optional() })).min(1).max(1e3).describe("Observations in display order: use y for one series, or values for multiple series; null means missing")
};
function createChartFile(input) {
  const labels = input.yLabels ?? (input.yLabel ? [input.yLabel] : []);
  if (!labels.length || input.yLabels && input.yLabel) throw new Error("Provide yLabels or yLabel");
  if ((/* @__PURE__ */ new Set([input.xLabel, ...labels])).size !== labels.length + 1) throw new Error("Column names must be different");
  if (input.kind === "scatter" && input.rows.some((row) => typeof row.x !== "number")) throw new Error("Scatter charts require numeric x values");
  if (input.rows.some((row) => typeof row.x !== typeof input.rows[0].x)) throw new Error("All x values must have the same type");
  if (input.rows.some((row) => input.yLabels ? !row.values || row.values.length !== labels.length || row.y !== void 0 : row.y === void 0 || row.values !== void 0)) throw new Error("Each row must contain one value per series");
  const inferredYear = input.xFormat == null || input.xFormat === "auto" ? isPeriodColumnName(input.xLabel) && resemblesAnnualColumn(input.rows.map((row) => row.x)) : false;
  const format = inferredYear ? "year" : input.xFormat ?? "auto";
  const baseTable = { name: input.title, columns: [input.xLabel, ...labels], rows: input.rows.map((row) => Object.fromEntries([[input.xLabel, row.x], ...labels.map((label, i) => [label, input.yLabels ? row.values[i] : row.y])])) };
  const type = format === "date" ? "date" : format === "text" || format === "year" ? "text" : format === "number" ? "number" : typeof input.rows[0].x === "number" ? "number" : "text";
  if (format === "year" && input.rows.some((row) => !/^\d{4}$/.test(String(row.x)))) throw new Error("Year values must be four-digit years");
  if (format === "number" && input.rows.some((row) => typeof row.x !== "number")) throw new Error("Numeric X values must be numbers");
  const table = type === "date" || format === "text" || format === "year" ? convertColumn(baseTable, input.xLabel, type) : baseTable;
  if (type === "date" && table.rows.some((row) => !(row[input.xLabel] instanceof Date))) throw new Error("Unable to parse all X dates");
  const types = Object.fromEntries([[input.xLabel, type], ...labels.map((label) => [label, "number"])]);
  const selection = { xField: input.xLabel, yFields: labels, seriesField: "" };
  const defaults2 = createDefaultChartConfig();
  const protectedKeys = /* @__PURE__ */ new Set(["kind", "xField", "yField", "yFields", "seriesField", "preferredDataSelection", "title", "source"]);
  for (const key of Object.keys(input.settings ?? {})) if (!chartConfigSettingKeys.includes(key) || protectedKeys.has(key)) throw new Error(`Unsupported or protected chart setting: ${key}`);
  const colors = input.colors ?? (labels.length > 1 ? ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#7A5A00", "#332288", "#44AA99", "#AA4499"] : void 0);
  const project = {
    format: "viiiz-project",
    version: 1,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    name: input.title,
    table,
    types,
    config: {
      ...defaults2,
      ...selection,
      yField: labels[0],
      preferredDataSelection: selection,
      kind: input.kind,
      title: input.title,
      showSubtitle: false,
      showNote: false,
      ...input.source ? { source: input.source, showSource: true } : { showSource: false },
      showLegend: labels.length > 1,
      ...format === "year" ? { xAxisStep: input.xStep ?? Math.max(1, Math.ceil(input.rows.length / 6)), xAxisLabelRotate: 0 } : input.xStep ? { xAxisStep: input.xStep, xAxisLabelRotate: 0 } : {},
      ...input.ySuffix !== void 0 ? { numberSuffix: input.ySuffix } : {},
      ...colors ? { palette: colors, color: colors[0], paletteName: "custom" } : {},
      ...input.settings
    },
    step: "design",
    multiplesMode: false
  };
  return serializeProject(validateProject(project));
}

// src/mcp/server.ts
function createServer() {
  const server = new McpServer({ name: "viiiz", version: "1.0.0" });
  const defaults2 = createDefaultChartConfig();
  server.registerTool("get_chart_settings", { title: "List chart settings", description: "List editor settings and their default values for use in create_chart settings. Data bindings, chart type, title and source use their dedicated parameters.", inputSchema: {} }, async () => ({ content: [{ type: "text", text: JSON.stringify(Object.fromEntries(chartConfigSettingKeys.filter((key) => !["kind", "xField", "yField", "yFields", "seriesField", "preferredDataSelection", "title", "source"].includes(key)).map((key) => [key, Object.hasOwn(defaults2, key) ? defaults2[key] ?? null : null]))) }] }));
  server.registerTool("create_chart", {
    title: "Create a \u0412\u0438\u0438\u0438\u0437 chart",
    description: "Create a new editable \u0412\u0438\u0438\u0438\u0437 project for the supplied data, including all requested series and a short source. Set xFormat year for annual data, ySuffix % for values already in percent, xStep for label spacing, and colors for distinct series. For additional supported editor settings call get_chart_settings first. Use yLabels and rows.values for multiple series. Return this tool call\u2019s embedded resource as the named .viiiz file. Do not reuse files from earlier calls. The actual chart appears in the \u0412\u0438\u0438\u0438\u0437 editor.",
    inputSchema: chartInput
  }, async (input) => {
    try {
      const file = createChartFile(input);
      const filename = `chart-${randomUUID()}.viiiz`;
      return { content: [
        { type: "text", text: `New project: ${input.title}; ${input.rows.length} rows; series: ${(input.yLabels ?? [input.yLabel]).join(", ")}. Save this resource exactly as UTF-8 in ${filename} and open it in \u0412\u0438\u0438\u0438\u0437. If your client cannot deliver a file, provide the exact JSON for the user to save.` },
        { type: "resource", resource: { uri: `file:///${filename}`, mimeType: "application/json", text: file } }
      ] };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Could not create chart" }] };
    }
  });
  return server;
}

// src/mcp/handler.ts
async function handler(req, res) {
  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST" }).end();
    return;
  }
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: void 0, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null }));
  }
}
export {
  handler as default
};
