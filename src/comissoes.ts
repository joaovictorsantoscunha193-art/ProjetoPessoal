import { Router } from "express";
import { z } from "zod";
import { prisma } from "./prisma";
import { verificarToken } from "./autenticacao";
import { upload, apagarArquivo } from "./upload";
import { avisar } from "./pf/avisos";

export const rotasComissoes = Router();
rotasComissoes.use(verificarToken);

const schema = z.object({
  titulo: z.string().min(2, "Título muito curto").max(100, "Título muito grande"),
  descricao: z.string().min(10, "Descreva melhor o pedido").max(2000, "Descrição muito grande"),
  orcamento: z.coerce.number().min(1, "Informe quanto pretende pagar"),
});
const MAX_REFERENCIAS = 5;
// o token só guarda id e tipo, então o nome vem do banco
async function nomeDe(id: number) {
  const u = await prisma.usuario.findUnique({ where: { id }, select: { nome: true, apelido: true } });
  return u?.apelido || u?.nome || "Alguém";
}
const contato = { select: { nome: true, email: true, telefone: true } };

// artista vê as abertas e as que pegou; cliente vê as que criou
rotasComissoes.get("/", async (req, res) => {
  const { id } = res.locals.usuario;
  const lista = await prisma.comissao.findMany({
    where: { status: { not: "CONCLUIDA" }, OR: [{ clienteId: id }, { artistaId: id }, { status: "ABERTA" }] },
    orderBy: { criadoEm: "desc" },
    include: { cliente: contato, artista: contato, referencias: { select: { id: true, imagemUrl: true } } },
  });
  // contato só aparece para quem faz parte da comissão
  res.json(lista.map((c) =>
    c.clienteId === id || c.artistaId === id ? c : { ...c, cliente: { nome: c.cliente.nome } }
  ));
});

// referências são opcionais: até 5 imagens no campo "referencias"
rotasComissoes.post("/", upload.array("referencias", MAX_REFERENCIAS), async (req, res) => {
  const arquivos = (req.files as Express.Multer.File[]) ?? [];
  const urls = arquivos.map((a) => "/uploads/" + a.filename);

  const r = schema.safeParse(req.body);
  if (!r.success) {
    urls.forEach(apagarArquivo);
    return res.status(400).json({ erro: r.error.issues[0].message });
  }
  await prisma.comissao.create({
    data: {
      ...r.data,
      clienteId: res.locals.usuario.id,
      referencias: { create: urls.map((imagemUrl) => ({ imagemUrl })) },
    },
  });
  res.status(201).json({ ok: true });
});

// quem fez o pedido pode remover uma referência (enquanto o pedido não foi concluído)
rotasComissoes.delete("/:id/referencias/:refId", async (req, res) => {
  const ref = await prisma.referencia.findFirst({
    where: {
      id: Number(req.params.refId) || 0,
      comissaoId: Number(req.params.id) || 0,
      comissao: { clienteId: res.locals.usuario.id, status: { in: ["ABERTA", "EM_ANDAMENTO"] } },
    },
  });
  if (!ref) return res.status(404).json({ erro: "Referência não encontrada" });
  await prisma.referencia.delete({ where: { id: ref.id } });
  apagarArquivo(ref.imagemUrl);
  res.json({ ok: true });
});

rotasComissoes.post("/:id/pegar", async (req, res) => {
  const { id, tipo } = res.locals.usuario;
  if (tipo !== "ARTISTA") return res.status(403).json({ erro: "Só artistas podem pegar comissões" });
  // updateMany garante que só um artista consiga pegar
  const r = await prisma.comissao.updateMany({
    where: { id: Number(req.params.id) || 0, status: "ABERTA", clienteId: { not: id } },
    data: { status: "EM_ANDAMENTO", artistaId: id },
  });
  if (!r.count) return res.status(409).json({ erro: "Comissão indisponível" });
  res.json({ ok: true });
});

// artista envia o desenho pronto (campo "arte"); o pedido fica aguardando a avaliação do cliente
rotasComissoes.post("/:id/entregar", upload.single("arte"), async (req, res) => {
  const artistaId: number = res.locals.usuario.id;
  const id = Number(req.params.id) || 0;
  const url = req.file ? "/uploads/" + req.file.filename : undefined;
  const falhar = (status: number, erro: string) => {
    apagarArquivo(url);
    return res.status(status).json({ erro });
  };

  if (!url) return falhar(400, "Envie a imagem do desenho");
  const mensagem = String(req.body.mensagem ?? "").trim();
  if (mensagem.length > 1000) return falhar(400, "Mensagem muito grande");

  const comissao = await prisma.comissao.findFirst({ where: { id, artistaId, status: "EM_ANDAMENTO" } });
  if (!comissao) return falhar(409, "Não foi possível entregar esta comissão");

  // updateMany com o status garante que um clique duplo não entregue duas vezes
  const r = await prisma.comissao.updateMany({
    where: { id, artistaId, status: "EM_ANDAMENTO" },
    data: { status: "ENTREGUE", entregaUrl: url, entregaMensagem: mensagem || null, entregueEm: new Date(), motivoRecusa: null },
  });
  if (!r.count) return falhar(409, "Não foi possível entregar esta comissão");

  apagarArquivo(comissao.entregaUrl); // entrega anterior (que o cliente recusou)
  await avisar(comissao.clienteId, `${await nomeDe(artistaId)} enviou a arte do pedido "${comissao.titulo}". Confira e avalie a entrega.`);
  res.json({ ok: true });
});

const schemaAvaliacao = z
  .object({
    recebido: z.boolean(),
    nota: z.coerce.number().int().min(1).max(5).optional(),
    comentario: z.string().trim().max(1000, "Comentário muito grande").optional(),
  })
  .refine((d) => !d.recebido || d.nota, { message: "Dê uma nota de 1 a 5 estrelas" })
  .refine((d) => d.recebido || (d.comentario && d.comentario.length >= 3), { message: "Explique o que precisa ser ajustado" });

const estrelas = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

// cliente confirma (com nota) ou recusa (com motivo) a entrega
rotasComissoes.post("/:id/avaliar", async (req, res) => {
  const clienteId: number = res.locals.usuario.id;
  const id = Number(req.params.id) || 0;
  const r = schemaAvaliacao.safeParse(req.body);
  if (!r.success) return res.status(400).json({ erro: r.error.issues[0].message });
  const { recebido, nota, comentario } = r.data;

  const comissao = await prisma.comissao.findFirst({ where: { id, clienteId, status: "ENTREGUE" } });
  if (!comissao?.artistaId) return res.status(409).json({ erro: "Não há entrega para avaliar" });

  const atualizada = await prisma.comissao.updateMany({
    where: { id, clienteId, status: "ENTREGUE" },
    data: recebido
      ? { status: "CONCLUIDA", nota, comentario: comentario || null, avaliadoEm: new Date() }
      : { status: "EM_ANDAMENTO", motivoRecusa: comentario },
  });
  if (!atualizada.count) return res.status(409).json({ erro: "Não há entrega para avaliar" });

  // o aviso do artista depende da avaliação
  const nome = await nomeDe(clienteId);
  const titulo = `"${comissao.titulo}"`;
  const extra = comentario ? ` Comentário: "${comentario}"` : "";
  if (!recebido) {
    await avisar(comissao.artistaId, `${nome} não aceitou a entrega do pedido ${titulo}. Ajustes pedidos: "${comentario}". Você pode enviar a arte de novo.`);
  } else if (nota! >= 4) {
    await avisar(comissao.artistaId, `Parabéns! ${nome} confirmou a entrega do pedido ${titulo} e avaliou com ${estrelas(nota!)} (${nota}/5).${extra}`);
  } else if (nota === 3) {
    await avisar(comissao.artistaId, `${nome} confirmou a entrega do pedido ${titulo} e avaliou com ${estrelas(3)} (3/5).${extra}`);
  } else {
    await avisar(comissao.artistaId, `${nome} confirmou a entrega do pedido ${titulo}, mas deu uma avaliação baixa: ${estrelas(nota!)} (${nota}/5).${extra}`);
  }
  res.json({ ok: true });
});
