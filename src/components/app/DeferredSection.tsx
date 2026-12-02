import { useEffect, useRef, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Mount expensive secondary content after the first paint and near the viewport. */
export function DeferredSection({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    let secondFrame = 0;
    const show = () => { frame = requestAnimationFrame(() => { secondFrame = requestAnimationFrame(() => setVisible(true)); }); };
    if (!("IntersectionObserver" in window)) { show(); return () => { cancelAnimationFrame(frame); cancelAnimationFrame(secondFrame); }; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { observer.disconnect(); show(); }
    }, { rootMargin: "200px" });
    observer.observe(element);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(secondFrame); };
  }, []);
  return <div ref={ref}>{visible ? children : <Skeleton className="h-72 w-full" />}</div>;
}