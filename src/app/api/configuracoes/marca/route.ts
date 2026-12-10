import { NextResponse } from "next/server";
import { salvarMarca, type DadosMarca } from "@/lib/actions/configuracoes";

export async function PATCH(request: Request) {
  let body: DadosMarca;
  try {
    body = (await request.json()) as DadosMarca;
  } catch {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }

  const res = await salvarMarca(body);
  if (res?.erro) {
    const status = /permissão|entre de novo/i.test(res.erro) ? 403 : 400;
    return NextResponse.json(res, { status });
  }
  return NextResponse.json(res ?? { ok: "Salvo" });
}
