import { isFromHostWindow } from './helpers/isFromHostWindow';
import { isMobileWebview } from './helpers/isMobileWebview';
import { WindowProviderResponseEnums } from '@multiversx/sdk-web-wallet-cross-window-provider/out/enums/windowProviderEnums';
import { ReplyWithPostMessagePayloadType } from '@multiversx/sdk-web-wallet-cross-window-provider/out/types/windowProviderTypes';

export type WebviewProviderEventDataType<
  T extends WindowProviderResponseEnums
> = {
  type: T;
  payload: ReplyWithPostMessagePayloadType<T>;
};

const parseEventData = <T extends WindowProviderResponseEnums>(
  data: WebviewProviderEventDataType<T> | string
): WebviewProviderEventDataType<T> | null => {
  let eventData: unknown = data;

  if (isMobileWebview() && typeof data === 'string') {
    try {
      eventData = JSON.parse(data);
    } catch {
      console.error('error parsing eventData', data);
      return null;
    }
  }

  return eventData && typeof eventData === 'object'
    ? (eventData as WebviewProviderEventDataType<T>)
    : null;
};

export const webviewProviderEventHandler = <
  T extends WindowProviderResponseEnums
>(
  action: T,
  resolve: (value: WebviewProviderEventDataType<T>) => void,
  allowedOrigin: string
) => {
  return (event: MessageEvent<WebviewProviderEventDataType<T> | string>) => {
    // check the sender before reading anything from the message
    if (!isMobileWebview() && event.origin !== allowedOrigin) {
      return;
    }

    if (!isFromHostWindow(event)) {
      return;
    }

    const eventData = parseEventData(event.data);

    if (!eventData) {
      return;
    }

    const { type, payload } = eventData;

    const isCurrentAction =
      action === type || type === WindowProviderResponseEnums.cancelResponse;

    if (!isCurrentAction) {
      return;
    }

    resolve({ type, payload });
  };
};
