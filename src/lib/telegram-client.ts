import { backButton, hapticFeedback, initData, isInitialized, miniApp, safeInit, swipeBehavior, viewport } from "@tma.js/sdk-react";

function attempt(fn: () => unknown) {
  try {
    fn();
  } catch {
    // Optional Telegram features are unavailable in some clients.
  }
}

let raw: string | null | undefined;

/** Initializes the Telegram Mini Apps SDK once and returns the raw initData. */
export function initTelegram(): string | null {
  if (raw !== undefined) return raw;
  raw = null;
  if (!isInitialized()) {
    const res = safeInit();
    if (!res.ok) return raw;
  }
  attempt(() => {
    initData.safeRestore();
    raw = initData.raw() ?? null;
  });
  attempt(() => miniApp.mount());
  attempt(() => miniApp.setHeaderColor("#f5f6fa"));
  attempt(() => miniApp.setBgColor("#f5f6fa"));
  attempt(() => viewport.expand());
  void viewport
    .safeMount()
    .then((mounted) => {
      if (!mounted.ok) return;
      attempt(() => viewport.bindCssVars());
      attempt(() => viewport.expand());
    })
    .catch(() => {});
  attempt(() => {
    if (swipeBehavior.isSupported()) {
      swipeBehavior.mount();
      swipeBehavior.disableVertical();
    }
  });
  attempt(() => {
    if (backButton.isSupported()) backButton.mount();
  });
  attempt(() => miniApp.ready());
  return raw;
}

export function bindBackButton(handler: (() => void) | null): () => void {
  if (!raw || !backButton.isMounted()) return () => {};
  if (!handler) {
    attempt(() => backButton.hide());
    return () => {};
  }
  attempt(() => backButton.show());
  const off = backButton.onClick(handler);
  return () => {
    off();
    attempt(() => backButton.hide());
  };
}

/** Scrolls the Mini App shell. Falls back to the window outside the app layout. */
export function scrollAppToTop() {
  const root = document.getElementById("app-scroll");
  if (root) root.scrollTo(0, 0);
  window.scrollTo(0, 0);
}

export function haptic(kind: "success" | "error" | "tap") {
  if (raw && hapticFeedback.isSupported()) {
    attempt(() => (kind === "tap" ? hapticFeedback.impactOccurred("light") : hapticFeedback.notificationOccurred(kind)));
  } else if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(kind === "error" ? [30, 40, 30] : 15);
  }
}
