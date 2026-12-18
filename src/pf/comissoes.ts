import { Router } from "express";
import { prisma } from "../prisma";
import { verificarToken } from "../autenticacao";
import { avisar } from "./avisos";

export const rotasComissoesPf = Router();
rotasComissoesPf.use(verificarToken);

// dados da outra pessoa (quem participa da comissão pode ver o contato)
const referencias = { select: { id: true, imagemUrl: true } };
const pessoa = { select: { id: true, nome: true, apelido: true, avatarUrl: true, email: true, telefone: true } };

// ===== MINHAS COMISSÕES: GET /pf/comissoes/minhas =====
// pegas = as que eu peguei como artista | pedidas = as que eu pedi como cliente
rotasComissoesPf.get("/minhas", async (req, res) => {
  const id: number = res.locals.usuario.id;
  const pegas = await prisma.comissao.findMany({
    where: { artistaId: id, status: { not: "CONCLUIDA" } }, // concluídas saem da lista
    orderBy: { criadoEm: "desc" },
    include: { cliente: pessoa, referencias },
  });
  const pedidas = await prisma.comissao.findMany({
    where: { clienteId: id, status: { not: "CONCLUIDA" } },
    orderBy: { criadoEm: "desc" },
    include: { artista: pessoa, referencias },
  });
  res.json({ pegas, pedidas });
});

// ===== CANCELAR (só quem fez o pedido): POST /pf/comissoes/:id/cancelar =====
rotasComissoesPf.post("/:id/cancelar", async (req, res) => {
  const id = Number(req.params.id) || 0;
  const clienteId: number = res.locals.usuario.id;

  const comissao = await prisma.comissao.findFirst({ where: { id, clienteId } });
  if (!comissao) return res.status(404).json({ erro: "Pedido não encontrado" });

  // só cancela se ainda estiver aberta ou em andamento
  const r = await prisma.comissao.updateMany({
    where: { id, clienteId, status: { in: ["ABERTA", "EM_ANDAMENTO"] } },
    data: { status: "CANCELADA" },
  });
  if (!r.count) return res.status(409).json({ erro: "Esse pedido não pode mais ser cancelado" });

  // avisa o artista que tinha pegado
  if (comissao.artistaId) {
    await avisar(comissao.artistaId, `O pedido "${comissao.titulo}" foi cancelado pelo cliente.`);
  }
  res.json({ ok: true });
});
