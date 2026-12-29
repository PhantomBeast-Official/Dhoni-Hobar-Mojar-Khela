export * from "./auth";

export interface ApiErrorBody {
  code: string;
  messageKey: string;
  fields?: Record<string, string>;
}
