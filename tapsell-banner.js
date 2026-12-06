(function () {
  "use strict";

  var style = document.createElement("style");
  style.textContent =
    "html.geosnap-tapsell-visible nav{bottom:50px!important}" +
    "html.geosnap-tapsell-visible body{padding-bottom:50px}" +
    ".geosnap-tapsell-diagnostic{margin:12px 0;padding:12px 14px;border:1px solid #dce7e9;border-radius:13px;background:#fff;color:#29434a;font:12px/1.9 Tahoma,Arial,sans-serif}" +
    ".geosnap-tapsell-diagnostic button{border:0;border-radius:9px;padding:7px 12px;background:#159b75;color:#fff;font:inherit;margin-top:7px}";
  document.head.appendChild(style);

  var lastHomeState = null;
  var busy = false;
  var pluginInstance = null;
  var statusNode = null;
  var retryTimer = null;

  function setStatus(message, kind) {
    if (!statusNode) return;
    statusNode.querySelector("[data-status]").textContent = message;
    statusNode.style.borderColor = kind === "error" ? "#e5aaaa" : (kind === "ok" ? "#a8dcca" : "#dce7e9");
  }

  function getPlugin() {
    var cap = window.Capacitor;
    if (!cap) {
      setStatus("پل ارتباطی اندروید هنوز بارگذاری نشده است.", "wait");
      return null;
    }
    if (typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) {
      setStatus("این اجرا، نسخه بومی اندروید نیست؛ افزونه تپسل فقط در APK فعال می‌شود.", "error");
      return null;
    }
    if (typeof cap.isPluginAvailable !== "function" || !cap.isPluginAvailable("GeoSnapTapsell")) {
      setStatus("افزونه بومی GeoSnapTapsell در برنامه ثبت یا شناسایی نشده است.", "error");
      return null;
    }
    if (!pluginInstance && typeof cap.registerPlugin === "function") {
      pluginInstance = cap.registerPlugin("GeoSnapTapsell");
    }
    if (!pluginInstance) {
      setStatus("ساخت اتصال جاوااسکریپت به افزونه تپسل ناموفق بود.", "error");
      return null;
    }
    return pluginInstance;
  }

  function isHomeVisible() {
    var home = document.getElementById("home");
    return !!home && home.classList.contains("active");
  }

  function syncBanner(force) {
    var shouldShow = isHomeVisible();
    if (!shouldShow) {
      var hiddenPlugin = getPlugin();
      if (hiddenPlugin && lastHomeState !== false && !busy) {
        lastHomeState = false;
        busy = true;
        Promise.resolve(hiddenPlugin.hideBanner()).catch(function (error) {
          console.warn("GeoSnap Tapsell hide:", error);
        }).finally(function () { busy = false; });
      }
      return;
    }

    var plugin = getPlugin();
    if (!plugin) return;
    if (busy || (!force && shouldShow === lastHomeState)) return;

    lastHomeState = true;
    busy = true;
    setStatus("اتصال برقرار شد؛ درخواست بنر از تپسل در حال ارسال است…", "wait");

    Promise.resolve()
      .then(function () { return plugin.showBanner(); })
      .then(function (result) {
        if (result && result.impression === true) {
          setStatus("تبلیغ با موفقیت دریافت و نمایش داده شد.", "ok");
        } else {
          setStatus("افزونه پاسخ داد، اما تأیید نمایش تبلیغ دریافت نشد: " + JSON.stringify(result || {}), "wait");
        }
      })
      .catch(function (error) {
        console.warn("GeoSnap Tapsell banner:", error);
        var message = error && (error.message || error);
        setStatus("خطای تپسل: " + String(message || "خطای نامشخص"), "error");
        lastHomeState = null;
      })
      .finally(function () {
        busy = false;
      });
  }

  function mountDiagnostic() {
    var home = document.getElementById("home");
    if (!home || statusNode) return;
    statusNode = document.createElement("div");
    statusNode.className = "geosnap-tapsell-diagnostic";
    statusNode.innerHTML =
      '<strong>بررسی تبلیغات تپسل</strong><div data-status>در حال بررسی اتصال…</div>' +
      '<button type="button" data-retry>تلاش دوباره</button>';
    var first = home.querySelector(".section-title");
    if (first && first.parentNode) first.parentNode.insertBefore(statusNode, first.nextSibling);
    else home.insertBefore(statusNode, home.firstChild);
    statusNode.querySelector("[data-retry]").addEventListener("click", function () {
      lastHomeState = null;
      syncBanner(true);
    });
  }

  function start() {
    mountDiagnostic();
    syncBanner(false);

    document.querySelectorAll(".view").forEach(function (view) {
      new MutationObserver(function () { syncBanner(false); }).observe(view, {
        attributes: true,
        attributeFilter: ["class"]
      });
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) syncBanner(true);
    });

    var attempts = 0;
    retryTimer = window.setInterval(function () {
      attempts += 1;
      if (pluginInstance || attempts >= 30) {
        window.clearInterval(retryTimer);
        retryTimer = null;
        return;
      }
      if (isHomeVisible()) syncBanner(false);
    }, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
