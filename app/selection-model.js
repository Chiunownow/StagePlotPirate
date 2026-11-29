export function selectItemsInBox(items, bounds, selectedIds = [], additive = false) {
  const left = Math.min(bounds.x1, bounds.x2);
  const right = Math.max(bounds.x1, bounds.x2);
  const top = Math.min(bounds.y1, bounds.y2);
  const bottom = Math.max(bounds.y1, bounds.y2);
  const selected = new Set(additive ? selectedIds : []);

  for (const item of items) {
    const radians = (item.rotation ?? 0) * Math.PI / 180;
    const halfWidth = (item.width ?? 0) / 2;
    const halfHeight = (item.height ?? 0) / 2;
    const extentX = Math.abs(Math.cos(radians)) * halfWidth + Math.abs(Math.sin(radians)) * halfHeight;
    const extentY = Math.abs(Math.sin(radians)) * halfWidth + Math.abs(Math.cos(radians)) * halfHeight;
    if (
      item.x + extentX >= left &&
      item.x - extentX <= right &&
      item.y + extentY >= top &&
      item.y - extentY <= bottom
    ) {
      selected.add(item.id);
    }
  }

  return selected;
}
