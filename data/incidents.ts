import type { Incident } from "@/lib/types";

/**
 * The moment the sample data describes. Everything (bars, current state,
 * latency) is computed relative to this so the build is deterministic.
 */
export const AS_OF = "2026-11-23T13:40:00Z";

/** Newest first. Sample data only. */
export const INCIDENTS: Incident[] = [
  {
    id: "apac-siem-export-delay",
    title: "Delayed audit export to Splunk and Datadog in APAC",
    impact: "degraded",
    regions: ["apac"],
    components: ["siem-export"],
    startedAt: "2026-11-23T11:52:00Z",
    updates: [
      {
        status: "monitoring",
        at: "2026-11-23T13:18:00Z",
        body: "The backlog is draining. New audit events are reaching Splunk and Datadog within 4 minutes, down from 38. No events were dropped, and the hash chain on the source log is intact. We will resolve this once delivery is back under 30 seconds.",
      },
      {
        status: "identified",
        at: "2026-11-23T12:31:00Z",
        body: "A partition rebalance in the APAC export queue left two consumers idle. We have restarted them with the previous assignment. Audit log writes are not affected; only delivery to external destinations is delayed.",
      },
      {
        status: "investigating",
        at: "2026-11-23T11:58:00Z",
        body: "Audit events from APAC vaults are arriving late in Splunk and Datadog. Snowflake and BigQuery exports look normal. We are investigating.",
      },
    ],
    customerImpact:
      "Audit events from APAC workspaces reached Splunk and Datadog up to 38 minutes late. Events are written to the PIIsafe audit log on time and nothing is lost. Alerts in your SIEM that depend on these events may fire late.",
  },
  {
    id: "canada-kms-grant-rotation",
    title: "Customer-managed key grant rotation, Canada",
    impact: "maintenance",
    regions: ["canada"],
    components: ["cmk"],
    startedAt: "2026-11-26T07:00:00Z",
    resolvedAt: "2026-11-26T08:00:00Z",
    updates: [
      {
        status: "scheduled",
        at: "2026-11-19T15:10:00Z",
        body: "We will rotate the AWS KMS grants PIIsafe uses to wrap and unwrap data keys for Canada vaults. No downtime is expected. Wrap and unwrap calls may take up to 400 ms longer for a few seconds per key while each grant is replaced. You do not need to change your key policy.",
      },
    ],
    customerImpact:
      "No downtime expected. Brief added latency on key wrap and unwrap for Canada vaults that use customer-managed keys.",
  },
  {
    id: "us-canada-mfa-timeouts",
    title: "Identity and MFA check timeouts in US and Canada",
    impact: "partial",
    regions: ["us", "canada"],
    components: ["identity-mfa", "detokenize-api"],
    startedAt: "2026-11-17T19:03:00Z",
    resolvedAt: "2026-11-17T19:31:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-11-17T19:44:00Z",
        body: "Claim lookups have been healthy for 13 minutes. Detokenize requests that need an MFA-strength check are succeeding normally. This incident is resolved.",
      },
      {
        status: "monitoring",
        at: "2026-11-17T19:31:00Z",
        body: "Our upstream identity provider has recovered. We are watching claim lookup latency.",
      },
      {
        status: "investigating",
        at: "2026-11-17T19:09:00Z",
        body: "Detokenize requests that require a fresh MFA-strength check are timing out for some workspaces using Auth0 in the US and Canada. Requests covered by a cached policy decision are unaffected.",
      },
    ],
    customerImpact:
      "About 11% of detokenize requests that needed a fresh MFA-strength check returned 503 for 28 minutes. Tokenization, vault storage and audit logging were not affected.",
    report: {
      summary:
        "An upstream identity provider slowed down in two North American regions. Our policy gate waited the full 5 seconds on each claim lookup instead of failing fast.",
      rootCause:
        "The policy gate's call to the identity provider had a 5 second timeout and no circuit breaker. When the provider's p95 rose above 4 seconds, detokenize workers in the US and Canada filled up waiting on claim lookups.",
      changes: [
        "Claim lookups now time out after 800 ms and return a clear policy_unavailable error your app can retry.",
        "A per-provider circuit breaker stops new lookups for 10 seconds after repeated failures.",
        "We alert on identity provider p95 per region, not only on our own error rate.",
      ],
    },
  },
  {
    id: "canada-snowflake-export-delay",
    title: "Snowflake export delayed in Canada",
    impact: "degraded",
    regions: ["canada"],
    components: ["siem-export"],
    startedAt: "2026-11-12T16:25:00Z",
    resolvedAt: "2026-11-12T17:46:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-11-12T17:46:00Z",
        body: "All delayed events have been loaded into Snowflake. This incident is resolved.",
      },
      {
        status: "identified",
        at: "2026-11-12T16:52:00Z",
        body: "Snowpipe loads into customer accounts in the Canada region are being throttled. We have reduced batch size and are replaying the backlog.",
      },
      {
        status: "investigating",
        at: "2026-11-12T16:31:00Z",
        body: "Audit events for Canada workspaces are arriving late in Snowflake. Other destinations are on time.",
      },
    ],
    customerImpact:
      "Audit events reached Snowflake up to 52 minutes late for Canada workspaces. No events were lost.",
  },
  {
    id: "eu-detokenize-latency",
    title: "Elevated detokenize latency in the EU region",
    impact: "partial",
    regions: ["eu"],
    components: ["detokenize-api", "proxy"],
    startedAt: "2026-11-04T08:47:00Z",
    resolvedAt: "2026-11-04T11:02:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-11-04T11:20:00Z",
        body: "Detokenize p95 in the EU has been at its normal level of about 48 ms since 11:02 UTC. The post-incident report is below.",
      },
      {
        status: "monitoring",
        at: "2026-11-04T10:41:00Z",
        body: "The configuration change has been rolled back on all EU policy workers. p95 is falling and is now under 120 ms. We are monitoring.",
      },
      {
        status: "identified",
        at: "2026-11-04T09:38:00Z",
        body: "A policy cache configuration change deployed to the EU region this morning is causing most detokenize calls to re-evaluate attribute-based policies from scratch. We are rolling it back one availability zone at a time.",
      },
      {
        status: "investigating",
        at: "2026-11-04T08:59:00Z",
        body: "Detokenize requests in the EU region are slower than normal and some are timing out. Tokenization is not affected. Other regions are not affected.",
      },
    ],
    customerImpact:
      "For 2 hours 15 minutes, detokenize requests in the EU region had a p95 of up to 1.9 seconds, against a normal 48 ms. 6.2% of requests took longer than 2 seconds and 0.8% hit the 5 second client timeout. The drop-in proxy was slow to return detokenized responses for the same reason. Tokenize calls, vault storage and audit logging in the EU were normal. No other region was affected.",
    report: {
      summary:
        "A cache setting meant for one policy type was applied to every attribute-based policy in the EU region. Each detokenize call then checked identity claims again instead of using a cached decision.",
      rootCause:
        "We shortened the policy decision cache from 60 seconds to 5 seconds for policies that check MFA strength, so that step-up MFA takes effect sooner. The change matched on the wrong policy attribute and applied to every attribute-based policy in the region. Policy workers then made an identity lookup on almost every detokenize call, and the lookup pool saturated. We did not move EU traffic to another region: region-pinned vaults mean EU plaintext is never served from outside the EU, so recovery happened in place, one availability zone at a time.",
      changes: [
        "Policy cache changes now go to one availability zone first, with an automatic rollback if detokenize p95 rises above 250 ms.",
        "The cache rule matches on policy ID, not on a policy attribute.",
        "Detokenize p95 per region is now a paging alert. Before this incident it was a dashboard only.",
        "This status page now shows each component per region, so a regional problem no longer reads as a global one.",
      ],
    },
  },
  {
    id: "python-sdk-install-failures",
    title: "Python SDK installs failing from our package mirror",
    impact: "degraded",
    regions: ["global"],
    components: ["sdks"],
    startedAt: "2026-10-28T13:05:00Z",
    resolvedAt: "2026-10-28T14:58:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-10-28T14:58:00Z",
        body: "piisafe 3.4.1 is published with the correct checksums. Pinned installs of 3.4.0 work again. This incident is resolved.",
      },
      {
        status: "identified",
        at: "2026-10-28T13:40:00Z",
        body: "The 3.4.0 wheel on our mirror has a checksum that does not match the one on PyPI. Installs with hash checking turned on fail. Installing from PyPI directly works.",
      },
    ],
    customerImpact:
      "pip installs of the Python SDK 3.4.0 with --require-hashes failed for about 2 hours. Running services were not affected.",
  },
  {
    id: "apac-database-upgrade",
    title: "Vault database engine upgrade, APAC",
    impact: "maintenance",
    regions: ["apac"],
    components: ["vault-storage"],
    startedAt: "2026-10-24T16:00:00Z",
    resolvedAt: "2026-10-24T17:10:00Z",
    updates: [
      {
        status: "completed",
        at: "2026-10-24T17:10:00Z",
        body: "The upgrade is complete in all three APAC availability zones. No requests failed during the window.",
      },
      {
        status: "in_progress",
        at: "2026-10-24T16:00:00Z",
        body: "Maintenance has started. Each availability zone is upgraded in turn while the other two serve traffic.",
      },
      {
        status: "scheduled",
        at: "2026-10-17T09:00:00Z",
        body: "We will upgrade the database engine behind APAC vault storage. No downtime is expected.",
      },
    ],
    customerImpact: "None expected. Writes may see an extra 20 to 40 ms during failover between zones.",
  },
  {
    id: "us-tokenize-errors",
    title: "Partial tokenize failures in the US region",
    impact: "partial",
    regions: ["us"],
    components: ["tokenize-api", "fpt", "apis"],
    startedAt: "2026-10-17T14:12:00Z",
    resolvedAt: "2026-10-17T14:41:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-10-17T15:05:00Z",
        body: "Error rates have been normal since 14:41 UTC. A post-incident report is below.",
      },
      {
        status: "identified",
        at: "2026-10-17T14:27:00Z",
        body: "Crypto workers in one US availability zone are failing health checks after a library upgrade, but the load balancer is still sending them traffic. We are draining that zone.",
      },
      {
        status: "investigating",
        at: "2026-10-17T14:16:00Z",
        body: "Some tokenize requests in the US region are returning 502. We are investigating.",
      },
    ],
    customerImpact:
      "About a third of tokenize and format-preserving token requests in the US region returned 502 for 29 minutes. Retries usually succeeded on the second attempt. Detokenization and stored data were not affected.",
    report: {
      summary:
        "A crypto library upgrade broke one availability zone, and the load balancer kept routing to it.",
      rootCause:
        "An HSM client library upgrade rolled out to one US availability zone first, as designed. The new version failed to open sessions under load. The load balancer's health check only tested the process, not an encrypt call, so it kept sending a third of traffic to the broken zone.",
      changes: [
        "Health checks now perform a real encrypt and decrypt against a canary key.",
        "Library upgrades to crypto workers wait 30 minutes in one zone under production load before going further.",
      ],
    },
  },
  {
    id: "uk-proxy-restarts",
    title: "Drop-in proxy restarting in the UK region",
    impact: "degraded",
    regions: ["uk"],
    components: ["proxy"],
    startedAt: "2026-10-09T10:14:00Z",
    resolvedAt: "2026-10-09T11:03:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-10-09T11:03:00Z",
        body: "Memory usage is stable after the fix. This incident is resolved.",
      },
      {
        status: "identified",
        at: "2026-10-09T10:31:00Z",
        body: "Large multipart uploads are pushing proxy instances over their memory limit. We are deploying a fix that streams those bodies instead of buffering them.",
      },
    ],
    customerImpact:
      "Some proxied requests in the UK region were retried after an instance restart, adding up to 3 seconds of latency. No requests were lost.",
  },
  {
    id: "dashboard-okta-sso",
    title: "Dashboard login failing for Okta SSO users",
    impact: "partial",
    regions: ["global"],
    components: ["dashboard"],
    startedAt: "2026-10-02T16:20:00Z",
    resolvedAt: "2026-10-02T17:05:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-10-02T17:05:00Z",
        body: "Okta SSO sign-in works again. Sessions that were already open were never affected.",
      },
      {
        status: "identified",
        at: "2026-10-02T16:38:00Z",
        body: "A dashboard release rejected Okta responses signed with a rotated certificate. We are rolling back.",
      },
      {
        status: "investigating",
        at: "2026-10-02T16:24:00Z",
        body: "Users signing in to the dashboard with Okta SSO see an error. Email and Auth0 sign-in work. The API is not affected.",
      },
    ],
    customerImpact:
      "Users who sign in with Okta could not open the dashboard for 45 minutes. API traffic, tokenization and detokenization were not affected.",
    report: {
      summary: "A dashboard release cached Okta's signing certificate and did not refresh it after Okta rotated it.",
      rootCause:
        "The new SAML library pinned the identity provider certificate at startup. Okta rotated its signing certificate for several tenants that afternoon, and responses signed with the new certificate were rejected.",
      changes: [
        "Certificates are refreshed from the IdP metadata URL on a signature failure, once, before rejecting.",
        "Our end-to-end login tests now run against an Okta tenant that rotates certificates daily.",
      ],
    },
  },
  {
    id: "uk-audit-write-delays",
    title: "Audit log writes delayed in the UK region",
    impact: "degraded",
    regions: ["uk"],
    components: ["audit-writes"],
    startedAt: "2026-09-21T07:40:00Z",
    resolvedAt: "2026-09-21T10:35:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-09-21T10:35:00Z",
        body: "Write latency is back to normal and the hash chain verification job reports no gaps. This incident is resolved.",
      },
      {
        status: "identified",
        at: "2026-09-21T08:22:00Z",
        body: "A storage volume in one UK zone is slow. Audit writes are still confirmed before each API call returns, so calls that write audit entries are slower. We are moving the log leader to another zone.",
      },
    ],
    customerImpact:
      "API calls in the UK region were 80 to 140 ms slower because each one waits for its audit entry to be written. No audit entries were lost or written out of order.",
  },
  {
    id: "eu-vault-maintenance",
    title: "Vault storage maintenance, EU",
    impact: "maintenance",
    regions: ["eu"],
    components: ["vault-storage"],
    startedAt: "2026-09-14T02:00:00Z",
    resolvedAt: "2026-09-14T03:30:00Z",
    updates: [
      {
        status: "completed",
        at: "2026-09-14T03:30:00Z",
        body: "Maintenance is complete. Replicas and backups remained in the EU throughout.",
      },
      {
        status: "scheduled",
        at: "2026-09-07T12:00:00Z",
        body: "We will move EU vault storage to new encrypted volumes. Data, replicas and backups stay in the EU. No downtime is expected.",
      },
    ],
    customerImpact: "None. Reads and writes continued during the window.",
  },
  {
    id: "apac-detokenize-outage",
    title: "Detokenize API unavailable in APAC",
    impact: "major",
    regions: ["apac"],
    components: ["detokenize-api", "proxy"],
    startedAt: "2026-09-03T05:40:00Z",
    resolvedAt: "2026-09-03T06:02:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-09-03T06:15:00Z",
        body: "Detokenize has been healthy since 06:02 UTC. A post-incident report is below.",
      },
      {
        status: "identified",
        at: "2026-09-03T05:51:00Z",
        body: "An intermediate certificate on the APAC detokenize endpoint expired. A renewed certificate is being deployed now.",
      },
      {
        status: "investigating",
        at: "2026-09-03T05:44:00Z",
        body: "All detokenize requests in APAC are failing with TLS errors. Tokenization is working.",
      },
    ],
    customerImpact:
      "Every detokenize request in the APAC region failed for 22 minutes. Apps could still capture and tokenize new data. No data was exposed: requests failed closed.",
    report: {
      summary: "An intermediate TLS certificate on one regional endpoint expired because it was missed by our renewal job.",
      rootCause:
        "The APAC detokenize endpoint was the only one still using a certificate chain issued before we moved renewals to automation. Our expiry monitor checked the leaf certificate, which was valid, and not the intermediate.",
      changes: [
        "Every regional endpoint now uses the automated chain.",
        "The expiry monitor checks every certificate in the served chain and alerts 30 days out.",
      ],
    },
  },
  {
    id: "global-tokenize-latency",
    title: "Elevated tokenize latency in all regions",
    impact: "degraded",
    regions: ["us", "eu", "uk", "canada", "apac"],
    components: ["tokenize-api", "fpt"],
    startedAt: "2026-08-30T21:10:00Z",
    resolvedAt: "2026-08-30T21:52:00Z",
    updates: [
      {
        status: "resolved",
        at: "2026-08-30T21:52:00Z",
        body: "The release has been rolled back and tokenize latency is normal in every region.",
      },
      {
        status: "investigating",
        at: "2026-08-30T21:18:00Z",
        body: "Tokenize p95 is about 3 times normal in every region after a release. We are rolling back.",
      },
    ],
    customerImpact:
      "Tokenize p95 rose to between 90 and 140 ms in all regions for 42 minutes. No requests failed.",
  },
];

export function incidentById(id: string): Incident | undefined {
  return INCIDENTS.find((i) => i.id === id);
}
