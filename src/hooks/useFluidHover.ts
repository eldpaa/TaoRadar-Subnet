import {
  type Dispatch,
  type MouseEvent,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export interface ItemRect {
  height: number;
  left: number;
  top: number;
  width: number;
}

export interface UseFluidHoverOptions {
  axis?: "x" | "y";
}

export interface UseFluidHoverReturn {
  activeIndex: number | null;
  handlers: {
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onMouseMove: (e: MouseEvent) => void;
  };
  isMeasured: boolean;
  itemRects: ItemRect[];
  registerItem: (index: number, element: HTMLElement | null) => void;
  sessionRef: RefObject<number>;
  setActiveIndex: Dispatch<SetStateAction<number | null>>;
}

function pickNearest(
  axis: "x" | "y",
  point: { x: number; y: number },
  rects: readonly (ItemRect | undefined)[],
  containerRect: DOMRect,
  scroll: { x: number; y: number },
): number | null {
  let closestIndex: number | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  let containingIndex: number | null = null;

  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!r) continue;
    const horizontal = axis === "x";
    const mousePos = horizontal ? point.x : point.y;
    const itemStart =
      (horizontal ? containerRect.left : containerRect.top) +
      ((horizontal ? r.left : r.top) - (horizontal ? scroll.x : scroll.y));
    const itemSize = horizontal ? r.width : r.height;

    if (mousePos >= itemStart && mousePos <= itemStart + itemSize) {
      containingIndex = i;
    }
    const distance = Math.abs(mousePos - (itemStart + itemSize / 2));
    if (distance < closestDistance) {
      closestDistance = distance;
      closestIndex = i;
    }
  }

  return containingIndex ?? closestIndex;
}

export function useFluidHover(
  containerRef: RefObject<HTMLElement | null>,
  options: UseFluidHoverOptions = {},
): UseFluidHoverReturn {
  const { axis = "y" } = options;
  const itemsRef = useRef(new Map<number, HTMLElement>());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [itemRects, setItemRects] = useState<ItemRect[]>([]);
  const [isMeasured, setIsMeasured] = useState(false);
  const itemRectsRef = useRef<ItemRect[]>([]);
  const sessionRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return false;

    const rects: ItemRect[] = [];
    for (const [index, el] of itemsRef.current) {
      if (el.offsetWidth === 0 && el.offsetHeight === 0) continue;
      let top = el.offsetTop;
      let left = el.offsetLeft;
      let ancestor = el.offsetParent as HTMLElement | null;
      while (ancestor && ancestor !== container && container.contains(ancestor)) {
        top += ancestor.offsetTop + ancestor.clientTop;
        left += ancestor.offsetLeft + ancestor.clientLeft;
        ancestor = ancestor.offsetParent as HTMLElement | null;
      }
      rects[index] = {
        top,
        left,
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    }

    itemRectsRef.current = rects;
    setItemRects(rects);
    setIsMeasured(true);
    return true;
  }, [containerRef]);

  const scheduleMeasure = useCallback(() => {
    if (measureRafRef.current !== null) cancelAnimationFrame(measureRafRef.current);
    measureRafRef.current = requestAnimationFrame(() => {
      measureRafRef.current = null;
      measure();
    });
  }, [measure]);

  const registerItem = useCallback(
    (index: number, element: HTMLElement | null) => {
      if (element) {
        itemsRef.current.set(index, element);
      } else {
        itemsRef.current.delete(index);
      }
      scheduleMeasure();
    },
    [scheduleMeasure],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(container);
    return () => ro.disconnect();
  }, [containerRef, scheduleMeasure]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (measureRafRef.current !== null) cancelAnimationFrame(measureRafRef.current);
    },
    [],
  );

  const onMouseEnter = useCallback(() => {
    sessionRef.current += 1;
    measure();
  }, [measure]);

  const onMouseLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setActiveIndex(null);
  }, []);

  const onMouseMove = useCallback(
    (e: MouseEvent) => {
      if (typeof window !== "undefined" && !window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        return;
      }
      const x = e.clientX;
      const y = e.clientY;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const container = containerRef.current;
        if (!container) return;
        const next = pickNearest(
          axis,
          { x, y },
          itemRectsRef.current,
          container.getBoundingClientRect(),
          { x: container.scrollLeft, y: container.scrollTop },
        );
        setActiveIndex(next);
      });
    },
    [axis, containerRef],
  );

  return {
    activeIndex,
    handlers: { onMouseEnter, onMouseLeave, onMouseMove },
    isMeasured,
    itemRects,
    registerItem,
    sessionRef,
    setActiveIndex,
  };
}
