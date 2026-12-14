// Chapter V copy and links. TODO(content): real URLs (vision §16 Q11). A link with an empty
// href renders as a disabled placeholder.

/** `profile`: a page about Michael somewhere else; search engines are told it is him too (lib/seo.ts). */
export type ContactLink = { label: string; href: string; note: string; profile?: boolean };

export const contact = {
  intro: "TODO(content): an invitation to reach out.",
  rest: "Rest at the bonfire",
  menuTitle: "Send word",
  pending: "TODO(content): link",
  links: [
    { label: "GitHub", href: "", note: "TODO(content)", profile: true },
    { label: "LinkedIn", href: "", note: "TODO(content)", profile: true },
    { label: "Email", href: "", note: "TODO(content)" },
    { label: "Résumé", href: "", note: "TODO(content)" },
  ] satisfies ContactLink[],
  ending: "TODO(content): a closing line.",
} as const;
