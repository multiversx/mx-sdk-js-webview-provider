import { Address } from '@multiversx/sdk-core/out/core/address';
import { Message } from '@multiversx/sdk-core/out/core/message';
import { Transaction } from '@multiversx/sdk-core/out/core/transaction';

import { responseTypeMap } from '@multiversx/sdk-web-wallet-cross-window-provider/out/constants/windowProviderConstants';
import {
  SignMessageStatusEnum,
  WindowProviderRequestEnums,
  WindowProviderResponseEnums
} from '@multiversx/sdk-web-wallet-cross-window-provider/out/enums';
import {
  PostMessageParamsType,
  PostMessageReturnType,
  ReplyWithPostMessagePayloadType
} from '@multiversx/sdk-web-wallet-cross-window-provider/out/types';
import { getSafeDocument } from './helpers/getSafeDocument';
import { getSafeWindow } from './helpers/getSafeWindow';
import { webviewProviderEventHandler } from './webviewProviderEventHandler';
import { getPlatform, PlatformsEnum } from './helpers/getPlatform';
import { isFromHostWindow } from './helpers/isFromHostWindow';

interface IWebviewProviderOptions {
  resetStateCallback?: () => void;
  /**
   * Origins allowed to embed the dApp in an iframe, e.g. `https://wallet.example.com`.
   */
  allowedOrigins?: string[];
}

export interface IProviderAccount {
  address: string;
  signature?: string;
  accessToken?: string;
}

const HANDSHAKE_RESPONSE_TIMEOUT = 1000;

const normalizeOrigins = (origins: string[] = []) =>
  origins.reduce<string[]>((normalized, origin) => {
    try {
      const { origin: parsedOrigin } = new URL(origin);

      if (parsedOrigin !== 'null') {
        normalized.push(parsedOrigin);
        return normalized;
      }
    } catch {
      // handled below
    }

    console.warn(`Ignoring invalid allowed origin: ${origin}`);
    return normalized;
  }, []);

export class WebviewProvider {
  private static _instance: WebviewProvider;
  private initialized = false;
  private account: IProviderAccount = { address: '' };
  private handshakeResponseTimeout: number = HANDSHAKE_RESPONSE_TIMEOUT;
  private allowedOrigin = '*';
  private allowedOrigins: string[];
  private resetStateCallback?: () => void;
  private resetStateListener?: (event: MessageEvent) => void;

  /**
   * Returns the shared instance. Options passed on a later call are applied
   * to it, so `allowedOrigins` holds no matter which caller came first.
   */
  static getInstance(options?: IWebviewProviderOptions) {
    if (!WebviewProvider._instance) {
      WebviewProvider._instance = new WebviewProvider(options);
    } else if (options) {
      WebviewProvider._instance.setOptions(options);
    }
    return WebviewProvider._instance;
  }

  constructor(options?: IWebviewProviderOptions) {
    this.resetStateCallback = options?.resetStateCallback;
    this.allowedOrigins = normalizeOrigins(options?.allowedOrigins);
  }

  private setOptions({
    resetStateCallback,
    allowedOrigins
  }: IWebviewProviderOptions) {
    if (resetStateCallback) {
      this.resetStateCallback = resetStateCallback;
    }

    if (allowedOrigins) {
      this.allowedOrigins = normalizeOrigins(allowedOrigins);
    }
  }

  private isTrustedHandshakeResponse = (event: MessageEvent) => {
    if (!isFromHostWindow(event)) {
      return false;
    }

    if (getPlatform() !== PlatformsEnum.IFRAME) {
      return true;
    }

    return (
      this.allowedOrigins.length === 0 ||
      this.allowedOrigins.indexOf(event.origin) !== -1
    );
  };

  private getTargetOrigins = () =>
    this.allowedOrigin === '*' && this.allowedOrigins.length > 0
      ? this.allowedOrigins
      : [this.allowedOrigin];

  // replaces the listener from a previous init, so a reset runs only once
  private setupResetStateListener = () => {
    const safeWindow = getSafeWindow();

    if (this.resetStateListener) {
      safeWindow.removeEventListener?.('message', this.resetStateListener);
    }

    this.resetStateListener = webviewProviderEventHandler(
      WindowProviderResponseEnums.resetStateResponse,
      (data) => {
        if (data.type === WindowProviderResponseEnums.resetStateResponse) {
          this.finalizeResetState();
          this.resetStateCallback?.();
          this.initialized = false;
        }
      },
      this.allowedOrigin
    );

    safeWindow.addEventListener?.('message', this.resetStateListener);
  };

  private disconnect() {
    this.account = { address: '' };
  }

  /**
   * Initiates a handshake request with a window provider and waits for a response.
   *
   * This function sends a `finalizeHandshakeRequest` message and races it against a timeout.
   * If the handshake does not complete within the specified `HANDSHAKE_RESPONSE_TIMEOUT`,
   * the promise is rejected with a timeout error.
   */
  private initiateHandshake = async (
    version?: string
  ): Promise<
    PostMessageReturnType<WindowProviderRequestEnums.finalizeHandshakeRequest>
  > => {
    const safeWindow = getSafeWindow();
    const platform = getPlatform();

    if (platform === PlatformsEnum.WEBVIEW) {
      const handshakePromise = this.sendPostMessage({
        type: WindowProviderRequestEnums.finalizeHandshakeRequest,
        payload: version
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(
            new Error(
              `Timeout: Handshake took more than ${this.handshakeResponseTimeout}ms`
            )
          );
        }, this.handshakeResponseTimeout);
      });

      return await Promise.race([handshakePromise, timeoutPromise]);
    }

    return await new Promise((resolve, reject) => {
      let timeoutId: ReturnType<typeof setTimeout>;

      const handler = (event: MessageEvent) => {
        if (
          event.data?.type ===
            WindowProviderResponseEnums.finalizeHandshakeResponse &&
          this.isTrustedHandshakeResponse(event)
        ) {
          this.allowedOrigin = event.origin;
          safeWindow.removeEventListener('message', handler);
          clearTimeout(timeoutId);
          resolve(event.data);
        }
      };

      timeoutId = setTimeout(() => {
        safeWindow.removeEventListener('message', handler);
        reject(
          new Error(
            `Timeout: Handshake took more than ${this.handshakeResponseTimeout}ms`
          )
        );
      }, this.handshakeResponseTimeout);

      safeWindow.addEventListener('message', handler);

      this.sendPostMessage({
        type: WindowProviderRequestEnums.finalizeHandshakeRequest,
        payload: version
      });
    });
  };

  init = async (version?: string) => {
    try {
      const { type } = await this.initiateHandshake(version);

      if (type === WindowProviderResponseEnums.finalizeHandshakeResponse) {
        this.initialized = true;

        if (this.resetStateCallback) {
          this.setupResetStateListener();
        }
      }
    } catch {
      // No handshake response received
    }

    return this.initialized;
  };

  login = async (options?: { token?: string }) => {
    if (!this.initialized) {
      throw new Error('Provider not initialized');
    }

    const response = await this.sendPostMessage({
      type: WindowProviderRequestEnums.loginRequest,
      payload: options?.token ? { token: options.token } : undefined
    });

    if (response.type == WindowProviderResponseEnums.cancelResponse) {
      console.warn('Cancelled the login action');
      throw new Error('Login cancelled');
    }

    if (!response.payload.data) {
      console.error(
        'Error logging in',
        response.payload.error ?? 'No data received'
      );
      return null;
    }

    this.account = response.payload.data;
    return this.account;
  };

  logout = async () => {
    const response = await this.sendPostMessage({
      type: WindowProviderRequestEnums.logoutRequest,
      payload: undefined
    });

    this.initialized = false;
    this.disconnect();

    return Boolean(response.payload.data);
  };

  relogin = async () => {
    const response = await this.sendPostMessage({
      type: WindowProviderRequestEnums.reloginRequest,
      payload: undefined
    });

    if (response.type == WindowProviderResponseEnums.cancelResponse) {
      console.warn('Cancelled the re-login action');
      await this.cancelAction();
      return null;
    }

    if (!response.payload.data) {
      console.error(
        'Re-login Error',
        response.payload.error ?? 'No data received'
      );
      return null;
    }

    const { data, error } = response.payload;

    if (error || !data) {
      throw new Error('Unable to re-login');
    }

    const { accessToken } = data;

    if (!accessToken) {
      console.error('Unable to re-login. Missing accessToken.');
      return null;
    }

    this.account.accessToken = accessToken;
    return accessToken;
  };

  signTransactions = async (
    transactionsToSign: Transaction[]
  ): Promise<Transaction[] | null> => {
    const response = await this.sendPostMessage({
      type: WindowProviderRequestEnums.signTransactionsRequest,
      payload: transactionsToSign.map((tx) => tx.toPlainObject())
    });

    const { data: signedTransactions, error } = response.payload;

    if (error || !signedTransactions) {
      console.error('Unable to sign transactions');
      return null;
    }

    if (response.type == WindowProviderResponseEnums.cancelResponse) {
      console.warn('Cancelled the transactions signing action');
      this.cancelAction();
      return null;
    }

    return signedTransactions.map((tx) => Transaction.newFromPlainObject(tx));
  };

  signTransaction = async (transaction: Transaction) => {
    const response = await this.signTransactions([transaction]);
    return response?.[0];
  };

  signMessage = async (messageToSign: Message): Promise<Message | null> => {
    const response = await this.sendPostMessage({
      type: WindowProviderRequestEnums.signMessageRequest,
      payload: { message: Buffer.from(messageToSign.data).toString() }
    });

    const { data, error } = response.payload;

    if (error || !data) {
      console.error('Unable to sign message');
      return null;
    }

    if (response.type == WindowProviderResponseEnums.cancelResponse) {
      console.warn('Cancelled the message signing action');
      this.cancelAction();
      return null;
    }

    if (data.status !== SignMessageStatusEnum.signed) {
      console.error('Could not sign message');
      return null;
    }

    return new Message({
      data: Buffer.from(messageToSign.data),
      address:
        messageToSign.address ?? Address.newFromBech32(this.account.address),
      signer: 'webview',
      version: messageToSign.version,
      signature: Buffer.from(String(data.signature), 'hex')
    });
  };

  cancelAction = async () => {
    return this.sendPostMessage({
      type: WindowProviderRequestEnums.cancelAction,
      payload: undefined
    });
  };

  finalizeResetState = async () => {
    return this.sendPostMessage({
      type: WindowProviderRequestEnums.finalizeResetStateRequest,
      payload: undefined
    });
  };

  setHandshakeResponseTimeout(timeout: number) {
    this.handshakeResponseTimeout = timeout;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  isConnected(): boolean {
    return Boolean(this.account.address);
  }

  getAccount(): IProviderAccount | null {
    return this.account;
  }

  setAccount(account: IProviderAccount): void {
    this.account = account;
  }

  sendPostMessage = async <T extends WindowProviderRequestEnums>(
    message: PostMessageParamsType<T>
  ): Promise<PostMessageReturnType<T>> => {
    const safeWindow = getSafeWindow();
    const platform = getPlatform();

    if (platform === PlatformsEnum.IFRAME) {
      this.getTargetOrigins().forEach((targetOrigin) =>
        safeWindow.parent.postMessage(message, targetOrigin)
      );
    } else if (platform === PlatformsEnum.WEBVIEW) {
      safeWindow.ReactNativeWebView.postMessage(JSON.stringify(message));
    } else if (platform === PlatformsEnum.WEBKIT) {
      safeWindow.webkit.messageHandlers?.jsHandler?.postMessage(
        JSON.stringify(message),
        this.allowedOrigin
      );
    }

    return await this.waitingForResponse(responseTypeMap[message.type]);
  };

  private waitingForResponse = async <T extends WindowProviderResponseEnums>(
    action: T
  ): Promise<{
    type: T;
    payload: ReplyWithPostMessagePayloadType<T>;
  }> => {
    return await new Promise((resolve) => {
      const handler = webviewProviderEventHandler(
        action,
        (data) => {
          resolve(data);
          getSafeWindow().removeEventListener('message', handler);
          getSafeDocument().removeEventListener('message', handler);
        },
        this.allowedOrigin
      );

      getSafeWindow().addEventListener('message', handler);
      getSafeDocument().addEventListener('message', handler);
    });
  };
}
