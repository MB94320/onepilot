/** Fit actual boundary coordinates; never infer business values from geography. */
export function p6RegionViewport(geometries: readonly unknown[]) {
  const points: [number, number][] = [];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      if (Number.isFinite(value[0]) && Number.isFinite(value[1])) points.push([value[0], value[1]]);
    } else value.forEach(visit);
  };
  for (const geometry of geometries) {
    if (geometry && typeof geometry === "object" && "coordinates" in geometry) visit(geometry.coordinates);
  }
  if (!points.length) return null;
  const longitudes = [...new Set(points.map(point => (point[0] + 360) % 360))].sort((a, b) => a - b);
  let gap = -1, start = longitudes[0];
  for (let i = 0; i < longitudes.length; i++) {
    const next = longitudes[(i + 1) % longitudes.length] + (i === longitudes.length - 1 ? 360 : 0);
    if (next - longitudes[i] > gap) { gap = next - longitudes[i]; start = next % 360; }
  }
  const width = Math.max(0.1, 360 - gap);
  const south = points.reduce((minimum, point) => Math.min(minimum, point[1]), Infinity);
  const north = points.reduce((maximum, point) => Math.max(maximum, point[1]), -Infinity);
  const center = [((start + width / 2 + 180) % 360) - 180, (south + north) / 2] as const;
  // The world map uses an 800×440 viewBox and scale 150, with room for borders.
  const zoom = Math.max(1, Math.min(28, 640 / (2.62 * width), 380 / (2.62 * Math.max(0.1, north - south))));
  return { center, zoom };
}
