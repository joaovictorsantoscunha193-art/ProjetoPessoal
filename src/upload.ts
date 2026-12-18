import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";

const pasta = path.join("public", "uploads");
fs.mkdirSync(pasta, { recursive: true });

// só estes tipos de imagem são aceitos
const extensoes: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const upload = multer({
  storage: multer.diskStorage({
    destination: pasta,
    filename: (req, arquivo, pronto) => pronto(null, randomUUID() + extensoes[arquivo.mimetype]),
  }),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: (req, arquivo, pronto) => {
    if (extensoes[arquivo.mimetype]) return pronto(null, true);
    pronto(new Error("TIPO_INVALIDO"));
  },
});

// apaga um arquivo enviado (ignora links antigos da internet)
export function apagarArquivo(url?: string | null) {
  if (url?.startsWith("/uploads/")) {
    fs.unlink(path.join(pasta, path.basename(url)), () => {});
  }
}
