import { getPlatform, PlatformsEnum } from './getPlatform';
import { getSafeWindow } from './getSafeWindow';

// in an iframe the host is the parent window; in a mobile webview the host
// replies from native code, so the message has no source window
export const isFromHostWindow = (event: MessageEvent) => {
  const safeWindow = getSafeWindow();

  if (getPlatform() === PlatformsEnum.IFRAME) {
    return event.source === safeWindow.parent;
  }

  return event.source == null || event.source === safeWindow;
};
