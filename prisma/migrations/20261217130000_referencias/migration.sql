-- CreateTable
CREATE TABLE `Referencia` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `imagemUrl` TEXT NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `comissaoId` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Referencia` ADD CONSTRAINT `Referencia_comissaoId_fkey` FOREIGN KEY (`comissaoId`) REFERENCES `Comissao`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
