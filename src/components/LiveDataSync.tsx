"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CLEAN_SLATE_VERSION } from "@/lib/constants";

export default function LiveDataSync() {
  const router = useRouter();
  // Stable ref avoids re-subscribing all event listeners when router identity changes
  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; });

  useEffect(() => {
    // One-time clean slate purge of any legacy cached houses, marketplace items, sold items, or inquiries
    try {
      if (localStorage.getItem("uninest_storage_version") !== CLEAN_SLATE_VERSION) {
        const keysToClear = [
          "uninest_posted_marketplace_items",
          "uninest_public_marketplace_items",
          "uninest_pending_verification_submissions",
          "uninest_sold_items",
          "uninest_agent_inquiries",
          "uninest_posted_houses_client",
          "uninest_deleted_marketplace_refs",
        ];
        keysToClear.forEach((k) => localStorage.removeItem(k));
        document.cookie = "uninest_posted_houses_meta=; path=/; max-age=0; SameSite=Lax";
        document.cookie = "uninest_sold_houses_archive=; path=/; max-age=0; SameSite=Lax";
        document.cookie = "uninest_posted_houses_meta_v2=; path=/; max-age=0; SameSite=Lax";
        document.cookie = "uninest_sold_houses_archive_v2=; path=/; max-age=0; SameSite=Lax";
        localStorage.setItem("uninest_storage_version", CLEAN_SLATE_VERSION);
        routerRef.current.refresh();
        window.dispatchEvent(new CustomEvent("uninest:live-refresh"));
      }
    } catch {}

    let lastRefresh = 0;

    const refresh = () => {
      const now = Date.now();
      if (now - lastRefresh < 1500) return;
      lastRefresh = now;
      routerRef.current.refresh();
      window.dispatchEvent(new CustomEvent("uninest:live-refresh"));
    };

    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("uninest-live-sync")
        : null;

    if (channel) {
      channel.onmessage = (event) => {
        if (event.data?.type === "uninest-live-change") refresh();
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key &&
        (event.key.startsWith("uninest_posted_") ||
          event.key.startsWith("uninest_sold_") ||
          event.key === "uninest_pending_verification_submissions")
      ) {
        refresh();
      }
    };

    const handleLiveChange = () => refresh();

    window.addEventListener("storage", handleStorage);
    window.addEventListener("uninest:live-change", handleLiveChange);
    window.addEventListener("uninest:item-sold", handleLiveChange);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("uninest:live-change", handleLiveChange);
      window.removeEventListener("uninest:item-sold", handleLiveChange);
      channel?.close();
    };
  }, []); // ← empty deps: runs once; router is accessed via stable ref

  return null;
}
