import "dotenv/config";
import express from "express";
import cors from "cors";
import { rotasAuth } from "./autenticacao";
import { rotasObras } from "./obras";
import { rotasPf, rotasObrasPf, liberarVencidos } from "./pf";
import { rotasComissoes } from "./comissoes";
import { rotasPagamentos } from "./pagamentos";

const app = express();

// ===== CONFIGURAÇÕES =====
app.use(cors());
app.use(express.json()); // permite receber JSON
// as imagens têm nome único, então o navegador pode guardar
app.use("/uploads", express.static("public/uploads", { maxAge: "1y", immutable: true }));
app.use(express.static("public")); // serve o site (pasta public)

// ===== ROTAS =====
app.use("/auth", rotasAuth);
app.use("/obras", rotasObrasPf); // pasta pf: precisa vir ANTES do obras original
app.use("/pf", rotasPf);
app.use("/obras", rotasObras);
app.use("/comissoes", rotasComissoes);
app.use("/pagamentos", rotasPagamentos);

// ===== ERROS (sempre responde em JSON) =====
app.use((erro: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (erro.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ erro: "A imagem pode ter no máximo 20 MB" });
  }
  if (erro.code === "LIMIT_UNEXPECTED_FILE") {
    return res.status(400).json({ erro: "Envie no máximo 5 imagens de referência" });
  }
  if (erro.message === "TIPO_INVALIDO") {
    return res.status(400).json({ erro: "Envie uma imagem JPG, PNG, WEBP ou GIF" });
  }
  console.error(erro);
  res.status(500).json({ erro: "Erro interno no servidor" });
});

// ===== LIGAR O SERVIDOR =====
app.listen(3333, () => {
  console.log("Pickart rodando em http://localhost:3333");
});

// ===== LIBERAR PAGAMENTOS VENCIDOS (a cada 1 hora) =====
setInterval(() => liberarVencidos().catch(console.error), 60 * 60 * 1000);
