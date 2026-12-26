import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';

export const REVEAL_INSET = 12;

export function revealScrollTarget(input: {
  sectionOffsetY: number;
  sectionHeight: number;
  viewportHeight: number;
  inset?: number;
}): number {
  const inset = input.inset ?? REVEAL_INSET;
  if (input.viewportHeight <= 0) {
    return Math.max(0, input.sectionOffsetY - inset);
  }
  if (input.sectionHeight >= input.viewportHeight - inset) {
    return Math.max(0, input.sectionOffsetY - inset);
  }
  const centered = input.sectionOffsetY + input.sectionHeight / 2 - input.viewportHeight / 2;
  return Math.max(0, centered);
}

type RevealScrollApi = {
  scrollToSection: (node: View) => void;
};

const RevealScrollContext = createContext<RevealScrollApi | null>(null);

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (!ref) {
    return;
  }
  if (typeof ref === 'function') {
    ref(value);
    return;
  }
  (ref as { current: T | null }).current = value;
}

function measureNode(node: View): Promise<{ y: number; height: number } | null> {
  return new Promise((resolve) => {
    node.measureInWindow((_x, y, _width, height) => {
      if (!Number.isFinite(y) || !Number.isFinite(height)) {
        resolve(null);
        return;
      }
      resolve({ y, height });
    });
  });
}

function measureScroll(scroll: ScrollView): Promise<{ y: number; height: number } | null> {
  return new Promise((resolve) => {
    const host = scroll as unknown as View;
    host.measureInWindow((_x: number, y: number, _width: number, height: number) => {
      if (!Number.isFinite(y) || !Number.isFinite(height)) {
        resolve(null);
        return;
      }
      resolve({ y, height });
    });
  });
}

export const RevealScrollView = forwardRef<ScrollView, ScrollViewProps>(function RevealScrollView(
  { children, onLayout, onScroll, scrollEventThrottle, ...props },
  forwardedRef,
): ReactElement {
  const scrollRef = useRef<ScrollView | null>(null);
  const offsetY = useRef(0);
  const viewportHeight = useRef(0);
  const pending = useRef<View[]>([]);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    flushTimer.current = null;
    const nodes = pending.current;
    pending.current = [];
    const scroll = scrollRef.current;
    if (!scroll || nodes.length === 0) {
      return;
    }
    void (async () => {
      const viewport = await measureScroll(scroll);
      const height = viewport?.height || viewportHeight.current;
      if (!viewport || height <= 0) {
        return;
      }
      const measured: Array<{ node: View; offsetY: number; height: number }> = [];
      for (const node of nodes) {
        const box = await measureNode(node);
        if (!box || box.height <= 0) {
          continue;
        }
        measured.push({
          node,
          offsetY: offsetY.current + (box.y - viewport.y),
          height: box.height,
        });
      }
      if (measured.length === 0) {
        return;
      }
      measured.sort((left, right) => left.offsetY - right.offsetY);
      const first = measured[0];
      if (!first) {
        return;
      }
      const target = revealScrollTarget({
        sectionOffsetY: first.offsetY,
        sectionHeight: first.height,
        viewportHeight: height,
      });
      scroll.scrollTo({ y: target, animated: true });
    })();
  }, []);

  const api = useMemo<RevealScrollApi>(
    () => ({
      scrollToSection: (node: View) => {
        pending.current.push(node);
        if (flushTimer.current) {
          return;
        }
        flushTimer.current = setTimeout(flush, 32);
      },
    }),
    [flush],
  );

  return (
    <RevealScrollContext.Provider value={api}>
      <ScrollView
        {...props}
        ref={(node) => {
          scrollRef.current = node;
          assignRef(forwardedRef, node);
        }}
        onLayout={(event) => {
          viewportHeight.current = event.nativeEvent.layout.height;
          onLayout?.(event);
        }}
        onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
          offsetY.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
        scrollEventThrottle={scrollEventThrottle ?? 16}
      >
        {children}
      </ScrollView>
    </RevealScrollContext.Provider>
  );
});

export function RevealSection({
  open,
  children,
  revision,
}: {
  open: boolean;
  children?: ReactNode;
  revision?: string | number;
}): ReactElement {
  const api = useContext(RevealScrollContext);
  const viewRef = useRef<View>(null);
  const wasOpen = useRef(open);
  const previousRevision = useRef(revision);
  const pending = useRef(false);
  const attempts = useRef(0);

  const reveal = useCallback(() => {
    if (!pending.current || !open || !api) {
      return;
    }
    const node = viewRef.current;
    if (!node) {
      return;
    }
    node.measureInWindow((_x, _y, _width, height) => {
      if (height <= 0 && attempts.current < 8) {
        attempts.current += 1;
        requestAnimationFrame(() => {
          reveal();
        });
        return;
      }
      if (height <= 0) {
        return;
      }
      pending.current = false;
      attempts.current = 0;
      api.scrollToSection(node);
    });
  }, [api, open]);

  useLayoutEffect(() => {
    const previouslyOpen = wasOpen.current;
    const previousRev = previousRevision.current;
    wasOpen.current = open;
    previousRevision.current = revision;
    if (!open) {
      pending.current = false;
      attempts.current = 0;
      return;
    }
    const openedNow = !previouslyOpen;
    const revisedWhileOpen = previouslyOpen && revision !== undefined && revision !== previousRev;
    if (!openedNow && !revisedWhileOpen) {
      return;
    }
    pending.current = true;
    attempts.current = 0;
    requestAnimationFrame(() => {
      reveal();
    });
  }, [open, reveal, revision]);

  return (
    <View
      ref={viewRef}
      collapsable={false}
      onLayout={() => {
        reveal();
      }}
    >
      {open ? children : null}
    </View>
  );
}
