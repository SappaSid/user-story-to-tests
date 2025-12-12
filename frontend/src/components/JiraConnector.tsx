import { useState } from "react";

type StoryItem = {
  id: string;
  key: string;
  summary: string;
  description?: string;
  raw?: any;
};

type Props = {
  onPopulate: (data: {
    storyTitle: string;
    description: string;
    acceptanceCriteria: string;
    additionalInfo?: string;
  }) => void;
  onGenerate?: () => void;
};

export default function JiraConnector({ onPopulate, onGenerate }: Props) {
  const [open, setOpen] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [projectKey, setProjectKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const openModal = () => setOpen(true);
  const closeModal = () => setOpen(false);

  const parseAcceptanceCriteria = (desc?: string) => {
    if (!desc) return "";

    // If description is JSON (Atlassian storage format), try to extract text
    let plain = "";
    try {
      const maybe = desc.trim();
      if ((maybe.startsWith("{") || maybe.startsWith("[")) && maybe.includes("content")) {
        const parsed = JSON.parse(maybe);
        const collect = (node: any): string[] => {
          const out: string[] = [];
          if (!node) return out;
          if (typeof node === "string") return [node];
          if (Array.isArray(node)) {
            for (const child of node) out.push(...collect(child));
            return out;
          }
          if (node.type === "text") {
            if (node.text) out.push(node.text);
          }
          if (node.content) {
            out.push(...collect(node.content));
          }
          if (node.attrs && typeof node.attrs === "object") {
            // ignore
          }
          return out;
        };
        const pieces = collect(parsed.content || parsed);
        plain = pieces.join("\n");
      } else {
        plain = desc;
      }
    } catch (e) {
      // fallback to raw string
      plain = desc;
    }

    const lines = plain.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    // Look for explicit heading 'Acceptance Criteria' and take following block
    const lc = lines.map((l) => l.toLowerCase());
    const headingIdx = lc.findIndex((l) => l.includes("acceptance criteria") || l === "acceptance criteria:");
    if (headingIdx >= 0) {
      const out: string[] = [];
      for (let i = headingIdx + 1; i < lines.length; i++) {
        const line = lines[i];
        if (/^[A-Z][A-Za-z0-9 ]+:$/.test(line)) break; // next heading
        out.push(line);
        if (out.length >= 20) break;
      }
      if (out.length) return out.join("\n");
    }

    // Extract Given/When/Then blocks
    const gwts = lines.filter((l) => /^(given|when|then)\b/i.test(l));
    if (gwts.length) return gwts.join("\n");

    // Extract bullet items
    const bullets = lines.filter((l) => l.startsWith("-") || l.startsWith("*") || l.match(/^\d+\./));
    if (bullets.length) return bullets.map((b) => b.replace(/^[-*\d\.\s]+/, "").trim()).slice(0, 20).join("\n");

    // Look for lines starting with AC: or Acceptance:
    const acLines = lines.filter((l) => /\bAC[:\-]/i.test(l) || /acceptance[:\-]/i.test(l));
    if (acLines.length) return acLines.join("\n");

    // As a last resort, return first 6 non-empty lines as possible acceptance criteria
    return lines.slice(0, 6).join("\n");
  };

  const connectAndFetch = async () => {
    setError(null);
    setLoading(true);
    setStories([]);
    setSelectedKey(null);

    try {
      // Call backend proxy instead of Jira directly (avoids CORS)
      const proxyUrl = `http://localhost:8090/api/jira/search`;
      const resp = await fetch(proxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          baseUrl,
          email,
          apiToken,
          projectKey
        })
      });

      if (!resp.ok) {
        const errorData = await resp.json();
        throw new Error(errorData.error || `HTTP ${resp.status}`);
      }

      const json = await resp.json();
      const issues = (json.issues || []).map((i: any) => ({
        id: i.id,
        key: i.key,
        summary: i.fields?.summary || "",
        description:
          typeof i.fields?.description === "string"
            ? i.fields.description
            : i.fields?.description?.content
            ? JSON.stringify(i.fields.description)
            : "",
        raw: i,
      })) as StoryItem[];
      setStories(issues);
      if (issues.length === 0) setError("No stories found for that project key.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (key: string) => {
    setSelectedKey(key);
    const s = stories.find((st) => st.key === key);
    if (!s) return;
    const acceptance = parseAcceptanceCriteria(s.description);
    onPopulate({
      storyTitle: s.summary || s.key,
      description: s.description || "",
      acceptanceCriteria: acceptance || "",
      additionalInfo: `Imported from ${s.key}`,
    });
  };

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <button
          onClick={openModal}
          style={{
            padding: "8px 12px",
            background: "#0779e4",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Connect to Jira
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            right: 20,
            bottom: 20,
            width: 440,
            background: "#fff",
            border: "1px solid #e6e6e6",
            borderRadius: 8,
            padding: 14,
            boxShadow: "0 12px 36px rgba(0,0,0,0.12)",
            zIndex: 12000,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <strong>Connect to Jira</strong>
            <button onClick={closeModal} style={{ background: "transparent", border: "none", cursor: "pointer" }}>✕</button>
          </div>

          <label style={{ display: "block", marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: "#333", marginBottom: 4 }}>Base URL</div>
            <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://your-domain.atlassian.net" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #ddd" }} />
          </label>

          <label style={{ display: "block", marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: "#333", marginBottom: 4 }}>Email</div>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #ddd" }} />
          </label>

          <label style={{ display: "block", marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: "#333", marginBottom: 4 }}>API Token</div>
            <input value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder="API token" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #ddd" }} />
          </label>

          <label style={{ display: "block", marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "#333", marginBottom: 4 }}>Project Key</div>
            <input value={projectKey} onChange={(e) => setProjectKey(e.target.value)} placeholder="PROJECT" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #ddd" }} />
          </label>

          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <button onClick={connectAndFetch} disabled={loading} style={{ flex: 1, padding: 10, background: "#0b5fff", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              {loading ? "Connecting..." : "Connect & Fetch Stories"}
            </button>
            <button onClick={closeModal} style={{ padding: 10, background: "#f2f2f2", border: "1px solid #ddd", borderRadius: 6, cursor: "pointer" }}>
              Close
            </button>
          </div>

          {error && <div style={{ color: "crimson", marginBottom: 8, fontSize: 13 }}>{error}</div>}

          {stories.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 13, marginBottom: 6 }}>Select story</div>
              <select value={selectedKey || ""} onChange={(e) => handleSelect(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #ddd" }}>
                <option value="">-- pick a story --</option>
                {stories.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.key} — {s.summary}
                  </option>
                ))}
              </select>

              {selectedKey && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Selected: {selectedKey}</div>
                  <div style={{ marginTop: 8, fontSize: 13, whiteSpace: "pre-wrap", maxHeight: 200, overflow: "auto", border: "1px solid #eee", padding: 8, borderRadius: 6, background: "#fafafa" }}>
                    {stories.find((s) => s.key === selectedKey)?.description || "(no description)"}
                  </div>

                  <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                    <button onClick={() => onGenerate && onGenerate()} style={{ padding: 8, background: "#0b5fff", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                      Generate Testcases
                    </button>
                    <button
                      onClick={() => {
                        setSelectedKey(null);
                        onPopulate({ storyTitle: "", description: "", acceptanceCriteria: "", additionalInfo: "" });
                      }}
                      style={{ padding: 8, background: "#f2f2f2", border: "1px solid #ddd", borderRadius: 6, cursor: "pointer" }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
