interface DesktopBridge {
  isDesktop: boolean;
  captureScreen(): Promise<{
    dataUrl: string;
    rect: { x: number; y: number; width: number; height: number };
  } | null>;
}

interface Window {
  desktop?: DesktopBridge;
}
