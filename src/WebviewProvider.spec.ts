import { WindowProviderResponseEnums } from '@multiversx/sdk-web-wallet-cross-window-provider/out/enums';
import { getPlatform, PlatformsEnum } from './helpers/getPlatform';
import { WebviewProvider } from './WebviewProvider';

jest.mock('./helpers/getPlatform', () => ({
  ...jest.requireActual('./helpers/getPlatform'),
  getPlatform: jest.fn()
}));

const mockGetPlatform = getPlatform as jest.Mock;

const walletOrigin = 'https://wallet.example.com';
const address =
  'erd1qyu5wthldzr8wx5c9ucg8kjagg0jfs53s8nr3zpz3hypefsdd8ssycr6th';

type ReplyOptions = { source?: Window | null; origin?: string };

const getOtherFrame = () => {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  return iframe.contentWindow as Window;
};

const reply = (
  data: unknown,
  { source = window, origin = walletOrigin }: ReplyOptions = {}
) =>
  window.dispatchEvent(new MessageEvent('message', { data, source, origin }));

const flush = () => new Promise((resolve) => setTimeout(resolve));

const handshakeResponse = {
  type: WindowProviderResponseEnums.finalizeHandshakeResponse,
  payload: { data: 'session' }
};

const createProvider = (options = {}) => {
  const provider = new WebviewProvider(options);
  provider.setHandshakeResponseTimeout(50);
  return provider;
};

const initWithReply = (provider: WebviewProvider, options?: ReplyOptions) => {
  const initPromise = provider.init();
  reply(handshakeResponse, options);
  return initPromise;
};

describe('WebviewProvider in an iframe', () => {
  let postMessage: jest.SpyInstance;

  beforeEach(() => {
    mockGetPlatform.mockReturnValue(PlatformsEnum.IFRAME);
    postMessage = jest
      .spyOn(window, 'postMessage')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    postMessage.mockRestore();
    document.body.innerHTML = '';
  });

  describe('handshake', () => {
    it('completes when the parent replies', async () => {
      await expect(initWithReply(createProvider())).resolves.toBe(true);
    });

    it('ignores a reply from another frame', async () => {
      await expect(
        initWithReply(createProvider(), { source: getOtherFrame() })
      ).resolves.toBe(false);
    });

    it('is only sent to the allowed origins', async () => {
      const provider = createProvider({
        allowedOrigins: [walletOrigin, 'https://other.example.com/path']
      });

      await initWithReply(provider);

      expect(postMessage.mock.calls.map(([, origin]) => origin)).toEqual([
        walletOrigin,
        'https://other.example.com'
      ]);
    });

    it('ignores a parent reply from an origin that is not allowed', async () => {
      const provider = createProvider({ allowedOrigins: [walletOrigin] });

      await expect(
        initWithReply(provider, { origin: 'https://other.example.com' })
      ).resolves.toBe(false);
    });

    it('accepts a parent reply from an allowed origin', async () => {
      const provider = createProvider({ allowedOrigins: [walletOrigin] });

      await expect(initWithReply(provider)).resolves.toBe(true);
    });
  });

  describe('after the handshake', () => {
    const loginResponse = {
      type: WindowProviderResponseEnums.loginResponse,
      payload: { data: { address } }
    };

    const startLogin = (provider: WebviewProvider) => {
      const result: { account?: unknown } = {};
      provider.login().then((account) => (result.account = account));
      return result;
    };

    it('ignores replies from another frame', async () => {
      const provider = createProvider();
      await initWithReply(provider);
      const result = startLogin(provider);

      reply(loginResponse, { source: getOtherFrame() });
      await flush();
      expect(result.account).toBeUndefined();

      reply(loginResponse);
      await flush();
      expect(result.account).toEqual({ address });
    });

    it('ignores replies from another origin', async () => {
      const provider = createProvider();
      await initWithReply(provider);
      const result = startLogin(provider);

      reply(loginResponse, { origin: 'https://other.example.com' });
      await flush();
      expect(result.account).toBeUndefined();
    });

    it('only resets the state when the parent asks', async () => {
      const resetStateCallback = jest.fn();
      const provider = createProvider({ resetStateCallback });
      await initWithReply(provider);

      const resetResponse = {
        type: WindowProviderResponseEnums.resetStateResponse,
        payload: {}
      };

      reply(resetResponse, { source: getOtherFrame() });
      expect(resetStateCallback).not.toHaveBeenCalled();

      reply(resetResponse);
      expect(resetStateCallback).toHaveBeenCalledTimes(1);
    });

    it('resets the state once per request, even after another init', async () => {
      const resetStateCallback = jest.fn();
      const provider = createProvider({ resetStateCallback });
      await initWithReply(provider);
      await initWithReply(provider);

      reply({
        type: WindowProviderResponseEnums.resetStateResponse,
        payload: {}
      });

      expect(resetStateCallback).toHaveBeenCalledTimes(1);
    });
  });

  it('ignores messages without data from any frame', async () => {
    const provider = createProvider();
    await initWithReply(provider);
    const result = startLoginRequest(provider);
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onError);

    reply(null, {
      source: getOtherFrame(),
      origin: 'https://other.example.com'
    });
    reply(null);
    await flush();

    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
    expect(result.account).toBeUndefined();
  });

  describe('getInstance', () => {
    afterEach(() => {
      (WebviewProvider as any)._instance = undefined;
    });

    it('applies allowedOrigins passed after the instance was created', async () => {
      WebviewProvider.getInstance();
      const provider = WebviewProvider.getInstance({
        allowedOrigins: [walletOrigin]
      });
      provider.setHandshakeResponseTimeout(50);

      await expect(
        initWithReply(provider, { origin: 'https://other.example.com' })
      ).resolves.toBe(false);
    });

    it('keeps the existing options when called without any', () => {
      const provider = WebviewProvider.getInstance({
        allowedOrigins: [walletOrigin]
      });

      WebviewProvider.getInstance();
      WebviewProvider.getInstance({});

      expect((provider as any).allowedOrigins).toEqual([walletOrigin]);
    });
  });
});

const startLoginRequest = (provider: WebviewProvider) => {
  const result: { account?: unknown } = {};
  provider.login().then((account) => (result.account = account));
  return result;
};

describe('WebviewProvider in a mobile webview', () => {
  beforeEach(() => {
    mockGetPlatform.mockReturnValue(PlatformsEnum.WEBVIEW);
    (window as any).ReactNativeWebView = { postMessage: jest.fn() };
  });

  afterEach(() => {
    delete (window as any).ReactNativeWebView;
  });

  const native = { source: null, origin: '' };

  const nativeReplyOnDocument = (data: unknown) =>
    document.dispatchEvent(new MessageEvent('message', { data, ...native }));

  const loginResponse = JSON.stringify({
    type: WindowProviderResponseEnums.loginResponse,
    payload: { data: { address } }
  });

  const initNative = (provider: WebviewProvider) =>
    initWithReply(provider, native);

  const startLogin = (provider: WebviewProvider) => {
    const result: { account?: unknown } = {};
    provider.login().then((account) => (result.account = account));
    return result;
  };

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('accepts native replies, which have no source window', async () => {
    const provider = createProvider();
    const initPromise = provider.init();
    reply(JSON.stringify(handshakeResponse), native);

    await expect(initPromise).resolves.toBe(true);
  });

  it('accepts native replies dispatched on the document', async () => {
    const provider = createProvider();
    const initPromise = provider.init();
    nativeReplyOnDocument(JSON.stringify(handshakeResponse));

    await expect(initPromise).resolves.toBe(true);
  });

  it('ignores a handshake reply from another frame', async () => {
    const provider = createProvider();
    const initPromise = provider.init();
    reply(JSON.stringify(handshakeResponse), { source: getOtherFrame() });

    await expect(initPromise).resolves.toBe(false);
  });

  it('ignores replies from another frame after the handshake', async () => {
    const provider = createProvider();
    await initNative(provider);
    const result = startLogin(provider);

    reply(loginResponse, { source: getOtherFrame() });
    await flush();
    expect(result.account).toBeUndefined();

    nativeReplyOnDocument(loginResponse);
    await flush();
    expect(result.account).toEqual({ address });
  });

  it('only resets the state when the app asks', async () => {
    const resetStateCallback = jest.fn();
    const provider = createProvider({ resetStateCallback });
    await initNative(provider);

    const resetResponse = JSON.stringify({
      type: WindowProviderResponseEnums.resetStateResponse,
      payload: {}
    });

    reply(resetResponse, { source: getOtherFrame() });
    expect(resetStateCallback).not.toHaveBeenCalled();

    reply(resetResponse, native);
    expect(resetStateCallback).toHaveBeenCalledTimes(1);
  });
});
