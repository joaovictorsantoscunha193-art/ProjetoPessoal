import { Router } from "express";
import { rotasAvisos } from "./avisos";
import { rotasCompras } from "./compras";
import { rotasArtistas } from "./artistas";
import { rotasComissoesPf } from "./comissoes";

export { rotasObrasPf } from "./obras";
export { liberarVencidos } from "./compras";

// tudo que fica em /pf/...
export const rotasPf = Router();
rotasPf.use("/avisos", rotasAvisos);
rotasPf.use("/compras", rotasCompras);
rotasPf.use("/artistas", rotasArtistas);
rotasPf.use("/comissoes", rotasComissoesPf);
