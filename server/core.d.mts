export interface Catalog {
  name: string;
  about?: string;
  /** Says what the server covers, for example "the free Kinetic UI set". */
  scope?: string;
  docs?: string;
  components: {
    name: string;
    category: string;
    summary: string;
    description?: string;
    import: string;
    props: string;
    states: Record<string, string>;
    docs: string;
  }[];
  tokens: { cssVar: string; group: string; light: string; dark?: string }[];
  guides: { id: string; title: string; text: string }[];
}
export const SERVER_INFO: { name: string; title: string; version: string };
/** Answers one JSON-RPC message, or returns null for a notification. */
export function createHandler(catalog: Catalog): (message: unknown) => unknown | null;
