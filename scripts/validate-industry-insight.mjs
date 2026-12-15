#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function validateIndustryInsight(report) {
  const schema = JSON.parse(readFileSync(path.join(repoRoot, "schemas/industry_insight.schema.json"), "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validateSchema = ajv.compile(schema);
  const errors = [];
  if (!validateSchema(report)) {
    for (const error of validateSchema.errors ?? []) errors.push(`${error.instancePath || "/"} ${error.message}`);
    return errors;
  }

  const ids = new Set();
  for (const item of report.items) {
    if (ids.has(item.id)) errors.push(`/items duplicate id ${item.id}`);
    ids.add(item.id);
  }
  report.briefing.forEach((entry, index) => {
    for (const id of entry.item_ids) {
      if (!ids.has(id)) errors.push(`/briefing/${index} references unknown item ${id}`);
    }
  });
  (report.weekly?.trends ?? []).forEach((trend, index) => {
    for (const id of trend.item_ids ?? []) {
      if (!ids.has(id)) errors.push(`/weekly/trends/${index} references unknown item ${id}`);
    }
  });
  return errors;
}

function parseArgs(argv) {
  const parsed = {};
  for (const item of argv) {
    const match = item.match(/^--([^=]+)=(.*)$/);
    if (match) parsed[match[1]] = match[2];
  }
  return parsed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) {
    console.error("Usage: node scripts/validate-industry-insight.mjs --file=path/to/insight.json");
    process.exit(1);
  }
  try {
    const filePath = path.resolve(process.cwd(), args.file);
    const report = JSON.parse(readFileSync(filePath, "utf8"));
    const errors = validateIndustryInsight(report);
    if (errors.length) {
      console.error(`Industry insight validation failed:\n${errors.join("\n")}`);
      process.exit(1);
    }
    console.log(JSON.stringify({ ok: true, file: filePath, report_date: report.report_date, briefing: report.briefing.length, items: report.items.length }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
