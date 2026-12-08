import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Gera links temporários (1 hora) para arquivos privados. */
export async function linksTemporarios(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const validos = [...new Set(paths.filter((p): p is string => !!p))];
  if (validos.length === 0) return {} as Record<string, string>;
  const { data } = await supabase.storage.from("arquivos").createSignedUrls(validos, 3600);
  const mapa: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  return mapa;
}
