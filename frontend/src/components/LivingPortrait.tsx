
import { useEffect } from "react";

export default function LivingPortrait() {
  useEffect(() => {
    const scriptId = "echo-living-portrait-script";

    // Prevent loading the animation script multiple times.
    if (document.getElementById(scriptId)) {
      return;
    }

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "/living-portrait.js";
    script.async = true;

    document.body.appendChild(script);

  }, []);

  return (
    <div
      className="hero-portrait-wrap"
      id="magnetWrap"
      aria-label="Interactive ECHO portrait"
    >
      <div className="hero-portrait-inner" id="magnetInner">

        <img
          id="faceFallback"
          src="https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261031_040619_2f6f349e-a4a7-40db-8e9b-03b6acd8b99a.png&w=1024&q=92"
          alt="ECHO's living portrait"
        />

        <canvas id="faceGl" aria-hidden="true" />

        <div id="faceProps" aria-hidden="true">

          <svg id="faceFly" viewBox="0 0 32 32">
            <path
              className="wing"
              d="M15 15C12 9.5 4.5 8.5 2 13c2.5 4.5 10 4.5 13 2z"
            />
            <path
              className="wing r"
              d="M17 15c3-5.5 10.5-6.5 13-2-2.5 4.5-10 4.5-13 2z"
            />
            <ellipse cx="16" cy="19.5" rx="4" ry="6.5" />
            <circle cx="16" cy="11.5" r="3.3" />
          </svg>

          <svg id="faceHand" viewBox="0 0 32 32">
            <path
              className="open"
              d="M10.5 16.5V8.2a1.8 1.8 0 0 1 3.6 0V14v-8a1.8 1.8 0 0 1 3.6 0V14 7a1.8 1.8 0 0 1 3.6 0v8-5a1.8 1.8 0 0 1 3.6 0v10.5c0 5-3.4 8.5-8.4 8.5-3.6 0-5.7-1.6-7.6-4.6l-3.5-5.6c-.6-1 .1-2.2 1.2-2.4 1-.2 1.9.2 2.6 1z"
            />
            <path
              className="grab"
              d="M10.5 17v-3.3a1.8 1.8 0 0 1 3.6 0V14v-1.8a1.8 1.8 0 0 1 3.6 0V14v-1.3a1.8 1.8 0 0 1 3.6 0V14v-.3a1.8 1.8 0 0 1 3.6 0v6.8c0 5-3.4 8.5-8.4 8.5-3.6 0-5.7-1.6-7.6-4.6l-2.3-3.7c-.6-1 .1-2.2 1.2-2.4 1-.2 1.9.2 2.7 1z"
            />
          </svg>

        </div>
      </div>
    </div>
  );
}
