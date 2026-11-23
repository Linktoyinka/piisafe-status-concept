"use client";

import { useRef, useState } from "react";
import { STATUS_URL } from "@/lib/site";

type Channel = "email" | "webhook" | "slack" | "feed";

const CHANNELS: { id: Channel; label: string; hint: string }[] = [
  { id: "email", label: "Email", hint: "One message per incident update" },
  { id: "webhook", label: "Webhook", hint: "Signed JSON POST to your endpoint" },
  { id: "slack", label: "Slack", hint: "Posts to a channel you choose" },
  { id: "feed", label: "RSS or Atom", hint: "Poll a feed, no sign-up" },
];

interface Props {
  regions: { id: string; label: string }[];
  groups: { id: string; name: string; components: { id: string; name: string }[] }[];
}

export function SubscribeForm({ regions, groups }: Props) {
  const [channel, setChannel] = useState<Channel>("email");
  const [target, setTarget] = useState("");
  const [picked, setPicked] = useState<string[]>(regions.map((r) => r.id));
  const [allComponents, setAllComponents] = useState(true);
  const [components, setComponents] = useState<string[]>(groups.flatMap((g) => g.components.map((c) => c.id)));
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { channel: Channel; target: string; regions: string[]; count: number }>(null);
  const [copied, setCopied] = useState(false);
  const doneRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const total = groups.reduce((n, g) => n + g.components.length, 0);
  const regionLabel = (id: string) => regions.find((r) => r.id === id)?.label ?? id;
  const feedPath = picked.length === 1 ? `/feed/${picked[0]}.atom` : "/feed/all.atom";
  const feedUrl = `${STATUS_URL}${feedPath}`;

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  function validate(): string {
    if (picked.length === 0) return "Choose at least one region.";
    if (!allComponents && components.length === 0) return "Choose at least one component, or follow everything.";
    if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) return "Enter a valid email address.";
    if (channel === "webhook" && !/^https:\/\/[^\s]+$/.test(target)) return "Enter an https URL for the webhook.";
    if (channel === "slack" && !/^https:\/\/hooks\.slack\.com\/services\/[^\s]+$/.test(target))
      return "Paste a Slack incoming webhook URL. It starts with https://hooks.slack.com/services/.";
    return "";
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const msg = validate();
    setError(msg);
    if (msg) {
      inputRef.current?.focus();
      return;
    }
    setDone({ channel, target, regions: picked, count: allComponents ? total : components.length });
    requestAnimationFrame(() => doneRef.current?.focus());
  }

  if (done) {
    const where = done.regions.length === regions.length ? "every region" : done.regions.map(regionLabel).join(", ");
    const scope = done.count === total ? "all components" : `${done.count} ${done.count === 1 ? "component" : "components"}`;
    const what =
      done.channel === "email"
        ? `We sent a confirmation link to ${done.target}. Updates start once you click it.`
        : done.channel === "slack"
          ? "We posted a test message to that Slack channel. Updates will follow there."
          : `We sent a signed test event to ${done.target}. Verify the signature with your workspace's webhook secret.`;
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="panel p-6 outline-none md:p-8">
        <div className="flex items-start gap-3">
          <svg className="mt-1 shrink-0 s-operational" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="m8.5 12.5 2.5 2.5 4.5-5" />
          </svg>
          <div>
            <h2 className="text-[22px] font-medium tracking-[-0.02em] text-ink">You are subscribed</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-body">{what}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-body">
              You will hear about {scope} in {where}.
            </p>
            <p className="mt-4 text-sm text-muted">This demo stores nothing and sends nothing.</p>
            <button
              type="button"
              onClick={() => {
                setDone(null);
                setTarget("");
              }}
              className="btn-outline mt-6"
            >
              Add another subscription
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-10">
      <fieldset>
        <legend className="text-[20px] font-medium tracking-[-0.01em] text-ink">How should we tell you?</legend>
        <div className="mt-4 grid grid-cols-2 border border-border bg-card md:grid-cols-4">
          {CHANNELS.map((c, i) => (
            <label
              key={c.id}
              className={`relative flex min-h-[4.5rem] cursor-pointer flex-col justify-center px-4 py-3 text-left has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-[var(--foreground)] ${
                channel === c.id ? "bg-[var(--btn)] text-[var(--btn-fg)]" : "text-ink hover:bg-hover"
              } ${i % 2 === 0 ? "border-r border-border" : ""} ${i < 2 ? "border-b border-border md:border-b-0" : ""} ${i === 1 ? "md:border-r" : ""}`}
            >
              <input
                type="radio"
                name="channel"
                value={c.id}
                checked={channel === c.id}
                onChange={() => {
                  setChannel(c.id);
                  setError("");
                  setTarget("");
                }}
                className="sr-only"
              />
              <span className="text-[15px] font-medium">{c.label}</span>
              <span className={`mt-0.5 text-xs ${channel === c.id ? "opacity-80" : "text-muted"}`}>{c.hint}</span>
            </label>
          ))}
        </div>

        <div className="mt-6">
          {channel === "feed" ? (
            <div className="panel p-5">
              <p className="text-[15px] text-body">
                Feeds need no sign-up. Pick one region below for a region-only feed, or keep them all.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <label htmlFor="feed-url" className="sr-only">
                  Atom feed URL
                </label>
                <input id="feed-url" readOnly value={feedUrl} className="field font-mono text-[13px]" />
                <button
                  type="button"
                  className="btn shrink-0"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(feedUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? "Copied" : "Copy URL"}
                </button>
              </div>
              <p className="mt-3 text-sm text-muted" aria-live="polite">
                {copied ? "Feed URL copied to the clipboard." : ""}
              </p>
              <p className="mt-1 text-sm text-muted">
                Machine-readable state for monitoring:{" "}
                <a href="/api/status.json" className="font-mono text-ink underline underline-offset-2">
                  /api/status.json
                </a>
              </p>
            </div>
          ) : (
            <label className="grid gap-1.5 text-sm text-muted">
              {channel === "email" ? "Work email" : channel === "webhook" ? "Endpoint URL" : "Slack incoming webhook URL"}
              <input
                ref={inputRef}
                type={channel === "email" ? "email" : "url"}
                inputMode={channel === "email" ? "email" : "url"}
                autoComplete={channel === "email" ? "email" : "off"}
                placeholder={
                  channel === "email"
                    ? "security@yourcompany.com"
                    : channel === "webhook"
                      ? "https://ops.yourcompany.com/hooks/piisafe"
                      : "https://hooks.slack.com/services/T000/B000/XXXX"
                }
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                aria-invalid={error && !target.trim() ? true : undefined}
                aria-describedby="form-error"
                className="field"
              />
            </label>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-[20px] font-medium tracking-[-0.01em] text-ink">Regions</legend>
        <p className="mt-1 text-sm text-muted">Global services such as the dashboard and SDKs are always included.</p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
          {regions.map((r) => (
            <label key={r.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-ink">
              <input
                type="checkbox"
                checked={picked.includes(r.id)}
                onChange={() => setPicked((p) => toggle(p, r.id))}
                className="size-[18px] accent-[var(--btn)]"
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>

      {channel !== "feed" && (
        <fieldset>
          <legend className="text-[20px] font-medium tracking-[-0.01em] text-ink">Components</legend>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-ink">
            <input
              type="checkbox"
              checked={allComponents}
              onChange={(e) => setAllComponents(e.target.checked)}
              className="size-[18px] accent-[var(--btn)]"
            />
            Everything, including components added later
          </label>
          {!allComponents && (
            <div className="mt-4 grid gap-6 sm:grid-cols-2">
              {groups.map((g) => (
                <div key={g.id}>
                  <p className="text-sm font-medium text-ink">{g.name}</p>
                  {g.components.map((c) => (
                    <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[15px] text-body">
                      <input
                        type="checkbox"
                        checked={components.includes(c.id)}
                        onChange={() => setComponents((l) => toggle(l, c.id))}
                        className="size-[18px] shrink-0 accent-[var(--btn)]"
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </fieldset>
      )}

      <div>
        <p id="form-error" className="mb-4 text-sm s-major empty:hidden" role="alert">
          {error}
        </p>
        {channel !== "feed" && (
          <button type="submit" className="btn">
            Subscribe
          </button>
        )}
      </div>
    </form>
  );
}
