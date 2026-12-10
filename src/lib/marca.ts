import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { COR_PADRAO, corValida } from "@/lib/tema";
import type { Settings } from "@/lib/types";

export const MARCA_PADRAO = { company_name: "Seu Estúdio", logo_url: null as string | null, primary_color: COR_PADRAO };

/** Nome, logo e cor (públicos: aparecem até na tela de login). Uma leitura por requisição. */
export const lerMarca = cache(async () => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("marca_publica");
    const m = Array.isArray(data) ? data[0] : data;
    if (!m) return MARCA_PADRAO;
    return { company_name: m.company_name as string, logo_url: (m.logo_url as string | null) ?? null, primary_color: corValida(m.primary_color) };
  } catch {
    return MARCA_PADRAO; // banco fora do ar ou variáveis faltando: o painel ainda abre a tela de login
  }
});

/** Configurações completas (só para o admin logado). */
export const lerSettings = cache(async (): Promise<Settings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
  if (error) console.error("[marca] erro ao ler settings:", error.message);
  return {
    company_name: data?.company_name ?? MARCA_PADRAO.company_name,
    owner_name: data?.owner_name ?? "",
    assistant_name: data?.assistant_name || "Assistente",
    logo_url: data?.logo_url ?? null,
    avatar_url: data?.avatar_url ?? null,
    primary_color: corValida(data?.primary_color),
    whatsapp: data?.whatsapp ?? "",
    pix_key: data?.pix_key ?? "",
    charge_template: data?.charge_template ?? "",
    currency: "BRL",
    business_person_type: data?.business_person_type === "pj" ? "pj" : "pf",
    business_document: data?.business_document ?? "",
    business_address: data?.business_address ?? "",
    business_email: data?.business_email ?? "",
    business_city: data?.business_city ?? "",
  };
});
