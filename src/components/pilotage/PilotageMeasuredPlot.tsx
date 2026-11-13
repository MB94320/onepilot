'use client';

import {Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactNode} from 'react';

export function pilotagePlotSize(width: number, height: number) {
  const measuredWidth = Math.floor(width);
  const measuredHeight = Math.floor(height);
  return Number.isFinite(measuredWidth) && Number.isFinite(measuredHeight) && measuredWidth > 0 && measuredHeight > 0
    ? {width: measuredWidth, height: measuredHeight} : null;
}

/** Recharts' responsive wrapper initially uses -1 dimensions. The frame is
 * already sized by Golden, so mount the chart only after measuring that frame. */
export function PilotageMeasuredPlot({children}: {children: ReactNode}) {
  const frame = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<ReturnType<typeof pilotagePlotSize>>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => {
      const {width, height} = element.getBoundingClientRect();
      const next = pilotagePlotSize(width, height);
      setSize(previous => previous?.width === next?.width && previous?.height === next?.height ? previous : next);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    measure();
    return () => resize.disconnect();
  }, []);
  return <div ref={frame} data-pilotage-plot={size ? 'ready' : 'measuring'} className="h-full min-h-0 w-full min-w-0">
    {size && Children.map(children, chart => isValidElement<{width?: number; height?: number}>(chart) ? cloneElement(chart, size) : null)}
  </div>;
}
