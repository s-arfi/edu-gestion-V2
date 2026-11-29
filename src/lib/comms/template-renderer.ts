import type { TemplateVariables } from "./types";

const VAR_PATTERN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function renderTemplate(
  template: string,
  variables: TemplateVariables
): string {
  return template.replace(VAR_PATTERN, (_, key: string) => {
    const value = variables[key];
    return value == null || value === "" ? "" : String(value);
  });
}

export function extractTemplateVariables(template: string): string[] {
  const keys = new Set<string>();
  for (const match of template.matchAll(VAR_PATTERN)) {
    keys.add(match[1]);
  }
  return [...keys];
}

export function previewTemplate(
  subject: string | null | undefined,
  body: string,
  variables: TemplateVariables
): { subject: string; body: string } {
  return {
    subject: renderTemplate(subject || "", variables),
    body: renderTemplate(body, variables),
  };
}
