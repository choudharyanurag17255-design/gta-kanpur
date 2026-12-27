/* ============================================================
   GTA KANPUR — POSTHOG ANALYTICS (Optional)
   ------------------------------------------------------------
   Save as: js/analytics.js

   Setup (jab apna analytics on karna ho):
   1. https://posthog.com par apna free project banayein
   2. "Project API Key" copy karein (phc_ se start hoti hai)
   3. Neeche POSTHOG.apiKey me paste kar dein
   4. EU Cloud use kar rahe hon to hosts change karein:
        apiHost: "https://eu.i.posthog.com"
        uiHost:  "https://eu.posthog.com"

   Note: Project API key public/client-side hoti hai.
   Kabhi bhi Personal API key yahan mat daaliye.
   ============================================================ */
(function () {
  "use strict";

  const POSTHOG = {
    /* Friend ki key hata di gayi hai — apni key yahan paste karein */
    apiKey: "",
    apiHost: "https://us.i.posthog.com",
    uiHost: "https://us.posthog.com",

    /* Poora analytics band karna ho to false kar dein */
    enabled: true,

    /* 3D game aur budget phones par smooth FPS ke liye default false */
    sessionRecording: false,
  };

  const apiKey = window.POSTHOG_API_KEY || POSTHOG.apiKey;
  const isConfigured =
    typeof apiKey === "string" &&
    /^phc_[A-Za-z0-9_-]+$/.test(apiKey) &&
    !apiKey.includes("REPLACE");

  const isLocal =
    location.hostname === "localhost" || location.hostname === "127.0.0.1";

  let ready = false;

  /* Safe no-op API — key na hone par bhi main.js aur game.js bina error ke chalte rahenge */
  window.GTAAnalytics = {
    capture: function (event, properties) {
      if (isLocal) {
        console.debug("[GTA KANPUR Track]", event, properties || {});
      }
    },
    identify: function () {},
    reset: function () {},
    isReady: function () { return ready; },
  };
  /* Alias for game.js compatibility */
  window.gtaTrack = function (event, properties) {
    window.GTAAnalytics.capture(event, properties);
  };

  if (!POSTHOG.enabled) return;

  if (!isConfigured) {
    if (isLocal) {
      console.info(
        "[GTA KANPUR] PostHog key blank hai — tracking abhi off hai. " +
        "Chahiye to apni phc_ key js/analytics.js me paste kar dein."
      );
    }
    return;
  }

  /* Official PostHog loader snippet */
  !function (t, e) {
    var o, n, p, r;
    e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) {
      function g(t, e) {
        var o = e.split(".");
        o.length === 2 && (t = t[o[0]], e = o[1]);
        t[e] = function () {
          t.push([e].concat(Array.prototype.slice.call(arguments, 0)));
        };
      }
      (p = t.createElement("script")).type = "text/javascript";
      p.async = true;
      p.src = s.api_host.replace(".i.posthog.com", "-assets.i.posthog.com") + "/static/array.js";
      (r = t.getElementsByTagName("script")[0]).parentNode.insertBefore(p, r);
      var u = e;
      void 0 !== a ? u = e[a] = [] : a = "posthog";
      u.people = u.people || [];
      u.toString = function (t) {
        var e = "posthog";
        return a !== "posthog" && (e += "." + a), t || (e += " (stub)"), e;
      };
      u.people.toString = function () {
        return u.toString(1) + ".people (stub)";
      };
      o = (
        "capture identify alias people.set people.set_once set_config register register_once " +
        "unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset " +
        "isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload getFeatureFlagResult " +
        "reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures " +
        "getActiveMatchingSurveys getSurveys getNextSurveyStep onSurveysLoaded onSessionId " +
        "setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags " +
        "resetGroupPropertiesForFlags resetGroups getRemoteConfigPayload getExperimentVariant " +
        "getExperiments getExperiment getActiveMatchingExperiments onExperimentsLoaded"
      ).split(" ");
      for (n = 0; n < o.length; n++) g(u, o[n]);
      e._i.push([i, s, a]);
    }, e.__SV = 1);
  }(document, window.posthog || []);

  window.posthog.init(apiKey, {
    api_host: POSTHOG.apiHost,
    ui_host: POSTHOG.uiHost,
    defaults: "2025-05-24",
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    disable_session_recording: !POSTHOG.sessionRecording,
    session_recording: POSTHOG.sessionRecording
      ? {
          maskAllInputs: true,
          maskTextSelector: ".ph-mask",
        }
      : undefined,
    persistence: "localStorage+cookie",
    loaded: function () {
      ready = true;
    },
  });

  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;

  window.posthog.register({
    site: "gta-kanpur",
    client_platform: "web",
    input_type: isTouch ? "touch" : "keyboard",
    environment: isLocal ? "development" : "production",
  });

  window.GTAAnalytics = {
    capture: function (event, properties) {
      window.posthog.capture(event, properties);
    },
    identify: function (distinctId, properties) {
      window.posthog.identify(distinctId, properties);
    },
    reset: function () {
      window.posthog.reset();
    },
    isReady: function () { return ready; },
  };

  /* Scroll-depth milestones (25 / 50 / 75 / 100%) — landing page ke liye */
  const depths = [25, 50, 75, 100];
  const fired = new Set();
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 0) return;
      const percent = Math.min(100, Math.round((window.scrollY / max) * 100));
      depths.forEach(function (depth) {
        if (percent >= depth && !fired.has(depth)) {
          fired.add(depth);
          window.GTAAnalytics.capture("scroll_depth", {
            depth: depth,
            percent: percent,
            page: location.pathname.split("/").pop() || "index.html",
          });
        }
      });
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
})();
