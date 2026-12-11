import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ANALYTICS_CONSENT_EVENT, getAnalyticsConsent, initialiseAnalytics, setAnalyticsConsent } from "@/lib/analytics";

const CookieBanner = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const sync = () => setShow(getAnalyticsConsent() === null);
    sync();
    void initialiseAnalytics();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
  }, []);

  const choose = (consent: "accepted" | "declined") => {
    setAnalyticsConsent(consent);
    setShow(false);
  };

  if (!show) return null;

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:max-w-md z-50 rounded-xl border border-border bg-card/95 backdrop-blur-xl shadow-lg p-4"
    >
      <div className="flex items-start gap-3">
        <Cookie className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-foreground leading-relaxed">
            Essential cookies keep you signed in and remember your theme. With your permission,
            Google Analytics helps us understand site visits.{" "}
            <Link to="/privacy" className="text-primary underline">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => choose("declined")}>
              Essential only
            </Button>
            <Button size="sm" onClick={() => choose("accepted")}>
              Accept analytics
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CookieBanner;
