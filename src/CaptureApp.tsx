import * as React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { QuickCapture } from "@/components/QuickCapture";
import { TooltipProvider } from "@/components/ui/overlays";
import { Toaster } from "@/components/ui/misc";

/** The frameless, always-on-top quick capture window (Ctrl+Shift+Space). */
export function CaptureApp() {
  const { init, ready } = useApp();
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    void init();
  }, [init]);

  React.useEffect(() => {
    let off: (() => void) | undefined;
    (async () => {
      try {
        const w = getCurrentWindow();
        off = await w.onFocusChanged(({ payload: focused }) => {
          if (!focused) void api.hideCapture().catch(() => undefined);
        });
      } catch {
        /* not in Tauri */
      }
    })();
    return () => off?.();
  }, []);

  return (
    <TooltipProvider>
      <div className="h-screen w-screen overflow-hidden bg-background">
        <div className="flex h-full w-full flex-col overflow-hidden border border-border bg-popover shadow-popover [border-radius:14px]">
          {ready ? (
            <QuickCapture inline />
          ) : (
            <div className="flex flex-1 items-center justify-center text-[12px] text-muted-foreground">
              Opening your vault…
            </div>
          )}
        </div>
        <Toaster />
      </div>
    </TooltipProvider>
  );
}
