/**
 * Standard roles of the "People and Organization Definition Standard", in its order. The names match
 * the formal names in the standard. A project may add its own roles in pm-roles.yaml; see
 * project-roles.ts for the shape of a Role code and the set a project accepts.
 */
export const STANDARD_ROLES = [
  { code: "PO", name: "Project Owner" },
  { code: "PM", name: "Project Manager" },
  { code: "BA", name: "Business Analyst" },
  { code: "ARC", name: "Architect" },
  { code: "DEV", name: "Developer" },
  { code: "QE", name: "Quality Engineer" },
  { code: "UX", name: "UX / Documentation Designer" },
  { code: "OPS", name: "Operations / Release Manager" },
] as const;
