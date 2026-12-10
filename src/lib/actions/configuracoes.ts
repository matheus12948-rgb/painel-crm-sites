"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { assertAdmin } from "@/lib/supabase/admin-guard";
import { MODO_DEMO } from "@/lib/demo";
import { STORAGE_PUBLICO } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Resposta } from "@/components/Formulario";
import { digitos, ErroCampo, imagem, mensagemErro, revalidar, texto } from "./util";

export type DadosMarca = {
  company_name: string;
  owner_name: string;
  primary_color: string;
  logo_url: string | null;
  avatar_url: string | null;
};

function validarImagemTexto(valor: string | null | undefined) {
  const v = String(valor ?? "").trim();
  if (!v) return null;
  if (!v.startsWith(STORAGE_PUBLICO) || v.length > 500) {
    throw new ErroCampo("Imagem inválida. Envie de novo pelo botão de upload.");
  }
  return v;
}

/** Salva apenas os campos da seção "Sua marca" (usado pelo salvamento automático). */
export async function salvarMarca(entrada: DadosMarca): Promise<Resposta> {
  try {
    const supabase = await assertAdmin();
    const company_name = String(entrada.company_name ?? "").trim();
    if (!company_name) throw new ErroCampo('Preencha o campo "Nome do estúdio".');
    if (company_name.length > 60) throw new ErroCampo('O campo "Nome do estúdio" passou de 60 caracteres.');

    const owner_name = String(entrada.owner_name ?? "").trim();
    if (owner_name.length > 60) throw new ErroCampo('O campo "Seu nome" passou de 60 caracteres.');

    const primary_color = String(entrada.primary_color ?? "").trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(primary_color)) throw new ErroCampo("Cor inválida. Use o formato #4a47d6.");

    const dados: Partial<DadosMarca> = {
      company_name,
      owner_name,
      primary_color,
      logo_url: validarImagemTexto(entrada.logo_url),
      avatar_url: validarImagemTexto(entrada.avatar_url),
    };

    // demonstração: imagens não mudam (o envio também é bloqueado no Storage)
    if (MODO_DEMO) {
      delete dados.logo_url;
      delete dados.avatar_url;
    }

    const { data, error } = await supabase.from("settings").update(dados).eq("id", 1).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new ErroCampo("Não foi possível atualizar sua marca. Verifique suas permissões ou entre novamente.");

    revalidar();
    return { ok: "Salvo" };
  } catch (e) {
    return mensagemErro(e);
  }
}

export async function salvarConfiguracoes(_: Resposta, fd: FormData): Promise<Resposta> {
  try {
    const supabase = await assertAdmin();
    const cor = texto(fd, "primary_color", 7).toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(cor)) throw new ErroCampo("Cor inválida. Use o formato #4a47d6.");
    const modelo = texto(fd, "charge_template", 1000, true, "Mensagem de cobrança");
    const dados = {
      company_name: texto(fd, "company_name", 60, true, "Nome do estúdio"),
      owner_name: texto(fd, "owner_name", 60),
      whatsapp: digitos(fd, "whatsapp", 15, "WhatsApp"),
      pix_key: texto(fd, "pix_key", 120),
      charge_template: modelo,
      primary_color: cor,
      logo_url: imagem(fd, "logo_url"),
      avatar_url: imagem(fd, "avatar_url"),
    };
    // demonstração: imagens não mudam (o envio também é bloqueado no Storage)
    if (MODO_DEMO) {
      delete (dados as Partial<typeof dados>).logo_url;
      delete (dados as Partial<typeof dados>).avatar_url;
    }
    const { data, error } = await supabase.from("settings").update(dados).eq("id", 1).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new ErroCampo("Não foi possível atualizar as configurações. Verifique suas permissões ou entre novamente.");
    revalidar();
    return { ok: "Configurações salvas. O painel já está com a sua marca." };
  } catch (e) {
    return mensagemErro(e);
  }
}

export async function definirTema(tema: "claro" | "escuro" | "sistema") {
  const c = await cookies();
  if (tema === "sistema") c.delete("tema");
  else c.set("tema", tema, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidar();
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(MODO_DEMO ? "/demo" : "/entrar");
}
