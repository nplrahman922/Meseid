import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(__dirname, "../../../../..");
const DOCS_DIR = path.join(REPO_ROOT, "docs");
const SPECS_DIR = path.join(DOCS_DIR, "specs");
const DOMAINS_DIR = path.join(SPECS_DIR, "domains");
const RTM_PATH = path.join(SPECS_DIR, "traceability-matrix.md");
const SRS_PATH = path.join(DOCS_DIR, "srs/SRS-meseid.md");
const BB_PATH = path.join(DOCS_DIR, "test/pemetaan-blackbox-testing.md");

function walkMd(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMd(full));
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

describe("Spec-Driven & SRS Synchronization Guard (spec_sync)", () => {
  it("memverifikasi seluruh berkas fondasi Spec-Driven, 10 domain spec, RTM, dan SRS formal tersedia", () => {
    expect(fs.existsSync(path.join(SPECS_DIR, "00-constitution.md"))).toBe(true);
    expect(fs.existsSync(path.join(SPECS_DIR, "01-system-architecture.md"))).toBe(true);
    expect(fs.existsSync(path.join(SPECS_DIR, "02-non-functional-requirements.md"))).toBe(true);
    expect(fs.existsSync(path.join(SPECS_DIR, "_templates/feature-spec.template.md"))).toBe(true);
    expect(fs.existsSync(RTM_PATH)).toBe(true);
    expect(fs.existsSync(SRS_PATH)).toBe(true);

    const domainFiles = fs.readdirSync(DOMAINS_DIR).filter((f) => f.endsWith(".spec.md"));
    expect(domainFiles.length).toBe(10);
  });

  it("memastikan setiap ID FR-XX.Y & NFR-XXX-YY di docs/specs/ terpetakan di RTM dan SRS (0 orphan requirements)", () => {
    const rtm = fs.readFileSync(RTM_PATH, "utf8");
    const srs = fs.readFileSync(SRS_PATH, "utf8");

    const domainFiles = fs.readdirSync(DOMAINS_DIR).filter((f) => f.endsWith(".spec.md"));
    const frIds: string[] = [];
    for (const f of domainFiles) {
      const content = fs.readFileSync(path.join(DOMAINS_DIR, f), "utf8");
      for (const m of content.matchAll(/^\|\s*`(FR-\d+\.\d+)`\s*\|/gm)) {
        frIds.push(m[1]);
      }
    }

    const nfrContent = fs.readFileSync(path.join(SPECS_DIR, "02-non-functional-requirements.md"), "utf8");
    const nfrIds = [...nfrContent.matchAll(/^\|\s*`(NFR-[A-Z]+-\d+)`\s*\|/gm)].map((m) => m[1]);

    expect(frIds.length).toBeGreaterThanOrEqual(60);
    expect(nfrIds.length).toBeGreaterThanOrEqual(20);

    for (const id of frIds) {
      expect(rtm).toContain(`\`${id}\``);
      expect(srs).toContain(`\`${id}\``);
    }
    for (const id of nfrIds) {
      expect(rtm).toContain(`\`${id}\``);
      expect(srs).toContain(`\`${id}\``);
    }
  });

  it("memastikan 100% skenario Blackbox (BB-01.1 s/d BB-14.6) terlacak di traceability-matrix.md", () => {
    const bb = fs.readFileSync(BB_PATH, "utf8");
    const rtm = fs.readFileSync(RTM_PATH, "utf8");
    const bbIds = [...bb.matchAll(/^\|\s*`(BB-\d+\.\d+)`\s*\|/gm)].map((m) => m[1]);

    expect(bbIds.length).toBe(74);
    for (const bbId of bbIds) {
      expect(rtm).toContain(`\`${bbId}\``);
    }
  });

  it("memastikan 0 tautan relatif putus dan 0 tautan lokal file:/// di seluruh docs/specs/ & docs/srs/", () => {
    const mdFiles = [...walkMd(SPECS_DIR), ...walkMd(path.join(DOCS_DIR, "srs"))];
    const brokenLinks: string[] = [];

    for (const file of mdFiles) {
      const raw = fs.readFileSync(file, "utf8");
      expect(raw.includes("file:///")).toBe(false);

      for (const m of raw.matchAll(/\]\(([^)]+)\)/g)) {
        const target = m[1].split("#")[0].trim();
        if (!target || target.startsWith("http://") || target.startsWith("https://")) continue;
        // Abaikan placeholder template
        if (target.includes("<") || target.includes("...")) continue;

        const resolved = path.resolve(path.dirname(file), target);
        if (!fs.existsSync(resolved)) {
          brokenLinks.push(`${path.relative(REPO_ROOT, file)} -> ${target}`);
        }
      }
    }

    expect(brokenLinks).toEqual([]);
  });
});
