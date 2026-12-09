// Reklam gizleme: bilinen Roblox reklam secicilerini CSS ile kapatir
(() => {
  const SELS = [
    ".ads-container", ".abp", ".abp-spacer", ".abp-container", ".top-abp-container",
    "#AdvertisingLeaderboard", "#AdvertisementRight", "#MessagesAdSkyscraper",
    ".Ads_WideSkyscraper", ".profile-ads-container", "#ad", ".adsense", "[id^='google_ads']",
    ".home-ads", ".game-ads-container", "#skyscraper",
  ];
  const apply = () => {
    document.getElementById("rbxs-ads")?.remove();
    if (!rbxGetSettings().hideAds) return;
    const st = document.createElement("style");
    st.id = "rbxs-ads";
    st.textContent = SELS.map((s) => s + "{display:none!important}").join("\n");
    (document.head || document.documentElement).append(st);
  };
  window.addEventListener("rbxs-settings", apply);
  if (document.head) apply();
  else new MutationObserver((_, obs) => document.head && (apply(), obs.disconnect())).observe(document.documentElement, { childList: true });
})();
