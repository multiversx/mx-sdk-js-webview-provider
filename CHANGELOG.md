# Change Log

All notable changes will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- In an iframe, only messages from the parent window are accepted, both for the handshake and for every later reply, including the reset-state request.
- Added the `allowedOrigins` option, restricting which parent origins the handshake is sent to and accepted from.
- In a mobile webview, messages posted by other frames in the page are ignored; replies from the app (no source window) are accepted as before.
- Options passed to `getInstance()` after the instance was created are now applied, so `allowedOrigins` is not dropped when another caller created the instance first.
- The sender of a message is checked before its data is read; empty or malformed messages are ignored instead of throwing.
- Calling `init()` again no longer adds another reset-state listener, so a reset request runs the callback once.
- Added `@multiversx/sdk-core` v16 to the supported peer versions.
- Updated dev dependencies (TypeScript 6, Jest 30) and fixed the `types` entry in `package.json`.
- Publishing uses npm trusted publishing (OIDC) instead of an npm token.

- ## [[3.3.0](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/48)] - 2026-11-11
- [Build system, validation updates, added allowedOrigins](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/47)

- ## [[3.2.7](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/46)] - 2026-02-06
- [Fix webview handshake issue](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/46)

- ## [[3.2.6](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/45)] - 2025-11-24
- [Update sdk-core imports](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/44)

- ## [[3.2.5](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/43)] - 2025-10-24
- [Added getPlatform](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/42)

- ## [[3.2.4](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/40)] - 2025-10-20

- [Sync ReactNative handshake with web](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/39)
- ## [[3.2.3](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/35)] - 2025-10-14

- [Throw error on cancel login just like other providers](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/36)

- ## [[3.2.2](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/35)] - 2025-10-13

- [Make `iframe` have precedence other options](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/34)

- ## [[3.2.1](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/32)] - 2025-08-11

- ## [[3.2.0](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/31)] - 2025-08-04

- ## [[3.1.3](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/30)] - 2025-07-21
- [Removed `webview` check in `isMobileWebview()`](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/30)

- ## [[3.1.2](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/29)] - 2025-07-04
- [Update allowedOrigin to be taken from event](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/28)

- ## [[3.1.1](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/27)] - 2025-06-13

- [Allow option to set `handshakeResponseTimeout`](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/27)

- ## [[3.1.0](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/26)] - 2025-06-12

- [Added token to login](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/25)

- ## [[3.0.1](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/24)] - 2025-05-06

- [Fixed handshake connection](https://github.com/multiversx/mx-sdk-js-webview-provider/pull/23)
