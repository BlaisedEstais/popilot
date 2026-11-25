/**
 * FLIP animation of a re-ranked list: when the order changes, each row slides from its old place
 * to its new one (First, Last, Invert, Play), so the eye follows what moved. Off when the system
 * asks for reduced motion.
 */
import { useLayoutEffect, useRef } from 'react';

export function useFlip<T extends HTMLElement>(order: readonly string[]) {
  const nodes = useRef(new Map<string, T>());
  const last = useRef(new Map<string, number>());
  const key = order.join('|');

  // biome-ignore lint/correctness/useExhaustiveDependencies: the order (key) is what triggers the animation.
  useLayoutEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();
    for (const [id, node] of nodes.current) {
      const top = node.getBoundingClientRect().top;
      next.set(id, top);
      const before = last.current.get(id);
      if (reduce || before === undefined || before === top) continue;
      node.style.transition = 'none';
      node.style.transform = `translateY(${before - top}px)`;
      requestAnimationFrame(() => {
        node.style.transition = 'transform 450ms cubic-bezier(0.2, 0.8, 0.2, 1)';
        node.style.transform = '';
      });
    }
    last.current = next;
  }, [key]);

  /** Ref callback for the row of an item. */
  return (id: string) => (node: T | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };
}
