export const retention = { inbox: 90, important: null, suspect: 7, spam: 3 } as const;
export type Folder = keyof typeof retention;
export type Category = Exclude<Folder, 'important'>;
export const folders = Object.keys(retention) as Folder[];

export interface Summary {
  subject: string;
  name: string;
  from: string;
  envelopeFrom?: string;
  to: string;
  preview: string;
  previewUnavailable?: boolean;
  attachments: boolean;
  category: Category;
  reason: string;
}
export interface Mail extends Summary {
  id: string;
  folder: Folder;
  received: number;
  expires: number | null;
  size: number;
}
export interface Page {
  messages: Mail[];
  cursor?: string;
}
export interface IdPage {
  ids: string[];
  cursor?: string;
}
export interface Session {
  email: string;
  domains: string[];
  demo: boolean;
}

export function csv(input = '') {
  return [
    ...new Set(
      input
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function validDomain(domain: string) {
  return (
    domain.length <= 253 &&
    domain.includes('.') &&
    domain.split('.').every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))
  );
}
