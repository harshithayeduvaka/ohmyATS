import { supabase } from "@/integrations/supabase/client";

export const ANALYTICS_CONSENT_KEY = "ohmyats-analytics-consent-v1";
export const ANALYTICS_CONSENT_EVENT = "ohmyats-analytics-consent";
type Consent = "accepted" | "declined";
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};
let starting: Promise<void> | undefined;

export function getAnalyticsConsent(): Consent | null {
  try {
    const value = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return value === "accepted" || value === "declined" ? value : null;
  } catch { return null; }
}

export function setAnalyticsConsent(consent: Consent) {
  try { localStorage.setItem(ANALYTICS_CONSENT_KEY, consent); } catch { /* Storage can be blocked. */ }
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT));
  if (consent === "accepted") void initialiseAnalytics();
  else if (document.getElementById("ohmyats-gtag")) window.location.reload();
}

export function initialiseAnalytics(): Promise<void> {
  if (getAnalyticsConsent() !== "accepted") return Promise.resolve();
  if (starting) return starting;
  starting = (async () => {
    const { data, error } = await supabase.functions.invoke("analytics-config");
    if (error || typeof data?.measurementId !== "string" || !/^G-[A-Z0-9]+$/.test(data.measurementId)) {
      starting = undefined;
      return;
    }
    if (getAnalyticsConsent() !== "accepted") return;
    const analyticsWindow = window as AnalyticsWindow;
    analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
    analyticsWindow.gtag = function (..._args: unknown[]) {
      // gtag consumes an Arguments object, rather than a normal array.
      analyticsWindow.dataLayer?.push(arguments);
    };
    const gtag = analyticsWindow.gtag;
    gtag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied",
    });
    gtag("set", "developer_id.dZjgwMW", true);
    gtag("js", new Date());
    gtag("config", data.measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      // Do not include query strings that could contain personal information.
      page_location: window.location.origin + window.location.pathname,
    });
    const script = document.createElement("script");
    script.id = "ohmyats-gtag";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(data.measurementId)}`;
    document.head.appendChild(script);

    // Preserve the existing Tag Manager container, but only load after consent.
    analyticsWindow.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const manager = document.createElement("script");
    manager.id = "ohmyats-gtm";
    manager.async = true;
    manager.src = "https://www.googletagmanager.com/gtm.js?id=GTM-MKJMKC8N";
    document.head.appendChild(manager);
  })();
  return starting;
}