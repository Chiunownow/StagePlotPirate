import { createEmptyPlot, ITEM_TYPES, validatePlot } from "./plot-model.js";
import { selectItemsInBox } from "./selection-model.js";
import {
  clampStagePosition,
  constrainGroupDelta,
  getGroupBounds,
  getStageGeometry,
  resizeGroupItems,
  resizeItemFromHandle,
  rotateGroupItems,
} from "./editor-geometry.js";
import { getLanguage, localizePage, setLanguage, translate as t } from "./i18n.js";
const storageKey = "stageplot-studio-project-v1";
const gridStorageKey = "stageplot-studio-grid-visible";
const savedGroupsStorageKey = "stageplot-studio-saved-groups-v1";
const canvas = document.querySelector("#stage-canvas");
const plotName = document.querySelector("#stage-name");
const stageWidth = document.querySelector("#stage-width");
const stageDepth = document.querySelector("#stage-depth");
const list = document.querySelector("#category-list");
const search = document.querySelector("#search-input");
const toast = document.querySelector("#toast");
const gridButton = document.querySelector("#grid-button");
const libraryPanel = document.querySelector(".library");
const inspectorPanel = document.querySelector(".inspector");
const svgNS = "http://www.w3.org/2000/svg";
const assetResponse = await fetch(new URL("./assets.json", import.meta.url));
if (!assetResponse.ok) throw new Error(`Unable to load equipment catalog (${assetResponse.status}).`);
const assetCatalog = await assetResponse.json();
const assetById = new Map(assetCatalog.map((asset) => [asset.id, asset]));
const categories = [...new Map(assetCatalog.map((asset) => [asset.category, {
  id: asset.category,
  label: asset.categoryLabel,
  labelZh: asset.categoryLabelZh,
}])).values()];
const userOpenCategories = new Set();

let plot = loadPlot();
let selectedId = null;
let selectedIds = new Set();
let history = [];
let future = [];
let drag = null;
const activePointers = new Map();
let pinchGesture = null;
let gridVisible = loadGridPreference();
let spaceDown = false;
let zoom = 1;
let viewX = 0;
let viewY = 0;
let saveFailed = false;
let toastTimer;

const viewWidth = () => 1000 / zoom;
const viewHeight = () => 650 / zoom;

function updateCanvasView() {
  canvas.setAttribute("viewBox", `${viewX} ${viewY} ${viewWidth()} ${viewHeight()}`);
  document.querySelector("#zoom-level").textContent = `${Math.round(zoom * 100)}%`;
}

function constrainView() {
  const width = viewWidth();
  const height = viewHeight();
  viewX = width >= 1000 ? (1000 - width) / 2 : Math.max(0, Math.min(1000 - width, viewX));
  viewY = height >= 650 ? (650 - height) / 2 : Math.max(0, Math.min(650 - height, viewY));
}

function setZoom(nextZoom, anchor) {
  const next = Math.max(0.5, Math.min(2.5, nextZoom));
  if (next === zoom) return;
  const point = anchor ?? { x: viewX + viewWidth() / 2, y: viewY + viewHeight() / 2 };
  const oldWidth = viewWidth();
  const oldHeight = viewHeight();
  const relativeX = (point.x - viewX) / oldWidth;
  const relativeY = (point.y - viewY) / oldHeight;
  zoom = next;
  viewX = point.x - relativeX * viewWidth();
  viewY = point.y - relativeY * viewHeight();
  constrainView();
  updateCanvasView();
}

function resetView() {
  zoom = 1;
  viewX = 0;
  viewY = 0;
  updateCanvasView();
}

function categoryLabel(category) {
  const key = categoryKeyMap[category];
  return key ? t(`category.${key}`) : category;
}

function localEventPoint(event, inverseMatrix) {
  const point = canvas.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(inverseMatrix);
}

function beginTransform(event) {
  if (drag || (event.button !== 0 && event.pointerType !== "touch")) return;
  const handle = event.currentTarget;
  const group = handle.closest(".stage-item");
  const item = plot.items.find((candidate) => candidate.id === group?.dataset.id);
  if (!item || selectedIds.size !== 1) return;
  event.preventDefault();
  event.stopPropagation();
  group.focus({ preventScroll: true });
  const point = eventPoint(event);
  const centerX = item.x;
  const centerY = item.y;
  const inverseMatrix = group.getScreenCTM().inverse();
  drag = {
    mode: handle.dataset.handle === "rotate" ? "rotate" : "resize",
    handle: handle.dataset.handle,
    ids: [item.id],
    pointerId: event.pointerId,
    before: clonePlot(),
    startX: point.x,
    startY: point.y,
    startRotation: item.rotation,
    startAngle: Math.atan2(point.y - centerY, point.x - centerX) * 180 / Math.PI,
    inverseMatrix,
    startLocal: localEventPoint(event, inverseMatrix),
    moved: false,
  };
  canvas.setPointerCapture(event.pointerId);
}

function refreshItemGeometry(group, item) {
  group.replaceChildren();
  drawItemContent(group, item);
  group.querySelectorAll(".transform-outline,.rotation-stem,.transform-handle,.transform-hit-area").forEach((node) => node.remove());
  if (selectedIds.size === 1 && selectedIds.has(item.id)) selectionControls(group, item);
}

const categoryKeyMap = {
  agt: "acoustic", artist: "performers", bass: "bass", choir: "choir",
  device: "audio", dj: "dj", drum: "drums", egt: "electricGuitar",
  equipment: "stage", gt_stand: "guitarStands", io: "connectors",
  keyborad: "keyboards", mic: "microphones", mic_stand: "micStands",
  monitor: "monitors", music_stand: "musicStands", pedal: "pedals",
  percussion: "percussion", piano: "pianos", pluck: "plucked",
  power: "power", saxphone: "saxophones", seat: "seating",
  singer: "singers", speaker: "speakers", string: "strings",
  synth: "synthesizers", table: "tables", wind: "wind",
};

function loadGridPreference() {
  try {
    return localStorage.getItem(gridStorageKey) !== "false";
  } catch (error) {
    console.warn("无法读取网格显示设置：", error);
    return true;
  }
}

function loadPlot() {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? fitItemsToStage(validatePlot(JSON.parse(raw))) : createEmptyPlot();
  } catch (error) {
    console.warn("无法读取已保存的舞台图：", error);
    return createEmptyPlot();
  }
}

function clonePlot() {
  return JSON.parse(JSON.stringify(plot));
}

function fitItemsToStage(value) {
  for (const item of value.items) {
    Object.assign(item, clampStagePosition(item, item.x, item.y, value.stage));
  }
  return value;
}

function remember(snapshot = clonePlot()) {
  history.push(snapshot);
  if (history.length > 60) history.shift();
  future = [];
  updateHistoryButtons();
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(plot));
    saveFailed = false;
  } catch (error) {
    console.error("保存舞台图失败：", error);
    saveFailed = true;
    showToast(t("toast.storage"));
  }
  document.querySelector("#save-state i").classList.toggle("save-error", saveFailed);
  document.querySelector("#save-state span").textContent = t(saveFailed ? "save.failed" : "save.saved");
}

function changed() {
  plot = validatePlot(plot);
  persist();
  render();
}

function updateHistoryButtons() {
  document.querySelector("#undo-button").disabled = history.length === 0;
  document.querySelector("#redo-button").disabled = future.length === 0;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
}

function element(tag, attributes = {}, parent) {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
}

function drawSymbol(group, item) {
  const asset = assetForItem(item);
  const image = element("image", {
    href: artworkUrl(asset),
    x: -item.width / 2,
    y: -item.height / 2,
    width: item.width,
    height: item.height,
    preserveAspectRatio: "xMidYMid meet",
    class: "equipment-illustration",
    draggable: "false",
  }, group);
  image.setAttribute("pointer-events", "none");
}

function drawItemContent(group, item) {
  element("rect", {
    class: "item-hit-area",
    x: -item.width / 2 - 4,
    y: -item.height / 2 - 4,
    width: item.width + 8,
    height: item.height + 8,
    fill: "transparent",
    "pointer-events": "all",
  }, group);
  if (item.type !== "text") {
    drawSymbol(group, item);
    return;
  }
  element("rect", {
    class: "text-object-background",
    x: -item.width / 2,
    y: -item.height / 2,
    width: item.width,
    height: item.height,
    rx: 3,
    fill: item.backgroundColor,
    stroke: item.borderColor,
    "stroke-width": 1.5,
    "pointer-events": "none",
  }, group);
  const maxCharacters = Math.max(1, Math.floor((item.width - 20) / (item.fontSize * 0.56)));
  const lines = item.content.split("\n").flatMap((line) => {
    const characters = Array.from(line);
    const wrapped = [];
    for (let offset = 0; offset < characters.length; offset += maxCharacters) {
      wrapped.push(characters.slice(offset, offset + maxCharacters).join(""));
    }
    return wrapped.length ? wrapped : [""];
  });
  const lineHeight = item.fontSize * 1.25;
  const firstLineY = -((lines.length - 1) * lineHeight) / 2 + item.fontSize * 0.34;
  const text = element("text", {
    class: "text-object-content",
    x: -item.width / 2 + 10,
    y: firstLineY,
    fill: item.textColor,
    "font-size": item.fontSize,
    "font-family": "Arial, sans-serif",
    "font-weight": item.bold ? 700 : 400,
    "font-style": item.italic ? "italic" : "normal",
    "text-decoration": [
      item.underline ? "underline" : "",
      item.strikethrough ? "line-through" : "",
    ].filter(Boolean).join(" "),
    "pointer-events": "none",
  }, group);
  for (const [index, line] of lines.entries()) {
    const span = element("tspan", {
      x: -item.width / 2 + 10,
      dy: index === 0 ? 0 : lineHeight,
    }, text);
    span.textContent = line;
  }
}

function assetForItem(item) {
  return assetById.get(item.assetId) ?? assetCatalog.find((asset) => asset.type === item.type) ?? assetCatalog[0];
}

function artworkUrl(asset) {
  return new URL(`../${asset.src}`, import.meta.url).href;
}

function displayAssetLabel(asset) {
  return asset.label;
}

function fittedSize(asset) {
  const ratio = asset.width / asset.height;
  return ratio >= 1
    ? { width: 88, height: Math.max(34, 88 / ratio) }
    : { width: Math.max(34, 72 * ratio), height: 72 };
}

function selectionControls(group, item) {
  const halfWidth = item.width / 2;
  const halfHeight = item.height / 2;
  element("rect", {
    class: "transform-outline",
    x: -halfWidth - 3,
    y: -halfHeight - 3,
    width: item.width + 6,
    height: item.height + 6,
    rx: 2,
    "pointer-events": "none",
  }, group);
  const rotateX = halfWidth + 20;
  const rotateY = -halfHeight - 20;
  element("line", {
    class: "rotation-stem",
    x1: halfWidth,
    y1: -halfHeight,
    x2: rotateX,
    y2: rotateY,
    "pointer-events": "none",
  }, group);
  for (const [handle, x, y] of [
    ["nw", -halfWidth - 3, -halfHeight - 3],
    ["ne", halfWidth + 3, -halfHeight - 3],
    ["se", halfWidth + 3, halfHeight + 3],
    ["sw", -halfWidth - 3, halfHeight + 3],
  ]) {
    const hitArea = element("rect", {
      class: "transform-hit-area",
      "data-handle": handle,
      x: x - 8,
      y: y - 8,
      width: 16,
      height: 16,
      fill: "transparent",
      "aria-hidden": "true",
    }, group);
    hitArea.addEventListener("pointerdown", beginTransform);
    const node = element("rect", {
      class: `transform-handle resize-handle handle-${handle}`,
      "data-handle": handle,
      x: x - 4,
      y: y - 4,
      width: 8,
      height: 8,
      rx: 1.5,
      tabindex: "0",
      role: "button",
      "aria-label": t("editor.resizeHandle"),
    }, group);
    node.addEventListener("pointerdown", beginTransform);
  }
  const rotateHandle = element("circle", {
    class: "transform-handle rotate-handle",
    "data-handle": "rotate",
    cx: rotateX,
    cy: rotateY,
    r: 5.5,
    tabindex: "0",
    role: "button",
    "aria-label": t("editor.rotateHandle"),
  }, group);
  rotateHandle.addEventListener("pointerdown", beginTransform);
  const rotateHitArea = element("circle", {
    class: "transform-hit-area",
    "data-handle": "rotate",
    cx: rotateX,
    cy: rotateY,
    r: 11,
    fill: "transparent",
    "aria-hidden": "true",
  }, group);
  rotateHitArea.addEventListener("pointerdown", beginTransform);
}

function groupSelectionControls() {
  canvas.querySelector(".multi-transform-controls")?.remove();
  if (selectedIds.size < 2) return;
  const items = plot.items.filter((item) => selectedIds.has(item.id));
  const bounds = getGroupBounds(items);
  if (!bounds) return;
  const overlay = element("g", { class: "multi-transform-controls", "pointer-events": "none" }, canvas);
  element("rect", {
    class: "transform-outline",
    x: bounds.left - 3,
    y: bounds.top - 3,
    width: bounds.width + 6,
    height: bounds.height + 6,
    rx: 2,
  }, overlay);
  for (const [handle, x, y] of [
    ["nw", bounds.left, bounds.top],
    ["ne", bounds.right, bounds.top],
    ["se", bounds.right, bounds.bottom],
    ["sw", bounds.left, bounds.bottom],
  ]) {
    const hitArea = element("rect", {
      class: "transform-hit-area",
      "data-group-handle": handle,
      x: x - 9,
      y: y - 9,
      width: 18,
      height: 18,
      fill: "transparent",
      "pointer-events": "all",
    }, overlay);
    hitArea.addEventListener("pointerdown", beginGroupTransform);
    element("rect", {
      class: `transform-handle resize-handle handle-${handle}`,
      x: x - 4,
      y: y - 4,
      width: 8,
      height: 8,
      rx: 1.5,
      "pointer-events": "none",
    }, overlay);
  }
  const rotateX = bounds.right + 20;
  const rotateY = bounds.top - 20;
  element("line", {
    class: "rotation-stem",
    x1: bounds.right,
    y1: bounds.top,
    x2: rotateX,
    y2: rotateY,
  }, overlay);
  const rotateArea = element("circle", {
    class: "transform-hit-area",
    "data-group-handle": "rotate",
    cx: rotateX,
    cy: rotateY,
    r: 12,
    fill: "transparent",
    "pointer-events": "all",
  }, overlay);
  rotateArea.addEventListener("pointerdown", beginGroupTransform);
  element("circle", {
    class: "transform-handle rotate-handle",
    cx: rotateX,
    cy: rotateY,
    r: 5.5,
    "pointer-events": "none",
  }, overlay);
}

function beginGroupTransform(event) {
  if (drag || (event.button !== 0 && event.pointerType !== "touch")) return;
  const selected = plot.items.filter((item) => selectedIds.has(item.id));
  if (selected.length < 2) return;
  event.preventDefault();
  event.stopPropagation();
  const point = eventPoint(event);
  const bounds = getGroupBounds(selected);
  drag = {
    mode: event.currentTarget.dataset.groupHandle === "rotate" ? "group-rotate" : "group-resize",
    handle: event.currentTarget.dataset.groupHandle,
    ids: selected.map((item) => item.id),
    pointerId: event.pointerId,
    before: clonePlot(),
    startX: point.x,
    startY: point.y,
    startAngle: Math.atan2(point.y - bounds.centerY, point.x - bounds.centerX) * 180 / Math.PI,
    center: { x: bounds.centerX, y: bounds.centerY },
    moved: false,
  };
  canvas.setPointerCapture(event.pointerId);
}

function addSvgText(parent, text, x, y, attributes = {}) {
  const node = element("text", { x, y, ...attributes }, parent);
  node.textContent = text;
  return node;
}

function render() {
  plotName.value = plot.stage.name;
  stageWidth.value = plot.stage.widthMeters;
  stageDepth.value = plot.stage.depthMeters;
  updateCanvasView();
  canvas.replaceChildren();

  const defs = element("defs", {}, canvas);
  const stage = getStageGeometry(plot.stage);
  const pattern = element("pattern", {
    id: "stage-dots",
    width: stage.scale,
    height: stage.scale,
    patternUnits: "userSpaceOnUse",
  }, defs);
  element("circle", { cx: 1, cy: 1, r: 1, fill: "#e4e3dd" }, pattern);
  element("rect", { width: 1000, height: 650, fill: "#f8f7f3" }, canvas);
  element("rect", { x: 28, y: 23, width: 944, height: 604, rx: 15, fill: "#fff", stroke: "#e5e3dc", "stroke-width": 1.5 }, canvas);
  element("rect", {
    class: "stage-grid-surface",
    x: stage.left,
    y: stage.top - 42,
    width: stage.width,
    height: stage.height + 68,
    rx: 9,
    fill: gridVisible ? "url(#stage-dots)" : "#fff",
    stroke: "#dddcd5",
    "stroke-width": 1.5,
  }, canvas);
  element("rect", { x: stage.left, y: stage.top - 42, width: stage.width, height: 42, rx: 8, fill: "#f0efe9" }, canvas);
  addSvgText(canvas, t("editor.upstage"), 500, stage.top - 16, { class: "stage-direction-label", "text-anchor": "middle", fill: "#85877e", "font-size": 13, "font-family": "Arial, sans-serif", "font-weight": 700, "letter-spacing": 2 });
  element("line", { x1: stage.left, y1: stage.top, x2: stage.right, y2: stage.top, stroke: "#d8d7d0", "stroke-width": 1 }, canvas);
  element("rect", { x: 384, y: stage.bottom, width: 232, height: 26, rx: 8, fill: "#e7e5df" }, canvas);
  addSvgText(canvas, t("editor.downstage"), 500, stage.bottom + 18, { class: "stage-direction-label", "text-anchor": "middle", fill: "#74776e", "font-size": 10, "font-family": "Arial, sans-serif", "font-weight": 700, "letter-spacing": 1.5 });

  for (const item of plot.items) {
    const group = element("g", {
      class: `stage-item${selectedIds.has(item.id) ? " selected" : ""}`,
      "data-id": item.id,
      transform: `translate(${item.x} ${item.y}) rotate(${item.rotation})`,
      tabindex: "0",
      role: "button",
      "aria-label": item.type === "text"
        ? `${item.content || t("text.layerName")}, ${t("type.text")}`
        : `${item.label}, ${t(`type.${item.type}`)}`,
      "aria-pressed": String(selectedIds.has(item.id)),
    }, canvas);
    drawItemContent(group, item);
    if (selectedIds.size === 1 && selectedIds.has(item.id)) selectionControls(group, item);
    group.addEventListener("pointerdown", beginDrag);
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectItem(item.id);
      }
    });
  }
  groupSelectionControls();

  gridButton.setAttribute("aria-pressed", String(gridVisible));
  gridButton.classList.toggle("active", gridVisible);
  gridButton.title = t(gridVisible ? "editor.gridOn" : "editor.gridOff");
  document.querySelector("#item-count").textContent = t("editor.itemCount", { count: plot.items.length });
  renderLayers();
  renderInspector();
  renderHistory();
}

function renderHistory() {
  updateHistoryButtons();
  document.querySelector("#duplicate-button").disabled = selectedIds.size === 0;
}

function renderLayers() {
  const layerList = document.querySelector("#layer-list");
  const layersEmpty = document.querySelector("#layers-empty");
  layerList.replaceChildren();
  for (const item of [...plot.items].reverse()) {
    const row = document.createElement("button");
    row.className = `layer-row${selectedIds.has(item.id) ? " selected" : ""}`;
    row.type = "button";
    row.dataset.id = item.id;
    row.setAttribute("aria-pressed", String(selectedIds.has(item.id)));
    const marker = document.createElement("span");
    marker.className = "layer-marker";
    const name = document.createElement("span");
    name.className = "layer-name";
    name.textContent = item.label;
    const type = document.createElement("span");
    type.className = "layer-type";
    type.textContent = t(`type.${item.type}`);
    row.append(marker, name, type);
    row.addEventListener("click", () => selectItem(item.id));
    layerList.append(row);
  }
  document.querySelector("#layer-count").textContent = String(plot.items.length);
  layersEmpty.hidden = plot.items.length > 0;
  renderSavedGroups();
}

function loadSavedGroups() {
  try {
    const raw = localStorage.getItem(savedGroupsStorageKey);
    if (!raw) return [];
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored)) throw new Error("Saved groups must be an array.");
    return stored.map((group) => {
      if (!group || typeof group.id !== "string" || !group.id.trim()
        || typeof group.name !== "string" || !group.name.trim() || group.name.length > 48
        || /[\u3400-\u9fff]/.test(group.name)
        || !Array.isArray(group.items) || group.items.length < 2) {
        throw new Error("Saved group data is incomplete.");
      }
      const validated = validatePlot({
        ...createEmptyPlot(),
        items: group.items,
      });
      return { id: String(group.id), name: group.name.trim(), items: validated.items };
    });
  } catch (error) {
    console.warn("无法读取已保存的组合：", error);
    return [];
  }
}

let savedGroups = loadSavedGroups();

function renderSavedGroups() {
  const container = document.querySelector("#saved-group-list");
  const empty = document.querySelector("#saved-groups-empty");
  container.replaceChildren();
  for (const savedGroup of savedGroups) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "saved-group-card";
    button.textContent = `${savedGroup.name} · ${savedGroup.items.length}`;
    button.title = t("groups.added", { name: savedGroup.name });
    button.addEventListener("click", () => insertSavedGroup(savedGroup));
    container.append(button);
  }
  document.querySelector("#saved-group-count").textContent = String(savedGroups.length);
  empty.hidden = savedGroups.length > 0;
}

function groupForItem(id) {
  return plot.groups.find((group) => group.itemIds.includes(id));
}

function groupSelected() {
  const selected = plot.items.filter((item) => selectedIds.has(item.id));
  if (selected.length < 2) return;
  remember();
  const selectedItemIds = new Set(selected.map((item) => item.id));
  plot.groups = plot.groups.filter((group) => !group.itemIds.some((id) => selectedItemIds.has(id)));
  const group = {
    id: `group-${crypto.randomUUID()}`,
    name: `Group ${plot.groups.length + 1}`,
    itemIds: selected.map((item) => item.id),
  };
  plot.groups.push(group);
  selectedIds = new Set(group.itemIds);
  selectedId = group.itemIds.at(-1);
  changed();
  focusSelectedItem();
}

function ungroupSelected() {
  if (!selectedIds.size) return;
  const groups = plot.groups.filter((group) => group.itemIds.some((id) => selectedIds.has(id)));
  if (!groups.length) return;
  remember();
  const groupIds = new Set(groups.map((group) => group.id));
  plot.groups = plot.groups.filter((group) => !groupIds.has(group.id));
  changed();
  focusSelectedItem();
}

function saveSelectedGroup() {
  const selected = plot.items.filter((item) => selectedIds.has(item.id));
  if (selected.length < 2) return;
  const suggestedName = groupForItem(selected[0].id)?.name ?? t("groups.defaultName");
  const name = window.prompt(t("groups.namePrompt"), suggestedName)?.trim();
  if (!name) return;
  if (/[\u3400-\u9fff]/.test(name)) {
    showToast(t("groups.englishNameOnly"));
    return;
  }
  const snapshot = validatePlot({ ...createEmptyPlot(), items: selected });
  const saved = { id: `saved-${crypto.randomUUID()}`, name: name.slice(0, 48), items: snapshot.items };
  const previous = [...savedGroups];
  const duplicate = savedGroups.findIndex((group) => group.name.toLocaleLowerCase() === saved.name.toLocaleLowerCase());
  if (duplicate >= 0 && !confirm(t("groups.replaceConfirm", { name: saved.name }))) return;
  if (duplicate >= 0) savedGroups.splice(duplicate, 1);
  savedGroups.push(saved);
  try {
    localStorage.setItem(savedGroupsStorageKey, JSON.stringify(savedGroups));
  } catch (error) {
    savedGroups = previous;
    console.warn("无法保存组合：", error);
    showToast(t("groups.storageError"));
    return;
  }
  renderSavedGroups();
  showToast(t("groups.saveSuccess", { name: saved.name }));
}

function insertSavedGroup(savedGroup) {
  const snapshot = validatePlot({ ...createEmptyPlot(), items: savedGroup.items });
  if (snapshot.items.length < 2) throw new Error(t("groups.invalid"));
  const bounds = getGroupBounds(snapshot.items);
  const stage = getStageGeometry(plot.stage);
  const offsetX = stage.left + stage.width / 2 - bounds.centerX;
  const offsetY = stage.top + stage.height / 2 - bounds.centerY;
  const copies = snapshot.items.map((item) => {
    const copy = {
      ...item,
      id: `${item.type}-${crypto.randomUUID()}`,
      x: item.x + offsetX,
      y: item.y + offsetY,
    };
    Object.assign(copy, clampStagePosition(copy, copy.x, copy.y, plot.stage));
    return copy;
  });
  remember();
  plot.items.push(...copies);
  const group = {
    id: `group-${crypto.randomUUID()}`,
    name: savedGroup.name,
    itemIds: copies.map((item) => item.id),
  };
  plot.groups.push(group);
  selectedIds = new Set(group.itemIds);
  selectedId = group.itemIds.at(-1);
  changed();
  focusSelectedItem();
  showToast(t("groups.added", { name: savedGroup.name }));
}

function changeLayerOrder(direction) {
  const selected = new Set(selectedIds);
  if (!selected.size) return;
  remember();
  const items = [...plot.items];
  if (direction === "front") {
    plot.items = [...items.filter((item) => !selected.has(item.id)), ...items.filter((item) => selected.has(item.id))];
  } else if (direction === "back") {
    plot.items = [...items.filter((item) => selected.has(item.id)), ...items.filter((item) => !selected.has(item.id))];
  } else if (direction === "forward") {
    for (let index = items.length - 2; index >= 0; index -= 1) {
      if (selected.has(items[index].id) && !selected.has(items[index + 1].id)) {
        [items[index], items[index + 1]] = [items[index + 1], items[index]];
      }
    }
    plot.items = items;
  } else if (direction === "backward") {
    for (let index = 1; index < items.length; index += 1) {
      if (selected.has(items[index].id) && !selected.has(items[index - 1].id)) {
        [items[index], items[index - 1]] = [items[index - 1], items[index]];
      }
    }
    plot.items = items;
  }
  changed();
  focusSelectedItem();
}

function renderInspector() {
  const selected = plot.items.filter((item) => selectedIds.has(item.id));
  document.querySelector("#duplicate-button").disabled = selected.length === 0;
  const item = selected.length === 1 ? selected[0] : null;
  const selectionToolbar = document.querySelector("#selection-toolbar");
  selectionToolbar.hidden = selected.length === 0;
  document.querySelector("#selection-count").textContent = selected.length === 1
    ? selected[0].label
    : t("inspector.many", { count: selected.length });
  document.querySelector("#context-delete span:last-child").textContent = t(
    selected.length > 1 ? "inspector.deleteMany" : "inspector.delete",
  );
  const emptySelection = document.querySelector("#empty-selection");
  emptySelection.hidden = selected.length === 1;
  emptySelection.classList.toggle("multiple-selection", selected.length > 1);
  emptySelection.querySelector("strong").textContent = selected.length
    ? t("inspector.many", { count: selected.length })
    : t("inspector.none");
  emptySelection.querySelector("p").textContent = selected.length
    ? t("inspector.manyHint")
    : t("inspector.noneHint");
  document.querySelector("#delete-selection").hidden = selected.length < 2;
  document.querySelector("#context-group").hidden = selected.length < 2;
  document.querySelector("#context-ungroup").hidden = !selected.some((item) => groupForItem(item.id));
  document.querySelector("#context-save-group").hidden = selected.length < 2;
  for (const id of ["layer-forward", "layer-backward", "layer-bring-front", "layer-send-back"]) {
    document.querySelector(`#${id}`).hidden = selected.length === 0;
  }
  const fields = document.querySelector("#property-fields");
  fields.hidden = !item;
  if (!item) return;
  document.querySelector("#item-rotation").value = item.rotation;
  document.querySelector("#item-width").value = Math.round(item.width);
  document.querySelector("#item-height").value = Math.round(item.height);
  const textFields = document.querySelector("#text-fields");
  textFields.hidden = item.type !== "text";
  if (item.type === "text") {
    document.querySelector("#text-content").value = item.content;
    document.querySelector("#text-size").value = item.fontSize;
    document.querySelector("#text-color").value = item.textColor;
    document.querySelector("#text-background").value = item.backgroundColor;
    document.querySelector("#text-border").value = item.borderColor;
    for (const key of ["bold", "italic", "strikethrough", "underline"]) {
      document.querySelector(`#text-${key}`).checked = item[key];
    }
  }
  const preview = document.querySelector("#selected-preview");
  preview.replaceChildren();
  let previewLabel = item.label;
  if (item.type === "text") {
    previewLabel = t("text.layerName");
  } else {
    const icon = document.createElementNS(svgNS, "svg");
    icon.setAttribute("viewBox", `-${item.width / 2 + 5} -${item.height / 2 + 5} ${item.width + 10} ${item.height + 10}`);
    icon.setAttribute("aria-hidden", "true");
    const iconGroup = element("g", {}, icon);
    drawSymbol(iconGroup, item);
    preview.append(icon);
    previewLabel = displayAssetLabel(assetForItem(item));
  }
  preview.append(Object.assign(document.createElement("span"), { textContent: previewLabel }));
}

function selectItem(id) {
  const group = id && plot.groups.find((candidate) => candidate.itemIds.includes(id));
  selectedIds = group ? new Set(group.itemIds) : id ? new Set([id]) : new Set();
  selectedId = id;
  render();
  if (id) canvas.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

function focusSelectedItem() {
  if (selectedId) canvas.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.focus({ preventScroll: true });
}

function categoryMarkup() {
  const query = search.value.trim().normalize("NFKC").toLocaleLowerCase();
  for (const section of list.querySelectorAll("details[open]")) {
    if (section.dataset.searchForced !== "true") userOpenCategories.add(section.dataset.category);
  }
  list.replaceChildren();
  for (const category of categories) {
    const categoryAssets = assetCatalog.filter((asset) => asset.category === category.id);
    const matching = categoryAssets.filter((asset) => !query || [
      asset.label,
      asset.labelZh,
      asset.type,
      asset.categoryLabel,
      asset.categoryLabelZh,
      ...(asset.searchTerms ?? []),
      asset.id,
    ].some((value) => String(value).normalize("NFKC").toLocaleLowerCase().includes(query)));
    if (!matching.length) continue;
    const section = document.createElement("details");
    section.className = "category";
    section.dataset.category = category.id;
    section.dataset.searchForced = String(Boolean(query));
    section.open = Boolean(query) || userOpenCategories.has(category.id) || (!list.children.length && !userOpenCategories.size);
    if (section.open && !query) userOpenCategories.add(category.id);
    const heading = document.createElement("summary");
    heading.className = "category-title";
    const categoryName = categoryLabel(category.id);
    heading.innerHTML = `<span class="category-icon">⌄</span><span class="category-name"></span><span class="category-count">${matching.length}</span>`;
    heading.querySelector(".category-name").textContent = categoryName;
    heading.addEventListener("click", () => { section.dataset.searchForced = "false"; });
    section.append(heading);
    const grid = document.createElement("div");
    grid.className = "asset-grid";
    grid.dataset.catalogRendered = "false";
    section.append(grid);
    const populate = () => {
      if (grid.dataset.catalogRendered === "true") return;
      grid.replaceChildren();
      for (const asset of matching) {
        const card = document.createElement("button");
        card.className = "asset-card";
        card.type = "button";
        card.draggable = true;
        card.dataset.assetId = asset.id;
        card.setAttribute("aria-label", `${t("library.add")} ${displayAssetLabel(asset)}`);
        const preview = document.createElementNS(svgNS, "svg");
        preview.setAttribute("viewBox", "-50 -42 100 84");
        preview.setAttribute("aria-hidden", "true");
        const size = fittedSize(asset);
        const image = element("image", {
          href: artworkUrl(asset),
          x: -size.width / 2,
          y: -size.height / 2,
          width: size.width,
          height: size.height,
          preserveAspectRatio: "xMidYMid meet",
          loading: "lazy",
          draggable: "false",
        }, preview);
        image.setAttribute("pointer-events", "none");
        const label = document.createElement("span");
        label.textContent = displayAssetLabel(asset);
        card.append(preview, label);
        card.addEventListener("click", () => addItem(asset));
        card.addEventListener("dragstart", (event) => {
          event.dataTransfer?.setData("application/x-stageplot-asset", asset.id);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
        });
        grid.append(card);
      }
      grid.dataset.catalogRendered = "true";
    };
    section.addEventListener("toggle", () => {
      if (section.dataset.searchForced !== "true") {
        if (section.open) userOpenCategories.add(category.id);
        else userOpenCategories.delete(category.id);
      }
      if (section.open) populate();
    });
    if (section.open) populate();
    list.append(section);
  }
  if (!list.children.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = t("library.empty");
    list.append(empty);
  }
  document.querySelector("#asset-count").textContent = String(assetCatalog.length);
}

function addItem(asset, options = {}) {
  const type = typeof asset === "string" ? asset : asset.type;
  const entry = typeof asset === "string"
    ? assetCatalog.find((candidate) => candidate.type === type)
    : asset;
  if (!ITEM_TYPES.includes(type) || !entry) throw new Error(t("errors.itemType", { type }));
  remember();
  const size = fittedSize(entry);
  const count = plot.items.filter((item) => item.assetId === entry.id).length;
  const item = {
    id: `${type}-${crypto.randomUUID()}`,
    type,
    assetId: entry.id,
    label: options.label ?? (count ? `${entry.label} ${count + 1}` : displayAssetLabel(entry)),
    x: options.x ?? 500 + ((plot.items.length % 5) - 2) * 29,
    y: options.y ?? 300 + ((plot.items.length % 4) - 1.5) * 23,
    width: options.width ?? size.width,
    height: options.height ?? size.height,
    rotation: options.rotation ?? 0,
  };
  Object.assign(item, clampStagePosition(item, item.x, item.y, plot.stage));
  plot.items.push(item);
  selectedId = item.id;
  selectedIds = new Set([item.id]);
  changed();
  showToast(t("toast.added", { name: item.label }));
  if (window.matchMedia("(max-width: 820px)").matches) closeMobilePanels();
}

function addTextItem(options = {}) {
  const content = options.content ?? t("text.defaultContent");
  const textBoxCount = plot.items.filter((item) => item.type === "text").length + 1;
  const item = {
    id: `text-${crypto.randomUUID()}`,
    type: "text",
    assetId: null,
    label: `Text Box ${textBoxCount}`,
    content,
    x: options.x ?? 500,
    y: options.y ?? 300,
    width: options.width ?? 220,
    height: options.height ?? 88,
    rotation: options.rotation ?? 0,
    fontSize: options.fontSize ?? 18,
    textColor: options.textColor ?? "#29372e",
    backgroundColor: options.backgroundColor ?? "#ffffff",
    borderColor: options.borderColor ?? "#aab4ac",
    bold: options.bold ?? false,
    italic: options.italic ?? false,
    strikethrough: options.strikethrough ?? false,
    underline: options.underline ?? false,
  };
  Object.assign(item, clampStagePosition(item, item.x, item.y, plot.stage));
  remember();
  plot.items.push(item);
  selectedId = item.id;
  selectedIds = new Set([item.id]);
  changed();
  switchPanel("properties");
  if (window.matchMedia("(max-width: 820px)").matches) {
    closeMobilePanels();
    document.querySelector('.mobile-tab[data-mobile-panel="inspector"]').click();
  }
  document.querySelector("#text-content").focus();
  document.querySelector("#text-content").select();
}

function eventPoint(event) {
  const point = canvas.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(canvas.getScreenCTM().inverse());
}

function beginDrag(event) {
  if (drag || (event.button !== 0 && event.pointerType !== "touch")) return;
  const requestedHandle = event.target.closest?.("[data-handle]");
  if (requestedHandle) return beginTransform(event);
  const group = event.currentTarget;
  const item = plot.items.find((candidate) => candidate.id === group.dataset.id);
  if (!item) return;
  event.stopPropagation();
  if (event.shiftKey) {
    const members = groupForItem(item.id)?.itemIds ?? [item.id];
    const remove = selectedIds.has(item.id);
    for (const id of members) {
      if (remove) selectedIds.delete(id);
      else selectedIds.add(id);
    }
    selectedId = selectedIds.has(item.id) ? item.id : [...selectedIds].at(-1) ?? null;
    render();
    if (selectedId) canvas.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (!selectedIds.has(item.id)) selectItem(item.id);
  else {
    selectedId = item.id;
    renderInspector();
  }
  event.preventDefault();
  const point = eventPoint(event);
  drag = {
    mode: "move",
    ids: [...selectedIds],
    pointerId: event.pointerId,
    before: clonePlot(),
    startX: point.x,
    startY: point.y,
    moved: false,
  };
  canvas.setPointerCapture(event.pointerId);
}

function beginCanvasPan(event) {
  if (event.pointerType === "touch") {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size >= 2) {
      if (drag) cancelDrag(drag.pointerId);
      const points = [...activePointers.entries()].slice(0, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const [first, second] = points.map(([, point]) => point);
        const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        pinchGesture = {
          ids: points.map(([id]) => id),
          startDistance: Math.hypot(first.x - second.x, first.y - second.y),
          startZoom: zoom,
          startViewX: viewX,
          startViewY: viewY,
          startMidpoint: midpoint,
          rect,
          fractionX: (midpoint.x - rect.left) / rect.width,
          fractionY: (midpoint.y - rect.top) / rect.height,
        };
        pinchGesture.anchorX = viewX + pinchGesture.fractionX * viewWidth();
        pinchGesture.anchorY = viewY + pinchGesture.fractionY * viewHeight();
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      for (const [pointerId] of points) canvas.setPointerCapture(pointerId);
      return;
    }
  }
  if (pinchGesture) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const panRequested = event.button === 1 || (event.button === 0 && spaceDown);
  if (drag || !panRequested) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  drag = {
    mode: "pan",
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startViewX: viewX,
    startViewY: viewY,
    moved: false,
  };
  canvas.classList.add("is-panning");
  canvas.setPointerCapture(event.pointerId);
}

canvas.addEventListener("pointerdown", beginCanvasPan, true);

canvas.addEventListener("dragover", (event) => {
  if (![...(event.dataTransfer?.types ?? [])].includes("application/x-stageplot-asset")) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
});

canvas.addEventListener("drop", (event) => {
  const asset = assetById.get(event.dataTransfer?.getData("application/x-stageplot-asset"));
  if (!asset) return;
  event.preventDefault();
  const point = eventPoint(event);
  addItem(asset, { x: point.x, y: point.y });
});

canvas.addEventListener("wheel", (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  setZoom(zoom * (event.deltaY < 0 ? 1.1 : 0.9), eventPoint(event));
}, { passive: false });

document.querySelector("#zoom-in").addEventListener("click", () => setZoom(zoom * 1.2));
document.querySelector("#zoom-out").addEventListener("click", () => setZoom(zoom / 1.2));
document.querySelector("#zoom-fit").addEventListener("click", resetView);

canvas.addEventListener("pointerdown", (event) => {
  if (drag) return;
  if (event.target.closest?.(".stage-item")) return;
  if (event.button !== 0) return;
  event.preventDefault();
  const point = eventPoint(event);
  drag = {
    mode: "box",
    pointerId: event.pointerId,
    additive: event.shiftKey,
    baseSelectedIds: [...selectedIds],
    before: clonePlot(),
    startX: point.x,
    startY: point.y,
    moved: false,
  };
  drag.selectionBox = element("rect", {
    class: "selection-box",
    x: point.x,
    y: point.y,
    width: 0,
    height: 0,
    rx: 2,
  }, canvas);
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch" && activePointers.has(event.pointerId)) {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  if (pinchGesture?.ids.includes(event.pointerId)) {
    const [first, second] = pinchGesture.ids.map((id) => activePointers.get(id));
    if (!first || !second) return;
    const distance = Math.hypot(first.x - second.x, first.y - second.y);
    if (pinchGesture.startDistance > 0) {
      zoom = Math.max(0.5, Math.min(2.5, pinchGesture.startZoom * distance / pinchGesture.startDistance));
    }
    const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const width = viewWidth();
    const height = viewHeight();
    const anchorX = pinchGesture.anchorX
      + (midpoint.x - pinchGesture.startMidpoint.x) * (1000 / pinchGesture.startZoom) / pinchGesture.rect.width;
    const anchorY = pinchGesture.anchorY
      + (midpoint.y - pinchGesture.startMidpoint.y) * (650 / pinchGesture.startZoom) / pinchGesture.rect.height;
    viewX = anchorX - pinchGesture.fractionX * width;
    viewY = anchorY - pinchGesture.fractionY * height;
    constrainView();
    updateCanvasView();
    event.preventDefault();
    return;
  }
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (drag.mode === "pan") {
    const deltaX = (event.clientX - drag.startClientX) * viewWidth() / canvas.clientWidth;
    const deltaY = (event.clientY - drag.startClientY) * viewHeight() / canvas.clientHeight;
    viewX = drag.startViewX - deltaX;
    viewY = drag.startViewY - deltaY;
    constrainView();
    drag.moved = Math.abs(deltaX) + Math.abs(deltaY) > 0;
    updateCanvasView();
    return;
  }
  const point = eventPoint(event);
  const deltaX = point.x - drag.startX;
  const deltaY = point.y - drag.startY;
  if (Math.abs(deltaX) + Math.abs(deltaY) < 1) return;
  drag.moved = true;
  if (drag.mode === "group-resize" || drag.mode === "group-rotate") {
    const originalItems = drag.before.items.filter((item) => drag.ids.includes(item.id));
    let transformed;
    if (drag.mode === "group-resize") {
      transformed = resizeGroupItems(originalItems, drag.handle, point, plot.stage);
    } else {
      const currentAngle = Math.atan2(point.y - drag.center.y, point.x - drag.center.x) * 180 / Math.PI;
      let delta = Math.round(currentAngle - drag.startAngle);
      if (event.shiftKey) delta = Math.round(delta / 15) * 15;
      transformed = rotateGroupItems(originalItems, drag.center, delta, plot.stage);
    }
    for (const updated of transformed) {
      const item = plot.items.find((candidate) => candidate.id === updated.id);
      if (!item) continue;
      Object.assign(item, updated);
      const group = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
      if (group) {
        group.setAttribute("transform", `translate(${item.x} ${item.y}) rotate(${item.rotation})`);
        refreshItemGeometry(group, item);
      }
    }
    groupSelectionControls();
    renderInspector();
    return;
  }
  if (drag.mode === "resize" || drag.mode === "rotate") {
    const item = plot.items.find((candidate) => candidate.id === drag.ids[0]);
    const original = drag.before.items.find((candidate) => candidate.id === drag.ids[0]);
    if (!item || !original) return;
    const group = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    if (!group) return;
    if (drag.mode === "rotate") {
      const currentAngle = Math.atan2(point.y - original.y, point.x - original.x) * 180 / Math.PI;
      const rotation = (drag.startRotation + Math.round(currentAngle - drag.startAngle) + 360) % 360;
      item.rotation = event.shiftKey ? Math.round(rotation / 15) * 15 % 360 : rotation;
      Object.assign(item, clampStagePosition(item, item.x, item.y, plot.stage));
    } else {
      const localPoint = localEventPoint(event, drag.inverseMatrix);
      Object.assign(item, resizeItemFromHandle(original, drag.handle, drag.startLocal, localPoint, plot.stage));
    }
    group.setAttribute("transform", `translate(${item.x} ${item.y}) rotate(${item.rotation})`);
    refreshItemGeometry(group, item);
    renderInspector();
    return;
  }
  if (drag.mode === "box") {
    const x1 = Math.min(drag.startX, point.x);
    const y1 = Math.min(drag.startY, point.y);
    const x2 = Math.max(drag.startX, point.x);
    const y2 = Math.max(drag.startY, point.y);
    drag.selectionBox.setAttribute("x", x1);
    drag.selectionBox.setAttribute("y", y1);
    drag.selectionBox.setAttribute("width", x2 - x1);
    drag.selectionBox.setAttribute("height", y2 - y1);
    selectedIds = selectItemsInBox(
      plot.items,
      { x1, y1, x2, y2 },
      drag.baseSelectedIds,
      drag.additive,
    );
    for (const group of plot.groups) {
      if (group.itemIds.some((id) => selectedIds.has(id))) {
        group.itemIds.forEach((id) => selectedIds.add(id));
      }
    }
    selectedId = [...selectedIds].at(-1) ?? null;
    for (const group of canvas.querySelectorAll(".stage-item")) {
      const selected = selectedIds.has(group.dataset.id);
      group.classList.toggle("selected", selected);
      group.setAttribute("aria-pressed", String(selected));
    }
    for (const row of document.querySelectorAll(".layer-row")) {
      const selected = selectedIds.has(row.dataset.id);
      row.classList.toggle("selected", selected);
      row.setAttribute("aria-pressed", String(selected));
    }
    renderInspector();
    return;
  }

  const originalItems = new Map(drag.before.items.map((item) => [item.id, item]));
  const selectedOriginals = drag.ids.map((id) => originalItems.get(id)).filter(Boolean);
  const constrainedDelta = constrainGroupDelta(selectedOriginals, deltaX, deltaY, plot.stage);
  for (const id of drag.ids) {
    const item = plot.items.find((candidate) => candidate.id === id);
    const original = originalItems.get(id);
    if (!item || !original) continue;
    item.x = Math.round(original.x + constrainedDelta.x);
    item.y = Math.round(original.y + constrainedDelta.y);
    const group = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    if (group) group.setAttribute("transform", `translate(${item.x} ${item.y}) rotate(${item.rotation})`);
  }
});

canvas.addEventListener("pointerup", (event) => {
  activePointers.delete(event.pointerId);
  if (pinchGesture?.ids.includes(event.pointerId)) {
    pinchGesture = null;
    drag = null;
    canvas.classList.remove("is-panning");
    return;
  }
  if (!drag || event.pointerId !== drag.pointerId) return;
  const current = drag;
  drag = null;
  if (current.mode === "pan") {
    canvas.classList.remove("is-panning");
    return;
  }
  if (current.mode === "box") {
    current.selectionBox.remove();
    if (!current.moved) {
      selectedIds = new Set();
      selectedId = null;
    }
    render();
    if (selectedId) canvas.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (current.moved) {
    remember(current.before);
    persist();
  }
});

function cancelDrag(pointerId) {
  if (!drag || (pointerId !== undefined && pointerId !== drag.pointerId)) return;
  const current = drag;
  drag = null;
  current.selectionBox?.remove();
  if (current.mode === "pan") {
    viewX = current.startViewX;
    viewY = current.startViewY;
    canvas.classList.remove("is-panning");
    updateCanvasView();
    return;
  }
  if (current.mode === "box") {
    selectedIds = new Set(current.baseSelectedIds);
    selectedId = [...selectedIds].at(-1) ?? null;
  }
  plot = current.before;
  render();
}

function cancelPointer(event) {
  activePointers.delete(event.pointerId);
  if (pinchGesture?.ids.includes(event.pointerId)) {
    zoom = pinchGesture.startZoom;
    viewX = pinchGesture.startViewX;
    viewY = pinchGesture.startViewY;
    pinchGesture = null;
    updateCanvasView();
  }
  cancelDrag(event.pointerId);
}

canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);

function deleteSelected() {
  if (!selectedIds.size) return;
  remember();
  plot.items = plot.items.filter((item) => !selectedIds.has(item.id));
  plot.groups = plot.groups
    .map((group) => ({ ...group, itemIds: group.itemIds.filter((id) => !selectedIds.has(id)) }))
    .filter((group) => group.itemIds.length > 1);
  selectedId = null;
  selectedIds = new Set();
  changed();
}

function undo() {
  if (!history.length) return;
  future.push(clonePlot());
  plot = validatePlot(history.pop());
  selectedId = null;
  selectedIds = new Set();
  persist();
  render();
}

function redo() {
  if (!future.length) return;
  history.push(clonePlot());
  plot = validatePlot(future.pop());
  selectedId = null;
  selectedIds = new Set();
  persist();
  render();
}

function download(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(extension) {
  const base = plot.stage.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "stage-plot";
  return `${base}.${extension}`;
}

async function exportSvgString() {
  const copy = canvas.cloneNode(true);
  copy.setAttribute("xmlns", svgNS);
  copy.setAttribute("viewBox", "0 0 1000 650");
  copy.setAttribute("width", "2000");
  copy.setAttribute("height", "1300");
  copy.querySelectorAll(".selected").forEach((node) => node.classList.remove("selected"));
  copy.querySelectorAll(".transform-outline,.rotation-stem,.transform-handle,.transform-hit-area,.selection-box").forEach((node) => node.remove());
  for (const image of copy.querySelectorAll("image")) {
    const url = image.getAttribute("href");
    if (!imageDataCache.has(url)) {
      imageDataCache.set(url, (async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(t("toast.artworkReadFailed", { url }));
        const imageBlob = await response.blob();
        const bytes = new Uint8Array(await imageBlob.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        return `data:${imageBlob.type || "image/svg+xml"};base64,${btoa(binary)}`;
      })());
    }
    try {
      image.setAttribute("href", await imageDataCache.get(url));
    } catch (error) {
      imageDataCache.delete(url);
      throw error;
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(copy)}`;
}

const imageDataCache = new Map();
function createPromptText() {
  return t("agent.prompt", {
    stage: JSON.stringify(plot, null, 2),
    assets: assetCatalog.map((asset) => `${asset.id} (${asset.type}: ${displayAssetLabel(asset)})`).join("\n"),
  });
}

async function exportPng() {
  const svgBlob = new Blob([await exportSvgString()], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const output = document.createElement("canvas");
    output.width = 2400;
    output.height = 1560;
    const context = output.getContext("2d");
    if (!context) throw new Error(t("toast.imageCanvasFailed"));
    context.fillStyle = "#f6f5f1";
    context.fillRect(0, 0, output.width, output.height);
    context.drawImage(image, 0, 0, output.width, output.height);
    const blob = await new Promise((resolve, reject) => {
      output.toBlob((result) => result ? resolve(result) : reject(new Error(t("toast.pngFailed"))), "image/png");
    });
    const pngUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = safeFilename("png");
    link.click();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function exportPdf() {
  const previousView = canvas.getAttribute("viewBox");
  canvas.setAttribute("viewBox", "0 0 1000 650");
  document.body.classList.add("printing");
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    document.body.classList.remove("printing");
    canvas.setAttribute("viewBox", previousView);
    clearTimeout(printRestoreTimer);
  };
  window.addEventListener("afterprint", restore, { once: true });
  const printRestoreTimer = setTimeout(restore, 60000);
  try {
    window.print();
  } catch (error) {
    restore();
    throw error;
  }
}

function applyAgentInput(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new Error(t("toast.invalidJson"));
  }
  if (parsed?.actions && Array.isArray(parsed.actions)) {
    if (parsed.actions.length > 200) throw new Error(t("toast.tooManyActions"));
    const next = clonePlot();
    for (const action of parsed.actions) {
      if (!action || typeof action !== "object") throw new Error(t("toast.actionObject"));
      if (action.op === "add") {
        if (action.type === "text") {
          if (action.assetId !== undefined) throw new Error(t("errors.textArtwork"));
          const content = action.content ?? t("text.defaultContent");
          const newItem = {
            id: `text-${crypto.randomUUID()}`,
            type: "text",
            assetId: null,
            label: action.label ?? (content.trim().slice(0, 48) || t("text.layerName")),
            content,
            x: action.x,
            y: action.y,
            width: action.width ?? 220,
            height: action.height ?? 88,
            rotation: action.rotation ?? 0,
            fontSize: action.fontSize,
            textColor: action.textColor,
            backgroundColor: action.backgroundColor,
            borderColor: action.borderColor,
            bold: action.bold,
            italic: action.italic,
            strikethrough: action.strikethrough,
            underline: action.underline,
          };
          Object.assign(newItem, clampStagePosition(newItem, newItem.x, newItem.y, next.stage));
          next.items.push(newItem);
          continue;
        }
        if ([
          "content", "fontSize", "textColor", "backgroundColor", "borderColor",
          "bold", "italic", "strikethrough", "underline",
        ].some((key) => action[key] !== undefined)) {
          throw new Error(t("errors.textOnly"));
        }
        const typeFallbackCategory = {
          amp: "egt", mixer: "device", di: "device", piano: "piano", sax: "saxphone",
        }[action.type];
        const asset = action.assetId
          ? assetById.get(action.assetId)
          : assetCatalog.find((candidate) => candidate.type === action.type)
            ?? assetCatalog.find((candidate) => candidate.category === typeFallbackCategory);
        if (!ITEM_TYPES.includes(action.type) || !asset) {
          throw new Error(t("errors.itemType", { type: action.type }));
        }
        if (action.assetId && asset.type !== action.type) {
          throw new Error(t("errors.assetTypeMismatch", { id: action.assetId, type: action.type }));
        }
        const size = fittedSize(asset);
        const newItem = {
          id: `${action.type}-${crypto.randomUUID()}`,
          type: action.type,
          assetId: asset.id,
          label: action.label ?? displayAssetLabel(asset),
          x: action.x,
          y: action.y,
          width: action.width ?? size.width,
          height: action.height ?? size.height,
          rotation: action.rotation ?? 0,
        };
        Object.assign(newItem, clampStagePosition(newItem, newItem.x, newItem.y, next.stage));
        next.items.push(newItem);
      } else if (action.op === "renameStage") {
        next.stage.name = action.name;
      } else if (["move", "update", "delete"].includes(action.op)) {
        const index = next.items.findIndex((item) => item.id === action.id);
        if (index < 0) throw new Error(t("toast.itemNotFound", { id: action.id }));
        if (action.op === "move") {
          Object.assign(next.items[index], { x: action.x, y: action.y });
          Object.assign(next.items[index], clampStagePosition(next.items[index], action.x, action.y, next.stage));
        }
        if (action.op === "update") {
          const textProperties = [
            "content", "fontSize", "textColor", "backgroundColor", "borderColor",
            "bold", "italic", "strikethrough", "underline",
          ];
          if (next.items[index].type !== "text" && textProperties.some((key) => action[key] !== undefined)) {
            throw new Error(t("errors.textOnly"));
          }
          for (const key of [
            "label", "rotation", "width", "height", "content", "fontSize", "textColor",
            "backgroundColor", "borderColor", "bold", "italic", "strikethrough", "underline",
          ]) {
            if (action[key] !== undefined) next.items[index][key] = action[key];
          }
          if (action.assetId !== undefined) {
            const asset = assetById.get(action.assetId);
            if (!asset) throw new Error(t("errors.assetId", { id: action.assetId }));
            if (asset.type !== next.items[index].type && action.assetId !== next.items[index].assetId) {
              throw new Error(t("errors.assetTypeMismatch", { id: action.assetId, type: next.items[index].type }));
            }
            next.items[index].assetId = action.assetId;
          }
          Object.assign(next.items[index], clampStagePosition(
            next.items[index],
            next.items[index].x,
            next.items[index].y,
            next.stage,
          ));
        }
        if (action.op === "delete") {
          const [removed] = next.items.splice(index, 1);
          next.groups = next.groups
            .map((group) => ({ ...group, itemIds: group.itemIds.filter((id) => id !== removed.id) }))
            .filter((group) => group.itemIds.length > 1);
        }
      } else {
        throw new Error(t("toast.unsupportedAction", { op: action.op }));
      }
    }
    const validated = validatePlot(next);
    remember();
    plot = validated;
  } else {
    const imported = fitItemsToStage(validatePlot(parsed));
    remember();
    plot = imported;
  }
  selectedId = null;
  selectedIds = new Set();
  changed();
}

document.querySelector("#undo-button").addEventListener("click", undo);
document.querySelector("#redo-button").addEventListener("click", redo);
document.querySelector("#import-button").addEventListener("click", () => document.querySelector("#file-input").click());
document.querySelector("#file-input").addEventListener("change", async (event) => {
  const [file] = event.target.files ?? [];
  if (!file) return;
  try {
    const imported = fitItemsToStage(validatePlot(JSON.parse(await file.text())));
    remember();
    plot = imported;
    selectedId = null;
    selectedIds = new Set();
    changed();
    showToast(t("toast.imported"));
  } catch (error) {
    showToast(error.message || t("toast.importFailed"));
  } finally {
    event.target.value = "";
  }
});

document.querySelector("#export-button").addEventListener("click", () => document.querySelector("#export-dialog").showModal());
document.querySelectorAll(".export-option").forEach((button) => button.addEventListener("click", async () => {
  const format = button.dataset.export;
  try {
    if (format === "svg") download(safeFilename("svg"), await exportSvgString(), "image/svg+xml;charset=utf-8");
    if (format === "png") await exportPng();
    if (format === "json") download(safeFilename("json"), `${JSON.stringify(plot, null, 2)}\n`, "application/json;charset=utf-8");
    if (format === "pdf") exportPdf();
    document.querySelector("#export-dialog").close();
  } catch (error) {
    showToast(error.message || t("toast.exportFailed"));
  }
}));

document.querySelector("#clear-button").addEventListener("click", () => {
  if (!plot.items.length) return showToast(t("toast.empty"));
  if (!confirm(t("toast.clearConfirm"))) return;
  remember();
  plot.items = [];
  plot.groups = [];
  selectedId = null;
  selectedIds = new Set();
  changed();
});

document.querySelector("#add-text-button").addEventListener("click", () => addTextItem());

document.querySelector("#sample-button").addEventListener("click", () => {
  remember();
  plot = {
    version: 2,
    stage: { name: "Summer Tour · Main Stage", widthMeters: 14, depthMeters: 10 },
    items: [],
  };
  selectedId = null;
  selectedIds = new Set();
  const sample = [
    ["drum-edrums", "Electronic Drum Kit", 500, 165],
    ["keyborad-fantom", "Roland Fantom", 270, 180],
    ["keyborad-keyboardist", "Keyboardist", 270, 290],
    ["egt-eguitarist", "Electric Guitarist", 355, 310],
    ["bass-bassist", "Bass Player", 645, 310],
    ["singer-singer", "Lead Vocalist", 500, 415],
    ["egt-fenderamp", "Fender Guitar Amp", 790, 200],
    ["bass-ampeg", "Ampeg Bass Amp", 210, 200],
    ["monitor-wedge", "Left Wedge Monitor", 335, 490],
    ["monitor-wedge", "Vocal Wedge Monitor", 500, 490],
    ["monitor-wedge", "Right Wedge Monitor", 665, 490],
  ];
  plot.items = sample.map(([assetId, label, x, y], index) => {
    const asset = assetById.get(assetId);
    const size = fittedSize(asset);
    return {
      id: `sample-${index + 1}`,
      type: asset.type,
      assetId,
      label,
      x,
      y,
      ...size,
      rotation: 0,
    };
  });
  plot.items = plot.items.map((item) => ({
    ...item,
    ...clampStagePosition(item, item.x, item.y, plot.stage),
  }));
  changed();
  showToast(t("toast.sampleLoaded"));
});

plotName.addEventListener("change", () => {
  if (!plotName.value.trim()) {
    plotName.value = plot.stage.name;
    return showToast(t("toast.emptyName"));
  }
  remember();
  plot.stage.name = plotName.value.trim();
  changed();
});

for (const [input, key] of [[stageWidth, "widthMeters"], [stageDepth, "depthMeters"]]) {
  input.addEventListener("change", () => {
    const value = Number(input.value);
    if (!Number.isFinite(value) || value < 3 || value > 100) {
      input.value = plot.stage[key];
      return showToast(t("toast.badDimensions"));
    }
    const oldBounds = getStageGeometry(plot.stage);
    remember();
    plot.stage[key] = value;
    const nextBounds = getStageGeometry(plot.stage);
    for (const item of plot.items) {
      const x = nextBounds.left + ((item.x - oldBounds.left) / oldBounds.width) * nextBounds.width;
      const y = nextBounds.top + ((item.y - oldBounds.top) / oldBounds.height) * nextBounds.height;
      Object.assign(item, clampStagePosition(item, x, y, plot.stage));
    }
    changed();
  });
}

document.querySelector("#item-rotation").addEventListener("change", (event) => {
  const value = Number(event.target.value);
  const item = plot.items.find((candidate) => candidate.id === selectedId);
  if (!item) return;
  if (!Number.isInteger(value) || value < 0 || value > 359) {
    event.target.value = item.rotation;
    return showToast(t("toast.badRotation"));
  }
  if (item.rotation === value) return;
  remember();
  item.rotation = value;
  Object.assign(item, clampStagePosition(item, item.x, item.y, plot.stage));
  changed();
});

for (const [inputId, key] of [["item-width", "width"], ["item-height", "height"]]) {
  document.querySelector(`#${inputId}`).addEventListener("change", (event) => {
    const item = plot.items.find((candidate) => candidate.id === selectedId);
    const value = Number(event.target.value);
    if (!item) return;
    if (!Number.isFinite(value) || value < 24 || value > 400) {
      event.target.value = item[key];
      return showToast(t("toast.badItemSize"));
    }
    if (item[key] === value) return;
    remember();
    item[key] = value;
    Object.assign(item, clampStagePosition(item, item.x, item.y, plot.stage));
    changed();
  });
}

let textEditSnapshot = null;
for (const [inputId, key, kind] of [
  ["text-content", "content", "string"],
  ["text-size", "fontSize", "number"],
  ["text-color", "textColor", "string"],
  ["text-background", "backgroundColor", "string"],
  ["text-border", "borderColor", "string"],
  ["text-bold", "bold", "boolean"],
  ["text-italic", "italic", "boolean"],
  ["text-strikethrough", "strikethrough", "boolean"],
  ["text-underline", "underline", "boolean"],
]) {
  const input = document.querySelector(`#${inputId}`);
  input.addEventListener("focus", () => { textEditSnapshot ??= clonePlot(); });
  input.addEventListener("input", (event) => {
    const item = plot.items.find((candidate) => candidate.id === selectedId && candidate.type === "text");
    if (!item) return;
    const value = kind === "boolean" ? event.target.checked
      : kind === "number" ? Number(event.target.value)
        : event.target.value;
    if (kind === "number" && (!Number.isFinite(value) || value < 10 || value > 72)) return;
    if (item[key] === value) return;
    item[key] = value;
    if (key === "content") {
      const group = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
      if (group) group.setAttribute("aria-label", `${value || t("text.layerName")}, ${t("type.text")}`);
      renderLayers();
    }
    const group = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    if (group) refreshItemGeometry(group, item);
    persist();
  });
  input.addEventListener("change", () => {
    if (kind === "number") {
      const item = plot.items.find((candidate) => candidate.id === selectedId && candidate.type === "text");
      const value = Number(input.value);
      if (item && (!Number.isFinite(value) || value < 10 || value > 72)) {
        input.value = item.fontSize;
        textEditSnapshot = null;
        showToast(t("toast.badTextSize"));
        return;
      }
    }
    if (textEditSnapshot && JSON.stringify(textEditSnapshot) !== JSON.stringify(plot)) {
      remember(textEditSnapshot);
      changed();
    }
    textEditSnapshot = null;
  });
}

document.querySelector("#delete-button").addEventListener("click", deleteSelected);
document.querySelector("#delete-selection").addEventListener("click", deleteSelected);
search.addEventListener("input", categoryMarkup);
document.querySelector("#copy-prompt").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(createPromptText());
    showToast(t("toast.clipboard"));
  } catch {
    showToast(t("toast.clipboardError"));
  }
});

gridButton.addEventListener("click", () => {
  gridVisible = !gridVisible;
  try {
    localStorage.setItem(gridStorageKey, String(gridVisible));
  } catch (error) {
    console.warn("无法保存网格显示设置：", error);
  }
  render();
  showToast(t(gridVisible ? "toast.gridOn" : "toast.gridOff"));
});

function duplicateSelected() {
  const selected = plot.items.filter((item) => selectedIds.has(item.id));
  if (!selected.length) return;
  remember();
  const copies = selected.map((item) => {
    const copy = {
      ...item,
      id: `${item.type}-${crypto.randomUUID()}`,
      label: `${item.label} Copy`.slice(0, 48),
    };
    Object.assign(copy, clampStagePosition(copy, item.x + 24, item.y + 24, plot.stage));
    return copy;
  });
  plot.items.push(...copies);
  selectedIds = new Set(copies.map((item) => item.id));
  selectedId = copies.at(-1).id;
  changed();
}

document.querySelector("#duplicate-button").addEventListener("click", duplicateSelected);
document.querySelector("#context-duplicate").addEventListener("click", duplicateSelected);
document.querySelector("#context-delete").addEventListener("click", deleteSelected);
document.querySelector("#context-group").addEventListener("click", groupSelected);
document.querySelector("#context-ungroup").addEventListener("click", ungroupSelected);
document.querySelector("#context-save-group").addEventListener("click", saveSelectedGroup);
document.querySelector("#layer-forward").addEventListener("click", () => changeLayerOrder("forward"));
document.querySelector("#layer-backward").addEventListener("click", () => changeLayerOrder("backward"));
document.querySelector("#layer-bring-front").addEventListener("click", () => changeLayerOrder("front"));
document.querySelector("#layer-send-back").addEventListener("click", () => changeLayerOrder("back"));

const languageSelect = document.querySelector("#language-select");
languageSelect.value = getLanguage();
languageSelect.addEventListener("change", () => {
  setLanguage(languageSelect.value);
  document.documentElement.lang = getLanguage();
  document.title = t("app.title");
  document.querySelector('meta[name="description"]').content = t("app.description");
  localizePage();
  document.querySelector("#save-state span").textContent = t(saveFailed ? "save.failed" : "save.saved");
  categoryMarkup();
  render();
});

document.querySelector("#apply-agent").addEventListener("click", () => {
  try {
    applyAgentInput(document.querySelector("#agent-input").value);
    document.querySelector("#agent-input").value = "";
    showToast(t("toast.agentApplied"));
  } catch (error) {
    showToast(error.message || t("toast.agentInvalid"));
  }
});

function switchPanel(name) {
  const isAgent = name === "agent";
  document.querySelector("#property-panel").hidden = isAgent;
  document.querySelector("#agent-panel").hidden = !isAgent;
  document.querySelectorAll(".inspector-tab").forEach((tab) => {
    const active = tab.dataset.panel === (isAgent ? "agent" : "properties");
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
}

document.querySelectorAll(".inspector-tab").forEach((tab) => tab.addEventListener("click", () => switchPanel(tab.dataset.panel)));

function switchSidebar(panelId) {
  for (const tab of document.querySelectorAll(".sidebar-tab")) {
    const active = tab.dataset.sidebarPanel === panelId;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  document.querySelectorAll(".sidebar-content").forEach((panel) => {
    panel.hidden = panel.id !== panelId;
  });
}

document.querySelectorAll(".sidebar-tab").forEach((tab) => {
  tab.addEventListener("click", () => switchSidebar(tab.dataset.sidebarPanel));
});

document.querySelectorAll(".mobile-tab").forEach((tab) => tab.addEventListener("click", () => {
  const panel = tab.dataset.mobilePanel;
  const isOpen = tab.classList.contains("active");
  closeMobilePanels();
  if (panel === "stage" || (isOpen && panel !== "stage")) return;
  tab.classList.add("active");
  if (panel === "library") libraryPanel.classList.add("mobile-open");
  if (panel === "inspector") {
    inspectorPanel.classList.add("mobile-open");
    switchPanel("properties");
  }
}));

function closeMobilePanels() {
  libraryPanel.classList.remove("mobile-open");
  inspectorPanel.classList.remove("mobile-open");
  document.querySelectorAll(".mobile-tab").forEach((item) => item.classList.remove("active"));
  document.querySelector('.mobile-tab[data-mobile-panel="stage"]').classList.add("active");
}

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isTyping = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  const editorHasFocus = canvas.contains(document.activeElement)
    || canvas.matches(":hover")
    || document.querySelector("#selection-toolbar").contains(document.activeElement);
  if (!isTyping && event.code === "Space" && editorHasFocus) {
    spaceDown = true;
    event.preventDefault();
  }
  if (isTyping) return;
  if (document.querySelector("#export-dialog").open) return;
  if (!isTyping && event.key === "/") {
    event.preventDefault();
    search.focus();
  }
  if (editorHasFocus && (event.key === "Delete" || event.key === "Backspace")) {
    event.preventDefault();
    deleteSelected();
  }
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
    event.preventDefault();
    duplicateSelected();
  }
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "g" && selectedIds.size > 1) {
    event.preventDefault();
    if (event.shiftKey) ungroupSelected();
    else groupSelected();
  }
  const layerShortcut = event.code === "BracketLeft" || event.key === "[" || event.key === "{"
    ? "back"
    : event.code === "BracketRight" || event.key === "]" || event.key === "}"
      ? "forward"
      : null;
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && layerShortcut && selectedIds.size) {
    event.preventDefault();
    const direction = layerShortcut === "forward"
      ? event.shiftKey ? "front" : "forward"
      : event.shiftKey ? "back" : "backward";
    changeLayerOrder(direction);
  }
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && event.key === "0") {
    event.preventDefault();
    resetView();
  }
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && (event.key === "+" || event.key === "=")) {
    event.preventDefault();
    setZoom(zoom * 1.2);
  }
  if (editorHasFocus && (event.ctrlKey || event.metaKey) && event.key === "-") {
    event.preventDefault();
    setZoom(zoom / 1.2);
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  }
  if (event.key === "Escape" && !document.querySelector("#export-dialog").open) {
    selectItem(null);
  }
  if (canvas.contains(document.activeElement) && selectedIds.size && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    const delta = event.shiftKey ? 10 : 1;
    const deltaX = event.key === "ArrowLeft" ? -delta : event.key === "ArrowRight" ? delta : 0;
    const deltaY = event.key === "ArrowUp" ? -delta : event.key === "ArrowDown" ? delta : 0;
    const affected = plot.items.filter((item) => selectedIds.has(item.id));
    if (!event.repeat) remember();
    for (const item of affected) {
      Object.assign(item, clampStagePosition(item, item.x + deltaX, item.y + deltaY, plot.stage));
    }
    persist();
    render();
    canvas.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.focus({ preventScroll: true });
  }
});

document.addEventListener("keyup", (event) => {
  if (event.code === "Space") spaceDown = false;
});
window.addEventListener("blur", () => {
  spaceDown = false;
  activePointers.clear();
  pinchGesture = null;
  cancelDrag();
});

document.documentElement.lang = getLanguage();
document.title = t("app.title");
document.querySelector('meta[name="description"]').content = t("app.description");
localizePage();
categoryMarkup();
render();
