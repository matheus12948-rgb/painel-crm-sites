export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Início do endereço público dos arquivos do bucket "marca" (logo, fotos). Usado para validar URLs. */
export const STORAGE_PUBLICO = `${(SUPABASE_URL ?? "").replace(/\/+$/, "")}/storage/v1/object/public/marca/`;
