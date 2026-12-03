(function () {
  "use strict";

  var style = document.createElement("style");
  style.textContent =
    "html.geosnap-tapsell-visible nav{bottom:50px!important}" +
    "html.geosnap-tapsell-visible body{padding-bottom:50px}";
  document.head.appendChild(style);

  var lastHomeState = null;
  var busy = false;
  var pluginInstance = null;

  function getPlugin() {
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) return null;
    if (typeof cap.isPluginAvailable !== "function" || !cap.isPluginAvailable("GeoSnapTapsell")) return null;
    if (!pluginInstance && typeof cap.registerPlugin === "function") {
      pluginInstance = cap.registerPlugin("GeoSnapTapsell");
    }
    return pluginInstance;
  }

  function isHomeVisible() {
    var home = document.getElementById("home");
    return !!home && home.classList.contains("active");
  }

  function syncBanner() {
    var plugin = getPlugin();
    if (!plugin || busy) return;

    var shouldShow = isHomeVisible();
    if (shouldShow === lastHomeState) return;

    lastHomeState = shouldShow;
    busy = true;

    var action = shouldShow ? plugin.showBanner() : plugin.hideBanner();
    Promise.resolve(action)
      .catch(function (error) {
        console.warn("GeoSnap Tapsell banner:", error);
        if (shouldShow) lastHomeState = null;
      })
      .finally(function () {
        busy = false;
      });
  }

  function start() {
    syncBanner();

    document.querySelectorAll(".view").forEach(function (view) {
      new MutationObserver(syncBanner).observe(view, {
        attributes: true,
        attributeFilter: ["class"]
      });
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) syncBanner();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
