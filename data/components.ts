import type { Component, ComponentGroup } from "@/lib/types";

export const GROUPS: ComponentGroup[] = [
  {
    id: "capture",
    name: "Capture and tokenization",
    description: "Sensitive fields are tokenized at capture; your database keeps the token.",
  },
  {
    id: "detokenization",
    name: "Detokenization and policy gate",
    description: "Plaintext is released only when policy, identity and MFA checks allow it.",
  },
  {
    id: "vaults",
    name: "Vaults and keys",
    description: "Region-pinned ciphertext storage and customer-managed key operations.",
  },
  {
    id: "audit",
    name: "Audit and SIEM streaming",
    description: "The hash-chained audit log and real-time export to your security tools.",
  },
  {
    id: "developer",
    name: "Developer surface",
    description: "APIs, SDKs, the drop-in proxy and the dashboard.",
  },
];

export const COMPONENTS: Component[] = [
  {
    id: "tokenize-api",
    name: "Tokenize API",
    group: "capture",
    scope: "regional",
    description: "POST /v1/tokenize and batch tokenization",
  },
  { id: "fpt", name: "Format-preserving tokens", group: "capture", scope: "regional", description: "Card, SSN and email-shaped tokens" },
  {
    id: "detokenize-api",
    name: "Detokenize API",
    group: "detokenization",
    scope: "regional",
    description: "Policy-checked plaintext release",
  },
  {
    id: "identity-mfa",
    name: "Identity and MFA checks",
    group: "detokenization",
    scope: "regional",
    description: "Okta and Auth0 claims, MFA strength, just-in-time access",
  },
  {
    id: "vault-storage",
    name: "Vault storage",
    group: "vaults",
    scope: "regional",
    description: "Ciphertext, replicas and backups, kept in-region",
  },
  {
    id: "cmk",
    name: "Customer-managed keys (AWS KMS)",
    group: "vaults",
    scope: "regional",
    description: "Wrap, unwrap and rotation against your KMS key",
  },
  { id: "audit-writes", name: "Audit log writes", group: "audit", scope: "regional", description: "Append-only, hash-chained access log" },
  {
    id: "siem-export",
    name: "Splunk, Datadog, Snowflake and BigQuery export",
    group: "audit",
    scope: "regional",
    description: "Real-time audit streaming to your SIEM and warehouse",
  },
  { id: "apis", name: "REST and gRPC APIs", group: "developer", scope: "regional", description: "Public API gateway" },
  { id: "sdks", name: "SDKs", group: "developer", scope: "global", description: "Package downloads for Node, Python, Go, Java and .NET" },
  {
    id: "proxy",
    name: "Drop-in proxy",
    group: "developer",
    scope: "regional",
    description: "Tokenizes requests and detokenizes responses in-line",
  },
  {
    id: "dashboard",
    name: "Dashboard and login",
    group: "developer",
    scope: "global",
    description: "app.piisafe.io, SSO and team management",
  },
];

export function componentById(id: string): Component | undefined {
  return COMPONENTS.find((c) => c.id === id);
}
