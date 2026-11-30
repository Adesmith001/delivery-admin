import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;
export type Row = Record<string, unknown> & { id: string };
export const money = (value: unknown) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0) / 100);
export const label = (value: unknown) =>
  String(value ?? "").replaceAll("_", " ");
export const date = (value: unknown) =>
  value ? new Date(String(value)).toLocaleString("en-NG") : "—";
export const errorMessage = (error: unknown) =>
  error && typeof error === "object" && "message" in error
    ? String(error.message)
    : String(error);
export async function rpc(name: string, args: Record<string, unknown>) {
  if (!db) throw new Error("Connect the operations workspace first.");
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}
