import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createEmptyPlot, ITEM_TYPES, validatePlot } from "../app/plot-model.js";
import catalog from "../app/assets.json" with { type: "json" };
import { selectItemsInBox } from "../app/selection-model.js";
import {
  clampStagePosition,
  constrainGroupDelta,
  getGroupBounds,
  getStageGeometry,
  resizeGroupItems,
  resizeItemFromHandle,
  rotateGroupItems,
} from "../app/editor-geometry.js";

test("Agent schema advertises every supported equipment type", async () => {
  const contents = await readFile(new URL("../app/agent-schema.json", import.meta.url), "utf8");
  const schema = JSON.parse(contents);

  assert.deepEqual(schema.$defs.item.properties.type.enum, ITEM_TYPES);
  assert.ok(schema.$defs.item.properties.type.enum.includes("text"));
  assert.ok(schema.$defs.item.properties.content);
  assert.ok(schema.$defs.item.properties.textColor);
  assert.ok(schema.$defs.item.properties.underline);
  assert.ok(schema.$defs.group.properties.itemIds);
  assert.ok(schema.$defs.plot.properties.groups);
  assert.ok(catalog.every((asset) => ITEM_TYPES.includes(asset.type)));
});

test("box-selects intersecting item bounds regardless of drag direction and preserves additive selection", () => {
  const items = [
    { id: "inside", x: 120, y: 180, width: 20, height: 20 },
    { id: "edge", x: 215, y: 245, width: 40, height: 30, rotation: 30 },
    { id: "outside", x: 280, y: 300, width: 20, height: 20 },
  ];

  assert.deepEqual(
    [...selectItemsInBox(items, { x1: 200, y1: 240, x2: 100, y2: 150 })],
    ["inside", "edge"],
  );
  assert.deepEqual(
    [...selectItemsInBox(items, { x1: 260, y1: 280, x2: 300, y2: 320 }, ["previous"], true)],
    ["previous", "outside"],
  );
});

test("stage dimensions control its geometry and object movement bounds", () => {
  const narrowStage = getStageGeometry({ widthMeters: 12, depthMeters: 4 });
  assert.equal(narrowStage.width, 912);
  assert.equal(narrowStage.height, 304);

  const stage = { widthMeters: 18, depthMeters: 10 };
  const rotated = { x: 500, y: 300, width: 40, height: 20, rotation: 45 };
  const clamped = clampStagePosition(rotated, -100, 1000, stage);
  assert.ok(clamped.x > 44);
  assert.ok(clamped.y < 585);

  const items = [
    { x: 900, y: 300, width: 40, height: 20, rotation: 0 },
    { x: 800, y: 350, width: 60, height: 30, rotation: 25 },
  ];
  assert.deepEqual(constrainGroupDelta(items, 100, -500, stage), { x: 35, y: -211 });
});

test("resizing starts without a jump and keeps the opposite corner anchored", () => {
  const item = { x: 500, y: 300, width: 80, height: 50, rotation: 0 };
  assert.deepEqual(
    resizeItemFromHandle(item, "se", { x: 43, y: 28 }, { x: 43, y: 28 }),
    { x: 500, y: 300, width: 80, height: 50 },
  );
  const resized = resizeItemFromHandle(item, "se", { x: 43, y: 28 }, { x: 53, y: 38 });
  assert.equal(resized.width, 90);
  assert.equal(resized.height, 60);
  assert.equal(resized.x - resized.width / 2, 460);
  assert.equal(resized.y - resized.height / 2, 275);
});

test("resizes and rotates a multi-item selection around shared bounds", () => {
  const items = [
    { id: "a", x: 470, y: 290, width: 40, height: 24, rotation: 0 },
    { id: "b", x: 530, y: 290, width: 60, height: 30, rotation: 0 },
  ];
  const bounds = getGroupBounds(items);
  const resized = resizeGroupItems(items, "se", {
    x: bounds.left + bounds.width * 1.5,
    y: bounds.top + bounds.height * 1.5,
  });
  assert.equal(resized[0].width, 60);
  assert.equal(resized[1].height, 45);
  assert.ok(Math.abs(resized[0].x - (bounds.left + (items[0].x - bounds.left) * 1.5)) <= 1);

  const rotated = rotateGroupItems(items, { x: bounds.centerX, y: bounds.centerY }, 90);
  assert.ok(Math.abs(rotated[0].x - bounds.centerX) <= 1);
  assert.equal(rotated[0].rotation, 90);
  assert.equal(rotated[1].rotation, 90);
});

test("provides a large, orientation-deduplicated catalog of vector artwork", async () => {
  assert.ok(catalog.length > 300);
  const assetIds = new Set(catalog.map((asset) => asset.id));
  assert.equal(assetIds.size, catalog.length);
  assert.ok(catalog.some((asset) => asset.category === "egt" && asset.label === "Fender Guitar Amp"));
  assert.ok(catalog.some((asset) => asset.category === "egt" && asset.label === "Marshall 4x12 Cabinet"));
  assert.ok(catalog.some((asset) => asset.category === "agt" && asset.label === "Acoustic Guitar"));
  assert.equal(catalog.find((asset) => asset.id === "egt-electricguitar").type, "guitar");
  assert.equal(catalog.find((asset) => asset.id === "egt-fenderamp").type, "amp");
  assert.equal(catalog.find((asset) => asset.id === "bass-ampeg").type, "amp");
  assert.ok(catalog.every((asset) => !/[\u3400-\u9fff]/.test(asset.label)));
  assert.ok(catalog.find((asset) => asset.id === "egt-electricguitar").searchTerms.includes("电吉他"));
  assert.ok(catalog.find((asset) => asset.id === "mic-wired-mic").searchTerms.includes("话筒"));
  for (const { src: path } of catalog) {
    assert.match(path, /^app\/artwork\/[\w-]+\.svg$/);
    const artwork = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    assert.match(artwork, /<svg\b/);
    assert.match(artwork, /<path\b/);
    assert.doesNotMatch(artwork, /<image\b/);
  }
});

test("Agent add/update actions expose asset identity and item sizing", async () => {
  const contents = await readFile(new URL("../app/agent-schema.json", import.meta.url), "utf8");
  const schema = JSON.parse(contents);
  const addAction = schema.$defs.actionBatch.properties.actions.items.oneOf[0].properties;
  const updateAction = schema.$defs.actionBatch.properties.actions.items.oneOf[2].properties;

  assert.ok(addAction.assetId);
  assert.ok(addAction.width);
  assert.ok(addAction.height);
  assert.ok(updateAction.assetId);
  assert.ok(updateAction.width);
  assert.ok(updateAction.height);
  assert.ok(addAction.content);
  assert.ok(addAction.backgroundColor);
  assert.ok(addAction.underline);
  assert.ok(updateAction.textColor);
  assert.ok(updateAction.strikethrough);
});

test("creates a valid empty project with a stage", () => {
  assert.deepEqual(validatePlot(createEmptyPlot()), createEmptyPlot());
});

test("validates saved project groups and migrates Chinese equipment names to English", () => {
  const plot = createEmptyPlot();
  plot.items.push(
    { id: "guitar", type: "guitar", assetId: "egt-electricguitar", label: "电吉他", x: 450, y: 300 },
    { id: "amp", type: "amp", assetId: "egt-fenderamp", label: "芬达音箱", x: 550, y: 300 },
  );
  plot.groups.push({ id: "group-1", name: "Guitar Rig", itemIds: ["guitar", "amp"] });

  const validated = validatePlot(plot);
  assert.equal(validated.items[0].label, "Electric Guitar");
  assert.equal(validated.items[1].label, "Fender Guitar Amp");
  assert.deepEqual(validated.groups, plot.groups);

  plot.groups[0].itemIds = ["guitar", "missing"];
  assert.throws(() => validatePlot(plot), /组合引用的对象不存在/);
  plot.groups[0].itemIds = ["guitar", "amp"];
  plot.groups[0].name = "吉他组合";
  assert.throws(() => validatePlot(plot), /组合名称必须为英文/);
  plot.groups[0].name = "Guitar Rig";
  plot.groups.push({ id: "group-2", name: "Second Rig", itemIds: ["guitar", "amp"] });
  assert.throws(() => validatePlot(plot), /对象不能同时属于多个组合/);
});

test("migrates version-one stage coordinates and removes legacy color tags", () => {
  const legacy = createEmptyPlot();
  legacy.version = 1;
  legacy.items.push({
    id: "amp-legacy",
    type: "amp",
    assetId: "egt-fenderamp",
    label: "Fender amp",
    x: 700,
    y: 300,
    color: "#eb7758",
  });

  const migrated = validatePlot(legacy);
  assert.equal(migrated.version, 2);
  assert.ok(Math.abs(migrated.items[0].x - 667) < 1);
  assert.equal(migrated.items[0].y, 300);
  assert.equal("color" in migrated.items[0], false);
});

test("preserves equipment layer names while dropping obsolete color tags", () => {
  const plot = createEmptyPlot();
  plot.items.push({ id: "mic-1", type: "mic", label: "  Main vocal  ", x: 500, y: 420, color: "#eb7758" });

  assert.deepEqual(validatePlot(plot).items[0], {
    id: "mic-1",
    type: "mic",
    assetId: null,
    label: "Main vocal",
    x: 500,
    y: 420,
    width: 76,
    height: 66,
    rotation: 0,
  });
});

test("normalizes and validates formatted text objects", () => {
  const plot = createEmptyPlot();
  plot.items.push({
    id: "text-1",
    type: "text",
    label: "Stage note",
    content: "Monitor 1",
    x: 500,
    y: 300,
  });
  assert.deepEqual(validatePlot(plot).items[0], {
    id: "text-1",
    type: "text",
    assetId: null,
    label: "Stage note",
    x: 500,
    y: 300,
    width: 76,
    height: 66,
    rotation: 0,
    content: "Monitor 1",
    fontSize: 18,
    textColor: "#29372e",
    backgroundColor: "#ffffff",
    borderColor: "#aab4ac",
    bold: false,
    italic: false,
    strikethrough: false,
    underline: false,
  });

  plot.items[0].fontSize = 73;
  assert.throws(() => validatePlot(plot), /字号必须介于/);
  plot.items[0].fontSize = 18;
  plot.items[0].textColor = "red";
  assert.throws(() => validatePlot(plot), /颜色必须是六位/);
});

test("validates artwork IDs and custom item dimensions", () => {
  const plot = createEmptyPlot();
  plot.items.push({
    id: "guitar-1",
    type: "guitar",
    assetId: "egt-electricguitar",
    label: "Electric guitar",
    x: 500,
    y: 300,
    width: 120,
    height: 70,
  });
  assert.equal(validatePlot(plot).items[0].assetId, "egt-electricguitar");
  assert.equal(validatePlot(plot).items[0].width, 120);
  assert.equal(validatePlot(plot).items[0].height, 70);

  plot.items[0].assetId = "missing-artwork";
  assert.throws(() => validatePlot(plot), /图例编号无效/);
  plot.items[0].assetId = "egt-electricguitar";
  plot.items[0].width = 23;
  assert.throws(() => validatePlot(plot), /尺寸必须介于/);
});

test("rejects unknown asset types and out-of-stage positions", () => {
  const plot = createEmptyPlot();
  plot.items.push({ id: "unknown-1", type: "spotlight", label: "Light", x: 500, y: 200 });
  assert.throws(() => validatePlot(plot), /不支持的设备类型/);

  plot.items[0].type = "mic";
  plot.items[0].x = 1001;
  assert.throws(() => validatePlot(plot), /超出舞台范围/);
});

test("rejects invalid measurements and duplicate IDs", () => {
  const plot = createEmptyPlot();
  plot.stage.widthMeters = 2;
  assert.throws(() => validatePlot(plot), /宽度和深度/);

  plot.stage.widthMeters = 12;
  plot.items.push(
    { id: "same", type: "mic", label: "Vocal", x: 500, y: 200 },
    { id: "same", type: "di", label: "DI", x: 540, y: 200 },
  );
  assert.throws(() => validatePlot(plot), /ID 重复/);

  plot.items.pop();
});
