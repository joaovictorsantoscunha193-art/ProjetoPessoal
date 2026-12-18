-- AlterTable
ALTER TABLE `Comissao`
    ADD COLUMN `entregaUrl` TEXT NULL,
    ADD COLUMN `entregaMensagem` TEXT NULL,
    ADD COLUMN `entregueEm` DATETIME(3) NULL,
    ADD COLUMN `motivoRecusa` TEXT NULL,
    ADD COLUMN `nota` INTEGER NULL,
    ADD COLUMN `comentario` TEXT NULL,
    ADD COLUMN `avaliadoEm` DATETIME(3) NULL;
