/** Shared quantitative indigo scale. Unknown and measured zero are separate states. */
export function p6QuantitativeScale(values: readonly (number | null)[], {counts = false}: {counts?: boolean} = {}) {
  const available = values.filter((value): value is number => value !== null && Number.isFinite(value));
  const min = Math.min(0,...available), max = Math.max(0,...available);
  const noData = "#cbd5e1", zero = "#ffffff";
  const color = (value: number | null) => {
    if (value === null || !Number.isFinite(value)) return noData;
    if (value === 0) return zero;
    const ratio = max === min ? 1 : Math.max(0,Math.min(1,(value - min) / (max - min)));
    const from = [224,231,255], to = [67,56,202];
    return `rgb(${from.map((start,index) => Math.round(start + (to[index] - start) * ratio)).join(", ")})`;
  };
  const groups = counts && min === 0 && Number.isSafeInteger(max) ? Math.min(4,max) : null;
  const bands = groups !== null ? Array.from({length: groups}, (_, index) => {
    const from = Math.floor(max * index / groups) + 1, to = Math.floor(max * (index + 1) / groups);
    return {min:from,max:to,color:color((from+to)/2)};
  }) : min === max ? [] : Array.from({length: 4}, (_,index) => ({min: min + (max - min) * index / 4,max: min + (max - min) * (index + 1) / 4,color: color(min + (max - min) * (index + 0.5) / 4)}));
  const displayColor = (value:number|null) => {
    if (groups !== null && value !== null && value > 0) return bands.find(band=>value>=band.min&&value<=band.max)?.color ?? color(value);
    return color(value);
  };
  return {min,max,color:displayColor,bands,noData,zero,availableCount: available.length};
}
