import { translate } from "./i18n.js";
import { getStageGeometry } from "./editor-geometry.js";
import catalog from "./assets.json" with { type: "json" };

export const ITEM_TYPES = [
  "drums", "guitar", "bass", "keyboard", "vocals", "mic", "monitor",
  "amp", "speaker", "mixer", "di", "piano", "sax", "percussion",
  "stand", "table", "riser", "performer", "audio", "dj", "stage",
  "connector", "pedal", "power", "seat", "strings", "wind", "instrument", "text",
];

const assetIds = new Set(catalog.map((asset) => asset.id));
const TEXT_DEFAULTS = {
  fontSize: 18,
  textColor: "#29372e",
  backgroundColor: "#ffffff",
  borderColor: "#aab4ac",
  bold: false,
  italic: false,
  strikethrough: false,
  underline: false,
};

export function createEmptyPlot() {
  return {
    version: 2,
    stage: { name: "Summer Tour · Main Stage", widthMeters: 12, depthMeters: 8 },
    items: [],
    groups: [],
  };
}

export function validatePlot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(translate("errors.projectObject"));
  }
  if (!value.stage || typeof value.stage !== "object" || Array.isArray(value.stage)) {
    throw new Error(translate("errors.stageMissing"));
  }
  if (!Array.isArray(value.items)) throw new Error(translate("errors.itemsArray"));
  const sourceVersion = value.version ?? 1;
  if (![1, 2].includes(sourceVersion)) throw new Error(translate("errors.projectVersion"));

  const stage = value.stage;
  const name = typeof stage.name === "string" ? stage.name.trim() : "";
  if (!name || name.length > 60) throw new Error(translate("errors.stageName"));
  const widthMeters = finiteNumber(stage.widthMeters, translate("stage.width"));
  const depthMeters = finiteNumber(stage.depthMeters, translate("stage.depth"));
  if (widthMeters < 3 || widthMeters > 100 || depthMeters < 3 || depthMeters > 100) {
    throw new Error(translate("errors.stageDimensions"));
  }

  const ids = new Set();
  const assetById = new Map(catalog.map((asset) => [asset.id, asset]));
  const currentBounds = getStageGeometry({ widthMeters, depthMeters });
  const items = value.items.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(translate("errors.itemObject", { index: index + 1 }));
    }
    if (typeof item.id !== "string" || !item.id.trim() || item.id.length > 100) {
      throw new Error(translate("errors.itemId", { index: index + 1 }));
    }
    if (ids.has(item.id)) throw new Error(translate("errors.duplicateId", { id: item.id }));
    ids.add(item.id);
    if (!ITEM_TYPES.includes(item.type)) throw new Error(translate("errors.itemType", { type: item.type }));
    if (typeof item.label !== "string" || !item.label.trim() || item.label.length > 48) {
      throw new Error(translate("errors.itemLabel", { index: index + 1 }));
    }
    const storedX = finiteNumber(item.x, `x${index + 1}`);
    const storedY = finiteNumber(item.y, `y${index + 1}`);
    if (storedX < 0 || storedX > 1000 || storedY < 0 || storedY > 650) {
      throw new Error(translate("errors.itemPosition", { index: index + 1 }));
    }
    const x = sourceVersion === 1
      ? currentBounds.left + ((storedX - 44) / 912) * currentBounds.width
      : storedX;
    const y = sourceVersion === 1
      ? currentBounds.top + ((storedY - 79) / 506) * currentBounds.height
      : storedY;
    const rotation = item.rotation === undefined ? 0 : finiteNumber(item.rotation, translate("inspector.rotation"));
    if (!Number.isInteger(rotation) || rotation < 0 || rotation > 359) {
      throw new Error(translate("errors.rotation"));
    }
    const assetId = item.assetId === undefined ? null : item.assetId;
    if (assetId !== null && (typeof assetId !== "string" || !assetIds.has(assetId))) {
      throw new Error(translate("errors.assetId", { id: String(assetId) }));
    }
    const width = item.width === undefined ? 76 : finiteNumber(item.width, "width");
    const height = item.height === undefined ? 66 : finiteNumber(item.height, "height");
    if (width < 24 || width > 400 || height < 24 || height > 400) {
      throw new Error(translate("errors.itemSize"));
    }
    let label = typeof item.label === "string" && item.label.trim()
      ? item.label.trim()
      : "";
    if (!label || label.length > 48) {
      throw new Error(translate("errors.itemLabel", { index: index + 1 }));
    }
    const asset = assetId ? assetById.get(assetId) : null;
    if (/[\u3400-\u9fff]/.test(label)) {
      label = asset?.label ?? (item.type === "text"
        ? "Text Box"
        : item.type.replace(/(^|-)([a-z])/g, (_, separator, letter) => `${separator ? " " : ""}${letter.toUpperCase()}`));
    }
    const normalized = {
      id: item.id,
      type: item.type,
      assetId,
      label,
      x,
      y,
      width,
      height,
      rotation,
    };
    if (item.type === "text") {
      const content = item.content === undefined ? "Text" : item.content;
      if (typeof content !== "string" || content.length > 1000) {
        throw new Error(translate("errors.textContent"));
      }
      const fontSize = item.fontSize === undefined ? TEXT_DEFAULTS.fontSize : finiteNumber(item.fontSize, translate("text.size"));
      if (fontSize < 10 || fontSize > 72) throw new Error(translate("errors.textSize"));
      normalized.content = content;
      normalized.fontSize = fontSize;
      for (const key of ["textColor", "backgroundColor", "borderColor"]) {
        const color = item[key] ?? TEXT_DEFAULTS[key];
        if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color)) {
          throw new Error(translate("errors.textColor"));
        }
        normalized[key] = color.toLowerCase();
      }
      for (const key of ["bold", "italic", "strikethrough", "underline"]) {
        const flag = item[key] ?? TEXT_DEFAULTS[key];
        if (typeof flag !== "boolean") throw new Error(translate("errors.textStyle"));
        normalized[key] = flag;
      }
    }
    return normalized;
  });

  const groups = value.groups ?? [];
  if (!Array.isArray(groups)) throw new Error(translate("errors.groupsArray"));
  const groupIds = new Set();
  const groupedItems = new Set();
  const normalizedGroups = groups.map((group, index) => {
    if (!group || typeof group !== "object" || Array.isArray(group)) {
      throw new Error(translate("errors.groupObject", { index: index + 1 }));
    }
    if (typeof group.id !== "string" || !group.id.trim() || group.id.length > 100) {
      throw new Error(translate("errors.groupId", { index: index + 1 }));
    }
    if (groupIds.has(group.id)) throw new Error(translate("errors.duplicateGroupId", { id: group.id }));
    groupIds.add(group.id);
    if (typeof group.name !== "string" || !group.name.trim() || group.name.length > 48 || /[\u3400-\u9fff]/.test(group.name)) {
      throw new Error(translate("errors.groupName", { index: index + 1 }));
    }
    if (!Array.isArray(group.itemIds) || group.itemIds.length < 2) {
      throw new Error(translate("errors.groupItems", { index: index + 1 }));
    }
    const itemIds = group.itemIds.map((id) => {
      if (typeof id !== "string" || !ids.has(id)) {
        throw new Error(translate("errors.groupItemMissing", { id: String(id) }));
      }
      if (groupedItems.has(id)) throw new Error(translate("errors.itemGroupedTwice", { id }));
      groupedItems.add(id);
      return id;
    });
    if (new Set(itemIds).size !== itemIds.length) {
      throw new Error(translate("errors.groupItems", { index: index + 1 }));
    }
    return { id: group.id, name: group.name.trim(), itemIds };
  });

  return {
    version: 2,
    stage: { name, widthMeters, depthMeters },
    items,
    groups: normalizedGroups,
  };
}

function finiteNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(translate("errors.measurement", { label }));
  }
  return value;
}
