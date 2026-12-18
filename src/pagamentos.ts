import { Router } from "express";
import { prisma } from "./prisma";
import { verificarToken } from "./autenticacao";

export const rotasPagamentos = Router();

// obras que o usuário comprou
rotasPagamentos.get("/compras", verificarToken, async (req, res) => {
  const pedidos = await prisma.pedido.findMany({
    where: { compradorId: res.locals.usuario.id, status: "PAGO" },
    orderBy: { criadoEm: "desc" },
    include: {
      obra: { include: { artista: { select: { nome: true, apelido: true, bio: true, avatarUrl: true } } } },
    },
  });
  res.json(pedidos);
});
