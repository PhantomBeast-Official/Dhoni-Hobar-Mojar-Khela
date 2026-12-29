export * from "./auth";
export * from "./room";
export * from "./game";

export interface ApiErrorBody {
  code: string;
  messageKey: string;
  fields?: Record<string, string>;
}
