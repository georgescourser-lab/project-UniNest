(function () {
  'use strict';

  // =========================================================================
  // UniNest Live Sync — cross-tab + cross-device real-time update bridge
  // =========================================================================

  const channel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('uninest-live-sync')
    : null;

  function notifyLiveChange(source) {
    window.dispatchEvent(new CustomEvent('uninest:live-change', {
      detail: { source: source || 'live-sync' }
    }));
  }

  function refreshMarketplace() {
    // Let marketplace.js do the actual fetch (it has dedup logic)
    if (window.UniMarketplace && typeof window.UniMarketplace.syncMarketplaceFromServer === 'function') {
      window.UniMarketplace.syncMarketplaceFromServer();
    }
    // Also trigger re-render if it's already loaded
    if (typeof window.__uninestReRenderMarketplace === 'function') {
      window.__uninestReRenderMarketplace();
    }
  }

  // Listen for broadcasts from other tabs and refresh immediately
  if (channel) {
    channel.onmessage = function (event) {
      if (event.data && event.data.type === 'uninest-live-change') {
        notifyLiveChange('broadcast');
        refreshMarketplace();
      }
    };
  }

  // Cross-tab via localStorage events (Safari fallback)
  window.addEventListener('storage', function (event) {
    if (event.key && event.key.indexOf('uninest') === 0) {
      notifyLiveChange('cross-tab');
      refreshMarketplace();
    }
  });

  // Refresh when user switches back to this tab
  window.addEventListener('focus', refreshMarketplace);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshMarketplace();
  });
})();
