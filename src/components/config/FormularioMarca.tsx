"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { salvarConfiguracoes, type DadosMarca } from "@/lib/actions/configuracoes";
import { hojeISO } from "@/lib/format";
import { corSobre, PALETA_SUGERIDA } from "@/lib/tema";
import type { Settings } from "@/lib/types";
import { CAMPOS_MODELO, preencherModeloEmTrechos } from "@/lib/whatsapp";
import { BotaoEnviar, Formulario } from "../Formulario";
import { Icone } from "../Icone";
import { UploadImagem } from "../UploadImagem";
import { ConversaWhatsApp } from "../whatsapp/ConversaWhatsApp";
import { Campo } from "../ui";

type EstadoSalvamento = "ocioso" | "salvando" | "salvo" | "erro";

const HEX_COR = /^#[0-9a-fA-F]{6}$/;

function normalizarMarca(d: DadosMarca): DadosMarca {
  return {
    company_name: d.company_name.trim(),
    owner_name: d.owner_name.trim(),
    primary_color: d.primary_color.trim().toLowerCase(),
    logo_url: d.logo_url?.trim() || null,
    avatar_url: d.avatar_url?.trim() || null,
  };
}

function marcaIgual(a: DadosMarca, b: DadosMarca) {
  return (
    a.company_name === b.company_name &&
    a.owner_name === b.owner_name &&
    a.primary_color === b.primary_color &&
    a.logo_url === b.logo_url &&
    a.avatar_url === b.avatar_url
  );
}

function validarMarcaLocal(d: DadosMarca): string | null {
  if (!d.company_name.trim()) return 'Preencha o campo "Nome do estúdio".';
  if (!HEX_COR.test(d.primary_color.trim())) return "Cor inválida. Use o formato #4a47d6.";
  return null;
}

export function FormularioMarca({ s }: { s: Settings }) {
  const router = useRouter();
  const [cor, setCor] = useState(s.primary_color);
  const [modelo, setModelo] = useState(s.charge_template);
  const [empresa, setEmpresa] = useState(s.company_name);
  const [dono, setDono] = useState(s.owner_name);
  const [logo, setLogo] = useState(s.logo_url ?? "");
  const [avatar, setAvatar] = useState(s.avatar_url ?? "");
  const [whatsapp, setWhatsapp] = useState(s.whatsapp);
  const [pix, setPix] = useState(s.pix_key);

  const [statusMarca, setStatusMarca] = useState<EstadoSalvamento>("ocioso");
  const [erroMarca, setErroMarca] = useState<string | null>(null);

  const salvoRef = useRef<DadosMarca>(
    normalizarMarca({
      company_name: s.company_name,
      owner_name: s.owner_name,
      primary_color: s.primary_color,
      logo_url: s.logo_url,
      avatar_url: s.avatar_url,
    }),
  );
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salvoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emVooRef = useRef(false);
  const filaRef = useRef<DadosMarca | null>(null);
  const pendenteRef = useRef<DadosMarca | null>(null);
  const montadoRef = useRef(true);

  const snapshotAtual = (sobrescrever?: Partial<DadosMarca>): DadosMarca => ({
    company_name: sobrescrever?.company_name ?? empresa,
    owner_name: sobrescrever?.owner_name ?? dono,
    primary_color: sobrescrever?.primary_color ?? cor,
    logo_url: sobrescrever?.logo_url !== undefined ? sobrescrever.logo_url : logo || null,
    avatar_url: sobrescrever?.avatar_url !== undefined ? sobrescrever.avatar_url : avatar || null,
  });

  // mantém salvoRef alinhado quando o servidor revalida após o botão "Salvar configurações"
  useEffect(() => {
    salvoRef.current = normalizarMarca({
      company_name: s.company_name,
      owner_name: s.owner_name,
      primary_color: s.primary_color,
      logo_url: s.logo_url,
      avatar_url: s.avatar_url,
    });
  }, [s.company_name, s.owner_name, s.primary_color, s.logo_url, s.avatar_url]);

  const cancelarTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  async function persistirMarca(alvo: DadosMarca) {
    const norm = normalizarMarca(alvo);
    const erroValidacao = validarMarcaLocal(norm);
    if (erroValidacao) {
      pendenteRef.current = null;
      if (montadoRef.current) {
        setStatusMarca("erro");
        setErroMarca(erroValidacao);
      }
      return;
    }

    if (marcaIgual(norm, salvoRef.current)) {
      pendenteRef.current = null;
      return;
    }

    if (emVooRef.current) {
      filaRef.current = norm;
      return;
    }

    emVooRef.current = true;
    pendenteRef.current = null;
    if (salvoTimerRef.current) {
      clearTimeout(salvoTimerRef.current);
      salvoTimerRef.current = null;
    }
    if (montadoRef.current) {
      setStatusMarca("salvando");
      setErroMarca(null);
    }

    try {
      const r = await fetch("/api/configuracoes/marca", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(norm),
      });
      const res = (await r.json().catch(() => null)) as { ok?: string; erro?: string } | null;
      if (!r.ok || res?.erro) {
        if (montadoRef.current) {
          setStatusMarca("erro");
          setErroMarca(res?.erro ?? `Não foi possível salvar (HTTP ${r.status}).`);
        }
      } else {
        salvoRef.current = norm;
        if (montadoRef.current) {
          setStatusMarca("salvo");
          setErroMarca(null);
          router.refresh();
          salvoTimerRef.current = setTimeout(() => {
            if (montadoRef.current) setStatusMarca((atual) => (atual === "salvo" ? "ocioso" : atual));
          }, 3500);
        }
      }
    } catch (err) {
      console.error("[marca] falha ao enviar PATCH:", err);
      if (montadoRef.current) {
        setStatusMarca("erro");
        setErroMarca("Falha de conexão ao salvar. Verifique sua internet e tente de novo.");
      }
    } finally {
      emVooRef.current = false;
      const proximo = filaRef.current;
      filaRef.current = null;
      if (proximo && !marcaIgual(proximo, salvoRef.current)) {
        void persistirMarca(proximo);
      }
    }
  }

  const agendarSalvamento = (proximo: DadosMarca, atraso = 600) => {
    cancelarTimer();
    pendenteRef.current = proximo;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void persistirMarca(proximo);
    }, atraso);
  };

  const salvarAgora = (proximo: DadosMarca) => {
    cancelarTimer();
    pendenteRef.current = proximo;
    void persistirMarca(proximo);
  };

  // evita perder alterações se o usuário sair da tela com salvamento pendente ou em andamento
  useEffect(() => {
    montadoRef.current = true;
    const aoSair = (e: BeforeUnloadEvent) => {
      if (emVooRef.current || timerRef.current !== null) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", aoSair);
    return () => {
      montadoRef.current = false;
      window.removeEventListener("beforeunload", aoSair);
      if (salvoTimerRef.current) clearTimeout(salvoTimerRef.current);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
        const pendente = pendenteRef.current;
        if (pendente) {
          const norm = normalizarMarca(pendente);
          if (!validarMarcaLocal(norm) && !marcaIgual(norm, salvoRef.current)) {
            void fetch("/api/configuracoes/marca", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(norm),
              keepalive: true,
            });
          }
        }
      }
    };
  }, []);

  // prévia ao vivo: troca a cor do painel inteiro enquanto você escolhe
  const aplicarCor = (c: string, modo: "imediato" | "debounce") => {
    setCor(c);
    if (HEX_COR.test(c)) {
      document.documentElement.style.setProperty("--brand", c);
      document.documentElement.style.setProperty("--on-brand", corSobre(c));
      const proximo = snapshotAtual({ primary_color: c });
      if (modo === "imediato") salvarAgora(proximo);
      else agendarSalvamento(proximo, 300);
    } else {
      cancelarTimer();
      pendenteRef.current = snapshotAtual({ primary_color: c });
    }
  };

  const trechos = preencherModeloEmTrechos(modelo, { nome: "Ana Souza", descricao: "Manutenção do site", valor_cents: 14900, vencimento: hojeISO(), competencia: hojeISO(), pix, empresa });
  const textoRef = useRef<HTMLTextAreaElement>(null);

  /** Chip de variável: entra onde está o cursor (ou no fim) e o cursor vai para depois dela. */
  const inserir = (chave: string) => {
    const el = textoRef.current;
    const ini = el?.selectionStart ?? modelo.length;
    const fim = el?.selectionEnd ?? modelo.length;
    const antes = modelo.slice(0, ini);
    const espaco = antes && !/\s$/.test(antes) ? " " : "";
    const novo = `${antes}${espaco}${chave}${modelo.slice(fim)}`;
    setModelo(novo);
    const pos = antes.length + espaco.length + chave.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  return (
    <Formulario
      acao={async (anterior, fd) => {
        cancelarTimer();
        pendenteRef.current = null;
        return salvarConfiguracoes(anterior, fd);
      }}
      className="space-y-3"
    >
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">Sua marca</h2>
            <p className="mt-1 text-[14px] text-ink-2">Aparece no menu, na tela de login e nas mensagens.</p>
          </div>

          <div className="min-h-[28px]" aria-live="polite">
            {statusMarca === "salvando" && (
              <span className="aparece inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[12.5px] font-medium text-ink-2 ring-1 ring-inset ring-line">
                <span className="size-3 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
                Salvando...
              </span>
            )}
            {statusMarca === "salvo" && (
              <span className="aparece inline-flex items-center gap-1.5 rounded-full bg-good-bg px-2.5 py-1 text-[12.5px] font-medium text-good">
                <Icone nome="check" className="size-3.5" />
                Salvo
              </span>
            )}
            {statusMarca === "erro" && (
              <span className="aparece inline-flex items-center gap-1.5 rounded-full bg-bad-bg px-2.5 py-1 text-[12.5px] font-medium text-bad">
                <Icone nome="alerta" className="size-3.5" />
                Erro ao salvar
              </span>
            )}
          </div>
        </div>

        {statusMarca === "erro" && erroMarca && (
          <div role="alert" className="aparece mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] bg-bad-bg px-3 py-2.5 text-[13.5px] text-bad">
            <span className="flex items-start gap-2">
              <Icone nome="alerta" className="mt-0.5 size-4 shrink-0" />
              {erroMarca}
            </span>
            <button type="button" onClick={() => salvarAgora(snapshotAtual())} className="btn btn-ghost btn-sm !min-h-[32px] !text-bad hover:bg-bad/10">
              Tentar de novo
            </button>
          </div>
        )}

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Campo rotulo="Nome do estúdio ou empresa" nome="company_name">
            <input
              id="company_name"
              name="company_name"
              required
              maxLength={60}
              value={empresa}
              onChange={(e) => {
                const v = e.target.value;
                setEmpresa(v);
                agendarSalvamento(snapshotAtual({ company_name: v }));
              }}
              onBlur={() => salvarAgora(snapshotAtual())}
              className="input"
            />
          </Campo>
          <Campo rotulo="Seu nome" nome="owner_name" dica="Usado na saudação da visão geral.">
            <input
              id="owner_name"
              name="owner_name"
              maxLength={60}
              value={dono}
              onChange={(e) => {
                const v = e.target.value;
                setDono(v);
                agendarSalvamento(snapshotAtual({ owner_name: v }));
              }}
              onBlur={() => salvarAgora(snapshotAtual())}
              className="input"
            />
          </Campo>
          <UploadImagem
            nome="logo_url"
            pasta="marca"
            valorInicial={s.logo_url}
            rotulo="Logo"
            dica="Quadrado de preferência. Fundo transparente fica melhor."
            onChange={(url) => {
              setLogo(url);
              salvarAgora(snapshotAtual({ logo_url: url || null }));
            }}
          />
          <UploadImagem
            nome="avatar_url"
            pasta="perfil"
            valorInicial={s.avatar_url}
            rotulo="Sua foto"
            redondo
            onChange={(url) => {
              setAvatar(url);
              salvarAgora(snapshotAtual({ avatar_url: url || null }));
            }}
          />
        </div>

        <fieldset className="mt-6">
          <legend className="label">Cor principal</legend>
          <div className="flex flex-wrap items-center gap-2">
            {PALETA_SUGERIDA.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => aplicarCor(c, "imediato")}
                aria-label={`Usar a cor ${c}`}
                aria-pressed={cor.toLowerCase() === c}
                className={`size-11 rounded-full ring-offset-2 ring-offset-surface transition-shadow duration-150 lg:size-9 ${cor.toLowerCase() === c ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-line-2"}`}
                style={{ background: c }}
              />
            ))}
            <label className="flex min-h-[44px] items-center gap-2 rounded-full border border-line-2 py-1 pl-1 pr-3 text-[13.5px]">
              <input
                type="color"
                value={HEX_COR.test(cor) ? cor : "#4a47d6"}
                onChange={(e) => aplicarCor(e.target.value, "debounce")}
                onBlur={() => salvarAgora(snapshotAtual())}
                className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0"
                aria-label="Escolher outra cor"
              />
              Outra cor
            </label>
            <input
              name="primary_color"
              value={cor}
              onChange={(e) => aplicarCor(e.target.value, "debounce")}
              onBlur={() => salvarAgora(snapshotAtual())}
              maxLength={7}
              className="input num !w-[110px]"
              aria-label="Código da cor"
            />
          </div>
          <p className="hint">Os tons de fundo, botões e destaques saem desta cor, no tema claro e no escuro.</p>
        </fieldset>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold">Cobrança pelo WhatsApp</h2>
        <p className="mt-1 text-[14px] text-ink-2">O botão Cobrar abre o WhatsApp do cliente com esta mensagem pronta. Você só aperta enviar.</p>
        <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(260px,320px)] md:items-start">
          <div className="min-w-0 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-1">
              <Campo rotulo="Seu WhatsApp" nome="whatsapp" dica="Com DDD.">
                <input id="whatsapp" name="whatsapp" inputMode="tel" maxLength={20} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="input" />
              </Campo>
              <Campo rotulo="Chave Pix" nome="pix_key">
                <input id="pix_key" name="pix_key" maxLength={120} value={pix} onChange={(e) => setPix(e.target.value)} className="input" />
              </Campo>
            </div>
            <Campo rotulo="Mensagem de cobrança" nome="charge_template">
              <textarea ref={textoRef} id="charge_template" name="charge_template" required maxLength={1000} rows={6} value={modelo} onChange={(e) => setModelo(e.target.value)} className="input" aria-describedby="campos-modelo" />
            </Campo>
            <div>
              <p id="campos-modelo" className="mb-1.5 text-[12.5px] text-ink-3">
                Toque numa variável para colocar onde está o cursor. No envio, ela vira o dado da cobrança.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CAMPOS_MODELO.map((c) => (
                  <button
                    key={c.chave}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()} // não tira o cursor do texto
                    onClick={() => inserir(c.chave)}
                    title={`${c.chave}: ${c.desc}`}
                    aria-label={`Inserir ${c.chave}, ${c.desc}`}
                    className="rounded-md bg-surface-2 px-2 py-1 font-mono text-[12px] text-ink-2 ring-1 ring-inset ring-line transition-colors hover:bg-primary-soft hover:text-primary-text pointer-coarse:py-2"
                  >
                    {c.chave}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <p className="label">Como o cliente recebe</p>
            <ConversaWhatsApp contato="Ana Souza" trechos={trechos} />
            <p className="mt-2 text-[12.5px] text-ink-3">Em negrito, o que muda em cada cobrança.</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
        <p className="text-[13px] text-ink-3">Sua marca salva automaticamente; clique para salvar também o WhatsApp.</p>
        <BotaoEnviar>Salvar configurações</BotaoEnviar>
      </div>
    </Formulario>
  );
}
