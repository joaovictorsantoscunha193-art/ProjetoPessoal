import { Router } from "express";
import { prisma } from "../prisma";

export const rotasArtistas = Router();

// ===== PERFIL PÚBLICO: GET /pf/artistas/:id =====
rotasArtistas.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const artista = Number.isInteger(id)
    ? await prisma.usuario.findFirst({
        where: { id, OR: [{ tipo: "ARTISTA" }, { obras: { some: {} } }] },
        select: { id: true, nome: true, apelido: true, bio: true, avatarUrl: true, criadoEm: true },
      })
    : null;
  if (!artista) return res.status(404).json({ erro: "Artista não encontrado" });

  const obras = await prisma.obra.findMany({
    where: { artistaId: id },
    orderBy: { criadoEm: "desc" },
    include: {
      artista: { select: { nome: true, apelido: true, bio: true, avatarUrl: true } },
      _count: { select: { etapas: true } },
      pedidos: { where: { status: "PAGO" }, select: { id: true } },
    },
  });

  res.json({
    artista,
    obras: obras.map(({ pedidos, ...obra }) => ({ ...obra, vendida: pedidos.length > 0 })),
  });
});
