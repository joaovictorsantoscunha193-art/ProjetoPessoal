import { Router, Request, Response, NextFunction } from "express";
import { upload, apagarArquivo } from "../upload";
import { prisma } from "../prisma";
import { z } from "zod";
import { verificarToken } from "../autenticacao";
import { avisar, registrar } from "./avisos";
import { DIAS_PARA_LIBERAR } from "./compras";

export const rotasObrasPf = Router();

// true = só vende obra com etapas do processo | false = qualquer obra pode ser comprada (simulação)
const EXIGIR_VERIFICACAO = false;

// regra da descrição da etapa
const schemaEtapa = z.object({
  descricao: z.string().max(300, "Descrição muito grande (máx. 300)").optional(),
});

// se o :id não for número (ex: /obras/minhas), passa para o obras.ts original
function idValido(req: Request, res: Response, next: NextFunction) {
  if (!Number.isInteger(Number(req.params.id))) return next("route");
  next();
}

const comArtista = { artista: { select: { nome: true, apelido: true, bio: true, avatarUrl: true } } };

// ===== UMA OBRA COM AS ETAPAS (qualquer pessoa vê): GET /obras/:id =====
rotasObrasPf.get("/:id", idValido, async (req, res) => {
  const obra = await prisma.obra.findUnique({
    where: { id: Number(req.params.id) },
    include: { ...comArtista, etapas: { orderBy: { criadoEm: "asc" } } },
  });
  if (!obra) return res.status(404).json({ erro: "Obra não encontrada" });
  res.json(obra);
});

// ===== ADICIONAR ETAPA (só o dono): POST /obras/:id/etapas =====
rotasObrasPf.post("/:id/etapas", idValido, verificarToken, upload.single("imagem"), async (req, res) => {
  const imagemUrl = req.file ? "/uploads/" + req.file.filename : undefined;
  const id = Number(req.params.id);

  const obra = await prisma.obra.findFirst({ where: { id, artistaId: res.locals.usuario.id } });
  if (!obra) {
    apagarArquivo(imagemUrl);
    return res.status(404).json({ erro: "Obra não encontrada" });
  }
  if (await prisma.pedido.count({ where: { obraId: id, status: "PAGO" } })) {
    apagarArquivo(imagemUrl);
    return res.status(409).json({ erro: "Essa obra já foi vendida" });
  }
  const resultado = schemaEtapa.safeParse(req.body);
  if (!imagemUrl || !resultado.success) {
    apagarArquivo(imagemUrl);
    return res.status(400).json({ erro: resultado.success ? "Envie a imagem da etapa" : resultado.error.issues[0].message });
  }

  const etapa = await prisma.etapa.create({ data: { ...resultado.data, imagemUrl, obraId: id } });
  res.status(201).json(etapa);
});

// ===== APAGAR ETAPA (só o dono): DELETE /obras/etapas/:etapaId =====
rotasObrasPf.delete("/etapas/:etapaId", verificarToken, async (req, res) => {
  const etapaId = Number(req.params.etapaId);
  const etapa = Number.isInteger(etapaId)
    ? await prisma.etapa.findFirst({
        where: { id: etapaId, obra: { artistaId: res.locals.usuario.id, pedidos: { none: { status: "PAGO" } } } },
      })
    : null;
  if (!etapa) return res.status(404).json({ erro: "Etapa não encontrada" });

  await prisma.etapa.delete({ where: { id: etapaId } });
  apagarArquivo(etapa.imagemUrl);
  res.json({ ok: true });
});

// ===== COMPRAR (valor fica RETIDO): POST /obras/:id/comprar =====
rotasObrasPf.post("/:id/comprar", idValido, verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  const compradorId: number = res.locals.usuario.id;
  const obra = await prisma.obra.findUnique({ where: { id }, include: { _count: { select: { etapas: true } } } });

  if (!obra) return res.status(404).json({ erro: "Obra não encontrada" });
  if (obra.artistaId === compradorId) return res.status(400).json({ erro: "Essa obra é sua" });
  // só obras com provas do processo podem ser vendidas
  if (EXIGIR_VERIFICACAO && obra._count.etapas === 0) {
    return res.status(400).json({ erro: "Essa obra ainda não foi verificada (sem etapas do processo)" });
  }
  if (await prisma.pedido.findFirst({ where: { obraId: id, status: "PAGO" } })) {
    return res.status(409).json({ erro: "Essa obra já foi vendida" });
  }

  const preco = obra.preco ?? 0;
  const liberarEm = new Date(Date.now() + DIAS_PARA_LIBERAR * 24 * 60 * 60 * 1000);
  const pedido = await prisma.pedido.upsert({
    where: { obraId_compradorId: { obraId: id, compradorId } },
    update: { status: "PAGO", preco, liberarEm, liberadoEm: null },
    create: { obraId: id, compradorId, preco, status: "PAGO", liberarEm },
  });

  await registrar(pedido.id, `Pagamento de R$ ${preco.toFixed(2)} recebido e retido pelo Pickart`);
  await avisar(obra.artistaId, `"${obra.titulo}" foi comprada. O valor fica retido até o comprador confirmar.`);
  res.status(201).json({ ok: true });
});
