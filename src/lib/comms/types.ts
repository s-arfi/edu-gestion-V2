export type TemplateVariables = {
  nom_etudiant?: string;
  nom_parent?: string;
  matiere?: string;
  date?: string;
  heure?: string;
  taux_absence?: string;
  nom_etablissement?: string;
  [key: string]: string | undefined;
};

export type ChannelAvailability = "email" | "whatsapp" | "both" | "none" | "any";

export type RecipientKind = "STUDENT" | "PARENT";

export type ContactRecipient = {
  kind: RecipientKind;
  studentId: string;
  studentName: string;
  parentId?: string;
  parentName?: string;
  email?: string | null;
  phone?: string | null;
  classId?: string | null;
  className?: string | null;
  trackId?: string | null;
  trackName?: string | null;
  academicYearId?: string | null;
  hasEmail: boolean;
  hasWhatsApp: boolean;
  optOut: boolean;
  phoneInvalid: boolean;
  duplicateEmail?: boolean;
  duplicatePhone?: boolean;
};

export type RecipientFilters = {
  academicYearId?: string;
  trackId?: string;
  classId?: string;
  q?: string;
  channel?: ChannelAvailability;
  includeOptOut?: boolean;
};

export const TEMPLATE_KEYS = [
  "ABSENCE",
  "ABSENCE_REPETITIVE",
  "ABSENCE_THRESHOLD",
  "GRADES_PUBLISHED",
  "JUSTIFICATIF_MANQUANT",
  "ADMIN_CUSTOM",
] as const;

export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export const ABSENCE_PERCENT_PER_UNJUSTIFIED = 3;
export const ABSENCE_EXAM_BLOCK_THRESHOLD_PERCENT = 15;
