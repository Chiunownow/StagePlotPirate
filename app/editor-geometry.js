const stageBounds = { left: 44, right: 956, top: 79, bottom: 585 };

export function getStageGeometry(stage) {
  const scale = Math.min(
    (stageBounds.right - stageBounds.left) / stage.widthMeters,
    (stageBounds.bottom - stageBounds.top) / stage.depthMeters,
  );
  const width = stage.widthMeters * scale;
  const height = stage.depthMeters * scale;
  const centerX = (stageBounds.left + stageBounds.right) / 2;
  const centerY = (stageBounds.top + stageBounds.bottom) / 2;
  return {
    left: centerX - width / 2,
    right: centerX + width / 2,
    top: centerY - height / 2,
    bottom: centerY + height / 2,
    width,
    height,
    scale,
  };
}

export function itemExtents(item) {
  const radians = item.rotation * Math.PI / 180;
  const halfWidth = item.width / 2;
  const halfHeight = item.height / 2;
  return {
    x: Math.abs(Math.cos(radians)) * halfWidth + Math.abs(Math.sin(radians)) * halfHeight,
    y: Math.abs(Math.sin(radians)) * halfWidth + Math.abs(Math.cos(radians)) * halfHeight,
  };
}

export function clampStagePosition(item, x, y, stage = { widthMeters: 12, depthMeters: 8 }) {
  const extents = itemExtents(item);
  const bounds = getStageGeometry(stage);
  const minX = bounds.left + extents.x;
  const maxX = bounds.right - extents.x;
  const minY = bounds.top + extents.y;
  const maxY = bounds.bottom - extents.y;
  return {
    x: clampInteger(x, minX, maxX, (bounds.left + bounds.right) / 2),
    y: clampInteger(y, minY, maxY, (bounds.top + bounds.bottom) / 2),
  };
}

export function constrainGroupDelta(items, deltaX, deltaY, stage = { widthMeters: 12, depthMeters: 8 }) {
  const bounds = getStageGeometry(stage);
  let minX = -Infinity;
  let maxX = Infinity;
  let minY = -Infinity;
  let maxY = Infinity;
  for (const item of items) {
    const extents = itemExtents(item);
    minX = Math.max(minX, bounds.left + extents.x - item.x);
    maxX = Math.min(maxX, bounds.right - extents.x - item.x);
    minY = Math.max(minY, bounds.top + extents.y - item.y);
    maxY = Math.min(maxY, bounds.bottom - extents.y - item.y);
  }
  return {
    x: clampInteger(deltaX, minX, maxX, 0),
    y: clampInteger(deltaY, minY, maxY, 0),
  };
}

export function getGroupBounds(items) {
  if (!items.length) return null;
  const bounds = items.reduce((result, item) => {
    const extents = itemExtents(item);
    result.left = Math.min(result.left, item.x - extents.x);
    result.right = Math.max(result.right, item.x + extents.x);
    result.top = Math.min(result.top, item.y - extents.y);
    result.bottom = Math.max(result.bottom, item.y + extents.y);
    return result;
  }, { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
  return {
    ...bounds,
    width: bounds.right - bounds.left,
    height: bounds.bottom - bounds.top,
    centerX: (bounds.left + bounds.right) / 2,
    centerY: (bounds.top + bounds.bottom) / 2,
  };
}

export function resizeGroupItems(items, handle, current, stage = { widthMeters: 12, depthMeters: 8 }) {
  const bounds = getGroupBounds(items);
  if (!bounds) return [];
  const anchorX = handle.includes("w") ? bounds.right : bounds.left;
  const anchorY = handle.includes("n") ? bounds.bottom : bounds.top;
  const requestedScaleX = Math.max(1, (current.x - anchorX) * (handle.includes("w") ? -1 : 1)) / bounds.width;
  const requestedScaleY = Math.max(1, (current.y - anchorY) * (handle.includes("n") ? -1 : 1)) / bounds.height;
  const scaleX = clampScale(requestedScaleX, items, "width");
  const scaleY = clampScale(requestedScaleY, items, "height");
  return items.map((item) => {
    const width = Math.max(24, Math.min(400, Math.round(item.width * scaleX)));
    const height = Math.max(24, Math.min(400, Math.round(item.height * scaleY)));
    const x = anchorX + (item.x - anchorX) * scaleX;
    const y = anchorY + (item.y - anchorY) * scaleY;
    return {
      ...item,
      ...clampStagePosition({ ...item, width, height }, x, y, stage),
      width,
      height,
    };
  });
}

export function rotateGroupItems(items, center, deltaDegrees, stage = { widthMeters: 12, depthMeters: 8 }) {
  const radians = deltaDegrees * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return items.map((item) => {
    const offsetX = item.x - center.x;
    const offsetY = item.y - center.y;
    const rotation = (item.rotation + Math.round(deltaDegrees) + 360) % 360;
    const x = center.x + offsetX * cosine - offsetY * sine;
    const y = center.y + offsetX * sine + offsetY * cosine;
    return {
      ...item,
      ...clampStagePosition({ ...item, rotation }, x, y, stage),
      rotation,
    };
  });
}

export function resizeItemFromHandle(item, handle, start, current, stage = { widthMeters: 12, depthMeters: 8 }) {
  const signX = handle.includes("e") ? 1 : -1;
  const signY = handle.includes("s") ? 1 : -1;
  const width = Math.max(24, Math.min(400, Math.round(item.width + signX * (current.x - start.x))));
  const height = Math.max(24, Math.min(400, Math.round(item.height + signY * (current.y - start.y))));
  const offsetX = -signX * item.width / 2 + signX * width / 2;
  const offsetY = -signY * item.height / 2 + signY * height / 2;
  const radians = item.rotation * Math.PI / 180;
  const position = clampStagePosition(
    { ...item, width, height },
    item.x + offsetX * Math.cos(radians) - offsetY * Math.sin(radians),
    item.y + offsetX * Math.sin(radians) + offsetY * Math.cos(radians),
    stage,
  );
  return { ...position, width, height };
}

function clampScale(scale, items, property) {
  const minimum = Math.max(...items.map((item) => 24 / item[property]));
  const maximum = Math.min(...items.map((item) => 400 / item[property]));
  return Math.max(minimum, Math.min(maximum, scale));
}

function clampInteger(value, minimum, maximum, fallback) {
  const lower = Math.ceil(minimum);
  const upper = Math.floor(maximum);
  return lower <= upper
    ? Math.max(lower, Math.min(upper, Math.round(value)))
    : fallback;
}
