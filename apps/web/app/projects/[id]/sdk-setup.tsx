import { useState } from "react";
import { apiUrl } from "../../../lib/api";
import styles from "../workspace.module.css";

export function SdkSetup({ publicKey }: { publicKey: string }) {
  const [copyStatus, setCopyStatus] = useState<"copied" | "error">();
  const snippet = `<script type="module">
  import { init } from "/analytics/sdk.js";

  init({
    apiUrl: ${JSON.stringify(apiUrl).replaceAll("<", "\\u003c")},
    projectKey: ${JSON.stringify(publicKey).replaceAll("<", "\\u003c")},
  });
</script>`;

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <section className={`${styles.card} ${styles.sdkCard}`}>
      <div className={styles.cardHeading}>
        <h2>Connect the browser SDK</h2>
      </div>
      <div className={styles.keyPanel}>
        <p>
          Run <code>pnpm --filter @repo/sdk build</code>, then serve{" "}
          <code>packages/sdk/dist/sdk.js</code> at{" "}
          <code>/analytics/sdk.js</code> on your site. Add this snippet to the
          pages you want to track.
        </p>
        <pre className={styles.sdkSnippet} aria-label="SDK setup snippet">
          <code>{snippet}</code>
        </pre>
        <button
          type="button"
          className={styles.secondary}
          onClick={copySnippet}
        >
          Copy snippet
        </button>
        {copyStatus === "copied" && (
          <p className={styles.success} role="status">
            Snippet copied.
          </p>
        )}
        {copyStatus === "error" && (
          <p className={styles.error} role="alert">
            Unable to copy the snippet. Select and copy the code above.
          </p>
        )}
      </div>
    </section>
  );
}
