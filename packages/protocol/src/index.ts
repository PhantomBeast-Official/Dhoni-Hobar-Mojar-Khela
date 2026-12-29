export * from "./auth";
export * from "./room";

export interface ApiErrorBody {
  code: string;
  messageKey: string;
  fields?: Record<string, string>;
}
