import { Router, Request, Response, NextFunction } from "express";
import { upload, apagarArquivo } from "./upload";
import { prisma } from "./prisma";
import { schemaObra } from "./validacao";
import { verificarToken } from "./autenticacao";

export const rotasObras = Router();

// traz o nome do artista junto com a obra
const comArtista = { artista: { select: { nome: true, apelido: true, bio: true, avatarUrl: true } }, _count: { select: { etapas: true } } };

// ===== LISTAR TODAS AS OBRAS (qualquer pessoa vê) =====
rotasObras.get("/", async (req, res) => {
  const obras = await prisma.obra.findMany({
    where: { pedidos: { none: { status: "PAGO" } } }, // esconde as vendidas
    orderBy: { criadoEm: "desc" },
    include: comArtista,
  });
  res.json(obras);
});

// ===== LISTAR SÓ AS MINHAS OBRAS (artista logado) =====
rotasObras.get("/minhas", verificarToken, async (req, res) => {
  const obras = await prisma.obra.findMany({
    where: { artistaId: res.locals.usuario.id },
    orderBy: { criadoEm: "desc" },
    include: {
      ...comArtista,
      pedidos: {
        where: { status: "PAGO" },
        include: { comprador: { select: { nome: true, email: true } }, eventos: true },
      },
    },
  });
  res.json(obras);
});

// ===== MINHAS VENDAS (pedidos das minhas obras) =====
rotasObras.get("/vendas", verificarToken, async (req, res) => {
  const pedidos = await prisma.pedido.findMany({
    where: { obra: { artistaId: res.locals.usuario.id } },
    orderBy: { criadoEm: "desc" },
    include: {
      obra: { select: { titulo: true } },
      comprador: { select: { nome: true, email: true, telefone: true } },
    },
  });
  res.json(pedidos);
});

// ===== CRIAR OBRA (só artista) =====
function soArtista(req: Request, res: Response, next: NextFunction) {
  if (res.locals.usuario.tipo !== "ARTISTA") {
    return res.status(403).json({ erro: "Só artistas podem postar" });
  }
  next();
}

rotasObras.post("/", verificarToken, soArtista, upload.single("imagem"), async (req, res) => {
  const imagemUrl = req.file ? "/uploads/" + req.file.filename : undefined;

  const resultado = schemaObra.safeParse(req.body);
  if (!resultado.success) {
    apagarArquivo(imagemUrl);
    return res.status(400).json({ erro: resultado.error.issues[0].message });
  }

  const obra = await prisma.obra.create({
    data: { ...resultado.data, imagemUrl, artistaId: res.locals.usuario.id },
  });
  res.status(201).json(obra);
});

// ===== COMPRAR (cria um pedido; o pagamento é combinado fora do site) =====
rotasObras.post("/:id/comprar", verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  const compradorId: number = res.locals.usuario.id;
  const obra = Number.isInteger(id) ? await prisma.obra.findUnique({ where: { id } }) : null;

  if (!obra) return res.status(404).json({ erro: "Obra não encontrada" });
  if (obra.artistaId === compradorId) {
    return res.status(400).json({ erro: "Essa obra é sua" });
  }
  const jaComprou = await prisma.pedido.findFirst({ where: { obraId: id, status: "PAGO" } });
  if (jaComprou) return res.status(409).json({ erro: "Essa obra já foi vendida" });

  // compra simulada: já fica como concluída, sem pagamento
  await prisma.pedido.upsert({
    where: { obraId_compradorId: { obraId: id, compradorId } },
    update: { status: "PAGO" },
    create: { obraId: id, compradorId, preco: obra.preco ?? 0, status: "PAGO" },
  });
  res.status(201).json({ ok: true });
});

// ===== APAGAR OBRA (só o dono) =====
rotasObras.delete("/:id", verificarToken, async (req, res) => {
  const id = Number(req.params.id);
  const obra = Number.isInteger(id) ? await prisma.obra.findUnique({ where: { id } }) : null;

  if (!obra || obra.artistaId !== res.locals.usuario.id) {
    return res.status(404).json({ erro: "Obra não encontrada" });
  }
  if (await prisma.pedido.count({ where: { obraId: id, status: "PAGO" } })) {
    return res.status(409).json({ erro: "Essa obra já foi vendida e não pode ser apagada" });
  }

  await prisma.pedido.deleteMany({ where: { obraId: id } }); // tentativas não concluídas
  await prisma.obra.delete({ where: { id } });
  apagarArquivo(obra.imagemUrl);
  res.json({ ok: true });
});

// ===== ALTERAR PREÇO (só o dono) =====
rotasObras.patch("/:id/preco", verificarToken, async (req, res) => {
  const preco = req.body?.preco;
  if (preco !== null && !(typeof preco === "number" && preco >= 0 && preco <= 1000000)) {
    return res.status(400).json({ erro: "Preço inválido" });
  }
  // só altera se a obra for de quem está logado
  const r = await prisma.obra.updateMany({
    where: { id: Number(req.params.id) || 0, artistaId: res.locals.usuario.id, pedidos: { none: { status: "PAGO" } } },
    data: { preco },
  });
  if (!r.count) return res.status(409).json({ erro: "Obra não encontrada ou já vendida" });
  res.json({ ok: true });
});
