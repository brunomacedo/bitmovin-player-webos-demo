# bitmovin-player-webos-demo
This repository contains a sample app that uses the Bitmovin HTML5 Player (version 8) on LG webOS. Project structure:

| File/Folder      | Description                                                                                                                                |
|------------------|--------------------------------------------------------------------------------------------------------------------------------------------|
| index.html       | HTML laying out the structure of the demo and definition of the used player resources                                                      |
| js/main.js       | Main JavaScript file our demo application will use                                                                                         |
| images/          | Place for the application logo                                                                                                             |
| css/             | Stylesheets used for making the demo application pretty                                                                                    |
| webOSTVjs-1.2.4/ | LG-provided library offering TV-specific features ([details](https://webostv.developer.lge.com/develop/code-samples/webostvjs-library/))   |
| appinfo.json     | Contains app-metadata like app-id, title and icon ([details](https://webostv.developer.lge.com/develop/app-developer-guide/app-metadata/)) |

Need some guidance? Check out our tutorial on [how to use the Bitmovin web player on LG webOS TVs](https://bitmovin.com/docs/player/tutorials/getting-started-with-the-web-player-on-lg-webos).
### Using the Sample App with `webOS TV` Visual Studio Code extension

1. Install the `webOS TV CLI` as explained in [this tutorial](https://webostv.developer.lge.com/sdk/command-line-interface/installation/)
2. Install [Visual Studio Code](https://code.visualstudio.com/) and the `webOS TV extension` according to [this tutorial](https://webostv.developer.lge.com/sdk/vs-code-extension/installation/)
3. Open the sample app in VS Code
4. Connect to your TV. This [tutorial](http://webostv.developer.lge.com/develop/app-test/) is a good reference
5. Input your player key into `src/main.js`
6. Run/debug the sample app. If you debug, you will see Chrome developer tools launch. This will enable you to debug, monitor network requests, and execute commands through the JavaScript console.

### Using the Sample App with webOS CLI

1. Install dependencies with `npm install`
2. Activate developer mode on your TV device and use passphrase to run `npm run connect <ip|host> <passphrase>`
4. Input your player key into `src/main.js`
5. Build the `ipk` package running `npm run build`
6. Install the app to your device `DEVICE=<ip|host> npm run push`
7. You can debug the app with remote debugger with `DEVICE=<ip|host> npm run debug`

* tip: If continuous running of `DEVICE=<ip|host> npm run debug` does not work you first need to kill the app by running `DEVICE=<ip|host> npm run stop` and then run debug again.

### TV remote navigation

The app uses Bitmovin's `UIFactory.buildTvUI`, including its built-in spatial navigation, seek bar, playback controls and settings panels. Enter, the D-pad and the LG Back key are handled by this UI, not by a second app-level navigation handler. Dedicated media keys support play, pause, stop and 30-second VOD seeks.

Audio and subtitle selectors depend on the tracks available in the source. The current HLS sample has no selectable audio or subtitle tracks, but exposes five video qualities and automatic quality selection. Subtitle modules are loaded for sources containing WebVTT, TTML, CEA-608 or native subtitles.

Use the CLI installed in this project when configuring a physical LG TV:

```sh
npx ares-config --profile tv
npx ares-setup-device --list
npm run start
```

`start` builds, installs and launches the app on the configured default device.

Official references:
- [Bitmovin Player UI](https://developer.bitmovin.com/playback/docs/bitmovin-player-ui)
- [LG webOS integration](https://developer.bitmovin.com/playback/docs/getting-started-with-the-web-player-on-lg-webos)
- [TV layout implementation](https://github.com/bitmovin/bitmovin-player-ui/blob/master/src/ts/UIFactory.ts)

### Reproducible remote test

Requires Node.js 22+ and a running app on the TV. From this project directory, open the inspector tunnel and keep it running:

```sh
npm run debug
```

Use the localhost port printed by `ares-inspect` in another terminal:

```sh
node tests/tv-remote.cjs http://localhost:PORT
```

The test connects through the Chrome DevTools Protocol (CDP). All navigation is performed with `Input.dispatchKeyEvent` (keydown and keyup), never DOM clicks, forced focus, or calls to change playback/settings through the player API. Runtime evaluation only observes the page and installs/removes a passive key-event recorder.

The sequence pauses with the media key, navigates to playback and settings with arrows, opens settings and the video-quality subpage with OK, closes with LG Back (461), and resumes with the media key. Assertions check focus, panel visibility and accidental playback changes. A failure leaves the last UI state available for inspection and exits with a nonzero code. This sequence targets the current sample's English TV UI.

To diagnose the physical remote instead of injecting keys:

```sh
node tests/tv-remote.cjs http://localhost:PORT --record --seconds=60
```

During recording, use the actual remote to open settings and press Left and Back. This mode sends no input and only records events and UI snapshots. Each run saves a JSON trace under `artifacts/`, including `key`, `code`, `keyCode`, `defaultPrevented`, focus, visible panels and timestamps. CDP events can also have `isTrusted=true`; that flag does not prove physical remote input.

A passing injected-key test does not validate the physical remote. Left is directional navigation, not a guaranteed panel-close command. Physical Back failures still require a recording of the actual device events. Audio/subtitle selection is not covered because the sample has no selectable tracks.

### Notes for developing your own app
Make sure to enable `file_protocol` and set your `app_id` in the `tweaks` section of your config, or use the PlayerConfigBuilder.

```
var conf = {
  key: '<YOUR_PLAYER_KEY>',
  playback: {
    autoplay: true
  },
  tweaks: {
    file_protocol: true,
    app_id: 'com.bitmovin.demo.webapp'
  },
};
```

### Additional Documentation

Complete API documentation is available at https://developer.bitmovin.com/hc/en-us

Other demo applications https://bitmovin.com/demo/

## Support
If you have any questions or issues with this SDK or its examples, or you require other technical support for our services, please log in to your Bitmovin Dashboard at https://bitmovin.com/dashboard and [create a new support case](https://bitmovin.com/dashboard/support/cases/create). Our team will get back to you as soon as possible :+1:
