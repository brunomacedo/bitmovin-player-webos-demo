var APP_ID = 'com.bitmovin.demo.webapp';
var PLAYER_KEY = 'YOUR_PLAYER_KEY';

var player;
var source = {
  hls: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  title: 'HLS Sample',
  analytics: {
    videoId: 'HLS_SAMPLE',
    title: 'HLS Sample',
  }
};

window.onload = function () {
  setupPlayer();
  setupControllerEvents();
  loadSource(source);
};

function setupPlayer() {
  // add all necessary (and loaded) modules to the player core
  bitmovin.player.core.Player.addModule(window.bitmovin.player.polyfill.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['engine-bitmovin'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['engine-native'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['container-mp4'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['container-ts'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.mserenderer.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.abr.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.drm.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.xml.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.dash.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.hls.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.style.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.smooth.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.subtitles.default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['subtitles-vtt'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['subtitles-ttml'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['subtitles-cea608'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player['subtitles-native'].default);
  bitmovin.player.core.Player.addModule(window.bitmovin.player.webos.default);
  // Analytics
  bitmovin.player.core.Player.addModule(window.bitmovin.analytics.PlayerModule);

  var conf = new bitmovin.player.core.util.PlayerConfigBuilder(PLAYER_KEY)
    .optimizeForPlatform({ appId: APP_ID })
    .build();

  // disable the default UI
  conf.ui = false;

  // analytics defaults get applied by the config builder on TV models
  if (!conf.analytics) {
    conf.analytics = {};
  }
  conf.analytics.customUserId = 'my-custom-user-id';

  var container = document.getElementById('player');
  player = new bitmovin.player.core.Player(container, conf);
  bitmovin.playerui.UIFactory.buildTvUI(player);
}

function loadSource(source) {
  player.on(bitmovin.player.core.PlayerEvent.Warning, function (data) {
    console.log('On Warning: ' + JSON.stringify(data));
  });

  player.on(bitmovin.player.core.PlayerEvent.Error, function (data) {
    console.log('On Error: ' + JSON.stringify(data));
  });

  return player
    .load(source)
    .then(function () {
      // Success
      console.log('Successfully created bitmovin player instance');
    })
    .catch(function (err) {
      // Error!
      console.error('Error while creating bitmovin player instance', err);
    });
}

function setupControllerEvents() {
  document.addEventListener('keydown', function (inEvent) {
    if (!player || inEvent.defaultPrevented) {
      return;
    }
    var keycode = inEvent.keyCode || inEvent.which;
    switch (keycode) {
      case 415:
        // Play Button Pressed
        player.play();
        break;
      case 19:
        // Pause BUtton Pressed
        player.pause();
        break;
      case 412:
        // Jump Back 30 Seconds
        seekBy(-30);
        break;
      case 417:
        // Jump Forward 30 Seconds
        seekBy(30);
        break;
      case 413:
        // Unload Player
        player.unload();
        break;
      default:
        return;
    }
    inEvent.preventDefault();
  });
}

function seekBy(offset) {
  var duration = player.getDuration();
  if (isFinite(duration) && duration > 0) {
    player.seek(Math.max(0, Math.min(duration, player.getCurrentTime() + offset)));
  }
}
