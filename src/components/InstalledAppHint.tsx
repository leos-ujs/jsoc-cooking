"use client";

import { useSyncExternalStore } from "react";

function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// On iPhone, email sign-in links open in Safari rather than in the app on the
// home screen, so the app can't pick them up. Tell people to use a password there.
export function InstalledAppHint() {
  const installed = useSyncExternalStore(
    () => () => {},
    isInstalledApp,
    () => false,
  );
  if (!installed) return null;
  return (
    <p className="rounded-md bg-brand-50 p-3 text-sm text-brand-900">
      In the home-screen app, sign in with a password. Email links open in Safari instead of here.
      No password yet? Use &ldquo;Forgot password, or never set one?&rdquo; to make one.
    </p>
  );
}
