import { describe, expect, it } from "vitest";
import {
  extractTemplateVariables,
  previewTemplate,
  renderTemplate,
} from "../src/lib/comms/template-renderer";

describe("template-renderer", () => {
  it("substitue les variables dynamiques", () => {
    const out = renderTemplate(
      "Bonjour {{nom_parent}}, {{nom_etudiant}} absent le {{date}} ({{taux_absence}})",
      {
        nom_parent: "Karim",
        nom_etudiant: "Amina",
        date: "01/03/2026",
        taux_absence: "15%",
      }
    );
    expect(out).toBe("Bonjour Karim, Amina absent le 01/03/2026 (15%)");
  });

  it("extrait les clés de template", () => {
    const keys = extractTemplateVariables(
      "{{nom_etudiant}} {{matiere}} {{nom_etablissement}}"
    );
    expect(keys).toEqual(
      expect.arrayContaining(["nom_etudiant", "matiere", "nom_etablissement"])
    );
  });

  it("génère un aperçu sujet + corps", () => {
    const preview = previewTemplate(
      "Notes — {{nom_etudiant}}",
      "Publié le {{date}}",
      { nom_etudiant: "Sara", date: "10/01/2026" }
    );
    expect(preview.subject).toBe("Notes — Sara");
    expect(preview.body).toBe("Publié le 10/01/2026");
  });

  it("remplace les variables manquantes par une chaîne vide", () => {
    expect(renderTemplate("X {{inconnu}} Y", {})).toBe("X  Y");
  });
});
